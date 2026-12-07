import{createBackup,readBackup}from'../export/backup.js';

const te=new TextEncoder(),KDF_ITERATIONS=600000;
const NAMESPACE_SALT=te.encode('SCIPIONE-CRED|QUICK-BACKUP|NAMESPACE|V1');
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const requireOnline=()=>{if(globalThis.navigator?.onLine===false)throw new Error('O Backup Rápido precisa de conexão com a internet. Seus backups locais continuam disponíveis offline.')};

export async function quickBackupNamespace(password){
  if(typeof password!=='string'||password.length<12)throw new Error('Use uma senha forte com pelo menos 12 caracteres para o Backup Rápido.');
  const material=await crypto.subtle.importKey('raw',te.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:NAMESPACE_SALT,iterations:KDF_ITERATIONS},material,256);
  return hex(new Uint8Array(bits));
}

async function requestSignedGrant(route,namespace){
  if(globalThis.navigator?.onLine===false)throw new Error('O Backup Rápido precisa de conexão com a internet. Seus backups locais continuam disponíveis offline.');
  let response;
  try{
    response=await fetch(`/api/${route}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({namespace}),cache:'no-store',credentials:'same-origin'});
  }catch{throw new Error('Não foi possível conectar à Vercel. Confira a conexão e tente novamente.');}
  let result={};try{result=await response.json()}catch{}
  if(!response.ok)throw new Error(result.message||'O serviço de Backup Rápido não está disponível. Confira a configuração da Vercel e do Supabase.');
  return result;
}

export async function uploadQuickBackup(password){
  requireOnline();
  const namespace=await quickBackupNamespace(password);
  const bytes=await createBackup(password);
  const grant=await requestSignedGrant('quick-backup-upload',namespace);
  if(typeof grant.token!=='string'||typeof grant.endpoint!=='string'||typeof grant.bucket!=='string'||typeof grant.path!=='string')throw new Error('O serviço retornou uma autorização de envio inválida.');
  const metadata=[['bucketName',grant.bucket],['objectName',grant.path],['contentType','application/zip'],['cacheControl','3600']]
    .map(([name,value])=>`${name} ${btoa(value)}`).join(',');
  let response,location;
  try{
    response=await fetch(grant.endpoint,{method:'POST',headers:{'Tus-Resumable':'1.0.0','Upload-Length':String(bytes.byteLength),'Upload-Metadata':metadata,'x-signature':grant.token,'x-upsert':'true'},cache:'no-store',credentials:'omit',mode:'cors'});
    if(!response.ok)throw new Error('O Supabase Storage recusou a abertura do envio.');
    location=response.headers.get('Location');
  }catch(error){throw new Error(error.message||'Não foi possível iniciar o envio ao Supabase Storage. Confira a conexão e os limites do bucket.');}
  if(!location)throw new Error('O Supabase Storage não retornou a sessão de envio TUS.');
  const endpoint=new URL(grant.endpoint),uploadUrl=new URL(location,endpoint);
  if(uploadUrl.origin!==endpoint.origin||!uploadUrl.pathname.startsWith('/storage/v1/upload/resumable/sign/'))throw new Error('O Supabase retornou um endereço de envio inesperado.');
  const chunkSize=6*1024*1024;let offset=0;
  while(offset<bytes.byteLength){
    const chunk=bytes.subarray(offset,Math.min(offset+chunkSize,bytes.byteLength));
    try{
      response=await fetch(uploadUrl,{method:'PATCH',headers:{'Tus-Resumable':'1.0.0','Upload-Offset':String(offset),'Content-Type':'application/offset+octet-stream','x-signature':grant.token},body:chunk,cache:'no-store',credentials:'omit',mode:'cors'});
    }catch{throw new Error('A conexão foi interrompida durante o envio ao Supabase. Toque em Backup para tentar novamente.');}
    if(!response.ok)throw new Error(response.status===413?'O backup excede o limite de tamanho do bucket Supabase. Aumente o limite do bucket e tente novamente.':'O Supabase Storage interrompeu o envio. Toque em Backup para tentar novamente.');
    const next=Number(response.headers.get('Upload-Offset'));
    if(!Number.isSafeInteger(next)||next!==offset+chunk.byteLength)throw new Error('O Supabase Storage confirmou um trecho incompleto; o backup não foi considerado concluído.');
    offset=next;
  }
  return{bytes:bytes.byteLength};
}

export async function downloadQuickBackup(password){
  requireOnline();
  const namespace=await quickBackupNamespace(password);
  const grant=await requestSignedGrant('quick-backup-download',namespace);
  if(typeof grant.url!=='string'||!grant.url.startsWith('https://'))throw new Error('O serviço retornou uma URL de restauração inválida.');
  let response;
  try{response=await fetch(grant.url,{method:'GET',cache:'no-store',credentials:'omit',mode:'cors'});}
  catch{throw new Error('Não foi possível baixar do Supabase Storage. Confira a conexão e tente novamente.');}
  if(response.status===404)throw new Error('Nenhum Backup Rápido foi encontrado para esta senha.');
  if(!response.ok)throw new Error('O Supabase Storage não conseguiu baixar o backup. Tente novamente.');
  let parsed;
  try{parsed=await readBackup(new Uint8Array(await response.arrayBuffer()),password);}
  catch(error){
    if(error?.code==='BAD_PASSWORD')throw new Error('Senha incorreta ou arquivo corrompido. O backup não foi restaurado.');
    throw new Error(`O backup baixado não passou pela validação de integridade. ${error?.message||''}`.trim());
  }
  if(parsed.manifest?.encrypted!==true)throw new Error('O arquivo remoto não está criptografado; a restauração foi cancelada por segurança.');
  return parsed;
}

const WINDOW_MS=60_000,MAX_REQUESTS=30,MAX_KEYS=5000,seen=new Map();
const NAMESPACE=/^[a-f0-9]{64}$/;

const send=(res,status,payload)=>{
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.end(JSON.stringify(payload));
};
const fail=(status,message)=>Object.assign(new Error(message),{status});

function checkOrigin(req){
  const site=req.headers?.['sec-fetch-site'];
  if(site&&site!=='same-origin')throw fail(403,'A solicitação deve vir do próprio SCIPIONE CRED.');
  const origin=req.headers?.origin,host=req.headers?.host;
  if(origin&&host){
    let originHost='';try{originHost=new URL(origin).host.toLowerCase()}catch{throw fail(403,'Origem inválida.');}
    const allowed=[host,req.headers?.['x-forwarded-host']].filter(Boolean).some(x=>String(x).toLowerCase()===originHost);
    if(!allowed)throw fail(403,'Origem inválida.');
  }
}

function rateLimit(req){
  const now=Date.now(),ip=String(req.headers?.['x-forwarded-for']||'anon').split(',')[0].trim().slice(0,80)||'anon';
  const hits=(seen.get(ip)||[]).filter(t=>now-t<WINDOW_MS);hits.push(now);seen.set(ip,hits);
  if(seen.size>MAX_KEYS){for(const[key,times]of seen)if(!times.length||now-times[times.length-1]>WINDOW_MS)seen.delete(key);if(seen.size>MAX_KEYS)seen.clear()}
  if(hits.length>MAX_REQUESTS)throw fail(429,'Muitas solicitações em pouco tempo. Aguarde um minuto e tente novamente.');
}

function config(){
  const rawUrl=process.env.SUPABASE_URL,bucket=process.env.SUPABASE_BACKUP_BUCKET,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!rawUrl||!bucket||!key)throw fail(503,'Backup Rápido ainda não configurado: confira SUPABASE_URL, SUPABASE_BACKUP_BUCKET e SUPABASE_SERVICE_ROLE_KEY na Vercel.');
  let base;try{base=new URL(rawUrl)}catch{throw fail(503,'SUPABASE_URL não é uma URL válida.');}
  if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/')throw fail(503,'SUPABASE_URL deve ser a URL HTTPS do projeto Supabase, sem caminho adicional.');
  if(!/^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$/.test(bucket))throw fail(503,'SUPABASE_BACKUP_BUCKET tem formato inválido.');
  const storageHost=base.hostname.replace(/\.supabase\.co$/i,'.storage.supabase.co');
  const storageBase=storageHost===base.hostname?base.origin:`${base.protocol}//${storageHost}`;
  return{base:base.origin,storageBase,bucket,key};
}

const encodePath=path=>path.split('/').map(encodeURIComponent).join('/');
function absoluteSignedUrl(base,value,kind){
  if(typeof value!=='string'||!value)throw fail(502,'O Supabase não retornou uma URL assinada válida.');
  const path=value.startsWith('/storage/v1/')?value:value.startsWith('/object/')?`/storage/v1${value}`:`/storage/v1/${value.replace(/^\/+/, '')}`;
  let url;try{url=new URL(/^https:\/\//i.test(value)?value:`${base}${path}`)}catch{throw fail(502,'O Supabase retornou uma URL assinada inválida.');}
  if(url.origin!==base||!url.pathname.startsWith('/storage/v1/object/')||!url.searchParams.has('token'))throw fail(502,'O Supabase retornou uma URL assinada fora do caminho esperado.');
  if(kind==='upload'&&!url.pathname.includes('/object/upload/sign/'))throw fail(502,'O Supabase retornou uma URL de envio inválida.');
  if(kind==='download'&&!url.pathname.includes('/object/sign/'))throw fail(502,'O Supabase retornou uma URL de restauração inválida.');
  return url.toString();
}

async function storageRequest(base,key,path,method,body,headers={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15_000);
  try{
    const response=await fetch(`${base}/storage/v1${path}`,{
      method,headers:{apikey:key,Authorization:`Bearer ${key}`,...(body?{'Content-Type':'application/json'}:{}),...headers},
      ...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal,cache:'no-store'
    });
    let data={};try{data=await response.json()}catch{}
    if(!response.ok){
      const msg=String(data.message||data.error||'').toLowerCase();
      if((response.status===404||response.status===400)&&(/not found|does not exist|object not found/.test(msg)))throw fail(404,'Nenhum Backup Rápido foi encontrado para esta senha.');
      throw fail(502,'O Supabase Storage recusou a solicitação. Confira o projeto, o bucket e as permissões.');
    }
    return data;
  }catch(error){
    if(error?.status)throw error;
    throw fail(502,'Não foi possível conectar ao Supabase Storage. Confira a configuração e tente novamente.');
  }finally{clearTimeout(timer)}
}

export async function issueQuickBackupUrl(req,res,operation){
  try{
    if(req.method!=='POST')return send(res,405,{ok:false,message:'Método não permitido.'});
    checkOrigin(req);rateLimit(req);
    const namespace=req.body?.namespace;
    if(typeof namespace!=='string'||!NAMESPACE.test(namespace))return send(res,400,{ok:false,message:'Credencial de backup inválida. Tente novamente com a senha do backup.'});
    const{base,storageBase,bucket,key}=config(),path=`scipione-cred/v1/${namespace}/backup.zip`,encoded=`${encodeURIComponent(bucket)}/${encodePath(path)}`;
    if(operation==='upload'){
      const data=await storageRequest(base,key,`/object/upload/sign/${encoded}`,'POST',{}, {'x-upsert':'true'});
      const signedUrl=absoluteSignedUrl(base,data.url||data.signedUrl,'upload');
      const token=new URL(signedUrl).searchParams.get('token');
      if(!token)throw fail(502,'O Supabase não retornou o token temporário de envio.');
      return send(res,200,{ok:true,token,endpoint:`${storageBase}/storage/v1/upload/resumable/sign`,bucket,path});
    }
    if(operation==='download'){
      const data=await storageRequest(base,key,`/object/sign/${encoded}`,'POST',{expiresIn:120});
      const url=absoluteSignedUrl(base,data.signedURL||data.signedUrl||data.url,'download');
      return send(res,200,{ok:true,url});
    }
    return send(res,404,{ok:false,message:'Operação não encontrada.'});
  }catch(error){
    return send(res,error?.status||500,{ok:false,message:error?.message||'Falha inesperada no Backup Rápido.'});
  }
}

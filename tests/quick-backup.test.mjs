import assert from'node:assert/strict';
import{quickBackupNamespace}from'../src/services/quick-backup.js';
import{issueQuickBackupUrl}from'../src/server/quick-backup-api.js';

const namespace='ab'.repeat(32),project='https://projectref.supabase.co',serviceKey='server-only-test-key';
function response(){return{headers:{},setHeader(k,v){this.headers[k]=v},end(body){this.body=body}}}
function request(body,overrides={}){return{method:'POST',body,headers:{host:'scipione.example',origin:'https://scipione.example','sec-fetch-site':'same-origin','x-forwarded-for':Math.random().toString(16).slice(2)},...overrides}}

const first=await quickBackupNamespace('uma senha muito forte e única 2026');
assert.equal(first.length,64);assert.match(first,/^[a-f0-9]{64}$/);
assert.equal(await quickBackupNamespace('uma senha muito forte e única 2026'),first);
assert.notEqual(await quickBackupNamespace('outra senha muito forte e única 2026'),first);
await assert.rejects(quickBackupNamespace('1234567'),/8 caracteres/);
assert.match(await quickBackupNamespace('abcdefgh'),/^[a-f0-9]{64}$/);

const oldEnv={SUPABASE_URL:process.env.SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY,SUPABASE_BACKUP_BUCKET:process.env.SUPABASE_BACKUP_BUCKET};
const oldFetch=globalThis.fetch;
process.env.SUPABASE_URL=project;process.env.SUPABASE_SERVICE_ROLE_KEY=serviceKey;process.env.SUPABASE_BACKUP_BUCKET='scipione-quick-backup';
try{
  let called=0;
  globalThis.fetch=async(url,options)=>{
    called++;assert.equal(options.headers.Authorization,`Bearer ${serviceKey}`);assert.equal(options.headers.apikey,serviceKey);
    assert.equal(new URL(url).pathname,`/storage/v1/object/upload/sign/scipione-quick-backup/scipione-cred/v1/${namespace}/backup.zip`);
    assert.equal(options.headers['x-upsert'],'true');
    return new Response(JSON.stringify({url:`/object/upload/sign/scipione-quick-backup/scipione-cred/v1/${namespace}/backup.zip?token=signed-upload-token`}),{status:200,headers:{'Content-Type':'application/json'}});
  };
  const out=response();await issueQuickBackupUrl(request({namespace}),out,'upload');
  assert.equal(out.statusCode,200);const upload=JSON.parse(out.body);
  assert.equal(upload.ok,true);assert.equal(upload.token,'signed-upload-token');assert.equal(upload.endpoint,'https://projectref.storage.supabase.co/storage/v1/upload/resumable/sign');
  assert(!out.body.includes(serviceKey));assert.equal(called,1);

  globalThis.fetch=async(url,options)=>{
    assert.equal(new URL(url).pathname,`/storage/v1/object/sign/scipione-quick-backup/scipione-cred/v1/${namespace}/backup.zip`);
    assert.deepEqual(JSON.parse(options.body),{expiresIn:120});
    return new Response(JSON.stringify({signedURL:`/object/sign/scipione-quick-backup/scipione-cred/v1/${namespace}/backup.zip?token=short-download-token`}),{status:200});
  };
  const restored=response();await issueQuickBackupUrl(request({namespace}),restored,'download');
  assert.equal(restored.statusCode,200);assert.match(JSON.parse(restored.body).url,/short-download-token/);
  assert(!restored.body.includes(serviceKey));

  const denied=response();await issueQuickBackupUrl(request({namespace},{headers:{host:'scipione.example',origin:'https://attacker.example','sec-fetch-site':'cross-site'}}),denied,'upload');
  assert.equal(denied.statusCode,403);
  const invalid=response();await issueQuickBackupUrl(request({namespace:'../private'}),invalid,'upload');
  assert.equal(invalid.statusCode,400);
  const method=response();await issueQuickBackupUrl({...request({namespace}),method:'GET'},method,'upload');
  assert.equal(method.statusCode,405);
}finally{
  globalThis.fetch=oldFetch;
  for(const key of Object.keys(oldEnv)){if(oldEnv[key]===undefined)delete process.env[key];else process.env[key]=oldEnv[key]}
}
console.log('backup rápido supabase: ok');

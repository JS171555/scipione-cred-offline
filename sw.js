// Ao adicionar arquivos nas próximas etapas: inclua-os em FILES e incremente V.
const V='sc-v27',FILES=['./','index.html','manifest.json','css/app.css','css/ui.css','src/config/google.js','src/services/google-drive.js','src/services/quick-backup.js','src/ui/icons.js','src/ui/shell.js','src/ui/kit.js','src/ui/installments.js','src/main.js','src/pwa.js','vendor/fflate.min.js','src/export/lib.js','src/export/xlsx.js','src/export/backup-format.js','src/export/backup.js','src/export/reports.js','src/ui/tools.js','src/ui/settings.js','src/core/live.js','src/domain/due.js','src/domain/installments.js','src/domain/photo-position.js','src/domain/client-filters.js','src/services/installments.js','src/services/settings.js','src/services/dashboard.js','src/ui/dashboard.js','src/ui/avatar.js','src/ui/clientlist.js','src/services/search.js','src/ui/debtspage.js','src/ui/debts.js','src/services/debts.js','src/domain/money.js','src/ui/clients.js','src/services/clients.js','src/services/viacep.js','src/services/apicpf.js','src/services/records.js','src/domain/validators.js','src/domain/address.js','src/files/process.js','src/db/idb.js','assets/fonts/cormorant-garamond-latin.woff2','assets/fonts/dm-sans-latin.woff2','assets/img/hat.webp','assets/img/office.webp','assets/img/office-desk.webp','assets/img/scipione-cred-logo.png','assets/icons/icon-192.png','assets/icons/icon-512.png','assets/icons/icon-maskable-512.png','assets/icons/apple-touch-icon.png'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>{
    if(r)return r;
    return fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match('index.html'):Response.error());
  }));
});

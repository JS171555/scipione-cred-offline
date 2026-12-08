import*as V from '../domain/validators.js';import*as S from '../services/clients.js';import*as A from '../security/auth.js';import*as D from './debts.js';import*as CL from './clientlist.js';import*as P from './debtspage.js';import*as CEP from '../services/viacep.js';import*as CPF from '../services/apicpf.js';import{composeAddress,maskCep,onlyDigits,validCep}from '../domain/address.js';import{unwatch}from '../core/live.js';import{icon}from './icons.js';import{initials,when,filePicker,pager}from './kit.js';
import{dragPhotoPosition,normalizePhotoPosition,photoPositionStyles}from'../domain/photo-position.js';
let X;const h=(...a)=>X.h(...a),urls=[];let stopForm=()=>{};
const clean=()=>{stopForm();stopForm=()=>{};unwatch();urls.splice(0).forEach(u=>URL.revokeObjectURL(u));document.querySelectorAll('dialog.viewer').forEach(d=>d.close())};
const render=(...n)=>{clean();X.show(...n)};A.onLock(clean);
const url=(b,t)=>{const u=URL.createObjectURL(new Blob([b],{type:t}));urls.push(u);return u};
const kb=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const fmtDate=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');return m?`${m[3]}/${m[2]}/${m[1]}`:''};
const GENDER={M:'Masculino',F:'Feminino',I:'Outro'};
const top=(page,t,back,...a)=>h('header',{class:'top','data-page':page},
  h('div',{class:'head'},h('button',{type:'button',class:'iconbtn back','aria-label':'Voltar',onclick:back},icon('back',20)),h('h1',{},t)),
  a.length?h('div',{class:'actions'},...a):null);
const U={h:(...a)=>h(...a),render:(...a)=>render(...a),top:(...a)=>top(...a)};
export function clientsView(ctx,q){X=ctx;list(q)}
export const debtsPageView=ctx=>{X=ctx;P.page(U,{home:X.home,open:profile,reopen:()=>debtsPageView(X)})};
export const openProfile=(ctx,id)=>{X=ctx;profile(id)};
function list(q){return CL.clientList(U,{home:X.home,open:profile,newClient:()=>form(),bulk:()=>D.bulk(U,list)},typeof q==='string'?q:'')}
function form(c={}){
  let photo,photoPosition=normalizePhotoPosition(c.photoPosition),previewUrl=null,previewSeq=0,cropDrag=null,cropObserver=null;const err=h('p',{class:'error',role:'alert'}),fe={},fc={},prev=h('div',{class:'avatar avatar--lg photo-cropper',tabindex:'0',role:'group','aria-label':'Enquadramento da fotografia','aria-describedby':'photo-help'},icon('camera',26));
  let lookupTimer=0,lookupSeq=0,lookupController=null,noteTimer=0,cpfTimer=0,cpfSeq=0,cpfController=null;
  const note=h('p',{class:'field-note',role:'status','aria-live':'polite'});
  const setNote=(text,warn=false)=>{clearTimeout(noteTimer);note.textContent=text;note.classList.toggle('is-warn',!!warn);
    if(text&&!warn)noteTimer=setTimeout(()=>{if(note.isConnected)note.textContent=''},4000)};
  const docStatus=h('p',{class:'cpf-status',role:'status','aria-live':'polite'});
  const setDocStatus=(text,kind='')=>{docStatus.textContent=text;docStatus.className='cpf-status'+(kind?' is-'+kind:'')};
  const clearCpf=()=>{clearTimeout(cpfTimer);cpfSeq++;cpfController?.abort();cpfController=null;setDocStatus('')};
  const dispose=()=>{clearTimeout(lookupTimer);clearTimeout(noteTimer);lookupSeq++;lookupController?.abort();lookupController=null;clearCpf();cropObserver?.disconnect()};
  const fld=(id,label,type='text',ac,full=false,span2=false)=>{const e=h('small',{id:`${id}-error`,class:'error'}),input=h('input',{id,type,autocomplete:ac,value:c[id]||'','aria-describedby':`${id}-error`});fe[id]=e;fc[id]=input;return h('div',{class:'field'+(full?' field--full':'')+(span2?' field--span2':''),id:'f-'+id},h('label',{for:id},label),input,e)};
  const docField=fld('doc','CPF','text','off');
  docField.insertBefore(docStatus,docField.querySelector('small.error'));
  const genderField=h('div',{class:'field',id:'f-gender'},h('label',{for:'gender'},'Gênero'),
    h('select',{id:'gender'},
      h('option',{value:'',selected:!c.gender},'Não informar'),
      h('option',{value:'F',selected:c.gender==='F'},'Feminino'),
      h('option',{value:'M',selected:c.gender==='M'},'Masculino'),
      h('option',{value:'I',selected:c.gender==='I'},'Outro')));
  const applyPhotoPosition=()=>{const img=prev.querySelector('img');if(!img?.naturalWidth)return;const r=prev.getBoundingClientRect(),s=photoPositionStyles(photoPosition,{width:r.width,height:r.height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight});
    img.style.objectPosition=s.objectPosition;img.style.transform=s.transform;zoomRange.value=photoPosition.zoom;zoomOutput.textContent=`${Math.round(photoPosition.zoom*100)}%`};
  const zoomOutput=h('output',{class:'photo-zoom-value','aria-live':'polite'},`${Math.round(photoPosition.zoom*100)}%`);
  const zoomRange=h('input',{id:'photo-zoom',type:'range',min:1,max:3,step:.01,value:photoPosition.zoom,'aria-label':'Zoom da fotografia',oninput:e=>{photoPosition=normalizePhotoPosition({...photoPosition,zoom:e.target.value});applyPhotoPosition()}});
  const zoomControl=h('div',{class:'photo-zoom'},h('label',{for:'photo-zoom'},'Aproximar foto'),zoomRange,zoomOutput);
  if(typeof ResizeObserver==='function'){cropObserver=new ResizeObserver(applyPhotoPosition);cropObserver.observe(prev)}
  const paint=async()=>{const seq=++previewSeq;let u=null;
    if(photo?.file){u=URL.createObjectURL(photo.file);urls.push(u)}
    else if(!photo?.remove&&c.photoId){try{u=url(await S.blobBytes(c.photoId),c.photoType)}catch{return}}
    if(seq!==previewSeq||!prev.isConnected){if(u)URL.revokeObjectURL(u);return}
    if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=u;
    if(u){const img=h('img',{src:u,alt:'Fotografia do cliente',draggable:'false'});img.addEventListener('load',applyPhotoPosition,{once:true});prev.replaceChildren(img);applyPhotoPosition()}
    else prev.replaceChildren(icon('camera',26))};
  prev.addEventListener('pointerdown',e=>{const img=prev.querySelector('img');if(!img||!img.naturalWidth||(e.pointerType==='mouse'&&e.button!==0))return;
    cropDrag={id:e.pointerId,x:e.clientX,y:e.clientY,position:{...photoPosition}};prev.setPointerCapture?.(e.pointerId);e.preventDefault()});
  prev.addEventListener('pointermove',e=>{if(!cropDrag||e.pointerId!==cropDrag.id)return;const img=prev.querySelector('img'),r=prev.getBoundingClientRect();
    photoPosition=dragPhotoPosition(cropDrag.position,{dx:e.clientX-cropDrag.x,dy:e.clientY-cropDrag.y,width:r.width,height:r.height,naturalWidth:img?.naturalWidth,naturalHeight:img?.naturalHeight});applyPhotoPosition()});
  const stopCrop=e=>{if(cropDrag&&(!e||e.pointerId===cropDrag.id))cropDrag=null};
  prev.addEventListener('pointerup',stopCrop);prev.addEventListener('pointercancel',stopCrop);prev.addEventListener('lostpointercapture',stopCrop);
  prev.addEventListener('keydown',e=>{const step=e.shiftKey?10:2,delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
    if(e.key==='Home'){photoPosition=normalizePhotoPosition({x:50,y:50,zoom:1});zoomRange.value=1;zoomOutput.textContent='100%';applyPhotoPosition();e.preventDefault();return}
    if(!delta[e.key])return;const img=prev.querySelector('img'),r=prev.getBoundingClientRect();photoPosition=dragPhotoPosition(photoPosition,{dx:delta[e.key][0],dy:delta[e.key][1],width:r.width,height:r.height,naturalWidth:img?.naturalWidth,naturalHeight:img?.naturalHeight});applyPhotoPosition();e.preventDefault()});
  const removeClient=async()=>{if(!c.id)return;err.textContent='';try{const cnt=await S.counts(c.id);if(!confirm(`Excluir ${c.name}?\n\nTambém serão removidos ${cnt.docs} documento(s), ${cnt.debts} dívida(s), ${cnt.installments} parcelamento(s) e todo o histórico deste cliente. Parcelamentos com parcelas baixadas impedem a exclusão para preservar o histórico financeiro. Não é possível desfazer.`))return;await S.deleteClient(c.id);list()}catch(x){err.textContent=x.message}};
  const btn=h('button',{class:'primary',type:'submit'},c.id?'Salvar alterações':'Cadastrar cliente');
  const f=h('form',{class:'card',novalidate:true,onsubmit:async e=>{e.preventDefault();err.textContent='';Object.values(fe).forEach(x=>x.textContent='');Object.values(fc).forEach(x=>x.removeAttribute('aria-invalid'));btn.disabled=true;
    const g=k=>f.elements[k].value.trim(),t=g('type'),a=composeAddress({street:g('street'),number:g('number'),complement:g('complement'),district:g('district'),city:g('city'),state:g('state')});
    try{profile(await S.saveClient({type:t,name:g('name'),doc:g('doc'),birth:t==='PF'?g('birth'):'',gender:t==='PF'?g('gender'):'',rg:t==='PF'?g('rg'):'',phone:g('phone'),mobile:g('mobile'),email:g('email'),cep:g('cep'),state:g('state'),street:g('street'),number:g('number'),complement:g('complement'),district:g('district'),city:g('city'),address:a},c.id?c:null,{...photo,position:photoPosition}))}
    catch(x){for(const[k,m]of Object.entries(x.errs||{}))if(fe[k]){fe[k].textContent=m;fc[k].setAttribute('aria-invalid','true')}err.textContent=x.message}finally{btn.disabled=false}}},
    h('h2',{},'Dados do cliente'),
    h('section',{class:'form-section','aria-labelledby':'personal-title'},
      h('div',{class:'form-section-head'},h('span',{class:'form-section-icon','aria-hidden':'true'},icon('user',18)),h('h3',{id:'personal-title'},'Dados pessoais')),
      h('div',{class:'form-grid'},
        h('div',{class:'field field--full'},
          h('label',{for:'photo'},'Fotografia'),
          h('div',{class:'media-field'},prev,
          h('div',{class:'media-body'},filePicker(h,h('input',{id:'photo',type:'file',accept:'image/*',onchange:e=>{if(e.target.files[0]){photo={file:e.target.files[0]};photoPosition=normalizePhotoPosition({x:50,y:50,zoom:1});applyPhotoPosition();paint()}}}),'Escolher foto'),zoomControl),
            h('p',{class:'photo-help','id':'photo-help'},'Arraste para ajustar o enquadramento; se faltar margem, o zoom aumenta automaticamente. No teclado, use as setas; Shift move mais e Home centraliza.'),
            h('div',{class:'actions'},h('button',{type:'button',class:'ghost',onclick:()=>{photo={remove:true};photoPosition=normalizePhotoPosition({x:50,y:50,zoom:1});zoomRange.value=1;zoomOutput.textContent='100%';f.elements.photo.value='';f.elements.photo.dispatchEvent(new Event('change'));paint()}},'Remover fotografia')))),
        h('div',{class:'field'},h('label',{for:'type'},'Tipo de cliente'),h('select',{id:'type'},h('option',{value:'PF',selected:c.type!=='PJ'},'Pessoa Física'),h('option',{value:'PJ',selected:c.type==='PJ'},'Pessoa Jurídica'))),
        docField,
        fld('name','Nome completo','text','name',true),
        fld('birth','Data de nascimento','date','bday'),genderField,
        fld('rg','RG'),fld('phone','Telefone','tel','tel'),fld('mobile','Celular','tel','tel'),fld('email','Responsável','text','off'))),
    h('section',{class:'form-section form-section--address','aria-labelledby':'address-title'},
      h('div',{class:'form-section-head'},h('span',{class:'form-section-icon','aria-hidden':'true'},icon('pin',18)),h('h3',{id:'address-title'},'Endereço')),
      h('div',{class:'address-grid'},
        fld('cep','CEP','text','postal-code'),fld('street','Rua','text','address-line1',false,true),
        fld('number','Número','text','address-line2'),fld('complement','Complemento','text','address-line3'),
        fld('district','Bairro','text','address-level3'),fld('city','Cidade','text','address-level2',false,true),
        fld('state','Estado (UF)','text','address-level1'),note)),
    err,
    h('div',{class:'form-actions'},btn,h('button',{type:'button',onclick:()=>c.id?profile(c.id):list()},'Cancelar'),c.id&&h('button',{type:'button',class:'danger form-delete',onclick:removeClient},'Excluir cliente')));
  const kind=()=>f.elements.type.value==='PJ'?'cnpj':'cpf',sync=()=>{const pj=kind()==='cnpj';f.querySelector('label[for=doc]').textContent=pj?'CNPJ':'CPF';f.querySelector('label[for=name]').textContent=pj?'Razão social':'Nome completo';f.querySelector('#f-rg').hidden=pj;f.querySelector('#f-birth').hidden=pj;f.querySelector('#f-gender').hidden=pj;f.elements.doc.value=V.mask[kind()](f.elements.doc.value);if(pj)clearCpf()};
  const scheduleCpf=()=>{
    clearTimeout(cpfTimer);cpfSeq++;cpfController?.abort();cpfController=null;
    if(f.elements.type.value==='PJ'){setDocStatus('');return}
    const d=onlyDigits(f.elements.doc.value);
    if(d.length<11){setDocStatus('');return}
    if(!V.validCPF(d)){setDocStatus('Inválido','invalid');return}
    if(!navigator.onLine){setDocStatus('');return}
    setDocStatus('Validando...','pending');const seq=cpfSeq;
    cpfTimer=setTimeout(()=>runCpf(d,seq),700);
  };
  const runCpf=async(d,seq)=>{
    const ctrl=new AbortController();cpfController=ctrl;
    try{
      const r=await CPF.lookupCpf(d,{signal:ctrl.signal});
      if(seq!==cpfSeq||!f.isConnected||f.elements.type.value!=='PF'||onlyDigits(f.elements.doc.value)!==d)return;
      const put=(k,v)=>{if(v&&!f.elements[k].value.trim())f.elements[k].value=v};
      put('name',r.name);put('birth',r.birth);put('gender',r.gender);
      setDocStatus('Validado','valid');
    }catch(x){
      if(x?.name==='AbortError'||seq!==cpfSeq||!f.isConnected)return;
      if(x?.code==='INVALID')setDocStatus('Inválido','invalid');
      else setDocStatus('');
    }finally{if(cpfController===ctrl)cpfController=null}
  };
  f.elements.type.onchange=()=>{sync();scheduleCpf()};
  f.elements.doc.addEventListener('input',e=>{e.target.value=V.mask[kind()](e.target.value);scheduleCpf()});
  ['phone','mobile'].forEach(k=>f.elements[k].addEventListener('input',e=>e.target.value=V.mask.phone(e.target.value)));
  f.elements.state.maxLength=2;f.elements.state.autocapitalize='characters';
  f.elements.state.addEventListener('input',()=>{f.elements.state.value=f.elements.state.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,2)});
  const runLookup=async(d,seq)=>{
    const ctrl=new AbortController();lookupController=ctrl;
    try{
      const r=await CEP.lookupCep(d,{signal:ctrl.signal});
      if(seq!==lookupSeq||!f.isConnected||onlyDigits(f.elements.cep.value)!==d)return;
      f.elements.street.value=r.street;f.elements.district.value=r.district;f.elements.city.value=r.city;f.elements.state.value=r.state;
      setNote('Rua, bairro, cidade e UF preenchidos pelo ViaCEP.');
    }catch(x){
      if(x?.name==='AbortError'||seq!==lookupSeq||!f.isConnected)return;
      setNote(x?.code==='NOT_FOUND'?'CEP não encontrado. Preencha manualmente.':x?.code==='OFFLINE'?'Sem conexão. Preencha o endereço manualmente.':'Não foi possível consultar o CEP agora. Preencha manualmente.',true);
    }finally{if(lookupController===ctrl)lookupController=null}
  };
  const schedule=()=>{
    clearTimeout(lookupTimer);lookupSeq++;lookupController?.abort();lookupController=null;
    const d=onlyDigits(f.elements.cep.value);
    if(d.length<8){setNote('');return}
    if(!validCep(d)){setNote('CEP inválido. Informe os 8 dígitos ou preencha manualmente.',true);return}
    if(!navigator.onLine){setNote('Sem conexão. Preencha o endereço manualmente.',true);return}
    setNote('Consultando CEP...');const seq=lookupSeq;
    lookupTimer=setTimeout(()=>runLookup(d,seq),650);
  };
  f.elements.cep.addEventListener('input',e=>{const v=maskCep(e.target.value);if(e.target.value!==v)e.target.value=v;schedule()});
  f.elements.cep.addEventListener('blur',()=>{const d=onlyDigits(f.elements.cep.value);if(d.length>0&&d.length<8)setNote('CEP incompleto. Informe os 8 dígitos ou preencha manualmente.',true)});
  render(top(c.id?'edit-client':'new-client',c.id?'Editar cliente':'Novo cliente',()=>c.id?profile(c.id):list()),f);stopForm=dispose;sync();paint();
}
const EXT={'image/webp':'.webp','image/jpeg':'.jpg','image/png':'.png','application/pdf':'.pdf'};
const fname=d=>EXT[d.type]?d.name.replace(/\.[a-z0-9]{2,5}$/i,'')+EXT[d.type]:d.orig;
function viewImg(u,name){const d=h('dialog',{class:'viewer','aria-label':'Visualizar '+name},h('img',{src:u,alt:name}),h('button',{class:'ghost',onclick:()=>d.close()},icon('close',18),'Fechar'));d.addEventListener('close',()=>{URL.revokeObjectURL(u);d.remove()});document.body.append(d);d.showModal()}
async function profile(id){
  if(!A.isUnlocked())return;
  const c=await S.getClient(id);if(!c)return list();
  if(!A.isUnlocked())return;
  const[docs,hist]=await Promise.all([S.listDocs(id),S.listHistory(id)]);
  if(!A.isUnlocked())return;
  const dsec=await D.section(U,c,()=>profile(id));
  if(!A.isUnlocked())return;
  const err=h('p',{class:'error',role:'alert'}),run=fn=>async(...a)=>{err.textContent='';try{await fn(...a);profile(id)}catch(x){err.textContent=x.message}};
  const av=h('div',{class:'avatar avatar--lg'},h('span',{class:'muted'},initials(c.name)));
  if(c.photoId)S.blobBytes(c.photoId).then(b=>{if(!av.isConnected)return;const p=normalizePhotoPosition(c.photoPosition),img=h('img',{src:url(b,c.photoType),alt:'Fotografia de '+c.name}),apply=()=>{const r=av.getBoundingClientRect(),s=photoPositionStyles(p,{width:r.width,height:r.height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight});img.style.objectPosition=s.objectPosition;img.style.transform=s.transform};img.addEventListener('load',apply,{once:true});av.replaceChildren(img);apply()}).catch(()=>{});
  const rep=h('input',{type:'file',accept:'image/*',hidden:true,onchange:run(e=>e.target.files[0]&&S.changePhoto(c,{file:e.target.files[0]}))});
  const row=(k,v,wide)=>h('div',{class:wide?'wide':''},h('dt',{},k),h('dd',{},v||'—')),pj=c.type==='PJ';
  const cat=h('select',{id:'cat'},S.CATS.map(x=>h('option',{value:x},x))),nm=h('input',{id:'dn'}),fl=h('input',{id:'df',type:'file',accept:'image/*,application/pdf,.doc,.docx'});
  const open=async d=>{err.textContent='';const pdf=d.type==='application/pdf',w=pdf?window.open('about:blank','_blank'):null;
    try{const b=await S.docBytes(d);if(pdf){if(!w)throw new Error('Permita pop-ups para abrir o PDF ou use Baixar.');const u=URL.createObjectURL(new Blob([b],{type:d.type}));w.location.href=u;setTimeout(()=>URL.revokeObjectURL(u),12e4)}else viewImg(url(b,d.type),d.name)}catch(x){w?.close();err.textContent=x.message}};
  const dl=async d=>{try{const u=URL.createObjectURL(new Blob([await S.docBytes(d)],{type:d.type})),a=h('a',{href:u,download:fname(d)});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4)}catch(x){err.textContent=x.message}};
  const histPage={page:1},histOut=h('div'),PER=5;
  const paintHistory=()=>{
    const pages=Math.max(1,Math.ceil(hist.length/PER));histPage.page=Math.min(Math.max(1,histPage.page),pages);
    const start=(histPage.page-1)*PER,visible=hist.slice(start,start+PER);
    if(hist.length){
      const listEl=h('ul',{class:'events'},visible.map(e=>h('li',{class:'event'},h('span',{class:'ev-ico'},icon('clock',16)),
        h('div',{class:'ev-body'},h('strong',{},e.type),e.detail&&h('p',{},e.detail),h('time',{},when(e.createdAt))))));
      const pgEl=pager(h,{page:histPage.page,pages,total:hist.length,from:start+1,to:start+visible.length,singular:'atividade',plural:'atividades',label:'Paginação do histórico',onPage:n=>{histPage.page=n;paintHistory()}});
      histOut.replaceChildren(listEl,pgEl);
    }
    else histOut.replaceChildren(h('p',{class:'empty'},icon('clock',26),'Nenhuma atividade registrada.'));
  };
  paintHistory();
  render(top('client',c.name,list),
    err,
    h('section',{class:'card profile-card'},
      rep,
      h('button',{class:'profile-edit-action',type:'button','aria-label':'Editar perfil',onclick:()=>form(c)},icon('edit',24)),
      h('div',{class:'profile-head'},
        h('div',{class:'profile-photo'},av,
          h('button',{class:'profile-photo-action',type:'button','aria-label':c.photoId?'Substituir fotografia':'Adicionar fotografia',onclick:()=>rep.click()},icon(c.photoId?'refresh':'camera',18))),
        h('div',{class:'who'},
          h('span',{class:'badge badge--type'},pj?'Pessoa jurídica':'Pessoa física'),
          h('p',{},`${pj?'CNPJ':'CPF'} ${c.doc}`))),
      h('dl',{class:'meta'},row('Telefone',c.phone),row('Celular',c.mobile),row('Responsável',c.email),...(pj?[]:[row('RG',c.rg),...(c.birth?[row('Data de nascimento',fmtDate(c.birth))]:[]),...(c.gender?[row('Gênero',GENDER[c.gender])]:[])]),row('Endereço',c.address,true))),
    dsec,
    h('section',{class:'card'},h('h2',{},'Documentos'),
      h('div',{class:'form-grid'},
        h('div',{class:'field'},h('label',{for:'cat'},'Categoria'),cat),
        h('div',{class:'field'},h('label',{for:'dn'},'Nome do documento (opcional)'),nm),
        h('div',{class:'field field--full'},h('label',{for:'df'},'Arquivo'),filePicker(h,fl,'Escolher arquivo'))),
      h('div',{class:'actions'},h('button',{class:'primary',onclick:run(()=>{if(!fl.files[0])throw new Error('Selecione um arquivo.');return S.addDoc(id,fl.files[0],cat.value,nm.value.trim())})},'Adicionar documento')),
      docs.length?h('ul',{class:'list'},docs.map(d=>h('li',{class:'doc'},
        h('span',{class:'doc-ico'},icon(d.type==='application/pdf'?'file':d.type.startsWith('image/')?'image':'file',18)),
        h('div',{class:'doc-main'},h('div',{class:'doc-title'},d.name),
          h('div',{class:'doc-meta'},`${d.category} · ${d.type==='application/pdf'?'PDF':d.type.startsWith('image/')?d.type.slice(6).toUpperCase():'Arquivo'} · ${kb(d.size)}${d.converted?` (original ${kb(d.originalSize)})`:''} · ${when(d.createdAt)}`)),
        h('div',{class:'actions'},(d.type==='application/pdf'||d.type.startsWith('image/'))&&h('button',{class:'ghost',onclick:()=>open(d)},'Abrir'),
          h('button',{class:'ghost',onclick:()=>dl(d)},'Baixar'),
          h('button',{class:'ghost',onclick:run(()=>confirm(`Remover “${d.name}”?`)&&S.removeDoc(d))},'Remover'))))):h('p',{class:'empty'},icon('file',26),'Nenhum documento anexado.')),
    h('section',{class:'card'},h('h2',{},'Histórico'),histOut));
}

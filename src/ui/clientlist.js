import*as S from '../services/clients.js';import*as DS from '../services/debts.js';import*as IS from '../services/installments.js';import*as M from '../domain/money.js';import{startsWithLetter,debtsAtRate,sumDebtPrincipal,matchesDebtDue,dueDayEntries,sumDueDayEntries}from'../domain/client-filters.js';import{match}from'../services/search.js';import{watch}from'../core/live.js';import{icon}from'./icons.js';import{pager}from'./kit.js';import{clientAvatar}from'./avatar.js';
import{isUnlocked}from'../security/auth.js';
const PER=20;
export async function clientList(U,{home,open,newClient,bulk},q0=''){
  const{h}=U,st={q:q0,sort:'az',rate:'',letter:'',kind:'all',due:'',dueDate:'',page:1};let cs=[],ds=[],plans=[];const out=h('div'),pg=h('div'),cnt=h('p',{class:'count',role:'alert',hidden:true}),rateTotal=h('p',{class:'rate-total',role:'status','aria-live':'polite',hidden:true});
  const paint=()=>{
    const r=M.parseRate(st.rate),use=st.rate.trim()!=='',byC=new Map();
    for(const d of ds){if(!byC.has(d.clientId))byC.set(d.clientId,[]);byC.get(d.clientId).push(d)}
    const cmp={az:(a,b)=>a.name.localeCompare(b.name,'pt-BR'),za:(a,b)=>b.name.localeCompare(a.name,'pt-BR'),old:(a,b)=>a.createdAt-b.createdAt,new:(a,b)=>b.createdAt-a.createdAt}[st.sort];
    const byDay=new Map();if(st.due)for(const c of cs)byDay.set(c.id,dueDayEntries(c.id,{debts:ds,plans},st.due,st.kind,st.dueDate));
    const rows=cs.filter(c=>match(c,st.q)&&startsWithLetter(c.name,st.letter)&&(!use||(r!==null&&r<=M.MAXR&&(byC.get(c.id)||[]).some(d=>d.rate===r)))&&(st.due?(byDay.get(c.id)||[]).length>0:matchesDebtDue(c.id,{debts:ds,plans},st.kind,st.dueDate))&&(!st.due||!st.dueDate||matchesDebtDue(c.id,{debts:ds,plans},st.kind,st.dueDate))).sort(st.letter?((a,b)=>a.name.localeCompare(b.name,'pt-BR')):cmp);
    const pages=Math.max(1,Math.ceil(rows.length/PER));st.page=Math.min(Math.max(1,st.page),pages);
    const start=(st.page-1)*PER,visible=rows.slice(start,start+PER);
    const matchedDebts=use&&r!==null&&r<=M.MAXR?rows.flatMap(c=>debtsAtRate(byC.get(c.id)||[],r)):[];
    rateTotal.hidden=!(st.due||(use&&r!==null&&r<=M.MAXR));
    if(st.due)rateTotal.replaceChildren(h('span',{},`Total em aberto para o dia ${String(st.due).padStart(2,'0')}${st.dueDate?` em ${st.dueDate.split('-').reverse().join('/')}`:''}:`),h('strong',{},M.brl(rows.reduce((n,c)=>n+sumDueDayEntries(byDay.get(c.id)||[]),0))));
    else if(!rateTotal.hidden)rateTotal.replaceChildren(h('span',{},`Soma do principal das dívidas filtradas por ${M.rate(r)}:`),h('strong',{},M.brl(sumDebtPrincipal(matchedDebts))));
    cnt.textContent=use&&!(r!==null&&r<=M.MAXR)?'Taxa inválida. Informe, por exemplo, 20 ou 12,5%.':'';
    cnt.hidden=!cnt.textContent;
    out.replaceChildren(rows.length?h('ul',{class:'list list--grid'},visible.map(c=>h('li',{},
      h('button',{class:'row',onclick:()=>open(c.id)},clientAvatar(h,c),
        h('span',{class:'row-body'},h('span',{class:'row-title'},c.name),h('span',{class:'row-sub'},c.doc),st.due&&(byDay.get(c.id)||[]).map(x=>h('span',{class:'row-sub'},`${x.description} · ${M.brl(x.amountCents)}`))),icon('chevron',18)),
      use&&r!==null&&r<=M.MAXR?h('ul',{class:'sub'},debtsAtRate(byC.get(c.id)||[],r).map(d=>h('li',{},`${d.description}: ${M.brl(d.principal)} a ${M.rate(d.rate)}`))):null))):
      h('p',{class:'empty'},icon('users',26),cs.length?'Nenhum cliente encontrado com esses filtros.':'Nenhum cliente ainda. Cadastre o primeiro em “Novo cliente”.'));
    pg.replaceChildren(use&&!(r!==null&&r<=M.MAXR)?'':pager(h,{page:st.page,pages,total:rows.length,from:rows.length?start+1:0,to:start+visible.length,singular:'cliente',plural:'clientes',label:'Paginação de clientes',onPage:n=>{st.page=n;paint()}}));
  };
  const fld=(id,l,el)=>h('div',{class:'field'},h('label',{for:id},l),el);
  const q=h('input',{id:'cq',type:'search',value:st.q,'aria-label':'Buscar clientes',placeholder:'Buscar clientes',oninput:e=>{st.q=e.target.value;st.page=1;paint()}}),
    rt=h('input',{id:'cr',inputmode:'decimal',placeholder:'Ex.: 20 ou 12,5%',oninput:e=>{st.rate=e.target.value;st.page=1;paint()}}),
    due=h('input',{id:'cdue',type:'number',min:'1',max:'31',step:'1',inputmode:'numeric',placeholder:'Ex.: 6',oninput:e=>{const v=e.target.value;st.due=v===''?'':String(Math.min(31,Math.max(1,Number(v))));if(st.due!==v&&st.due)e.target.value=st.due;st.page=1;paint()}}),
    dueDate=h('input',{id:'cdue-date',type:'date',onchange:e=>{st.dueDate=e.target.value;st.page=1;paint()}});
  const so=h('select',{id:'cs',onchange:e=>{st.sort=e.target.value;st.page=1;paint()}},[['az','Ordem A–Z'],['za','Ordem Z–A'],['old','Mais antigos'],['new','Mais recentes']].map(([v,t])=>h('option',{value:v},t))),
    letter=h('select',{id:'cl',onchange:e=>{st.letter=e.target.value;st.page=1;if(st.letter){st.sort='az';so.value='az';so.disabled=true}else so.disabled=false;paint()}},h('option',{value:''},'Todas as letras'),...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',v=>h('option',{value:v},v))),
    kind=h('select',{id:'ckind',onchange:e=>{st.kind=e.target.value;st.page=1;paint()}},h('option',{value:'all'},'Todas as dívidas'),h('option',{value:'normal'},'Dívidas normais'),h('option',{value:'installments'},'Dívidas parceladas'));
  U.render(U.top('clients','Clientes',home),
    h('section',{class:'card'},
      h('div',{class:'search'},h('label',{class:'sr',for:'cq'},'Pesquisar por nome, CPF, CNPJ, RG, telefone ou e-mail'),icon('search',18),q),
      h('div',{class:'form-grid filters'},fld('cs','Ordenar',so),fld('cl','Filtrar por inicial do nome',letter),fld('cr','Filtrar por taxa de juros (%)',rt),fld('ckind','Tipo de dívida',kind),fld('cdue','Dia de vencimento (qualquer mês)',due),fld('cdue-date','Data específica de vencimento',dueDate)),
      h('div',{class:'actions'},h('button',{class:'primary',onclick:newClient},'Novo cliente'),h('button',{onclick:bulk},'Juros em lote'))),
    cnt,out,rateTotal,pg);
  const load=async()=>{if(!isUnlocked())return;[cs,ds,plans]=await Promise.all([S.listClients(),DS.listDebts(),IS.listPlans()]);if(!isUnlocked())return;paint()};
  watch(load);await load();
}

import{listDebts}from'../services/debts.js';
import{listClients}from'../services/clients.js';
import{list}from'../services/records.js';
import{listPlans}from'../services/installments.js';
import{fflate}from'./lib.js';
import{buildXlsx}from'./xlsx.js';
import*as M from'../domain/money.js';

const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const dBR=s=>s?s.split('-').reverse().join('/'):'—';
export const inPeriod=(iso,p)=>p.mode==='day'?iso===p.value:iso.slice(0,7)===p.value;
export const isoOf=ts=>new Date(ts-new Date(ts).getTimezoneOffset()*6e4).toISOString().slice(0,10);
export const label=p=>p.mode==='day'?'Dia '+dBR(p.value):`${MESES[+p.value.slice(5,7)-1]}/${p.value.slice(0,4)}`;
export const excludeInstallmentClients=(records,plans)=>{const ids=new Set(plans.map(plan=>plan.clientId));return records.filter(record=>!ids.has(record.clientId))};

// Dívidas registradas no período (data do registro) + movimentações do histórico ocorridas no período.
export async function load(p){
  const[clients,allDebts,history,plans]=await Promise.all([listClients(),listDebts(),list('history'),listPlans()]);
  const cs=new Map(clients.map(c=>[c.id,c.name])),nm=id=>cs.get(id)||'—';
  const debts=excludeInstallmentClients(allDebts,plans).filter(d=>inPeriod(d.date,p)).map(d=>({...d,client:nm(d.clientId)})).sort((a,b)=>a.date.localeCompare(b.date)||a.client.localeCompare(b.client,'pt-BR'));
  const moves=excludeInstallmentClients(history,plans).filter(e=>inPeriod(isoOf(e.createdAt),p)).sort((a,b)=>a.createdAt-b.createdAt).map(e=>({...e,client:nm(e.clientId)}));
  const sum=k=>debts.reduce((t,d)=>t+d[k],0);return{debts,moves,principal:sum('principal'),interest:sum('interest')};
}

export const planIsFullyPaid=plan=>Array.isArray(plan?.items)&&plan.items.length>0&&plan.items.every(item=>!!item?.paidAt);
export const installmentsInPeriod=(plans,p)=>plans.filter(plan=>!planIsFullyPaid(plan)&&inPeriod(plan.startDate,p));
export const installmentReportCounts=plans=>({
  plans:plans.length,
  items:plans.reduce((n,plan)=>n+(plan.items||[]).length,0),
  outstandingCents:plans.reduce((total,plan)=>total+(plan.items||[]).reduce((sum,item)=>sum+(item.paidAt?0:item.amountCents),0),0)
});
export const dueDayTotalCents=entries=>entries.reduce((total,entry)=>total+entry.cents,0);
export async function loadInstallments(p){
  return{plans:installmentsInPeriod(await listPlans(),p)};
}

// Consolidates ordinary debt maturities and individual instalments for a calendar day.
export function dueDayEntries(day,{debts=[],plans=[],clients=[]}={}){
  day=Number(day);
  if(!Number.isInteger(day)||day<1||day>31)throw new Error('Selecione um dia válido entre 1 e 31.');
  const clientById=new Map(clients.map(c=>[c.id,c.name])),linked=new Set(plans.map(p=>p.debtId)),seen=new Set(),entries=[],installmentsByClient=new Map();
  for(const d of debts){
    if(linked.has(d.id)||Number(String(d.due||'').slice(8,10))!==day)continue;
    const key=`debt:${d.id}`;if(seen.has(key))continue;seen.add(key);
    entries.push({client:clientById.get(d.clientId)||'—',dueDate:d.due,cents:d.interest,isInstallment:false,key});
  }
  for(const p of plans)for(const item of p.items||[]){
    if(item.paidAt||Number(String(item.dueDate||'').slice(8,10))!==day)continue;
    const key=`installment:${p.debtId||p.id}:${item.number}`;if(seen.has(key))continue;seen.add(key);
    const client=clientById.get(p.clientId)||p.clientName||'—',clientKey=p.clientId||`name:${client}`;
    const candidate={client,dueDate:item.dueDate,cents:item.amountCents,isInstallment:true,key},current=installmentsByClient.get(clientKey);
    if(!current||candidate.dueDate<current.dueDate||(candidate.dueDate===current.dueDate&&candidate.key<current.key))installmentsByClient.set(clientKey,candidate);
  }
  entries.push(...installmentsByClient.values());
  return entries.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.client.localeCompare(b.client,'pt-BR')||a.key.localeCompare(b.key));
}
export async function loadDueDay(day){
  const[debts,plans,clients]=await Promise.all([listDebts(),listPlans(),listClients()]);
  return{day:Number(day),entries:dueDayEntries(day,{debts,plans,clients})};
}
export function dueDayText({day,entries}){
  const lines=[`              LISTA DIA ${String(day).padStart(2,'0')}`,''];
  entries.forEach((e,i)=>lines.push(`${i+1}º ${e.client} - dia ${Number(e.dueDate.slice(8,10))}   |   R$${M.num(e.cents)}${e.isInstallment?' (Parcela)':''}`));
  return lines.join('\n');
}
export async function dueDayXlsx(d){
  const H=t=>({v:t,s:1});
  const rows=[['Nº','Nome do cliente','Vencimento','Valor','Tipo'].map(H),...d.entries.map((e,i)=>[i+1,e.client,dBR(e.dueDate),{v:e.cents/100,s:2},e.isInstallment?'Parcela':'Dívida normal'])];
  return buildXlsx(await fflate(),[{name:`Dia ${String(d.day).padStart(2,'0')}`,rows,widths:[8,34,16,18,20]}]);
}

export async function xlsxBytes(d){
  const H=t=>({v:t,s:1});
  const debts=[['Nome do cliente','Juros valor no mês','Valor emprestado','%','Data','Observações'].map(H),
    ...d.debts.map(x=>[x.client,{v:x.interest/100,s:2},{v:x.principal/100,s:2},{v:x.rate/10000,s:3},dBR(x.due),x.notes||x.description]),
    [{v:'TOTAL',s:4},{v:d.interest/100,s:5},{v:d.principal/100,s:5},'','','']];
  const moves=[['Data e hora','Cliente','Operação','Detalhe'].map(H),...d.moves.map(e=>[new Date(e.createdAt).toLocaleString('pt-BR'),e.client,e.type,e.detail||''])];
  return buildXlsx(await fflate(),[{name:'Dívidas',rows:debts,widths:[30,20,20,10,12,40]},{name:'Movimentações',rows:moves,widths:[20,30,28,50]}]);
}

export async function installmentsXlsxBytes(d){
  const H=t=>({v:t,s:1}),debtName=p=>p.debt?.description||'—';
  const plans=[['Nome do cliente','Dívida','Quantidade de parcelas','Total','Início','Vencimento da 1ª parcela'].map(H),
    ...d.plans.map(p=>[p.clientName,debtName(p),p.count,{v:p.totalCents/100,s:2},dBR(p.startDate),dBR(p.firstDueDate)])];
  const items=[['Nome do cliente','Dívida','Parcela','Valor','Vencimento','Situação'].map(H),
    ...d.plans.flatMap(p=>(p.items||[]).map(item=>[p.clientName,debtName(p),item.number,{v:item.amountCents/100,s:2},dBR(item.dueDate),item.paidAt?'Paga':'Em aberto']))];
  return buildXlsx(await fflate(),[
    {name:'Parcelamentos',rows:plans,widths:[30,32,22,18,16,24]},
    {name:'Parcelas',rows:items,widths:[30,32,12,18,16,16]}
  ]);
}

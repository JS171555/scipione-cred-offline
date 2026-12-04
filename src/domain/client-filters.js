const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const startsWithLetter=(name,letter)=>!letter||norm(name).startsWith(norm(letter));
export const debtsAtRate=(debts,rate)=>debts.filter(d=>d.rate===rate);
export const sumDebtPrincipal=debts=>debts.reduce((total,d)=>total+d.principal,0);

// Retorna valores vencendo no dia do mês escolhido. Parcelas baixadas e saldos zerados
// não representam valores em aberto e, portanto, nunca entram no filtro.
export function dueDayEntries(clientId,{debts=[],plans=[]},day,kind='all',exactDate=''){
  const selected=Number(day);
  if(!Number.isInteger(selected)||selected<1||selected>31)return[];
  const linked=new Set(plans.map(p=>p.debtId));
  const normal=kind==='installments'?[]:debts.filter(d=>d.clientId===clientId&&!linked.has(d.id)&&d.principal>0&&Number(d.due?.slice(8,10))===selected&&(!exactDate||d.due===exactDate))
    .map(d=>({type:'normal',description:d.description||'Dívida',dueDate:d.due,amountCents:d.principal}));
  const installments=kind==='normal'?[]:plans.filter(p=>p.clientId===clientId).flatMap(p=>(p.items||[])
    .filter(item=>!item.paidAt&&item.amountCents>0&&Number(item.dueDate?.slice(8,10))===selected&&(!exactDate||item.dueDate===exactDate))
    .map(item=>({type:'installment',description:`Parcela ${item.number}`,dueDate:item.dueDate,amountCents:item.amountCents})))
    .sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  return [...normal,...installments.slice(0,1)];
}
export const sumDueDayEntries=entries=>entries.reduce((total,e)=>total+e.amountCents,0);

// A client matches when at least one debt/instalment of the selected kind is due on the date.
export function matchesDebtDue(clientId,{debts=[],plans=[]},kind='all',date=''){
  const linked=new Set(plans.map(p=>p.debtId));
  const normal=debts.filter(d=>d.clientId===clientId&&!linked.has(d.id));
  const parcelPlans=plans.filter(p=>p.clientId===clientId);
  const normalMatches=normal.some(d=>!date||d.due===date);
  const parcelMatches=parcelPlans.some(p=>(p.items||[]).some(item=>!date||item.dueDate===date));
  if(kind==='normal')return normalMatches;
  if(kind==='installments')return parcelMatches;
  return date?normalMatches||parcelMatches:true;
}

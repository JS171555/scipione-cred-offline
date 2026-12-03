import assert from'node:assert/strict';
import{test}from'node:test';
import{debtsAtRate,startsWithLetter,sumDebtPrincipal,matchesDebtDue}from'../src/domain/client-filters.js';
import{match}from'../src/services/search.js';

test('filtra pela inicial sem diferenciar maiúsculas ou acentos e combina com a busca',()=>{
  const clients=[{id:'a',name:'Álvaro Lima'},{id:'b',name:'Ana Souza'},{id:'c',name:'Bruna Alves'}];
  assert.deepEqual(clients.filter(c=>startsWithLetter(c.name,'a')).map(c=>c.id),['a','b']);
  assert.deepEqual(clients.filter(c=>match(c,'alv')&&startsWithLetter(c.name,'A')).map(c=>c.id),['a']);
  assert.deepEqual(clients.filter(c=>startsWithLetter(c.name,'')).map(c=>c.id),['a','b','c']);
});

test('seleciona somente a taxa exata e soma o principal das dívidas encontradas',()=>{
  const debts=[
    {id:'a',rate:2000,principal:125000},
    {id:'b',rate:2000,principal:50000},
    {id:'c',rate:1500,principal:90000}
  ];
  const original=structuredClone(debts),found=debtsAtRate(debts,2000);
  assert.deepEqual(found.map(d=>d.id),['a','b']);
  assert.equal(sumDebtPrincipal(found),175000);
  assert.deepEqual(debts,original);
});

test('filtra por dívida normal, parcelada e data de vencimento sem duplicar a dívida vinculada',()=>{
  const data={debts:[
    {id:'normal',clientId:'a',due:'2026-12-06'},
    {id:'linked',clientId:'a',due:'2026-12-06'},
    {id:'other',clientId:'b',due:'2026-12-07'}
  ],plans:[{id:'p',debtId:'linked',clientId:'a',items:[{number:1,dueDate:'2026-12-06'},{number:2,dueDate:'2027-01-06'}]}]};
  assert.equal(matchesDebtDue('a',data,'normal','2026-12-06'),true);
  assert.equal(matchesDebtDue('a',data,'installments','2026-12-06'),true);
  assert.equal(matchesDebtDue('a',data,'normal','2027-01-06'),false);
  assert.equal(matchesDebtDue('b',data,'installments',''),false);
  assert.equal(matchesDebtDue('b',data,'all','2026-12-06'),false);
});

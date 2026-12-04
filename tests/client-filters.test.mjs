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

import{dueDayEntries,sumDueDayEntries}from'../src/domain/client-filters.js';
test('filtra o dia do mês em qualquer período e soma somente valores ainda em aberto',()=>{
  const data={debts:[
    {id:'normal6',clientId:'a',description:'Conta',due:'2026-12-06',principal:3500},
    {id:'zero6',clientId:'a',description:'Quitada',due:'2027-01-06',principal:0},
    {id:'normal7',clientId:'a',due:'2026-12-07',principal:5000},
    {id:'linked',clientId:'a',due:'2026-12-06',principal:9000}
  ],plans:[{id:'p',debtId:'linked',clientId:'a',items:[
    {number:1,amountCents:1200,dueDate:'2026-12-06',paidAt:null},
    {number:2,amountCents:2300,dueDate:'2027-01-06',paidAt:123},
    {number:3,amountCents:1800,dueDate:'2027-02-06',paidAt:null},
    {number:4,amountCents:500,dueDate:'2027-02-07',paidAt:null}
  ]}]};
  const both=dueDayEntries('a',data,6,'all');
  assert.deepEqual(both.map(x=>x.amountCents),[3500,1200]);
  assert.equal(sumDueDayEntries(both),4700);
  assert.deepEqual(dueDayEntries('a',data,6,'normal').map(x=>x.amountCents),[3500]);
  assert.deepEqual(dueDayEntries('a',data,6,'installments').map(x=>x.amountCents),[1200]);
  assert.deepEqual(dueDayEntries('a',data,6,'installments','2027-02-06').map(x=>x.amountCents),[1800]);
  assert.deepEqual(dueDayEntries('a',data,32,'all'),[]);
});

test('busca de clientes cobre nome, e-mail, RG, CPF/CNPJ e telefones',()=>{
  const c={name:'Álvaro Lima',email:'alvaro@example.com',rg:'RG-AB123',doc:'529.982.247-25',phone:'(11) 3333-4444',mobile:'(11) 99999-8888'};
  assert.equal(match(c,'alvaro'),true);
  assert.equal(match(c,'example.com'),true);
  assert.equal(match(c,'ab123'),true);
  assert.equal(match(c,'982247'),true);
  assert.equal(match(c,'999998888'),true);
});

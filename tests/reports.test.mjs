import assert from'node:assert/strict';
import{test}from'node:test';
import{installmentsInPeriod,dueDayEntries,dueDayText,dueDayXlsx,excludeInstallmentClients,installmentReportCounts,dueDayTotalCents}from'../src/export/reports.js';

import{installmentsXlsxBytes}from'../src/export/reports.js';

test('relatório de dívidas e movimentações exclui clientes com parcelamento',()=>{
  const plans=[{clientId:'c2',items:[{number:1,paidAt:null}]}];
  const debts=[{id:'d1',clientId:'c1'},{id:'d2',clientId:'c2'}];
  const history=[{id:'h1',clientId:'c1'},{id:'h2',clientId:'c2'}];
  assert.deepEqual(excludeInstallmentClients(debts,plans).map(x=>x.id),['d1']);
  assert.deepEqual(excludeInstallmentClients(history,plans).map(x=>x.id),['h1']);
});

test('exporta abas de parcelamentos e parcelas com os dados persistidos',async()=>{
  const previous=globalThis.fflate;
  globalThis.fflate={strToU8:value=>value,zipSync:files=>files};
  const plan={clientName:'Ana Souza',debt:{description:'Crédito pessoal'},count:2,totalCents:10000,startDate:'2026-11-22',firstDueDate:'2026-12-05',items:[
    {number:1,amountCents:5000,dueDate:'2026-12-05',paidAt:123},
    {number:2,amountCents:5000,dueDate:'2027-01-05',paidAt:null}
  ]};
  const original=structuredClone(plan);
  try{
    const files=await installmentsXlsxBytes({plans:[plan]});
    assert.match(files['xl/workbook.xml'],/sheet name="Parcelamentos"/);
    assert.match(files['xl/workbook.xml'],/sheet name="Parcelas"/);
    assert.match(files['xl/worksheets/sheet1.xml'],/Ana Souza/);
    assert.match(files['xl/worksheets/sheet2.xml'],/Paga/);
    assert.match(files['xl/worksheets/sheet2.xml'],/Em aberto/);
    assert.deepEqual(plan,original);
  }finally{
    if(previous===undefined)delete globalThis.fflate;else globalThis.fflate=previous;
  }
});

test('filtra parcelamentos pelo início no mês ou no dia sem alterar os registros',()=>{
  const plans=[
    {id:'a',startDate:'2026-11-22',items:[{number:1,paidAt:null}]},
    {id:'b',startDate:'2026-11-03',items:[{number:1,paidAt:123},{number:2,paidAt:456}]},
    {id:'c',startDate:'2026-12-01',items:[{number:1,paidAt:null}]},
    {id:'d',startDate:'2026-11-10',items:[{number:1,paidAt:123},{number:2,paidAt:null}]}
  ];
  const original=structuredClone(plans);
  assert.deepEqual(installmentsInPeriod(plans,{mode:'month',value:'2026-11'}).map(p=>p.id),['a','d']);
  assert.deepEqual(installmentsInPeriod(plans,{mode:'day',value:'2026-11-22'}).map(p=>p.id),['a']);
  assert.deepEqual(plans,original);
});

test('consolida dívidas normais e parcelas por dia sem repetir dívida vinculada nem parcela',()=>{
  const data={clients:[{id:'c1',name:'Ana Souza'},{id:'c2',name:'João Silva'}],debts:[
    {id:'d1',clientId:'c1',due:'2026-12-06',principal:900000,interest:75000},
    {id:'d2',clientId:'c2',due:'2027-01-06',principal:150000,interest:10000},
    {id:'d3',clientId:'c1',due:'2026-12-06',principal:300000,interest:20000}
  ],plans:[{id:'p1',clientId:'c1',debtId:'d3',items:[
    {number:1,amountCents:250000,dueDate:'2026-12-06'},
    {number:1,amountCents:250000,dueDate:'2026-12-06'}
  ]},{id:'p2',clientId:'c1',debtId:'d3',items:[
    {number:1,amountCents:250000,dueDate:'2026-12-06'}
  ]}]};
  const entries=dueDayEntries(6,data);
  assert.deepEqual(entries.map(e=>[e.client,e.cents,e.isInstallment]),[
    ['Ana Souza',75000,false],['Ana Souza',250000,true],['João Silva',10000,false]
  ]);
  assert.equal(dueDayEntries(6,{debts:data.debts,plans:data.plans,clients:data.clients}).length,3);
});

test('conta os parcelamentos e as parcelas exibidos no relatório',()=>{
  assert.deepEqual(installmentReportCounts([
    {items:[{number:1,amountCents:12000,paidAt:123},{number:2,amountCents:8000,paidAt:null}]},
    {items:[{number:1,amountCents:3000,paidAt:null}]}
  ]),{plans:2,items:3,outstandingCents:11000});
  assert.deepEqual(installmentReportCounts([]),{plans:0,items:0,outstandingCents:0});
});

test('soma em centavos os valores efetivamente exibidos na lista diária',()=>{
  assert.equal(dueDayTotalCents([{cents:75000},{cents:250000},{cents:10000}]),335000);
  assert.equal(dueDayTotalCents([]),0);
});

test('mostra somente a parcela de vencimento mais próximo por cliente no dia selecionado',()=>{
  const plans=[
    {id:'p1',clientId:'c1',debtId:'d1',items:Array.from({length:24},(_,i)=>({number:i+2,amountCents:208333,dueDate:`${2027+Math.floor((i+1)/12)}-${String((i+1)%12+1).padStart(2,'0')}-03`}))},
    {id:'p2',clientId:'c1',debtId:'d2',items:[{number:1,amountCents:208334,dueDate:'2027-01-03'}]},
    {id:'p3',clientId:'c2',debtId:'d3',items:[{number:1,amountCents:50000,dueDate:'2027-02-03'}]}
  ];
  const entries=dueDayEntries(3,{plans,clients:[{id:'c1',name:'Ana Souza'},{id:'c2',name:'João Silva'}]});
  assert.deepEqual(entries.map(e=>[e.client,e.dueDate,e.cents,e.isInstallment]),[
    ['Ana Souza','2027-01-03',208334,true],['João Silva','2027-02-03',50000,true]
  ]);
});

test('omite parcelas pagas da lista por vencimento e mantém as parcelas em aberto',()=>{
  const plans=[
    {id:'p1',clientId:'c1',debtId:'d1',items:[
      {number:1,amountCents:5000,dueDate:'2026-12-06',paidAt:123},
      {number:2,amountCents:5000,dueDate:'2027-01-06',paidAt:null}
    ]},
    {id:'p2',clientId:'c2',debtId:'d2',items:[{number:1,amountCents:2500,dueDate:'2026-12-06',paidAt:456}]}
  ];
  const entries=dueDayEntries(6,{plans,clients:[{id:'c1',name:'Ana Souza'},{id:'c2',name:'João Silva'}]});
  assert.deepEqual(entries.map(e=>[e.client,e.dueDate,e.cents]),[['Ana Souza','2027-01-06',5000]]);
});

test('formata a lista em português com valor brasileiro e marcação de parcela',()=>{
  const entries=dueDayEntries(6,{clients:[{id:'c1',name:'Ana Souza'},{id:'c2',name:'João Silva'}],debts:[
    {id:'d1',clientId:'c1',due:'2026-12-06',principal:900000,interest:75000}
  ],plans:[{id:'p1',clientId:'c2',items:[{number:1,amountCents:250000,dueDate:'2027-01-06'}]}]});
  assert.equal(dueDayText({day:6,entries}),'              LISTA DIA 06\n\n1º Ana Souza - dia 6   |   R$750,00\n2º João Silva - dia 6   |   R$2.500,00 (Parcela)');
  assert.throws(()=>dueDayEntries(32),/dia válido/);
});

test('exporta a lista diária para Excel com valores monetários corretos',async()=>{
  const previous=globalThis.fflate;
  globalThis.fflate={strToU8:value=>value,zipSync:files=>files};
  try{
    const entries=dueDayEntries(6,{debts:[{id:'d1',clientId:'c1',due:'2026-12-06',principal:900000,interest:75000}],clients:[{id:'c1',name:'Ana Souza'}]});
    const files=await dueDayXlsx({day:6,entries});
    assert.match(files['xl/workbook.xml'],/sheet name="Dia 06"/);
    assert.match(files['xl/worksheets/sheet1.xml'],/Ana Souza/);
    assert.match(files['xl/worksheets/sheet1.xml'],/>750<\/v>/);
  }finally{if(previous===undefined)delete globalThis.fflate;else globalThis.fflate=previous}
});

test('mantém todas as entradas de um relatório volumoso na consolidação e na exportação Excel',async()=>{
  const previous=globalThis.fflate;
  globalThis.fflate={strToU8:value=>value,zipSync:files=>files};
  const total=5000,clients=Array.from({length:total},(_,i)=>({id:`c${i}`,name:`Cliente demonstrativo ${String(i+1).padStart(4,'0')}`}));
  const debts=clients.map((client,i)=>({id:`d${i}`,clientId:client.id,due:'2026-12-06',principal:10000,interest:(i+1)*100}));
  try{
    const entries=dueDayEntries(6,{clients,debts});
    assert.equal(entries.length,total);
    assert.equal(entries.at(-1).client,'Cliente demonstrativo 5000');
    assert.equal(entries.at(-1).cents,total*100);
    const files=await dueDayXlsx({day:6,entries});
    const xml=files['xl/worksheets/sheet1.xml'];
    assert.match(xml,/Cliente demonstrativo 5000/);
    assert.match(xml,/<row r="5001">/);
    assert.equal((xml.match(/<row r=/g)||[]).length,total+1);
  }finally{if(previous===undefined)delete globalThis.fflate;else globalThis.fflate=previous}
});

import assert from'node:assert/strict';
import{test}from'node:test';
import{validate}from'../src/services/debts.js';

const valid={description:'Empréstimo demonstrativo',principal:75000,rate:0,date:'2026-12-01',due:'2026-12-06'};
test('aceita cadastro de dívida com juros de 0%',()=>{
  assert.deepEqual(validate(valid),{});
});
test('continua rejeitando taxa ausente, inválida, negativa ou acima do limite',()=>{
  for(const rate of [null,-1,100001,1.5])assert.ok(validate({...valid,rate}).rate);
});
test('mantém limites para principal, datas e vencimento',()=>{
  assert.ok(validate({...valid,principal:0}).principal);
  assert.ok(validate({...valid,date:'2026-12-08',due:'2026-12-06'}).due);
});

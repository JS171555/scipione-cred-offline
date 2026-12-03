import assert from'node:assert/strict';
import{test}from'node:test';
import{dragPhotoPosition,normalizePhotoPosition}from'../src/domain/photo-position.js';

test('normaliza coordenadas ausentes e mantém os percentuais dentro da imagem',()=>{
  assert.deepEqual(normalizePhotoPosition(),{x:50,y:50});
  assert.deepEqual(normalizePhotoPosition({x:-10,y:125}),{x:0,y:100});
  assert.deepEqual(normalizePhotoPosition({x:'inválido',y:null}),{x:50,y:50});
});

test('arrastar horizontalmente move a imagem no sentido do gesto dentro do recorte',()=>{
  const p=dragPhotoPosition({x:50,y:50},{dx:10,width:100,height:100,naturalWidth:300,naturalHeight:200});
  assert.deepEqual(p,{x:30,y:50});
});

test('arrastar verticalmente move a imagem no sentido do gesto dentro do recorte',()=>{
  const p=dragPhotoPosition({x:50,y:50},{dy:-10,width:100,height:100,naturalWidth:200,naturalHeight:300});
  assert.deepEqual(p,{x:50,y:70});
});

test('não permite mostrar áreas fora da foto e não muda um eixo sem sobra para recortar',()=>{
  assert.deepEqual(dragPhotoPosition({x:0,y:100},{dx:1000,dy:-1000,width:100,height:100,naturalWidth:200,naturalHeight:200}),{x:0,y:100});
  assert.deepEqual(dragPhotoPosition({x:40,y:50},{dx:10,dy:10,width:100,height:100,naturalWidth:100,naturalHeight:200}),{x:40,y:40});
});

import assert from'node:assert/strict';
import{test}from'node:test';
import{dragPhotoPosition,normalizePhotoPosition,photoPositionStyles}from'../src/domain/photo-position.js';

const portrait={width:100,height:100,naturalWidth:200,naturalHeight:300};

test('normaliza coordenadas e zoom ausentes, inválidos ou fora dos limites',()=>{
  assert.deepEqual(normalizePhotoPosition(),{x:50,y:50,zoom:1});
  assert.deepEqual(normalizePhotoPosition({x:-10,y:125,zoom:9}),{x:0,y:100,zoom:3});
  assert.deepEqual(normalizePhotoPosition({x:'inválido',y:null,zoom:'inválido'}),{x:50,y:50,zoom:1});
  assert.deepEqual(normalizePhotoPosition({x:30,y:70,zoom:.2}),{x:30,y:70,zoom:1});
});

test('permite arrastar horizontalmente foto vertical com zoom automático sem margem natural no eixo X',()=>{
  const p=dragPhotoPosition({x:50,y:50,zoom:1},{...portrait,dx:10});
  assert.deepEqual(p,{x:0,y:50,zoom:1.2});
  const styles=photoPositionStyles(p,portrait);
  assert.equal(styles.objectPosition,'50% 50%');
  assert.match(styles.transform,/translate\(10px, 0px\) scale\(1\.2\)/);
});

test('permite deslocar a foto vertical nos eixos X e Y dentro do recorte',()=>{
  const right=dragPhotoPosition({x:50,y:50,zoom:1},{...portrait,dx:10});
  const down=dragPhotoPosition({x:50,y:50,zoom:1},{...portrait,dy:10});
  assert.deepEqual(right,{x:0,y:50,zoom:1.2});
  assert.equal(down.zoom,1);
  assert.equal(down.y,30);
});

test('arrastar horizontalmente move imagem horizontal naturalmente recortada',()=>{
  const p=dragPhotoPosition({x:50,y:50,zoom:1},{dx:10,width:100,height:100,naturalWidth:300,naturalHeight:200});
  assert.deepEqual(p,{x:30,y:50,zoom:1});
});

test('zoom manual libera deslocamento no eixo sem sobra original',()=>{
  const p=dragPhotoPosition({x:50,y:50,zoom:2},{...portrait,dx:10});
  assert.deepEqual(p,{x:40,y:50,zoom:2});
});

test('movimento por teclado em eixo sem sobra cria somente a margem necessária',()=>{
  const p=dragPhotoPosition({x:50,y:50,zoom:1},{...portrait,dx:-2});
  assert.deepEqual(p,{x:100,y:50,zoom:1.04});
});

test('limita pan e zoom para que o recorte nunca revele áreas externas',()=>{
  const p=dragPhotoPosition({x:50,y:50,zoom:1},{width:100,height:100,naturalWidth:200,naturalHeight:200,dx:1000,dy:-1000});
  assert.deepEqual(p,{x:0,y:100,zoom:3});
  const styles=photoPositionStyles(p,{width:100,height:100,naturalWidth:200,naturalHeight:200});
  assert.match(styles.transform,/translate\(100px, -100px\) scale\(3\)/);
});

test('posição antiga sem campo de zoom preserva o recorte gravado em zoom 1',()=>{
  assert.deepEqual(photoPositionStyles({x:22.5,y:68},{...portrait}),{
    objectPosition:'50% 50%',transform:'translate(0px, -9px) scale(1)'});
});

const clamp=(n,min=0,max=100,fallback=50)=>{const v=n!==null&&n!==''&&Number.isFinite(Number(n))?Number(n):fallback;return Math.min(max,Math.max(min,Math.round(v*1e6)/1e6))};
export const normalizePhotoPosition=p=>({x:clamp(p?.x),y:clamp(p?.y),zoom:clamp(p?.zoom,1,3,1)});

function cropGeometry(position,{width=0,height=0,naturalWidth=0,naturalHeight=0}={}){
  const p=normalizePhotoPosition(position),boxW=Math.max(0,Number(width)||0),boxH=Math.max(0,Number(height)||0);
  const nw=Math.max(0,Number(naturalWidth)||0),nh=Math.max(0,Number(naturalHeight)||0);
  if(!boxW||!boxH||!nw||!nh)return{p,boxW,boxH,overflowX:0,overflowY:0};
  const scale=Math.max(boxW/nw,boxH/nh);
  return{p,boxW,boxH,overflowX:Math.max(0,nw*scale-boxW),overflowY:Math.max(0,nh*scale-boxH)};
}

// object-position controla o eixo já recortado; o zoom cria margem segura no eixo sem sobra natural.
export function photoPositionStyles(position,box={}){
  const{p,boxW,boxH,overflowX,overflowY}=cropGeometry(position,box);
  const rangeX=overflowX*p.zoom+boxW*(p.zoom-1),rangeY=overflowY*p.zoom+boxH*(p.zoom-1);
  const tx=(50-p.x)/50*rangeX/2,ty=(50-p.y)/50*rangeY/2;
  return{objectPosition:'50% 50%',transform:`translate(${Number(tx.toFixed(4))}px, ${Number(ty.toFixed(4))}px) scale(${p.zoom})`};
}

export function dragPhotoPosition(position,box={}){
  const{p,boxW,boxH,overflowX,overflowY}=cropGeometry(position,box),dx=Number(box.dx)||0,dy=Number(box.dy)||0;
  let z=p.zoom;
  if(z===1){z=Math.max(z,!overflowX&&boxW?1+2*Math.abs(dx)/boxW:1,!overflowY&&boxH?1+2*Math.abs(dy)/boxH:1);if(z>1)z=Math.ceil(z*100-1e-8)/100}
  const rangeX=overflowX*z+boxW*(z-1),rangeY=overflowY*z+boxH*(z-1);
  return normalizePhotoPosition({x:rangeX?p.x-dx/rangeX*100:p.x,y:rangeY?p.y-dy/rangeY*100:p.y,zoom:z});
}

const clamp=n=>Math.min(100,Math.max(0,Number.isFinite(Number(n))?Number(n):50));
export const normalizePhotoPosition=p=>({x:clamp(p?.x??50),y:clamp(p?.y??50)});

// object-position 0–100% alinha a borda da imagem com a moldura; o centro é 50%.
export function dragPhotoPosition(position,{dx=0,dy=0,width=0,height=0,naturalWidth=0,naturalHeight=0}={}){
  const p=normalizePhotoPosition(position),boxW=Math.max(0,Number(width)||0),boxH=Math.max(0,Number(height)||0);
  const nw=Math.max(0,Number(naturalWidth)||0),nh=Math.max(0,Number(naturalHeight)||0);
  if(!boxW||!boxH||!nw||!nh)return p;
  const scale=Math.max(boxW/nw,boxH/nh),overflowX=Math.max(0,nw*scale-boxW),overflowY=Math.max(0,nh*scale-boxH);
  return normalizePhotoPosition({x:overflowX?p.x-(Number(dx)||0)/overflowX*100:p.x,y:overflowY?p.y-(Number(dy)||0)/overflowY*100:p.y});
}

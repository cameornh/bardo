// Fit a distant clump from the same Gaussian lobes as the individual crown.
// The footprint includes the spread of lobe centres as well as their radii.
export function crownFootprint({attributes:a},strokes=false,season){
 let area=0,y=0,yy=0,xz=0,ao=0;
 const rgb=[0,0,0];
 for(let i=0;i<a.position.count;i+=4){
  if(season!==undefined&&a.foliageOptics.getW(i)!==season)continue;
  const length=b=>Math.hypot(b.getX(i),b.getY(i),b.getZ(i));
  const l=length(a.along),w=length(a.sideways);
  const weight=l*w*(strokes?1:a.quadLod.getZ(i));
  const h=a.position.getY(i);
  const vertical=a.along.getY(i)**2+a.sideways.getY(i)**2;
  area+=weight;y+=weight*h;yy+=weight*(vertical+h*h);
  xz+=weight*(a.position.getX(i)**2+a.position.getZ(i)**2+l*l+w*w-vertical);
  for(let c=0;c<3;c++)rgb[c]+=weight*a.tint.array[a.tint.itemSize*i+c];
  ao+=weight*a.foliageOptics.getY(i);
 }
 if(!area)return null;
 y/=area;
 return {area,y,season:season??0,hh:Math.max(.001,yy/area-y*y),rr:Math.max(.001,xz/(2*area)),rgb:rgb.map(c=>c/area),ao:ao/area};
}

// Pool neighbours with matching fades and stature. Never average across an entire
// tile or move the groups with the camera, even at the near/streamed boundary.
export function fitStands(rows,meta){
 const groups=new Map();
 for(const r of rows){
  const m=meta[r.variant];
  if(!m||m.specMax>=310)continue;
  for(const f of m.footprints??[m.footprint]){
   if(!f)continue;
   const key=m.guild+'/'+(f.season??0)+'/'+m.specMax+'/'+Math.floor(Math.log2(Math.sqrt(f.hh)))+'/'+Math.floor(r.x/2.5)+'/'+Math.floor(r.z/2.5);
   let g=groups.get(key);
   if(!g){
    g={x:0,z:0,y:0,bedY:0,area:0,rr:0,hh:0,yaw:r.yaw,leanX:r.leanX??0,leanZ:r.leanZ??0,
     rgb:[0,0,0],ao:0,thickRatio:.92,soft:.78,range:m.specMax,guild:m.guild,season:f.season??0};
    groups.set(key,g);
   }
   const sq=r.size*r.size,w=sq*f.area;
   g.area+=w;
   const t=w/g.area,dx=r.x-g.x,dz=r.z-g.z,dy=r.y+f.y*r.size-g.y;
   // Apply each plant's hue and vitality before averaging the stand.
   const vit=r.vitality??1,hue=r.hueShift??0;
   const u=Math.max(0,Math.min(1,(vit-.7)/.45)),v=Math.max(.8,Math.min(1.14,vit));
   for(let c=0;c<3;c++){
    const tint=Math.abs(vit-1)<.001?1:v*(c===0?1.06-.1*u:c===1?1+.03*u:.84+.13*u);
    const color=f.rgb[c]*tint*(1+hue*(c===0?.55:c===1?.2:-.6));
    g.rgb[c]+=(color-g.rgb[c])*t;
   }
   if(r.leafSite||g.leafSite){
    g.leafSite??=[0,0,0,0];
    for(let k=0;k<4;k++)g.leafSite[k]+=((r.leafSite?.[k]??0)-g.leafSite[k])*t;
   }
   g.ao+=(f.ao-g.ao)*t;
   g.x+=dx*t;g.z+=dz*t;g.y+=dy*t;g.bedY+=(r.y-g.bedY)*t;
   g.rr+=t*(f.rr*sq-g.rr+(1-t)*(dx*dx+dz*dz)*.5);
   g.hh+=t*(f.hh*sq-g.hh+(1-t)*dy*dy);
  }
 }
 const stands=Array.from(groups.values());
 for(const g of stands){
  g.radXZ=Math.sqrt(g.rr);g.halfH=Math.sqrt(g.hh);
  // Keep sparse foliage porous after the lobes are pooled.
  g.density=Math.min(1.1,.68*g.area/(g.radXZ*g.halfH));
 }
 return stands;
}

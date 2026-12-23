// Independent bounded, uniform traits. Keep phenotype draws out of the
// recruitment RNG and never derive a moving animal's colour from its pose.
export function traitSampler(seed,species,identity){
 let h=(seed^0x811c9dc5)>>>0;
 const key=species+'/'+identity;
 for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
 return function draw(){
  let x=h+=0x9e3779b9;
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/2147483648-1;
 };
}

export function traits(seed,species,identity){
 const draw=traitSampler(seed,species,identity);
 const value=1+.13*draw(),warm=.105*draw();
 return {r:value+warm,g:value+.043*draw(),b:value-warm,size:1+.065*draw(),hue:.19*draw()};
}

function tint(e,p){
 e.r*=p.r;e.g*=p.g;e.b*=p.b;
}

const known=new WeakMap();
export function pigmentAnimal(seed,a,out,start,end){
 if(start===end)return;
 const identity=a.id??a.uid??a.key??a.rank??(a.homeX??a.anchorX??a.len)+'/'+(a.homeZ??a.anchorZ??a.width);
 const species=a.speciesId??a.kind;
 let p=known.get(a);
 if(!p||p.identity!==identity||p.species!==species||p.seed!==seed){
  p={...traits(seed,species,identity),identity,seed,species};
  known.set(a,p);
 }
 // A borrowed surface can already carry its own lifetime pigmentation.
 for(let i=start;i<end;i++)if(!out[i].ownPigment)tint(out[i],p);
}

export function varyCrowns(seed,sites){
 for(const site of sites){
  const p=traits(seed,site.speciesId,site.id);
  site.size*=p.size;
  site.hueShift=p.hue+.4*(site.hueShift??0);
 }
}

export function pigmentBed(seed,tile){
 for(const g of tile.groups){
  const id=tile.items[g.itemIndices[0]]?.materialId;
  if(!id||g.outcrop||g.timber||g.grain?.gel||id==='driftwood'||id==='coquina-rock'||id==='limestone-ledge')continue;
  const p=traits(seed,id,g.x+'/'+g.z);
  for(const i of g.indices)tint(tile.ellipsoids[i],p);
 }
}

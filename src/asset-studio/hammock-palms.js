// A separate seed stream preserves all existing stand ids and the location
// of the tree that sheltered each founder. Regional palms are limited to
// moist fresh litter, above the water table and out of the salt wind.
export function palmSeedbed(e,needle){
 if(e.elevation<=e.waterTable||e.depthToWater>(needle?.62:.9)||e.salinity>(needle?.12:.16)||
    e.moisture<(needle?.29:.22)||e.saltSpray>(needle?.085:.13)||e.slope>.35||
    e.sandMobility>.18||e.organicMatter<.38||e.rosemaryInhibition>.48||e.duneCover<.85)return 0;
 return Math.min(1,e.organicMatter*1.35)*Math.min(1,e.depthToWater*15);
}

const canopy=new Set(['slash-pine','sand-pine','sand-live-oak','cabbage-palm','wax-myrtle']);
export function recruitPalms(land,tx,tz,span,sites,variants,rand){
 const trees=sites.filter(s=>canopy.has(s.speciesId));
 if(!trees.length)return;
 const available=(x,z,r)=>!sites.some(p=>(p.x-x)**2+(p.z-z)**2<r*r);
 const inside=(x,z)=>Math.floor(x/span)===tx&&Math.floor(z/span)===tz;
 for(let n=0;n<Math.min(trees.length,9);n++){
  const host=trees[n],angle=rand()*Math.PI*2,d=1.6+rand()*3.1;
  const x=host.x+d*Math.cos(angle),z=host.z+d*Math.sin(angle);
  if(!inside(x,z)||!available(x,z,1.05))continue;
  const needle=rand()<.43,speciesId=needle?'needle-palm':'dwarf-palmetto';
  const env=land.environment(x,z),vigor=palmSeedbed(env,needle);
  if(rand()>=vigor*(needle?.55:.8))continue;
  const male=needle&&rand()<.46;
  function grow(x,z,e,young,vitality){
   const id='example-'+speciesId+(young?'-young':male?'-male':'');
   const variant=variants.get(id);
   if(variant==null)return false;
   sites.push({id:'stand/'+tx+'/'+tz+'/palm-'+n+'/'+Number(young),
    x,z,y:e.elevation,terrainY:e.elevation,slopeX:e.slopeX,slopeZ:e.slopeZ,variant,speciesId,
    size:.82+.27*rand(),yaw:rand()*Math.PI*2,vitality,subVariant:rand()<.5?0:1,
    leanX:.04*e.windDirX,leanZ:.04*e.windDirZ,hueShift:(rand()-.5)*.12,
    ...(young?{parent:'stand/'+tx+'/'+tz+'/palm-'+n+'/0'}:{shelter:host.id}),
    origin:young&&needle?'basal offset':'dispersed seed'});
   return true;
  }
  if(!grow(x,z,env,false,vigor))continue;
  // Needle palms sucker even when no other adult is close enough to
  // pollinate one. Sabal seedlings establish from fallen or carried fruit.
  if(rand()>.55)continue;
  const a=rand()*Math.PI*2,r=needle?.85+rand()*.48:1.6+rand()*1.4;
  const px=x+r*Math.cos(a),pz=z+r*Math.sin(a);
  if(!inside(px,pz)||!available(px,pz,.56))continue;
  const bed=land.environment(px,pz),quality=palmSeedbed(bed,needle);
  if(quality>rand())grow(px,pz,bed,true,quality);
 }
}

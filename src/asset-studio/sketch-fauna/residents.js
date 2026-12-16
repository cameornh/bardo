// Fictional additions to the live beach. Lengths are metres. The food
// ledger uses the same units as the other resident guilds.
export const sketches=[
 {id:'scarlet-scuttle',name:'Scarlet scuttle',guild:'scarletScuttles',length:.038,width:.94,height:.55,pace:.084,
  food:{wrack:1},color:[.78,.018,.022],zone:'Open beach',note:'Runs sideways between bits of wrack on eight red legs.'},
 {id:'petal-mite',name:'Petal mite',guild:'petalMites',length:.022,width:.9,height:.51,pace:.048,
  food:{wrack:1},color:[.79,.035,.069],zone:'Open beach',note:'A red scavenger with a fringe of pale pink paddles.'},
 {id:'mudbean',name:'Waving mudbean',guild:'mudbeans',length:.056,width:1.36,height:.56,pace:.105,
  food:{benthicAlgae:.65,wrack:.35},color:[.39,.15,.079],zone:'Open beach',note:'Raises two forked claws when startled. Grazes the damp strand.'},
 {id:'hobbleshell',name:'Hobbleshell',guild:'hobbleshells',length:.285,width:.65,height:.92,pace:.072,
  food:{benthicAlgae:.6,wrack:.4},color:[.86,.776,.627],zone:'Open beach',note:'A shy grazer on two little feet. Its chalky shell grows into crooks, knobs, curls or antlers.'},
 {id:'violet-lookout',name:'Violet lookout',guild:'violetLookouts',length:.098,width:.54,height:1.25,pace:.26,
  food:{petalMites:.22,scarletScuttles:.18,pinkThreads:.3,bedWorms:.3},color:[.27,.086,.52],zone:'Open beach',note:'Watches from driftwood or rock. Drops to the sand and darts away when approached.'},
 {id:'checker-curl',name:'Checker curl',guild:'checkerCurls',length:.119,width:.49,height:.77,pace:.155,swims:true,
  food:{milkStars:.28,seagrassShrimp:.22,bedWorms:.5},color:[.94,.849,.72],zone:'Shallows',note:'Swims close to the bottom. Rosy arms trail below a checked shell.'},
 {id:'blue-veilfin',name:'Blue veilfin',guild:'blueVeilfins',length:.57,width:.68,height:.36,pace:.41,swims:true,
  food:{checkerCurls:.2,baitfish:.28,seagrassShrimp:.12,bedWorms:.4},color:[.031,.118,.44],zone:'Shallows',note:'A large, blue-mantled hunter with rippling fins and a magenta crown. Jets away from sudden movement.'},
 {id:'pink-thread',name:'Pink thread',guild:'pinkThreads',length:.026,width:.26,height:.26,pace:.016,
  food:{wrack:1},color:[.95,.125,.58],zone:'Open beach',note:'A tiny pink worm that contracts and stretches over damp sand.'},
 {id:'milk-star',name:'Milk star',guild:'milkStars',length:.032,width:.92,height:.42,pace:.044,
  food:{phytoplankton:1},color:[.94,.876,.731],zone:'Shallows',note:'A three-spouted filter feeder that shivers across the wet bed in short bursts.'}
];
export const sketchById=new Map(sketches.map(s=>[s.id,s]));
export const sketchDiets=Object.fromEntries(sketches.map(s=>[s.guild,s.food]));

// Sample a narrow cross-shore section, sharing a strand between the tiny
// scavengers and their lookout. Never create an animal without a suitable bed.
export function seedSketches(land,point,along,index,rng,add){
 const sea=land.climate.seaLevelOffset;
 const strand=along+(rng()-.5)*26,water=along+(rng()-.5)*27;
 const sites=[
  {target:.77,tolerance:.31,along:strand},{target:.185,tolerance:.119,along:strand},
  {target:-.14,tolerance:.12,along:water},{target:-.71,tolerance:.38,along:water},
  {target:-1.72,tolerance:.77,along:water}
 ];
 for(let d=-81;d<=34;d+=d< -15?2:.75){
  const a=d<0?water:strand;
  const [x,z]=point(land,d,a),h=land.height(x,z)-sea;
  for(const site of sites){
   const delta=Math.abs(h-site.target);
   if(site.along!==a||delta>=site.tolerance)continue;
   Object.assign(site,{x,z,h,tolerance:delta});
  }
 }
 for(const s of sketches){
  const id=s.id,watch=id==='violet-lookout',shell=id==='hobbleshell';
  const site=sites[s.swims?(id==='checker-curl'?3:4):id==='milk-star'?2:
   id==='pink-thread'||id==='mudbean'?1:0];
  if(site.x==null)continue;
  const n=watch?2:!shell&&!s.swims&&rng()<.36?2:1;
  for(let j=0;j<n;j++){
   const len=s.length*(.82+.34*rng()),height=len*s.height;
   const spread=shell?2.4:s.swims?.74:watch?.32:1.08;
   const x=site.x+(2*rng()-1)*spread,z=site.z+(2*rng()-1)*spread;
   const bed=land.height(x,z),depth=sea-bed;
   if(s.swims?depth<height*1.45:id==='milk-star'?(depth<.025||depth>.37):bed>sea+1.24||depth>-.034)continue;
   const y=s.swims?bed+Math.min(.57*depth,id==='checker-curl'?.14:.64):bed+height*.5;
   add({speciesId:id,guild:s.guild,commonName:s.name,scientific:'Imagined species',rank:.05+.22*rng(),
    len,width:len*s.width,height,wingSpan:0,color:[...s.color],accent:[.97,.84,.73],skipNursery:true,
    x,y,z,bedY:bed,homeX:x,homeZ:z,homeAlong:site.along,lifeStage:'adult',maxAge:24*(s.length>.09?940:150),
    ...(shell?{shellForm:((index%4)+4)%4}:{}),...(watch?{perchX:x,perchZ:z,seatSide:j?1:-1}:{}),
    state:watch?'watching':s.swims?'swimming':'foraging',gait:rng()*6.28});
  }
 }
}

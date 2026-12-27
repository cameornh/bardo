import {intertidalGrazers} from '../coastal-bed-stocks.js';

// Fictional additions to the live beach. Lengths are metres. The food
// ledger uses the same units as the other resident guilds.
export const nose={bridge:[.195,.29,0],bend:[.237,.223,0],end:[.252,.124,0],
 rootRadius:.052,bendRadius:.043,endRadius:.051,bulb:[.253,.111,0],radii:[.058,.074,.064]};
export const sketches=[
 {id:'petal-mite',name:'Petal mite',guild:'petalMites',length:.029,width:.9,height:.51,pace:.048,
  food:{wrack:1},color:[.245,.083,.047],zone:'Open beach',note:'A long rust-colored snout emerges from a coat of pale bristles. Searches driftwood for scraps and darts out when a shelter is lifted.'},
 {id:'mudbean',name:'Fork crab',guild:'mudbeans',length:.056,width:1.52,height:.56,pace:.105,
  food:{benthicAlgae:.65,wrack:.35},color:[.247,.139,.084],zone:'Open beach',note:'Adults hold their long, forked arms above the sand when startled. Grazes the damp strand and takes cover beneath raised rock edges and low roofs.'},
 {id:'hobbleshell',name:'Hobbleshell',guild:'hobbleshells',length:.285,width:.65,height:.92,pace:.072,
  food:{benthicAlgae:.6,wrack:.4},color:[.699,.626,.49],zone:'Open beach',note:'Watch the spiny shell rock from side to side as the little plum feet take turns pushing off. Between bursts the shell settles onto the sand and the feet tuck out of sight.'},
 {id:'violet-lookout',nose,name:'Shingle skipper',guild:'violetLookouts',length:.098,width:.50,height:1.33,pace:.26,
  food:{petalMites:.4,pinkThreads:.3,bedWorms:.3},color:[.083,.078,.106],zone:'Open beach',note:'On a branch, watch the eye stalks turn before the feet follow. On the sand, it bends and curls its nose around loose pebbles to repair a crescent. A heavy stone can slip free.'},
 {id:'checker-curl',name:'Tide nautilus',guild:'checkerCurls',length:.119,width:.49,height:.77,pace:.155,swims:true,amphibious:true,
  mantle:{density:405,jet:10.8,trimRate:3.1,drag:7.2},
  food:{milkStars:.28,seagrassShrimp:.22,bedWorms:.5},color:[.755,.666,.534],zone:'Shallows',note:'Drifts with the waves, eyes and pale checkered shell above water. A low bird or a large visitor can send it jetting down. It also walks along the bottom and over wet sand on its mauve arms.'},
 {id:'blue-veilfin',name:'Blue veilfin',guild:'blueVeilfins',length:.57,width:.68,height:.36,pace:.41,swims:true,
  food:{checkerCurls:.2,baitfish:.28,seagrassShrimp:.12,bedWorms:.4},color:[.047,.101,.163],zone:'Shallows',note:'Look for round pupils, a blunt snout and long feeding arms. The translucent fin edges and flecks over the paired mantle markings catch a faint blue sheen as it turns. Jets away from sudden movement.'},
 {id:'pink-thread',name:'Driftwood worm',guild:'pinkThreads',length:.026,width:.26,height:.26,pace:.016,
  food:{wrack:1},color:[.582,.331,.246],zone:'Open beach',note:'A soft nap covers the clay-colored segments. Watch them thicken and grip the sand in turn as the worm pulls itself under driftwood or a low stone rim. A tight fold brings the two flanks into contact.'},
 {id:'milk-star',name:'Milk star',guild:'milkStars',length:.032,width:.92,height:.42,pace:.044,
  food:{phytoplankton:1},color:[.796,.736,.611],zone:'Shallows',note:'A six-lobed ivory filter feeder with three recessed openings that shivers across the wet bed in short bursts.'}
];
// Keep the original sketch survey available without staged crab development.
export const sketchById=new Map(sketches.map(s=>[s.id,s]));
export const shoreSketches=[...sketches,...intertidalGrazers];
export const shoreSketchById=new Map(shoreSketches.map(s=>[s.id,s]));
export const sketchDiets=Object.fromEntries(shoreSketches.map(s=>[s.guild,s.food]));

// Sample a narrow cross-shore section, sharing a strand between the tiny
// scavengers and their lookout. Never create an animal without a suitable bed.
export function seedSketches(land,point,along,index,rng,add,bay=false,stages=false){
 const sea=land.climate.seaLevelOffset;
 const strand=along+(rng()-.5)*40,water=along+(rng()-.5)*41;
 const sites=[
  {target:bay?.34:.77,tolerance:bay?.27:.31,along:strand},{target:.185,tolerance:.119,along:strand},
  {target:-.14,tolerance:.12,along:water},{target:-.255,tolerance:.146,along:strand},
  {target:-1.72,tolerance:.77,along:water}
 ];
 for(let d=bay?211:-81;d<=(bay?304:34);d+=d< -15?2:.75){
  for(const a of [strand,water]){
   if(!bay&&(a===water&&d>=0||a===strand&&d< -20))continue;
   const [x,z]=point(land,d,a),h=land.height(x,z)-sea;
   for(const site of sites){
    const delta=Math.abs(h-site.target);
    if(site.along!==a||delta>=site.tolerance)continue;
    Object.assign(site,{x,z,h,tolerance:delta});
   }
  }
 }
 for(const s of stages?shoreSketches:sketches){
  const id=s.id,watch=id==='violet-lookout',shell=id==='hobbleshell';
  const site=sites[s.swims?(id==='checker-curl'?3:4):id==='milk-star'?2:
   id==='mudbean'||s.intertidal?1:0];
  if(site.x==null)continue;
  const n=watch?2:!shell&&!s.swims&&rng()<.36?2:1;
  for(let j=0;j<n;j++){
   const len=s.length*(.82+.34*rng()),height=len*s.height;
   const spread=shell?3.4:s.amphibious?.18:s.swims?.74:watch?.32:1.08;
   const x=site.x+(2*rng()-1)*spread,z=site.z+(2*rng()-1)*spread;
   const bed=land.height(x,z),depth=sea-bed;
   if(s.tidalRange?(-depth<s.tidalRange[0]||-depth>s.tidalRange[1]):s.swims?depth<height*1.45:id==='milk-star'?(depth<.025||depth>.37):bed>sea+1.24||depth>-.034)continue;
   const y=s.swims?bed+Math.min(.57*depth,id==='checker-curl'?.14:.64):bed+height*.5;
   add({speciesId:id,guild:s.guild,commonName:s.name,scientific:'Imagined species',rank:.05+.22*rng(),
    len,width:len*s.width,height,wingSpan:0,color:[...s.color],accent:[.97,.84,.73],skipNursery:true,
    x,y,z,bedY:bed,homeX:x,homeZ:z,homeAlong:site.along,lifeStage:stages&&(id==='mudbean'||s.clubbed)?undefined:'adult',maxAge:24*(s.length>.09?940:150),
    ...(shell?{shellForm:((index%4)+4)%4,shellSeed:(land.seed+index*73)>>>0,retracted:true,stateLabel:'resting'}:{}),
    ...(s.intertidal?{clubbed:s.clubbed,densityKgM3:s.densityKgM3}:{}),
    ...(s.mantle?{densityKgM3:s.mantle.density}:{}),
    ...(s.amphibious?{shoreX:sites[1].x,shoreZ:sites[1].z}:{}),
    ...(watch||id==='pink-thread'||id==='petal-mite'?{perchX:watch?site.x:x,perchZ:watch?site.z:z,seatSide:j?1:-1}:{}),
    state:shell?'resting':watch?'watching':s.swims?'swimming':'foraging',gait:rng()*6.28});
  }
 }
}

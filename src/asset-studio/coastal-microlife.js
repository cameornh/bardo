import {Vector3} from 'three';
import {REED_TILE} from './wetland.js';
import {waterSites,fungalSite} from './coastal-microhabitat.js';

const glass=[.48,.76,.74],ivory=[.9,.81,.54],honey=[.79,.39,.045],umber=[.24,.084,.017];
const brown=[.088,.038,.012],rust=[.64,.093,.043];
const {sin,cos,PI}=Math;

// Local coordinates are fractions of the real span, even on a survey jump.
function anatomy(p,t,stroke){
 const phase=p.phase,beat=t+phase;
 switch(p.s.pool){
  case 'plankton':{
   // Antennules lead a segmented thorax, paddles and forked caudal rami.
   for(const side of [-1,1]){
    let x=-.21,y=side*.038;
    for(let i=1;i<=7;i++){
     const u=i/7,nx=-.21-.19*sin(2.1*u)+.28*u*u,ny=side*(.038+.31*u+.02*u*sin(2*beat));
     stroke(x,y,nx,ny,.011-.006*u,ivory);
     if(i>2)stroke(nx,ny,nx-.027,ny+side*.044,.003,glass);
     x=nx;y=ny;
    }
    for(let i=0;i<5;i++){
     const a=-.13+.053*i,b=.07+.037*sin(beat*5+i*.73);
     stroke(a,side*.052,a+b,side*.13,.011,glass);
     stroke(a+b,side*.13,a+b+.054,side*.17,.006,ivory);
    }
    for(let i=0;i<3;i++)stroke(.349,.018*side,.47-.02*i,side*(.033+i*.032),.0045,ivory);
   }
   stroke(-.235,0,.045,0,.095,glass,.53);
   for(let i=0;i<7;i++){
    const x=-.074+i*.061;
    stroke(x,0,x+.053,0,.087-i*.011,i<4?[.28,.54,.48]:ivory,.16);
   }
   stroke(-.196,0,-.078,0,.037,honey,.18,.083);
   stroke(-.244,0,-.234,0,.026,rust,0,.062);
   stroke(-.244,0,-.234,0,.014,brown,0,.084);
   break;
  }
  case 'microbes':{
   // Only the organic aggregate is resolved. Protozoan grazing already
   // reduces its bacterial coating in the plankton budget.
   // Irregular detritus with tufts of pale material. The dark fragments
   // stay in place when a grazer has stripped most of the coating.
   for(let i=0;i<5;i++){
    const x=.065*sin(17*i+phase)+.055*(i-2),y=.075*cos(7*i+phase);
    stroke(x-.058,y,x+.043,y+.062*sin(5*i),.036+.012*cos(i),i%2?umber:[.39,.25,.09],.21,-.04);
   }
   for(let i=0;i<100*p.amount*p.amount;i++){
    const a=i*2.4+phase,r=.039*Math.sqrt(i)*(.83+.19*sin(i*7));
    const x=r*cos(a),y=r*.71*sin(a)+.047*sin(16*x+phase);
    const b=7*i+.18*sin(beat),dx=.038*cos(b),dy=.041*sin(b);
    const z=.066*cos(5*i);
    const radius=.009+.009*(1+cos(i*13));
    stroke(x-dx,y-dy,x+dx,y+dy,radius,i%3?ivory:[.54,.38,.14],.34,z);
    if(i%3===0)stroke(x+dx,y+dy,x+dx*2.4,y+dy*.9,.004,glass,.39,z);
   }
   break;
  }
  case 'meiofauna':{
   // A patch of disturbed sediment, shallow pits and displaced grains.
   for(let i=0;i<16*p.amount;i++){
    const a=phase+2.4*i,r=(.105+.03*sin(i*13))*Math.sqrt(i),x=cos(a)*r,y=sin(a)*r*.7;
    const dx=.03*cos(17*a),dy=.03*sin(17*a);
    stroke(x-dx,y-dy,x+dx,y+dy,.026,[.23,.14,.073],.68,-.045);
    for(let j=0;j<5;j++){
     const h=a+j*1.4+.32*sin(j*13+i),q=.038+.01*sin(h*7);
     const u=x+q*cos(h),v=y+q*sin(h);
     stroke(u,v,u+.018*cos(h),v+.018*sin(h),.009+.004*sin(i+j),
      j%2?ivory:[.61,.43,.23],.35,-.036);
    }
   }
   break;
  }
  case 'swaleLarvae':{
   let x=-.42,y=0;
   for(let i=1;i<=14;i++){
    const u=i/14,nx=-.42+.84*u,ny=.15*sin(u*PI*1.53)*(.85+.28*sin(beat*2.9+5*u));
    stroke(x,y,nx,ny,.031+.007*sin(PI*u),i%2?rust:[.45,.043,.022],.12);
    if(i===2||i===14)for(const d of [-1,1])stroke(x,y,x+.018,y+d*.069,.008,honey);
    x=nx;y=ny;
   }
   stroke(-.46,-.026,-.414,0,.034,brown);
   for(const d of [-1,1])stroke(-.451,-.024,-.486,-.045+d*.016,.006,umber);
   break;
  }
  case 'marshFungi':{
   // Longitudinal rasp wound with pale fungal mats and dark fruiting dots.
   stroke(-.44,0,.44,0,.048,[.52,.31,.09]);
   stroke(-.41,0,.4,0,.025,brown,.12,.048);
   for(let i=0;i<6+26*p.amount;i++){
    const x=-.38+.76*((i*.618+phase)%1),d=i%2?1:-1,h=d*(.03+.036*(1+sin(i*14)));
    stroke(x,0,x+.029,h*.55,.005,ivory,.09,.068);
    stroke(x+.029,h*.55,x-.009,h,.004,ivory,.08,.069);
    stroke(x+.029,h*.55,x+.054,h*.8,.0036,ivory,.1,.07);
    stroke(x,h*.39,x+.014,h*.41,.016,[.046,.024,.015],.04,.079);
   }
  }
 }
}

export function drawMicroLife({land,eco,eye,bed,time,reeds,physics,level,pixels},rows,ellipsoid,record){
 if(!eco?.foodAt||!eye)return;
 function emit(p){
  if(!p)return;
  const {s,x,z}=p;
  const y=s.bed?bed.height(x,z):p.y;
  const dist=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
  if(dist>(s.leaf?1.6:.49))return;
  const size=p.size;
  const width=size*pixels/Math.max(.03,dist);
  if(width<.65)return;
  const start=rows.length;
  const a=s.leaf?0:s.bed?p.yaw:.32*sin(p.phase+time*.37);
  const X=p.tangent??(s.bed?new Vector3(cos(a),0,sin(a)):new Vector3(cos(a),sin(a),0));
  const Y=p.side??(s.bed?new Vector3(sin(a),0,-cos(a)):new Vector3(-sin(a),cos(a),0));
  const Z=p.normal??(s.bed?new Vector3(0,1,0):new Vector3(0,0,1));
  const center=new Vector3(x,y,z);
  if(s.bed)center.y+=size*.055;
  function lobe(pos,A,B,c,soft,thickness=1){
   const e=ellipsoid(rows,pos.x,pos.y,pos.z,A.x,A.y,A.z,B.x,B.y,B.z,thickness,...c,1,soft,s.leaf?0:1,.48,0,0,0);
   if(e){e.bedAligned=true;e.micro=true;}
  }
  // Include the colonized blade as a tapered support at macro distances.
  if(s.leaf&&width>=10){
   let prev=p.blade(0);
   for(let i=1;i<=14;i++){
    const tip=p.blade(i/14),mid=prev.clone().lerp(tip,.5);
    const radius=size*.215*(1-(i/15)**3);
    lobe(mid,tip.clone().sub(prev).multiplyScalar(.64),Y.clone().multiplyScalar(radius),[.24,.32,.055],.09,.105);
    prev=tip;
   }
  }
  function stroke(u,v,U,V,r,c,soft=.08,h=0){
   const pos=center.clone().addScaledVector(X,size*(u+U)/2).addScaledVector(Y,size*(v+V)/2).addScaledVector(Z,h*size);
   if(s.bed)pos.y+=bed.height(pos.x,pos.z)-y;
   const A=X.clone().multiplyScalar(U-u).addScaledVector(Y,V-v);
   const B=Z.clone().cross(A).normalize().multiplyScalar(r*size);
   A.multiplyScalar(size*(.5+.45*Math.min(.6,r/A.length())));
   lobe(pos,A,B,c,soft);
  }
  if(width<10)stroke(-.29,0,.29,0,s.bed?.039:.12,s.swale?rust:s.leaf?brown:glass,.49);
  else anatomy(p,time,stroke);
  record({speciesId:s.id,commonName:s.name,state:s.form},start,rows.length);
 }
 waterSites(land,eco,eye,time,emit,null,level);
 if(!reeds?.tiles||eye.y>level+2.7||eye.y<level-1.2)return;
 for(let i=Math.floor((eye.x-2.6)/REED_TILE);i<=Math.floor((eye.x+2.6)/REED_TILE);i++)
  for(let j=Math.floor((eye.z-2.6)/REED_TILE);j<=Math.floor((eye.z+2.6)/REED_TILE);j++){
   const sites=reeds.tiles.get(i+','+j);
   if(!sites)continue;
   for(const site of sites){
    if(site.speciesId==='smooth-cordgrass'&&Math.abs(site.x-eye.x)<2.6&&Math.abs(site.z-eye.z)<2.6)
     emit(fungalSite(land,eco,site,reeds,physics));
   }
  }
}

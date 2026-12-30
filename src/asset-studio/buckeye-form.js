import {insectDisplayY} from './coastal-insects.js';
import {buckeyePose} from './buckeye.js';

const {hypot,min,max,sin,cos}=Math;
const ink=[.016,.011,.009],earth=[.12,.066,.036],chestnut=[.244,.105,.05];
const amber=[.58,.252,.054],rust=[.68,.124,.023],buff=[.72,.466,.23];
const cream=[.91,.759,.48],violet=[.16,.118,.265],wingBrown=[.166,.098,.06];

// Contours in the moving wing plane, from hinge to apex. Adjacent
// vanes overlap on the scalloped edge. Spots, bars and veins are scales
// carried on the same plane. All highlights come from the material.
const hind=[[.014,-.21,.1],[.12,-.46,.16],[.28,-.694,.18],[.48,-.804,.16],
 [.66,-.78,.17],[.8,-.672,.146],[.925,-.515,.1],[.996,-.262,.07],[1.01,-.114,-.04]];
const fore=[[.012,.012,.208],[.26,.002,.44],[.52,-.018,.602],[.82,-.07,.742],
 [1.02,-.035,.807],[1.162,.22,.828],[1.24,.492,.794],[1.274,.68,.75]];

export function drawBuckeyes(sites,camera,limit,out,ellipsoid,span,record,outside,focalPixels=0,bed=null){
 for(const a of sites){
  if(!a.present||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(limit,15))continue;
  const first=out.length,L=a.size*(a.sizeScale??1),pixels=(focalPixels||700)*L/max(d,.0001);
  const fine=pixels>36,marked=pixels>8;
  const {point:p,head:h,wing,legs,base,tip}=buckeyePose(a);
  function line(u,v,r,c,flat=1,rough=.64){
   const row=span(out,...u,...v,L*r,...c,1,.018,0,flat,rough);
   if(row)row.micro=true;
  }
  for(const side of [-1,1]){
   const w=(x,z,y)=>wing(side,x,z,y);
   // Axis lengths are radii. Keep pigment layers shallow even at the apex.
   function tile(x,z,rx,rz,c,y,angle=0,thickness=.0025){
    const q=w(x,z,y),u=w(x+rx*cos(angle),z+rx*sin(angle),y),v=w(x-rz*sin(angle),z+rz*cos(angle),y);
    const row=ellipsoid(out,...q,...u.map((f,i)=>f-q[i]),...v.map((f,i)=>f-q[i]),
     thickness/rz,...c,1,.012,0,.72);
    if(row)row.micro=true;
   }
   function panel(outline,y,baseColor){
    const count=fine?25:marked?12:5;
    const width=outline.at(-1)[0]/count;
    let k=1;
    for(let i=0;i<count;i++){
     const z=width*(i+.5);
     while(outline[k][0]<z)k++;
     const l=outline[k-1],r=outline[k],f=(z-l[0])/(r[0]-l[0]);
     const lo=l[1]+f*(r[1]-l[1]),hi=l[2]+f*(r[2]-l[2]);
     const radius=(hi-lo)/2;
     tile(lo+radius,z,radius,width*(i===count-1?.63:1.52),ink,y,0,.004);
     if(!marked)continue;
     tile(lo+radius,z,radius*.94,width*1.46,baseColor,y+.005);
     if(fine){
      tile(lo+radius*.08,z,.016,width*.46,buff,y+.009);
      if(outline===hind)tile(lo+radius*.24,z,radius*.105,width*1.21,rust,y+.01);
      if(i>count*.78)tile(hi-radius*.114,z,.014,width*.38,cream,y+.009);
     }
    }
   }
   function spot(x,z,r,y){
    tile(x,z,r,r,ink,y);
    tile(x,z,.91*r,.91*r,amber,y+.004);
    tile(x,z,.76*r,.76*r,ink,y+.008);
    if(!fine)return;
    tile(x-.14*r,z+.07*r,.56*r,.57*r,violet,y+.012);
    tile(x+.046*r,z-.016*r,.54*r,.544*r,ink,y+.016);
   }
   panel(hind,-.022,earth);
   if(marked){
    spot(-.365,.699,.191,-.011);
    spot(-.553,.392,.098,-.011);
   }
   panel(fore,.014,wingBrown);
   if(marked){
    // Piercing cream band across the forewing, interrupted by the ocellus.
    tile(.36,.911,.441,.105,cream,.025,.34);
    tile(.164,.884,.184,.131,cream,.027,.18);
    tile(.432,.398,.134,.053,ink,.024,.18);
    tile(.413,.526,.146,.06,ink,.024,.18);
    tile(.435,.397,.107,.032,rust,.028,.18);
    tile(.416,.528,.119,.041,rust,.028,.18);
    spot(.208,.893,.161,.032);
    spot(.622,1.055,.083,.032);
    if(fine){
     for(let i=0;i<5;i++){
      const x=.158+i*.119;
      tile(x,1.05+.236*x,.044,.024,chestnut,.027,.29);
      tile(x,1.089+.203*x,.03,.011,buff,.029,.29);
     }
     for(const [x,z] of [[.056,.99],[.34,1.139],[.522,1.18],[.748,1.194]]){
      line(w(.16,.064,.023),w(x,z,.033),.004,earth);
     }
    }
   }
  }
  line(p(-.59,-.04),p(.066,.002),.062,earth);
  line(p(-.14,.01),p(.29,.025),.1,wingBrown);
  if(marked){
   line(h(-.018,0),h(.145,.016),.091,earth);
   line(base,tip,.007,ink);
   for(const {root,knee,foot} of legs){
    line(root,knee,.014,chestnut);line(knee,foot,.009,ink);
   }
   for(const s of [-1,1]){
    line(h(.034,.016,.071*s),h(.122,.023,.076*s),.05,ink,1,.31);
    line(p(.195,-.061,.051*s),p(.29,-.124,.053*s),.021,buff);
    line(p(.29,-.124,.053*s),p(.219,-.092,.084*s),.012,earth);
    const joint=h(.384,.084,.123*s);
    line(h(.112,.064,.035*s),joint,.008,ink);
    line(joint,h(.63,.097,.246*s),.007,ink);
    line(h(.607,.096,.238*s),h(.68,.096,.268*s),.015,amber);
    if(fine){
     line(p(-.46,-.003,.042*s),p(.204,.088,.048*s),.012,buff);
     for(let j=0;j<6;j++){
      const f=-.463+.064*j;
      line(p(f,.028,.02*s),p(f,.002,.061*s),.008,chestnut);
     }
    }
   }
  }
  if(bed&&a.y-a.bed<2*L){
   const dy=insectDisplayY(a,bed)-a.y;
   for(let i=first;i<out.length;i++)out[i].cy+=dy;
  }
  record?.(a,first,out.length);
 }
}

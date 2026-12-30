// Distances in body lengths, converted once per size. The shell constrains
// lateral flexion. The long whiptail has a mobile shoulder and pelvic girdle.
const frames=new WeakMap();
export function reptileFrame(a){
 const L=a.len*(a.sizeScale??1),old=frames.get(a);
 // The four stations of the early whiptail were at (.34 - s) * .92
 // for s = 0, .33, .67, 1. As the tail elongates the girdles move
 // together relative to total length. Keep the same feet and tail links.
 const young=a.speciesId==='racerunner'&&a.lifeStage==='juvenile';
 const t=young?Math.max(0,Math.min(1,(1-(a.growth??0))/.4)):0;
 const juvenile=t*t*(3-2*t);
 if(old?.length===L&&old.juvenile===juvenile)return old;
 const grow=(adult,hatchling)=>adult+(hatchling-adult)*juvenile;
 const turtle=a.speciesId==='diamondback-terrapin';
 function leg(side,rear,f,z,hip,w,up,l1,l2){
  return {side,rear,f:f*L,z:z*L*side,hip:hip*L,hipZ:w*L*side,up:up*L,
   l1:l1*L,l2:l2*L,pole:rear?1:-1,outward:side*.73,pair:rear?side:-side};
 }
 const feet=[-1,1].flatMap(side=>turtle?[
  leg(side,true,-.33,.259,-.291,.117,-.081,.131,.132),
  leg(side,false,.209,.246,.113,.117,-.081,.146,.141)
 ]:[
  leg(side,true,grow(-.176,-.334),grow(.148,.112),grow(-.139,-.264),grow(.044,.038),0,grow(.107,.064),grow(.115,.071)),
  leg(side,false,grow(.103,.297),grow(.125,.094),grow(.092,.246),grow(.041,.036),0,grow(.088,.056),grow(.096,.062))
 ]);
 const frame={feet,length:L,juvenile,reptile:true,passes:5,span:(turtle?.27:grow(.12,.27))*L,
  ...(turtle?{
   massFraction:.003,tailSpan:.124*L,root:-.389*L,lift:-.076*L,tailRadius:.022*L,links:3,
   bend:.54,stiffness:32,drag:12,friction:9,reach:.239*L,bodyRadius:.237*L,inertia:.062*L*L,
   stride:.118*L,clearance:.05*L,stepTime:.119,maxTurn:3.8,sole:.041*L,base:.188*L,
   webArea:.014*L*L,depth:.34*L,frontalArea:.08*L*L,planArea:.34*L*L
  }:{
   massFraction:.072,tailSpan:grow(.556,.33*.92)*L,root:grow(-.175,-.33*.92)*L,lift:0,tailRadius:.031*L,links:9,
   neck:grow(.112,.34*.92-.064),snout:grow(.078,.11),
   // The original tail was a single brown ellipsoid with radius .52
   // half widths. Its soft outer profile encloses the tapered links.
   tailProfile:juvenile?(t,r)=>r+juvenile*Math.max(0,
    .52*.5*(a.width??.13*a.len)*(a.sizeScale??1)*Math.sqrt(4*t*(1-t))-r):null,
   bend:.67,stiffness:28,drag:9,friction:11,reach:.103*L,bodyRadius:.057*L,inertia:.021*L*L,
   stride:.127*L,clearance:.038*L,stepTime:.049,maxTurn:9,sole:.009*L,base:.068*L,flexion:1
  })};
 if(a.speciesId==='green-anole'){
  // Narrow stance on stems and a raised neck. Keep the same landmarks
  // for grasping, jaw reach, impacts and drawing.
  for(const foot of feet)foot.z*=.66;
  Object.assign(frame,{base:.064*L,neck:.115,neckLift:.023,snout:.112,tailRadius:.025*L,bodyRadius:.048*L});
 }
 frames.set(a,frame);
 return frame;
}

// The lateral component is quadratic along the torso. Its tangent rotates
// the head and the tail base in opposite directions under asymmetric load.
export function axisPoint(a,f,up,z=0){
 const pitch=a.stride?.pitch??0,curve=a.stride?.flex?a.stride.flex/a.stride.length:0;
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),side=z+curve*f*f;
 return {x:a.x+f*c-side*s,y:a.y+up+f*Math.sin(pitch),z:a.z+f*s+side*c};
}

export function reptileHead(a){
 const frame=reptileFrame(a),L=frame.length,turtle=!!frame.webArea;
 const weight=a.gazeWeight??0;
 const f=turtle?.31:frame.neck;
 const base=axisPoint(a,f*L,(turtle?-.027:frame.neckLift??.006)*L);
 const yaw=a.yaw+Math.atan(2*f*(a.stride.flex??0))+(a.gazeYaw??0)*weight*.76;
 const tilt=a.stride.pitch+(turtle?.18:.055)+(a.gazePitch??0)*weight*.93;
 const dir={x:Math.cos(yaw)*Math.cos(tilt),y:Math.sin(tilt),z:Math.sin(yaw)*Math.cos(tilt)};
 const reach=(turtle?.109*(1-.91*(a.stride.tuck??0)):.064)*L;
 const along=d=>({x:base.x+d*dir.x,y:base.y+d*dir.y,z:base.z+d*dir.z});
 return {base,head:along(reach),nose:along(reach+(turtle?.118:frame.snout)*L),dir,yaw};
}

export function mouthContact(a,prey,length=(prey.len??prey.size??0)*(prey.sizeScale??1)){
 const {nose}=reptileHead(a);
 const reach=.045*reptileFrame(a).length+.5*length;
 return Math.hypot(nose.x-prey.x,nose.y-prey.y,nose.z-prey.z)<=reach;
}

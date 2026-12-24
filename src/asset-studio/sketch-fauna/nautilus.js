// Body lengths in the mantle frame. The same measurements locate the
// calcified whorl, flexible hood and aperture for the hand and the skin.
export const whorl=[.078,.137,0],radii=[.235,.226,.207];
export const hood=[.255,.092,0],hoodRadii=[.147,.158,.16];
export const opening=[-.232,-.116,0],crown=[-.051,.167,0];
const {sin,cos}=Math;
export function pupil(a,side){
 const gaze=a.gazeWeight||0;
 return [.347-.022*side*sin(a.gazeYaw||0)*gaze,.099+.024*sin(a.gazePitch||0)*gaze,.145*side];
}
export function eyePoint(a){
 const [f,h]=pupil(a,1),L=a.len*(a.sizeScale??1);
 return {x:a.x+L*f*cos(a.yaw),y:a.y+L*h,z:a.z+L*f*sin(a.yaw)};
}

// A resting bell has no arm beat. The skirt trails the local current.
// The last two joints have the greatest excursion. During landing the
// distal section folds forward onto the substrate before taking a stride.
export function arm(a,i){
 const held=a.carried,t=held?2.5*a.phase:a.gait;
 const m=a.mantle,step=held?0:m?.plant??+!!a.grounded;
 const move=held?1:Math.min(1,(a.speed??0)/.155);
 const s=(i-2)*.052,f=-.238+.067*cos(3*i);
 const stride=move*sin(t+i*2.4),toe=.092+.235*cos(i*1.27)+.112*stride;
 const wave=.084*sin(1.4*t+1.51*i)*(held?1:m?.effort??1);
 const x=held?0:m?.bendX??0,z=held?0:m?.bendZ??0;
 const drag=cos(a.yaw)*x+sin(a.yaw)*z,cross=cos(a.yaw)*z-sin(a.yaw)*x;
 const lift=held?0:m?.lift??0;
 const mix=(u,v)=>u+(v-u)*step;
 const point=(b,h,d,tx,ty,tz,w)=>[mix(b+w*drag,tx),mix(h+w*lift,ty),mix(d+w*cross,tz)];
 return [[f,-.122,s],
  point(f-.077,-.242,s*1.35,f-.053,-.262,s*1.36,.12),
  point(f+wave-.12,-.356,s*1.55,(f+toe)*.5,-.338+.045*stride,s*2.38,.51),
  point(f+wave-.196,-.41+.032*i,s*1.84,toe,-.36+.053*Math.max(0,stride),s*2.83,1)];
}

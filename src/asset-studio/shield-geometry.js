const {sin,cos,abs,sqrt,exp}=Math;
const ridge=(x,w)=>exp(-(x*x)/(w*w));

// Coordinates in body lengths (forward, up, lateral). The yaw inertia is
// in units of mass times length squared, about the walker's origin.
export const horseshoe={
 hinge:-.053,back:.224,tail:.415,tailMass:.026,inertia:.042,eye:[.115,.041,.143],mouth:[.074,-.068,0],
 // hip, neutral contact (forward and lateral), full reach, relative purchase
 pairs:[[.152,.041,.212,.116,.147,.76],[.115,.044,.155,.157,.169,.9],
  [.077,.047,.079,.183,.186,1],[.038,.045,.004,.186,.192,1],[-.002,.043,-.082,.168,.204,1.45]]
};

export function walkerPoint(a,x,y,z){
 const c=cos(a.yaw),s=sin(a.yaw),l=a.len*(a.sizeScale??1);
 return {x:a.x+l*(c*x-s*z),y:a.y+l*y,z:a.z+l*(s*x+c*z)};
}

// u runs across the plate, v back from the hinge. The two terminal
// projections beside the telson move with this same plate.
export function abdomen(u,v){
 const a=abs(u),t=v*v;
 const x=horseshoe.hinge-horseshoe.back*v+.022*t*a;
 const z=u*(.172-.014*v-.093*t);
 const y=-.028+(.07-.038*v)*sqrt(1-u*u)+(.015-.009*v)*ridge(u,.13)
  -.011*ridge(a-.41-.17*t,.089)+.003*cos(38*v)*a;
 return [x,y,z];
}
export function rear(w,[x,y,z]){
 const c=cos(w.hinge),s=sin(w.hinge),u=x-horseshoe.hinge,v=y+.013;
 return [horseshoe.hinge+u*c+v*s,v*c-u*s-.013,z];
}
export function projection(w,side,t){
 const [x,y,z]=abdomen(.66*side,1);
 return rear(w,[x-.045*t,y-.009*t,z+.005*t*side]);
}

export const spineRadius=.01;

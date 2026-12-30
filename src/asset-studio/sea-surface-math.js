// CPU counterparts of the marine surface shader for pointer rays.
// The covariance bounds the field. Normalized depth runs towards the eye.
const {abs,min,max,hypot}=Math;
export const meld=(a,b,k)=>min(a,b)-.25*max(0,k-abs(a-b))**2/k;
export function ellipsoid(x,y,z,l,w,h){
 const d=hypot(x/l,y/w,z/h);
 return d*(d-1)/max(.0001,hypot(x/l/l,y/w/w,z/h/h));
}

export function sectionDepth(distance,form,o,ray,a,b,c,rate,stride=0){
 const front=Math.sqrt(2.58-o.lengthSq());
 const scale=1/hypot(ray.x*a,ray.y*b,ray.z*c),tol=.00029;
 let depth=front,last=front,previous=0;
 for(let i=0;i<72&&depth>=-front;i++){
  const d=distance(form,a*(o.x+depth*ray.x),b*(o.y+depth*ray.y),-c*(o.z+depth*ray.z));
  if(d<tol)return stride&&d<0&&previous>0?depth+(last-depth)*(.35*tol-d)/(previous-d):depth;
  previous=d;last=depth;
  depth-=scale*max(stride,rate*d);
 }
 return -Infinity;
}

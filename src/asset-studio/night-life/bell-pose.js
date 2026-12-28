const {cos,sin}=Math;
export function bellPose(a){
 const yaw=a.yaw,pitch=a.bell?.pitch??0,L=a.len,R=.5*a.width;
 const c=cos(yaw),s=sin(yaw),p=cos(pitch),q=sin(pitch);
 const axis={x:c*p,y:q,z:s*p};
 const point=(f,h=0,w=0)=>({
  x:a.x+c*(f*p-h*q)-s*w,y:a.y+f*q+h*p,z:a.z+s*(f*p-h*q)+c*w
 });
 // Compress the skirt while retaining the thick forward muscle.
 const pulse=.5-.5*cos(a.phase);
 const skirt=R*(1-.205*pulse);
 const head=point(.36*L),mouth=point(.483*L,-R*.218);
 // Paired ocelli straddle the prolate hood just above the oral slit.
 const eye=side=>point(.421*L,.071*R,side*.346*R);
 const throat=point(.447*L,-.204*R);
 const root=side=>point(-.362*L,-.12*R,side*.61*skirt);
 const tangent=side=>({x:-axis.x*.98-s*side*.199,y:-axis.y*.98,z:-axis.z*.98+c*side*.199});
 return {axis,yaw,pitch,head,mouth,eye,throat,point,root,tangent,pulse,skirt};
}

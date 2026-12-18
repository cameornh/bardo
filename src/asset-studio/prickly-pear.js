import {Color,Vector3} from 'three';

// Two flattened, overlapping Gaussian volumes preserve the fleshy edge
// when the pad turns sideways. The same envelope places the bristles.
export function padSurface(mark,brush,lod,lobe){
 const axis=new Vector3(...mark.axis),normal=new Vector3(...mark.up);
 const side=axis.clone().cross(normal).normalize(),L=mark.length;
 const half=L*mark.width*.5,tint=new Color(mark.color);
 const point=(t,x=0,z=0)=>axis.clone().multiplyScalar(L*t)
  .addScaledVector(side,x).addScaledVector(normal,z+mark.curl*L*t*t);
 const sections=[[.37,.375,.79],[.64,.395,1]];
 for(const [t,r,w] of sections){
  const span=r*.83;
  lobe(point(t-span),point(t+span),half*w*.79,side,tint.clone().multiplyScalar(.83+.28*t),null,.055,.23);
 }
 if(lod||!brush)return;
 const straw=new Color('#e2cb85'),pit=new Color('#68502c');
 for(let row=0;row<7;row++){
  const t=.11+.134*row;
  for(let col=-2;col<=2;col++){
   const u=.39*(col+.5*(row%2))+.052*Math.sin(31*t+col*4);
   const v=t+.026*Math.sin(col*1.9+t*18);
   const depth=Math.max(...sections.map(([y,r,w])=>w*Math.sqrt(Math.max(0,1-((v-y)/r)**2-(u/w)**2))));
   if(depth<.26)continue;
   for(const sign of [-1,1]){
    const root=point(v,u*half,sign*half*.25*depth);
    const tip=root.clone().addScaledVector(normal,sign*brush.length*.084);
    const fade=.38+.46*(.5+.5*Math.sin(row*53+col*13));
    lobe(root,tip,.003,side,pit,null,.01,.86,fade);
    lobe(tip,tip.clone().addScaledVector(axis,.0038).addScaledVector(normal,sign*.0019),.0022,side,straw,null,.08,.8,fade);
   }
  }
 }
}

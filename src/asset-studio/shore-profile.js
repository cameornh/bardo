// Cross-section in material order, back to front. A thin jet projects from
// the crown, turns down, then doubles back over the hollow face. The far
// shoulder draws down into a trough before meeting undisturbed water.
const knots=[
 [-1,-1,0],[-.82,-.82,.035],[-.61,-.56,.20],[-.43,-.33,.49],[-.24,-.08,.85],
 [-.06,.23,1.10],[.10,.53,1.18],[.22,.78,1.10],[.31,.95,.89],[.38,1.03,.66],
 [.41,1.025,.61],[.45,.966,.66],[.51,.80,.82],[.57,.62,.86],[.63,.47,.77],
 [.69,.37,.55],[.76,.37,.28],[.82,.43,.07],[.90,.63,-.075],[1,1,-.15],
 [1.25,1.25,-.19],[1.65,1.65,-.10],[2,2,0]
];
export const PROFILE_SEGMENTS=384;
const step=3/PROFILE_SEGMENTS;
export const shoreProfile=new Float32Array((1+PROFILE_SEGMENTS)*4);
function tangent(j,k){
 if(j===0||j===knots.length-1)return k===1?1:0;
 return (knots[j+1][k]-knots[j-1][k])/(knots[j+1][0]-knots[j-1][0]);
}
for(let i=0,j=0;i<=PROFILE_SEGMENTS;i++){
 const q=-1+step*i;
 while(q>knots[j+1][0]&&j+2<knots.length)j++;
 const a=knots[j],b=knots[j+1],h=b[0]-a[0],t=(q-a[0])/h,t2=t*t;
 for(let k=1;k<=2;k++){
  const m=tangent(j,k),n=tangent(j+1,k),delta=b[k]-a[k];
  const v=a[k]+delta*t2*(3-2*t)+h*t*(1-t)*(m*(1-t)-n*t);
  const derivative=6*t*(1-t)*delta/h+m*(1-4*t+3*t2)+n*(3*t2-2*t);
  shoreProfile[i*4+k-1]=v-(k===1?q:0);
  shoreProfile[i*4+k+1]=derivative-(k===1?1:0);
 }
}
export function shoreProfilePoint(q){
 if(q<=-1||q>=2)return [0,0,0,0];
 const t=(q+1)/step,i=Math.floor(t),f=t-i;
 return Array.from({length:4},(_,k)=>shoreProfile[4*i+k]*(1-f)+shoreProfile[4*(i+1)+k]*f);
}

// Bounds on the reference coordinates AND forward displacement remain valid
// at every intermediate amplitude, including during jet impact.
function bounds(a,b){
 const node={a,b};
 if(b-a===1){
  node.min=Math.min(shoreProfile[4*a],shoreProfile[4*b]);
  node.max=Math.max(shoreProfile[4*a],shoreProfile[4*b]);
 }else{
  const mid=(a+b)>>1;node.left=bounds(a,mid);node.right=bounds(mid,b);
  node.min=Math.min(node.left.min,node.right.min);node.max=Math.max(node.left.max,node.right.max);
 }
 return node;
}
const tree=bounds(0,PROFILE_SEGMENTS);
function top(node,q,push,sample){
 const {a,b}=node;
 if(q<a*step-1+push*node.min||q>b*step-1+push*node.max)return -Infinity;
 if(node.left)return Math.max(top(node.left,q,push,sample),top(node.right,q,push,sample));
 const left=a*step-1+push*shoreProfile[4*a],right=b*step-1+push*shoreProfile[4*b];
 if(q<Math.min(left,right)||q>Math.max(left,right))return -Infinity;
 const f=right===left?0:(q-left)/(right-left);
 const height=shoreProfile[4*a+1]*(1-f)+shoreProfile[4*b+1]*f;
 return sample?sample((a+f)*step-1,height,left,right):height;
}
export function shoreTop(q,push,sample){
 const height=top(tree,q,push,sample);return Number.isFinite(height)?height:0;
}

// Hydrostatic displacement under a folded sheet. An overturning lip
// contributes only its thickness. Count shared endpoints once, with
// opposite signs on the forward and returning branches.
export function shoreColumn(q,push){
 let sum=0;
 top(tree,q,push,(_,height,left,right)=>{
  if(q<Math.max(left,right))sum+=right>left?height:-height;
  return height;
 });
 return sum;
}

// Rows above the parametric profile describe its upper, visible intersection
// from overhead. Both representations use the same horizontal jet displacement.
export const PROFILE_GAIN_STEPS=32,PROFILE_MAX_GAIN=1.5;
let atlas;
export function shoreProfileAtlas(){
 if(atlas)return atlas;
 const stride=(PROFILE_SEGMENTS+1)*4;
 atlas=new Float32Array(stride*(PROFILE_GAIN_STEPS+2));atlas.set(shoreProfile);
 for(let row=0;row<=PROFILE_GAIN_STEPS;row++){
  const push=PROFILE_MAX_GAIN*row/PROFILE_GAIN_STEPS;
  for(let i=0;i<=PROFILE_SEGMENTS;i++){
   const q=i*step-1,idx=(row+1)*stride+i*4;
   let upper=-Infinity,material=q;
   shoreTop(q,push,(ref,h)=>{if(h>upper){upper=h;material=ref;}return h;});
   const [,,dx,dy]=shoreProfilePoint(material);
   atlas[idx]=Math.max(-3,Math.min(3,dy/Math.max(.08,1+push*dx)));
   // The aerated roller starts behind the crown and wraps down its leading face.
   const t=Math.max(-1,Math.min(1,(material-.16)/.41));
   atlas[idx+1]=(1-t*t)**2;
   atlas[idx+2]=Number.isFinite(upper)?upper:0;
  }
 }
 return atlas;
}

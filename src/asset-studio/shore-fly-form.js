import {bodySize,pondhawkPose} from './pondhawk-body.js';
import {flyMouth} from './shore-fly.js';

const leg=[.035,.029,.021],dust=[.132,.123,.097],bristle=[.019,.015,.009];
const veins=[.055,.047,.031];
const windows=[[.27,.12],[.41,-.57],[.53,.43],[.69,-.32],[.83,.24]];

// One pair of membranous wings. Positions are fractions of body length.
// The mouth, abdomen and tarsi are those used by the motor and feeding test.
export function drawShoreFly(a,out,ellipse,span,density,distance){
 const L=bodySize(a),{point:p,head,tail,wing,legs}=pondhawkPose(a);
 const fine=distance<.44,near=distance<2.6;
 function line(u,v,r,c,flat=1,rough=.49,material='insect-chitin'){
  const e=span(out,...u,...v,L*r,...c,density,.035,0,flat,rough);
  if(e){e.micro=true;e.materialId=material;}
 }
 line(tail(.02),tail(.428),.13,a.color,.94);
 line(p(-.157,.024),p(.172,.039),.151,a.color,.96);
 line(head(-.059,.004),head(.146,-.013),.133,dust,.96);
 if(near){
  for(let i=0;i<4;i++){
   const t=.079+i*.083;
   line(tail(t),tail(t+.066),.129-.005*i*i,dust,.96);
  }
  line(head(.081,-.076),flyMouth(a),.033,leg);
  for(const {root,knee,foot} of legs){
   line(root,knee,.017,leg);
   line(knee,foot,.0098,leg);
  }
 }
 for(const side of [-1,1]){
  line(head(.046,.088,.103*side),head(.09,-.068,.113*side),.088,a.accent,.86,.2,'fauna-eye-gloss');
  if(fine){
   line(head(.123,.002,.045*side),head(.183,-.026,.062*side),.02,bristle);
   line(head(.17,-.019,.061*side),head(.237,.057,.083*side),.004,bristle);
   for(let i=0;i<5;i++){
    const x=.095-.047*i,y=.154-.9*x*x;
    line(p(x,y,.066*side),p(x-.046,y+.046,.083*side),.0045,bristle);
   }
   line(p(-.1,.017,.119*side),p(-.163,.042,.181*side),.011,dust);
   line(p(-.161,.042,.178*side),p(-.177,.05,.197*side),.022,[.49,.33,.131]);
  }
  const at=(t,w)=>wing(side,false,.037*t+.116*w,.736*t,.063);
  function film(t,w,rx,ry,c,thickness){
   const q=at(t,w),u=at(t+rx,w),v=at(t,w+ry);
   const e=ellipse(out,...q,...u.map((x,i)=>x-q[i]),...v.map((x,i)=>x-q[i]),thickness/ry,
    ...c,density*.68,.15,0,.25,0,.43);
   if(e){e.micro=true;e.materialId='insect-wing';}
  }
  // A continuous smoky membrane. The larger wing lobe has a 5%
  // minimum axial ratio, so the pigment must reach that surface.
  film(.5,0,.5,1,[.113,.1,.081],.05);
  if(!near)continue;
  if(fine)for(const [t,w] of windows)film(t,w,.045,.235,[.28,.255,.195],.062);
  for(const w of fine?[.94,.35,-.37,-.94]:[.91]){
   let q=at(0,0);
   for(let i=1;i<=8;i++){
    const t=i/8,next=at(t,w*Math.sqrt(4*t*(1-t)));
    line(q,next,w>.8?.006:.0043,veins,.85,.4,'insect-wing');q=next;
   }
  }
 }
}

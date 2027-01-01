import {hunterPose} from './pond-hunters.js';

const eye=[.013,.009,.006],ink=[.012,.019,.016],green=[.041,.081,.05],ochre=[.52,.266,.052];
const bark=[.144,.064,.023],reed=[.276,.143,.063],tan=[.392,.223,.092],umber=[.065,.028,.012];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// One surface in the live scene and the contact queries. Fine ridges,
// shell markings and the fringe on each oar merge at a distance.
export function hunterShape(a,out,span,pixels){
 const {point:p,head:h,legs,jaws}=hunterPose(a),L=a.size*(a.sizeScale??1);
 const beetle=jaws.length>0,limb=beetle?tan:reed;
 function part(x,y,r,color,flat=1){
  const row=span(out,...x,...y,L*r,...color,1,.014,+(a.y<a.surface),flat,color===eye?.16:beetle?.27:.43);
  if(row){row.micro=true;row.materialId=color===eye?'fauna-eye-gloss':'insect-chitin';}
 }
 if(beetle){
  part(p(-.4,-.018),p(.197,-.018),.228,ink,.53);
  part(p(-.417,.031),p(.179,.031),.251,ochre,.28);
  part(p(.072,.002),p(.301,.002),.204,ochre,.48);
  part(p(.069,.033),p(.293,.022),.19,green,.55);
  part(h(-.046),h(.128),.129,green,.76);
  for(const {root,elbow,tip} of jaws){
   part(root,elbow,.027,bark);
   part(elbow,tip,.017,umber);
  }
 }else{
  part(p(-.453),p(.21),.214,umber,.37);
  part(p(.081,.002),p(.306),.191,reed,.44);
  part(h(-.038),h(.144),.113,bark,.55);
  part(h(.148,-.015),h(.112,-.086),.022,umber);
  part(h(.112,-.086),h(-.03,-.091),.014,umber);
 }
 for(const side of [-1,1]){
  const b=(x,y,z)=>p(x,y,z*side),face=(x,y,z)=>h(x,y,z*side);
  if(beetle){
   part(face(.019,.042,.119),face(.114,.041,.113),.044,eye,1.19);
   part(face(.077,-.01,.111),face(.21,.012,.184),.008,bark);
   part(face(.21,.012,.184),face(.386,.04,.223),.0048,ochre);
   // Two domed wing cases, bordered at their outside edges.
   part(b(-.455,.048,.077),b(.139,.048,.077),.154,green,.69);
   if(pixels>21){
    // Follow elliptical sections of each wing case. Long strokes
    // would bridge the curve and reappear as spots in the middle.
    const groove=mix(green,ink,.53);
    for(let j=0;j<5;j++){
     const z=.024+j*.035;
     const curve=Math.sqrt(1-((z-.077)/.154)**2);
     const surface=t=>b(-.158+.383*curve*Math.sin(t),.048+.106*curve*Math.cos(t),z);
     for(let k=-4;k<3;k++)part(surface(k*.22),surface((k+1)*.22),.0037,groove,.85);
    }
   }
  }else{
   part(face(.012,.036,.108),face(.103,.032,.092),.044,eye,.95);
   part(b(-.404,.028,.042),b(-.593,.05,.019),.016,tan,.54);
   // The broad bases of the forewings overlap above the abdomen,
   // tapering into darker membranes behind the central shield.
   part(b(-.423,.048,.026),b(.129,.063,.104),.119,bark,.34);
   part(b(-.299,.082,.002),b(.143,.076,.134),.061,reed,.39);
   if(pixels>21){
    part(b(.11,.068,.154),b(.287,.047,.141),.022,tan,.42);
    for(let k=0;k<5;k++){
     const x=-.348+.066*k;
     part(b(x,.085,.027+.02*k),b(x+.089,.095,.068+.017*k),.007,tan,.6);
    }
    part(b(.145,.079,.13),b(-.068,.095,.002),.012,umber,.54);
    part(b(-.263,.073,.01),b(.134,.093,.109),.009,tan,.48);
    for(let j=0;j<6;j++){
     const x=-.392+.088*j,z=.224*Math.sqrt(1-((x+.094)/.465)**2);
     part(b(x,.029,z-.023),b(x+.046,.035,z+.002),.023,j%2?reed:tan,.68);
     part(b(x,.04,z-.034),b(x+.037,.068,z*.51),.0075,umber,.57);
    }
   }
  }
 }
 for(const [i,{root,knee,foot,tip,spread}] of legs.entries()){
  const hook=!beetle&&i%3===0,oar=spread!=null;
  part(root,knee,hook?.051:oar?.039:.023,limb,oar?.52:.85);
  part(knee,foot,hook?.035:oar?.027:.017,limb,.79);
  part(foot,tip,hook?.021:oar?.026:.011,hook?umber:bark,oar?.41:.81);
  if(pixels<24)continue;
  part(mix(root,knee,.79),mix(knee,foot,.16),hook?.028:.017,bark);
  if(hook)part(mix(foot,tip,.4),tip,.014,ink);
  if(!oar||pixels<49)continue;
  const origin=p(0),rake=p(-.026-.062*spread).map((x,j)=>x-origin[j]);
  for(let j=0;j<15;j++){
   const t=j/15,end=mix(foot,tip,t+.21-.14*spread);
   part(mix(foot,tip,t),end.map((x,k)=>x+rake[k]*(1-.5*t)),.0032,limb);
  }
 }
}

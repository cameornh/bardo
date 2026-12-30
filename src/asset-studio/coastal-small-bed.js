import {drawHorseshoe} from './horseshoe-crab.js';
import {drawSeahorse} from './seahorse-form.js';
import {drawPipefish} from './pipefish-form.js';
import {bedById} from './coastal-bed-stocks.js';
// Lengths in fractions of each animal's span. The camera changes only
// tessellation. A local tangent frame keeps appendages on the edited sand.
const {sin,cos,PI,hypot,atan2}=Math;
const cream=[.86,.73,.50],chalk=[.91,.85,.67],ochre=[.54,.30,.096],russet=[.30,.11,.035],ink=[.046,.024,.012];
const olive=[.25,.20,.068],horn=[.62,.49,.26],pearl=[.71,.65,.48];

function brittleStar(line,t,fine){
 const n=fine?28:12;
 for(let arm=0;arm<5;arm++){
  let x=0,y=0;
  const a=arm*2*PI/5;
  for(let j=0;j<n;j++){
   const u=(j+.5)/n,angle=a+.67*sin(8*u+arm*2.7)*u+.32*sin(4*u+arm)+.42*u*sin(4*u+t*.8+arm);
   const dx=cos(angle),dy=sin(angle),r=.0165-.012*u;
   const X=x+.465*dx/n,Y=y+.465*dy/n;
   line(x,y,r,X,Y,r,r,(j+arm)%5<2?russet:horn,.84);
   if(fine&&j>3){
    line(x-r*dy,y+r*dx,1.64*r,x+r*dy,y-r*dx,1.64*r,.0035*(1-.63*u),cream);
    for(const q of [-1,1])line(x,y,r,x-r*(.94*dx+1.97*q*dy),y+r*(1.97*q*dx-.94*dy),r*.58,.0029*(1-.67*u),horn);
   }
   x=X;y=Y;
  }
  for(const q of [-1,1]){
   const b=a+q*.19;
   line(.017*cos(b),.017*sin(b),.039,.061*cos(b),.061*sin(b),.028,.012,cream,.53);
  }
 }
 line(-.019,0,.026,.019,0,.026,.063,olive,.36);
 for(let i=0;i<5;i++){
  const a=i*2*PI/5;
  line(.024*cos(a),.024*sin(a),.045,.051*cos(a),.051*sin(a),.038,.018,horn,.39);
 }
 if(fine)for(let j=0;j<31;j++){
  const a=j*2.4,r=.053*Math.sqrt(j/31);
  line(r*cos(a),r*sin(a),.051-2.3*r*r,r*cos(a)+.003,r*sin(a),.051-2.3*r*r,.0046,j%3?horn:russet,.45);
 }
}

function ribbon(line,t,fine){
 const n=fine?64:23,phase=t*1.19;
 function spine(u){return [.41-.82*u,.084*sin(8.6*u+phase)+.038*sin(15*u+phase*.53)+.024*(1-u)**9*sin(3*t)];}
 const wine=[.31,.063,.033],copper=[.56,.163,.066];
 let [x,y]=spine(0);
 for(let j=0;j<n;j++){
  const u=(j+.5)/n,[X,Y]=spine((j+1)/n);
  const r=.026*(1-.62*u**4)*(1+.22*Math.exp(-((u-.044)**2)/.0007));
  line(x,y,.78*r,X,Y,.78*r,r,wine,.82);
  if(fine)line(x,y,1.54*r,X,Y,1.54*r,.29*r,copper,.36);
  if(j===0)for(const q of [-1,1]){
   const a=Math.atan2(Y-y,X-x);
   for(const k of [0,.016]){
    const U=x+k*cos(a)-q*.015*sin(a),V=y+k*sin(a)+q*.015*cos(a);
    line(U,V,.040,U+.002,V,.040,.0045,ink);
   }
  }
  x=X;y=Y;
 }
}

function sandHopper(line,t,fine){
 // A pale arched back, broad spade-like hind limbs and unequal antennae.
 const dip=.009*sin(2.2*t)-.014;
 for(let i=0;i<12;i++){
  const u=i/11,a=2.6*u-.78,x=.21*sin(a)-.086,z=.115+.139*cos(a)+dip;
  const r=.082-.046*u*u;
  line(x-.036*cos(a),0,z+.036*sin(a),x+.036*cos(a),0,z-.036*sin(a),r,i%3?chalk:pearl,1.05);
  if(fine)line(x,0,z+r*1.03,x+.009,0,z+r*1.03,.022*(1-.73*u),horn,.36);
  if(i>7)continue;
  for(const q of [-1,1]){
   const beat=.042*sin(6*t-i*.95+q),kick=i<4?-.056:.067;
   line(x,q*.032,z,x+kick,q*.105,z-.066,.024,cream);
   line(x+kick,q*.105,z-.066,x+2*kick+beat,q*.127,.034,i<4?.018:.033,pearl,.66);
   if(fine)for(let k=0;k<4;k++)line(x+2*kick+beat,q*(.106+.012*k),.037,x+2.48*kick+beat,q*(.116+.015*k),.011,.004,cream);
  }
 }
 for(const q of [-1,1]){
  for(let k=0;k<2;k++){
   const y=q*(.068+.053*k),x=-.47+.082*k;
   line(-.246,q*.034,.178,-.345,y,.153+.033*k,.013,pearl);
   line(-.345,y,.153+.033*k,x,y+.055*q,.065+.071*k+.015*sin(t*4),.010,cream);
  }
  line(.12,q*.019,.088,.238,q*.066,.058,.021,cream);
 }
}

function cerith(line,t,fine){
 const flesh=[.40,.32,.18];
 line(-.32,0,.047,.12,0,.047,.086,flesh,.56);
 for(const q of [-1,1]){
  line(-.29,0,.066,-.41,.083*q,.071,.037,horn,.65);
  line(-.369,.071*q,.084,-.506,q*(.12+.045*sin(t+q)),.112+.025*cos(t+q),.009,cream);
  line(-.392,.098*q,.087,-.405,.101*q,.092,.011,ink);
 }
 // Oblique spire with overlapping whorls, interrupted axial ribs and
 // darker spiral threads. Frontmost lip rests over the extended foot.
 const c=.897,s=.442;
 function shell(u,r,a){return [-.21+c*u-s*r*cos(a),r*sin(a),.198+s*u+c*r*cos(a)];}
 let start=-.026;
 for(let j=0;j<8;j++){
  const R=.171*.768**j,L=1.115*R,mid=start+.57*L;
  line(...shell(mid-L*.38,0,0),...shell(mid+L*.38,0,0),R,j%2?horn:cream,1,.42);
  if(fine){
   for(let k=0;k<17;k++){
    const a=k*2*PI/17+j*.51;
    line(...shell(mid-.36*L,.896*R,a-.105),...shell(mid+.30*L,.932*R,a+.105),.089*R,k%4?horn:ochre);
    for(const v of [-.245,.189]){
     const pos=mid+v*L,ring=R*Math.sqrt(1-(v*L/(.38*L+.42*R))**2);
     line(...shell(pos,ring,a),...shell(pos,ring,a+.277),.068*R,(k+2*j)%5<2?russet:cream);
    }
   }
  }
  start+=L*.94;
 }
 line(-.287,.105,.153,-.208,.112,.137,.104,cream,.84);
 line(-.301,.15,.133,-.225,.16,.136,.068,russet,.7);
}

// An asymmetrical pair of chelae, translucent tail fan and flexing swimmerets.
function ghostShrimp(line,t,fine){
 const flesh=[.84,.58,.42],shell=[.88,.76,.62],coral=[.67,.31,.18];
 const tail=u=>[-.04-.365*u,.08*u*u*sin(1.7*t),.065-.033*u+.022*sin(u*PI)];
 line(-.075,0,.079,.163,0,.087,.076,shell,.83);
 for(let i=0;i<7;i++){
  const u=i/7,[x,y,z]=tail(u),[X,Y,Z]=tail(u+1/7),r=.066-.03*u;
  line(x,y,z,X,Y,Z,r,i%2?flesh:shell,.80,.4);
  if(fine)line(x,y,z+.81*r,X,Y,Z+.81*r,.013,coral,.54);
  for(const q of [-1,1])line(x,y,z-.018,X-.007,Y+q*(r+.01*sin(t*3+i)),.014,.015,pearl,.55);
 }
 const [x,y,z]=tail(1);
 for(let j=-2;j<=2;j++)line(x,y,z,x-.073+.008*j*j,y+j*.035,.018,.023,shell,.35);
 for(const q of [-1,1]){
  const c=q===1?1:.52,gap=.017+.011*sin(2*t+q);
  line(.05,q*.04,.075,.16,q*.127,.066,.036*c,flesh);
  line(.16,q*.127,.066,.293,q*.115,.073,.058*c,shell,.9);
  for(const k of [-1,1]){
   line(.28,q*.115+k*.029*c,.075,.375,q*.106+k*.033*c,.073,.018*c,flesh);
   line(.375,q*.106+k*.033*c,.073,.413,q*.092+k*gap*c,.068,.011*c,coral);
  }
  for(let i=0;i<4;i++){
   const x=.05-.041*i,v=q*(.116+i*.008),f=.024*sin(t*3+i*.94+q);
   line(x,0,.06,x-.035,v,.051,.012,flesh);
   line(x-.035,v,.051,x-.064+f,v*1.3,.007,.008,shell);
  }
  line(.142,q*.024,.103,.19,q*.03,.117,.013,cream);
  line(.185,q*.03,.117,.195,q*.03,.117,.011,ink);
  for(const k of [0,1])line(.148,q*.022,.083,.47-.093*k,q*(.051+.14*k+.039*sin(t+q)),.138,.003,pearl);
 }
}

function clamWorm(line,t,fine){
 const n=fine?48:19,red=[.46,.128,.071],rose=[.68,.305,.186];
 const spine=u=>[.446-.887*u,.087*sin(8*u-t*1.4)+.031*sin(15*u-.85*t)];
 for(let j=0;j<n;j++){
  const u=j/n,[x,y]=spine(u),[X,Y]=spine(u+1/n),r=.028*(1-.66*u**3);
  const a=atan2(Y-y,X-x),c=cos(a),s=sin(a);
  line(x,y,r*.78,X,Y,.77*r,r,j%3?red:rose,.79,.44);
  if(fine)line(x,y,1.56*r,X,Y,1.56*r,.0055,russet,.49);
  for(const q of [-1,1]){
   const beat=.54+.4*sin(5*t-30*u+q),l=2.08*r;
   const P=x+l*(q*s+beat*c),Q=y+l*(-q*c+beat*s);
   line(x,y,r*.81,P,Q,r*.44,.45*r,rose,.68);
   if(fine)for(const k of [-1,1])line(P,Q,r*.45,P+r*(q*s+.45*k*c),Q+r*(-q*c+.45*k*s),.6*r,.09*r,cream);
   if(!j){
    line(x,y,r,x-.045*c+.023*q*s,y-.045*s-.023*q*c,.025,.006,ochre);
    line(x+.015*q*s,y-.015*q*c,.039,x+.015*q*s-.005*c,y-.015*q*c-.005*s,.039,.005,ink);
   }
  }
 }
}

function grassIsopod(line,t,fine){
 const moss=[.29,.34,.138],straw=[.66,.62,.30],kelp=[.156,.19,.058];
 line(-.38,0,.041,-.184,0,.059,.092,moss,.46);
 for(let i=0;i<8;i++){
  const x=.226-.062*i,r=.121-.034*((i-3)/4)**2;
  line(x,-r*.81,.069,x,r*.81,.069,.048,i%3?moss:kelp,.91,.37);
  if(fine)for(let j=-3;j<=3;j++){
   const y=r*j*.225,z=.108-.018*(j/3)**2;
   line(x-.021,y,z,x+.018,y,z,.012,j===0?straw:(i+j)%4?moss:olive,.46);
  }
  if(i===7)continue;
  for(const q of [-1,1]){
   const f=.031*sin(t*5+q-1.2*i),k=.012*(3-i);
   line(x,q*.07,.067,x+k,q*r*1.23,.052,.016,straw);
   line(x+k,q*r*1.23,.052,x+2*k+f,q*r*1.47,.01,.009,olive);
  }
 }
 line(.235,0,.06,.314,0,.052,.081,moss,.68);
 for(const q of [-1,1]){
  line(.277,q*.069,.077,.292,q*.067,.078,.019,ink);
  line(.294,q*.023,.05,.389,q*.05,.042,.012,straw);
  line(.389,q*.05,.042,.488,q*(.14+.044*sin(t*2+q)),.038,.007,olive);
 }
}

// The test is a flattened dome. Stagger spine roots on the surface instead
// of emitting a flat starburst. Leave five paired lanes for the tube feet.
function urchin(line,t,fine){
 const plum=[.237,.136,.171],sage=[.42,.48,.26],lime=[.64,.68,.406],bone=[.86,.814,.62];
 const n=fine?630:87;
 line(-.017,0,.227,.017,0,.227,.307,olive,.66,.94);
 for(let i=0;i<n;i++){
  const h=1.7*(i+.5)/n-.7,r=Math.sqrt(1-h*h);
  const a=i*2.39996323+.045*sin(i*71),c=cos(a),s=sin(a);
  const foot=cos(5*a+.5*h)>.91;
  const x=.317*r*c,y=.317*r*s,z=.26+.24*h;
  const reach=(foot?.123+.043*sin(3*t+i):.103+.048*sin(i*63)**2)*(1-.25*h*h);
  const lean=(foot?.058:.012)*sin(i*4.55+t*.6);
  const u=c*r-s*lean,v=s*r+c*lean,w=h*1.1;
  const R=fine?(foot?.007:.0105):.022;
  const base=i%4===0?plum:olive;
  if(fine)line(x-.049*u,y-.049*v,z-.049*w,x+.046*u,y+.046*v,z+.046*w,.021,foot?plum:base);
  const X=x+reach*u,Y=y+reach*v,Z=z+reach*w;
  line(x+.026*u,y+.026*v,z+.026*w,X,Y,Z,R,foot?plum:i%3===1?lime:i%7===4?bone:sage);
  if(fine&&(foot||i%3===1))line(X,Y,Z,X+.014*u,Y+.014*v,Z+.014*w,foot?.008:.005,bone);
 }
}

// A travelling contraction passes down a soft, bent body. Papillae are
// scattered over the back, with paired rows of walking feet underneath.
function cucumber(line,t,fine){
 const leather=[.27,.169,.074],tan=[.455,.32,.184],umber=[.15,.088,.045],sand=[.69,.559,.34];
 const n=fine?44:15;
 const center=u=>.053*sin(5.7*u-.54*t)+.021*cos(9*u+t*.7);
 for(let i=0;i<n;i++){
  const u=i/(n-1),x=.425-.852*u,y=center(u);
  const r=.124*(.55+.45*(1-(2*u-1)**6))*(1+.047*sin(22*u-2*t)+.023*sin(65*u));
  const h=.78*r,dx=.454/n;
  line(x-dx,y,h,x+dx,y,h,r,i%7===2?[.302,.195,.092]:leather,.71,.43);
  if(fine)for(let j=0;j<12;j++){
   const a=(j+.42*sin(72*i+5*j)-5.5)*.258;
   const c=cos(a),s=sin(a),b=sin(9.3*i+6.14*j)+.6*sin(i*.72-j);
   const X=x+.008*sin(i*27+j),Y=y+.994*r*s,Z=h+.81*r*c;
   const papilla=(j+3*i)%7===0,span=papilla?.015:.003;
   const paint=b>.59?umber:b<-1.23?sand:b<-.34?tan:leather;
   line(X,Y,Z,X+.006,Y+s*span,Z+c*span,papilla?.008:.009,paint,.53);
   if(papilla)line(X+.004,Y+s*.006,Z+c*.006,X+.007,Y+s*.021,Z+c*.021,.0045,sand);
  }
  if(i%2===0)for(const q of [-1,1]){
   const v=y+.69*q*r;
   line(x,v,.46*h,x+.017*sin(4*t-i*.8+q),v+q*.016,.006,.008,horn);
  }
 }
 for(let j=0;j<12;j++){
  const a=2*PI*j/12,k=.022+.009*sin(t*3+j);
  const y=center(0)+.062*cos(a),z=.035+.023*sin(a);
  line(.453,center(0)+.024*cos(a),.044,.478+k,y,z,.007,ochre);
  if(fine)for(const q of [-1,1])line(.476+k,y,z,.497+k,y+q*.01,z*.74,.006,cream);
 }
}

const anatomy={variegatedUrchins:urchin,seaCucumbers:cucumber,sandAmphipods:sandHopper,grassCeriths:cerith,brittleStars:brittleStar,ribbonWorms:ribbon,
 ghostShrimp,clamWorms:clamWorm,grassIsopods:grassIsopod};
export function drawSmallBed(p,bed,width,rows,ellipsoid,visibility){
 const species=bedById.get(p.speciesId);
 if(species.swimmer){
  // A water-column pose already has its physical height. The sand
  // displacement in the ground shader would offset it from its hull.
  const first=rows.length;
  const draw=species.upright?drawSeahorse:drawPipefish;
  draw(p,width,rows,ellipsoid,visibility);
  for(let i=first;i<rows.length;i++)rows[i].bedAligned=rows[i].micro=true;
  return;
 }
 if(species.walker)return drawHorseshoe(p,bed,width,rows,ellipsoid,visibility);
 const {x,z}=p,size=p.len*p.sizeScale,yaw=p.yaw+(species.reverse?PI:0),c=cos(yaw),s=sin(yaw);
 const grounded=bed&&!p.carried&&!p.falling&&p.refuge?.gap==null&&!p.coverGoal;
 const y=grounded?bed.height(x,z):p.y-.5*p.height*p.sizeScale;
 const step=.4*size;
 const dx=grounded?(bed.height(x+step,z)-bed.height(x-step,z))/(2*step):0;
 const dz=grounded?(bed.height(x,z+step)-bed.height(x,z-step))/(2*step):0;
 function line(u,v,h,U,V,H,r,color,thickness=1,overlap=.65){
  const X=.5*size*((u+U)*c+(v+V)*s),Z=.5*size*((u+U)*s-(v+V)*c);
  const ax=(U-u)*c+(V-v)*s,az=(U-u)*s-(V-v)*c,ay=H-h+dx*ax+dz*az;
  const l=hypot(ax,az)||1e-10,scale=size*(.5+overlap*r/hypot(ax,ay,az));
  const e=ellipsoid(rows,x+X,y+.5*size*(h+H)+dx*X+dz*Z,z+Z,
   ax*scale,ay*scale,az*scale,-az*r*size/l,0,ax*r*size/l,thickness,...color,visibility,.064,p.ashore?0:1,.65,0,0,0);
  if(e){e.micro=true;e.bedAligned=true;}
 }
 if(width<7)line(-.27,0,.032,.27,0,.032,.068,horn,.5);
 else anatomy[p.guild](line,p.carried?p.phase:p.gait,width>=64);
}

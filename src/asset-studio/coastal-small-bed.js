// Lengths in fractions of each animal's span. The camera changes only
// tessellation. A local tangent frame keeps appendages on the edited sand.
const {sin,cos,PI,hypot}=Math;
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

const anatomy={sandAmphipods:sandHopper,grassCeriths:cerith,brittleStars:brittleStar,ribbonWorms:ribbon};
export function drawSmallBed(p,time,bed,width,rows,ellipsoid){
 const {x,z,size,yaw,phase}=p,c=cos(yaw),s=sin(yaw),y=bed.height(x,z);
 const step=.4*size;
 const dx=(bed.height(x+step,z)-bed.height(x-step,z))/(2*step);
 const dz=(bed.height(x,z+step)-bed.height(x,z-step))/(2*step);
 function line(u,v,h,U,V,H,r,color,thickness=1,overlap=.65){
  const X=.5*size*((u+U)*c+(v+V)*s),Z=.5*size*((u+U)*s-(v+V)*c);
  const ax=(U-u)*c+(V-v)*s,az=(U-u)*s-(V-v)*c,ay=H-h+dx*ax+dz*az;
  const l=hypot(ax,az),scale=size*(.5+overlap*r/hypot(ax,ay,az));
  const e=ellipsoid(rows,x+X,y+.5*size*(h+H)+dx*X+dz*Z,z+Z,
   ax*scale,ay*scale,az*scale,-az*r*size/l,0,ax*r*size/l,thickness,...color,1,.064,1,.65,0,0,0);
  if(e){e.micro=true;e.bedAligned=true;}
 }
 if(width<7)line(-.27,0,.032,.27,0,.032,.068,horn,.5);
 else anatomy[p.s.pool](line,time+phase,width>=64);
}

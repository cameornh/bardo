import {pairedWings} from './paired-wings.js';
import {bodySize,pondhawkPose} from './pondhawk-body.js';
import {waspMouth} from './sand-wasp.js';

const black=[.019,.017,.013],brown=[.089,.055,.019],eye=[.057,.176,.095];
const ivory=[.84,.792,.546],yellow=[.84,.59,.144];
const {hypot,min,max}=Math;
export function drawSandWasps(sites,camera,limit,out,ellipse,span,record,outside,focalPixels){
 for(const a of sites){
  if(!a.present||a.alive===false||!a.buzz||outside?.(a))continue;
  const d=camera?hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(d>min(15,limit))continue;
  const start=out.length,L=bodySize(a),px=(focalPixels||700)*L/max(.0001,d);
  const {point:p,head:h,tail,wing,legs}=pondhawkPose(a),marked=px>8,fine=px>38;
  function line(u,v,r,c,flat=1,rough=.43){
   const e=span(out,...u,...v,L*r,...c,1,.011,0,flat,rough);
   if(e){e.micro=true;e.materialId=c===eye?'fauna-eye-gloss':'insect-chitin';}
   return e;
  }
  line(p(-.158,0),p(.164,.017),.143,black,.94);
  line(h(-.054,.001),h(.122,-.019),.134,black,.88);
  line(h(.084,.022),h(.134,-.074),.076,ivory);
  line(h(.116,-.076),waspMouth(a),.019,brown);
  line(tail(0),tail(.167),.052,black);
  const abdomen=line(tail(.082),tail(.502),.134,black,.92);
  if(abdomen)abdomen.bandPigment=ivory;
  for(const s of [-1,1]){
   line(h(.064,-.065,.097*s),h(.026,.093,.086*s),.067,eye,.94,.22);
   if(marked){
    line(h(.093,-.047,s*.062),h(.156,-.11,s*.021),.031,yellow);
    const elbow=h(.189,.097,.087*s),bend=h(.271,.139,.142*s);
    line(h(.111,.018,.05*s),elbow,.013,black);
    line(elbow,bend,.014,brown);
    line(bend,h(.343,.113,.169*s),.011,black);
    line(p(.083,.114,.065*s),p(.125,.006,.122*s),.019,ivory);
    line(p(-.056,-.006,.143*s),p(.044,.032,.136*s),.012,yellow);
    line(p(-.102,.088,.054*s),p(-.124,.072,.002*s),.018,ivory);
   }
   pairedWings(s,wing,ellipse,out,line,marked,fine);
  }
  if(marked)for(const {root,knee,foot} of legs){
   line(root,knee,.021,black);
   line(knee,foot,.014,yellow);
   if(fine)line(foot,foot.map((v,k)=>v+.23*(knee[k]-v)),.014,brown);
  }
  if(a.provision){
   const {l,w,h}=a.provision;
   line(p(-l/(2*L),-.18),p(l/(2*L),-.18),w/(2*L),brown,h/w);
   for(const s of [-1,1])line(p(.12*l/L,-.17),p(-.57*l/L,-.17,.49*s*w/L),w*.28/L,black,.34);
  }
  record?.(a,start,out.length);
 }
}

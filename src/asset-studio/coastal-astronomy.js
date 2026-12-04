import {Observer,Rotation_EQJ_HOR,Equator,Illumination,MoonPhase} from 'astronomy-engine';

const rad=Math.PI/180,longitude=-85.73;
const epoch=Date.UTC(2026,0,1);
export function lunarClockHours(c){
 return c.lunarHours??((c.dayOfYear-1)*24+c.solarHour);
}
// The studio has local solar hours, no civil time zone or daylight saving.
// Convert apparent solar noon to UTC with Spencer's equation of time.
export function utcHours(hours){
 const g=2*Math.PI*(hours-12)/(365*24);
 const minutes=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
 return hours-longitude/15-minutes/60;
}
export function skyDate(hours){return new Date(epoch+utcHours(hours)*3600000);}

// NOAA CO-OPS 8729210, metric amplitudes and Greenwich phase lags.
// Mean longitudes and leading Schureman nodal corrections. Separate the
// long-period seasonal anomaly from the astronomical flood/ebb rate.
export function panamaTide(utc,spinOffset=0,moonOffsetDeg=0){
 const d=(epoch-Date.UTC(2000,0,1,12))/86400000+utc/24;
 const t=15*((utc+spinOffset)%24),s=(218.31645+13.17639648*d+moonOffsetDeg)%360,h=(280.46646+.98564736*d)%360;
 const p=(83.35325+.11140353*d)%360,n=(125.04455-.05295377*d)*rad;
 const cn=Math.cos(n),sn=Math.sin(n),c2=Math.cos(2*n),s2=Math.sin(2*n);
 const k=1.006+.115*cn-.0088*c2,uk=-8.86*sn+.68*s2;
 const o=1.009+.187*cn-.015*c2,uo=10.8*sn-1.34*s2+.19*Math.sin(3*n);
 const m=1-.037*cn,um=-2.14*sn;
 const K=t+h+90+uk,O=t+h-2*s-90+uo,M=2*(t+h-s)+um;
 let height=0,rate=0;
 function term(a,argument,lag,speed){
  const angle=(argument-lag)*rad;
  height+=a*Math.cos(angle);rate-=a*speed*rad*Math.sin(angle);
 }
 term(.143*k,K,17,15.041069);
 term(.140*o,O,9,13.943036);
 term(.046,t-h-90,16.8,14.958931);
 term(.032*o,O-s+p,354.4,13.398661);
 term(.034*m,M,91,28.984104);
 term(.016,2*t,92.9,30);
 term(.007*m,M-s+p,104.5,28.43973);
 term(.010*m*m,2*M,314.1,57.968208);
 term(.008,t,102.1,15);
 term(.010,2*t-M,25.9,1.015896);
 term(.005*m*m,2*M-s+p,281.4,57.423834);
 term(.005*(1.024+.286*cn),2*(t+h)-17.7*sn,77.9,30.082138);
 // Local range is dominated by the tropic/equatorial (K1–O1) beat.
 const range=.5+.5*Math.cos((K-O-8)*rad);
 const stericM=.102*Math.cos((h-160.7)*rad)+.049*Math.cos((2*h-68.9)*rad);
 return {stericM,astroTideM:height,tideRateMPerHr:rate,springNeap:range};
}

// In Three's right-handed Y-up world, east is left when facing south.
// The inland vector is 25 degrees from +Z toward +X and bears 025 true.
export const northAngle=50*rad;
const nx=Math.sin(northAngle),nz=Math.cos(northAngle);
export function skyFrame(date,latitude,spinOffset=0){
 const observer=new Observer(latitude,((longitude+15*spinOffset)%360+540)%360-180,0);
 const matrix=Rotation_EQJ_HOR(date,observer).rot.flatMap(([north,west,up])=>[nx*north+nz*west,up,nz*north-nx*west]);
 return {observer,matrix};
}
export function equatorial(body,date,observer){
 const {vec,dist}=Equator(body,date,observer,false,true);
 return [vec.x/dist,vec.y/dist,vec.z/dist];
}
// Offset lunar longitude only. The calendar and sidereal sky keep their own time.
export function phaseOffsetDeg(c,targetDeg){
 const natural=MoonPhase(skyDate(lunarClockHours(c)));
 const offset=(targetDeg-natural+540)%360-180;
 return Math.abs(offset)<1e-9?0:offset;
}
export function coastalMoon(c,ecoHours=0){
 const date=skyDate(lunarClockHours(c)+ecoHours);
 const {observer,matrix:m}=skyFrame(date,c.latitude,c.spinOffset);
 let [x,y,z]=equatorial('Moon',date,observer);
 const offset=c.moonOffsetDeg??0;
 const phase=((MoonPhase(date)+offset+360)%360)/360;
 let illumination;
 if(offset){
  // Rotate in the J2000 ecliptic plane, preserving the Moon's latitude.
  const ce=Math.cos(23.43928*rad),se=Math.sin(23.43928*rad);
  const u=y*ce+z*se,v=z*ce-y*se;
  const co=Math.cos(offset*rad),si=Math.sin(offset*rad);
  const rotated=x*si+u*co;
  x=x*co-u*si;y=rotated*ce-v*se;z=rotated*se+v*ce;
  illumination=.5-.5*Math.cos(phase*2*Math.PI);
 }else illumination=Illumination('Moon',date).phase_fraction;
 const moonDirection=[0,1,2].map(i=>m[i]*x+m[i+3]*y+m[i+6]*z);
 return {moonDirection,illumination,phase};
}

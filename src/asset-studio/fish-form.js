// Local coordinates are fractions of total length, from snout to caudal tip.
// Silhouettes and diagnostic markings follow FWC's Florida saltwater profiles.
// The same sections drive the beach skin, fin roots and editable Studio sculpts.
const stations=[0,.028,.08,.155,.245,.34,.435,.535,.635,.72,.792,.842,.866];
const bronze=[.39,.269,.136],sable=[.205,.158,.105],steel=[.156,.192,.2],gold=[.58,.405,.085];
export const fishProfiles={
 'spotted-seatrout':{
  id:0,ratio:.59,eye:[.09,.031,.016],gill:.253,jaw:[.099,-.038],
  upper:[-.006,.029,.05,.073,.093,.103,.105,.099,.085,.062,.039,.046,.009],
  lower:[-.006,-.04,-.065,-.085,-.098,-.104,-.104,-.098,-.083,-.057,-.037,-.045,.009],
  back:[.070,.108,.073],flank:[.47,.49,.405],fin:bronze,tail:[.109,.997,.92,.987],
 },
 'spanish-mackerel':{
  id:1,ratio:.61,eye:[.081,.009,.015],gill:.176,jaw:[.09,-.028],
  upper:[.001,.014,.031,.053,.071,.079,.081,.076,.062,.04,.02,.013,0],
  lower:[.001,-.019,-.039,-.056,-.075,-.084,-.086,-.078,-.049,-.027,-.014,-.012,0],
  back:[.012,.086,.093],flank:[.39,.53,.53],fin:steel,tail:[.136,.884,.865,.998],
 },
 'southern-flounder':{
  id:2,ratio:.22,eye:[.087,.01,.017],gill:.228,jaw:[.081,-.056],flat:true,
  upper:[.005,.041,.072,.111,.152,.177,.183,.158,.113,.064,.046,.056,.002],
  lower:[.005,-.039,-.08,-.119,-.15,-.167,-.17,-.15,-.103,-.062,-.046,-.053,.002],
  back:[.082,.06,.033],flank:[.245,.176,.093],fin:sable,tail:[.118,1,.883,.945],
 },
 'red-drum':{
  id:3,ratio:.67,eye:[.073,.031,.014],gill:.237,jaw:[.081,-.042],
  upper:[-.011,.024,.056,.094,.119,.126,.126,.112,.082,.055,.037,.044,.002],
  lower:[-.011,-.048,-.062,-.078,-.091,-.097,-.096,-.084,-.065,-.046,-.037,-.045,.002],
  back:[.143,.065,.033],flank:[.58,.305,.137],fin:[.435,.175,.083],tail:[.107,.986,.908,1],
 },
 pompano:{
  id:4,ratio:.34,eye:[.066,-.012,.023],gill:.205,jaw:[.056,-.059],
  upper:[-.036,.027,.074,.119,.154,.177,.181,.146,.085,.042,.027,.029,0],
  lower:[-.036,-.076,-.097,-.115,-.135,-.153,-.161,-.145,-.089,-.044,-.027,-.03,0],
  back:[.073,.12,.106],flank:[.535,.595,.495],fin:gold,tail:[.186,.872,.856,1],
 },
 pinfish:{
  id:5,ratio:.4,eye:[.103,.031,.029],gill:.252,jaw:[.056,-.036],
  upper:[-.013,.018,.061,.116,.158,.177,.174,.142,.09,.053,.037,.04,0],
  lower:[-.013,-.047,-.082,-.116,-.144,-.156,-.15,-.125,-.083,-.053,-.037,-.04,0],
  back:[.055,.105,.082],flank:[.415,.465,.337],fin:gold,tail:[.152,.9,.875,1],
 },
 killifish:{
  id:6,ratio:.56,eye:[.113,.049,.031],gill:.243,jaw:[.052,.004],
  upper:[.039,.068,.091,.125,.147,.153,.14,.112,.081,.064,.06,.059,0],
  lower:[.039,-.027,-.071,-.121,-.151,-.155,-.134,-.099,-.067,-.056,-.055,-.057,0],
  back:[.044,.117,.115],flank:[.33,.36,.203],fin:[.44,.253,.071],tail:[.109,1,.93,.943],
 },
 baitfish:{
  id:7,ratio:.54,eye:[.083,.012,.026],gill:.195,jaw:[.151,-.034],
  upper:[0,.027,.044,.059,.073,.076,.075,.062,.044,.028,.019,.02,0],
  lower:[0,-.025,-.046,-.067,-.081,-.082,-.072,-.056,-.038,-.023,-.018,-.02,0],
  back:[.048,.13,.13],flank:[.365,.491,.474],fin:[.29,.38,.36],tail:[.107,.898,.913,1],
 },
};

// This swimmer drives its own tail joints, lips and median fin waves. Share
// the section solver without adding it to the rigid studio fish roster.
export const filefishProfile={
 id:8,ratio:.34,eye:[.267,.079,.042],gill:.344,jaw:[.052,-.121],
 upper:[-.122,-.087,-.021,.063,.156,.204,.212,.192,.139,.086,.049,.045,.002],
 lower:[-.122,-.153,-.16,-.166,-.191,-.225,-.198,-.165,-.124,-.076,-.041,-.042,.002],
 back:[.178,.139,.043],flank:[.56,.373,.105]
};
export const croakerProfile={
 id:9,ratio:.52,eye:[.099,.017,.021],gill:.241,jaw:[.065,-.046],
 upper:[-.065,.002,.052,.094,.134,.144,.136,.111,.083,.058,.04,.046,.002],
 lower:[-.065,-.084,-.098,-.106,-.112,-.112,-.105,-.093,-.073,-.054,-.041,-.046,.002],
 back:[.177,.128,.068],flank:[.625,.543,.445],fin:[.43,.242,.093],tail:[.103,1.004,.908,.976]
};
export const mulletProfile={
 id:10,ratio:.74,eye:[.092,.022,.0185],gill:.205,jaw:[.053,-.024],
 upper:[-.024,.026,.056,.078,.089,.094,.094,.088,.077,.062,.039,.044,.001],
 lower:[-.024,-.047,-.067,-.083,-.094,-.097,-.092,-.078,-.063,-.050,-.038,-.042,.001],
 back:[.063,.123,.112],flank:[.57,.634,.626],fin:[.237,.267,.224],tail:[.135,.889,.884,1]
};
// Compressed flanks, a high shoulder just behind the gill, one dorsal
// and a narrow peduncle leading into a strongly forked caudal fin.
export const menhadenProfile={
 id:11,ratio:.43,eye:[.103,.036,.026],gill:.254,jaw:[.095,-.027],
 upper:[.014,.057,.102,.135,.15,.147,.127,.096,.066,.045,.029,.038,.001],
 lower:[.014,-.053,-.101,-.134,-.138,-.13,-.111,-.088,-.062,-.045,-.03,-.04,.001],
 back:[.051,.141,.107],flank:[.66,.708,.65],fin:[.45,.382,.145],tail:[.151,.894,.862,1]
};
// Scaled sardine. Full breast, short snout, narrow tail stock.
export const sardineProfile={
 id:15,ratio:.427,eye:[.092,.025,.029],gill:.234,jaw:[.084,-.018],
 upper:[.012,.054,.088,.113,.124,.119,.102,.079,.052,.036,.026,.032,.001],
 lower:[.012,-.059,-.097,-.122,-.122,-.111,-.089,-.068,-.047,-.035,-.026,-.033,.001],
 back:[.032,.167,.162],flank:[.662,.726,.737],fin:[.376,.465,.364],tail:[.139,.892,.853,1]
};
// Spot. Deep shoulder above a short, downturned snout, single black
// opercular mark, two unequal dorsals and a shallow fork.
export const spotProfile={
 id:12,ratio:.45,eye:[.108,.024,.024],gill:.231,jaw:[.06,-.046],
 upper:[-.06,.014,.071,.126,.157,.158,.139,.112,.081,.056,.042,.048,.004],
 lower:[-.06,-.085,-.112,-.131,-.137,-.132,-.118,-.094,-.069,-.049,-.042,-.046,.004],
 back:[.081,.148,.154],flank:[.659,.675,.613],fin:[.502,.372,.125],tail:[.12,.948,.916,.993]
};
// The paired long fin fringes follow the flat body. A tapered caudal
// fan and the three pigment rings distinguish this species at a distance.
const gulfOutline=[0,.042,.08,.12,.15,.181,.19,.154,.099,.059,.041,.048,0];
export const gulfFlounderProfile={
 // Mirror about the swimming spine. Keep the feeding reach at the snout.
 id:13,ratio:.207,eye:[.11,0,.019],gill:.216,jaw:[.084,0],flat:true,
 upper:gulfOutline,lower:gulfOutline.map(y=>-y),
 back:[.139,.089,.052],flank:[.362,.266,.136],fin:[.36,.263,.149],tail:[.112,1.006,.868,.941]
};
export const bluefishProfile={
 id:14,ratio:.575,eye:[.089,.021,.018],gill:.213,jaw:[.135,-.033],
 upper:[.004,.028,.050,.076,.098,.106,.103,.089,.069,.045,.025,.019,0],
 lower:[.004,-.028,-.057,-.085,-.099,-.103,-.098,-.083,-.063,-.044,-.026,-.019,0],
 back:[.017,.113,.137],flank:[.414,.576,.608],fin:[.118,.187,.211],tail:[.139,.908,.882,1]
};
const drawingProfiles={...fishProfiles,bluefish:bluefishProfile,'gulf-flounder':gulfFlounderProfile,spot:spotProfile,'scaled-sardine':sardineProfile,'gulf-menhaden':menhadenProfile,'atlantic-croaker':croakerProfile,'striped-mullet':mulletProfile};
export const sectionProfiles=[...Object.values(fishProfiles),filefishProfile,croakerProfile,mulletProfile,menhadenProfile,spotProfile,gulfFlounderProfile,bluefishProfile,sardineProfile];

// Piecewise quadratics in squared radius allow exact ray intersections, including
// head-on views. Match the slope at the midpoint of each pair of adjacent spans.
const slope=(p,i)=> (p[Math.min(i+1,p.length-1)]-p[Math.max(i-1,0)])/
 (stations[Math.min(i+1,p.length-1)]-stations[Math.max(i-1,0)]);
for(const p of sectionProfiles){
 const r2=p.upper.map((y,i)=>((y-p.lower[i])*.5)**2);
 p.height=Math.max(...p.upper,...p.lower.map(y=>-y));
 p.sections=stations.map((u,i)=>{
  const span=stations[i+1]-u;
  const curve=i===stations.length-1?0:(slope(r2,i)-slope(r2,i+1))*span*.5;
  return [u,(p.upper[i]+p.lower[i])*.5,r2[i],Math.max(curve,-.86*(r2[i]+(r2[i+1]||0)))];
 });
}
export function fishSection(p,u){
 u=Math.min(stations.at(-1),Math.max(0,u));
 const j=Math.max(1,stations.findIndex(x=>x>=u));
 const [a,m,r,b]=p.sections[j-1],[z,n,s]=p.sections[j],t=(u-a)/(z-a);
 return [m+(n-m)*t,Math.sqrt(Math.max(0,r+(s-r+b*(1-t))*t))];
}

const limitBend=(v,w)=>w*Math.tanh(v/w);
const bendLimits=[.032,.067,.123,.193];
const bezier=([a,b,c,d],t)=>a*(1-t)**3+3*t*(1-t)*((1-t)*b+t*c)+d*t**3;
const tangent=([a,b,c,d],t)=>3*((b-a)*(1-t)**2+2*(c-b)*t*(1-t)+(d-c)*t*t);
const scale=(v,s)=>[v[0]*s,v[1]*s,v[2]*s];
const plus=(v,w)=>[v[0]+w[0],v[1]+w[1],v[2]+w[2]];
const delta=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];

// Fins are fine membranes between two cubic margins. Long fins run aft.
// Swept sickles and the two halves of the caudal fan run out from the spine.
function finPlan(p){
 const fins=[];
 const longitudinal=(name,a,b,root,edge,color=p.fin)=>fins.push({name,a,b,root,edge,color});
 const span=(name,a,b,root,edge,color=p.fin)=>fins.push({name,a,b,root,edge,color,across:true});
 const [height,notch,lead,tip]=p.tail;
 for(const side of [1,-1]){
  const fork=notch<.92;
  span(side>0?'tail-up':'tail-dn',-side*.0015,side*height,
   [p.flat?.755:.768,fork?.815:.849,lead,tip],
   p.id===9?[notch,1.009,.999,tip]:[notch,fork?notch-.009:Math.min(1.035,notch+.011),fork?tip-.063:tip+.018,tip],p.id===1?[.108,.115,.103]:p.fin);
 }
 switch(p.id){
  case 14:
   longitudinal('dorsal-fin',.294,.475,[.085,.094,.086,.079],[.099,.182,.136,.087]);
   for(const sign of [1,-1]){
    longitudinal(sign>0?'soft-dorsal':'anal-fin',sign>0?.456:.487,.792,
     [.08,.062,.033,.016].map(y=>sign*y),[.091,.196,.079,.031].map(y=>sign*y));
   }
   break;
  case 15:
   longitudinal('dorsal-fin',.397,.584,[.081,.078,.052,.029],[.117,.252,.13,.059]);
   longitudinal('anal-fin',.59,.775,[-.035,-.026,-.018,-.012],[-.061,-.116,-.073,-.036]);
   break;
  case 11:
   longitudinal('dorsal-fin',.399,.593,[.126,.107,.077,.049],[.136,.317,.147,.063]);
   longitudinal('anal-fin',.573,.751,[-.067,-.045,-.031,-.028],[-.067,-.155,-.087,-.043]);
   break;
  case 10:
   longitudinal('dorsal-fin',.374,.50,[.086,.088,.083,.075],[.09,.258,.118,.081]);
   longitudinal('soft-dorsal',.606,.75,[.071,.059,.042,.037],[.072,.205,.092,.048]);
   longitudinal('anal-fin',.603,.748,[-.056,-.055,-.045,-.036],[-.067,-.174,-.108,-.043]);
   break;
  case 0:case 3:case 9:case 12:{
   const h=p.id===12?.154:p.id===9?.14:p.id===3?.123:.101;
   longitudinal('dorsal-fin',.3,.486,[.08,.087,.086,.079],[h,h+.158,h+.064,h-.008],sable);
   longitudinal('soft-dorsal',.465,.79,[.079,.052,.018,.033],[h-.006,h+.105,.111,.038],sable);
   longitudinal('anal-fin',.57,.744,[-.075,-.06,-.03,-.047],[-.078,-.147,-.188,-.045]);
   break;
  }
  case 1:
   longitudinal('dorsal-fin',.216,.44,[.059,.064,.065,.076],[.064,.177,.071,.078],[.018,.028,.033]);
   for(const s of [1,-1]){
    span(s>0?'soft-dorsal':'anal-fin',s*.058,s*.16,[.424,.455,.476,.518],[.568,.497,.496,.518]);
    for(let j=0;j<8;j++){
     const u=.55+j*.033,[m,r]=fishSection(p,u),h=m+s*r;
     longitudinal('finlet',u,u+.042,[h-s*.013,h-s*.023,h-s*.022,h-s*.018],
      [h-s*.003,h+s*.032,h+s*.002,h-s*.01],s>0?sable:steel);
    }
   }
   break;
  case 13:
   for(const s of [1,-1]){
    longitudinal(s>0?'dorsal-fin':'anal-fin',.043,.79,
     [.034,.143,.135,.032].map(v=>v*s),[.048,.316,.316,.046].map(v=>v*s));
   }
   // Vertical station runs from the buried base out to the rounded
   // rim. These cubics trace the forward and aft margins of the fan.
   fins.push({name:'pectoral',upright:true,rays:11,a:.026,b:.151,
    root:[.383,.377,.357,.441],edge:[.411,.475,.525,.441],color:p.fin});
   break;
  case 2:
   longitudinal('dorsal-fin',.042,.79,[.04,.149,.142,.036],[.045,.326,.326,.047]);
   longitudinal('anal-fin',.177,.786,[-.099,-.14,-.115,-.033],[-.114,-.303,-.27,-.044]);
   break;
  case 4:
   for(const s of [1,-1]){
    span(s>0?'dorsal-fin':'anal-fin',s*.135,s*.282,[.367,.408,.464,.564],[.609,.498,.502,.564],s>0?sable:gold);
    longitudinal('soft-ray',.453,.754,[.12,.094,.03,.024].map(v=>v*s),[.197,.173,.094,.031].map(v=>v*s),s>0?sable:gold);
   }
   break;
  case 5:
   longitudinal('dorsal-fin',.21,.729,[.113,.126,.084,.032],[.141,.296,.245,.045],sable);
   longitudinal('anal-fin',.49,.71,[-.11,-.072,-.046,-.037],[-.12,-.23,-.155,-.053]);
   break;
  case 6:
   longitudinal('dorsal-fin',.418,.735,[.103,.076,.051,.048],[.126,.279,.197,.054]);
   longitudinal('anal-fin',.51,.733,[-.085,-.056,-.04,-.05],[-.093,-.18,-.167,-.049]);
   break;
  default:
   longitudinal('dorsal-fin',.408,.595,[.048,.049,.045,.041],[.062,.185,.103,.045]);
   longitudinal('anal-fin',.53,.772,[-.044,-.037,-.017,-.017],[-.05,-.103,-.048,-.018]);
 }
 if(!p.flat)longitudinal('pelvic',.282,p.id===1?.337:.399,[-.053,-.066,-.052,-.05],
  [p.lower[4]+.015,p.lower[5]-.045,p.lower[5]-.11,p.lower[5]+.005]);
 if(!fins.some(f=>f.upright))for(const side of p.flat?[1]:[-1,1]){
  const a=p.gill-.014,b=a+(p.id===4?.191:.154);
  const up=p.flat?.063:p.id===1?.01:-.007;
  fins.push({name:side<0?'pec-l':'pec-r',side,a,b,root:[-.019,-.06,up-.048,up-.017],
   edge:[.006,.016,up+.023,up-.017],color:p.id===4||p.id===1?steel:p.fin});
 }
 return fins.map(f=>{
  const low=Math.min(...f.root,...f.edge),high=Math.max(...f.root,...f.edge);
  const w=(high-low)*.5,c=(high+low)*.5;
  const norm=x=>(x-c)/w;
  return {...f,w,c,lo:f.root.map(norm),hi:f.edge.map(norm)};
 });
}
for(const profile of Object.values(drawingProfiles))profile.fins=finPlan(profile);

function fishFrame(a,L){
 const p=drawingProfiles[a.speciesId],yaw=a.bodyYaw??a.yaw,phase=a.fishSpine?.swimPhase??a.phase??0;
 const x=Math.cos(yaw),z=Math.sin(yaw),bank=(a.roll||0)-(p.flat?Math.PI*.5:0);
 const up=[-z*Math.sin(bank),Math.cos(bank),x*Math.sin(bank)];
 const side=[-z*Math.cos(bank),-Math.sin(bank),x*Math.cos(bank)];
 const aft=[-x,0,-z],origin=[a.x,a.y,a.z],wet=a.state==='stranded'?0:p.id===6?.35:1;
 const nodes=a.fishSpine?.nodes;
 // Approximate the solved spine by a cubic. Bending the flatfish in its
 // dorsal plane keeps the broad side level on the sand. One shared curve
 // positions all the fin bases, so changing detail never changes the pose.
 const bend=nodes?nodes.map((n,i)=>limitBend(n.offset/L,bendLimits[i])):
  [0,.008*Math.sin(phase-1.4),.036*Math.sin(phase-.7),.123*Math.sin(phase)];
 if(p.flat)for(let i=0;i<4;i++)bend[i]*=-1;
 const at=(u,h=0,w=0)=>{
  const b=bezier(bend,u);
  return plus(plus(origin,scale(aft,L*(u-.423))),plus(scale(up,L*(h+(p.flat?b:0))),scale(side,L*(w+(p.flat?0:b)))));
 };
 return {at,p,phase,origin,up,side,aft,bend,wet};
}

// Apply the final nose-down rotation from pitchFishLobes to the same
// bent centreline used to draw the fish, including flatfish.
export function fishPose(a){
 const L=(a.len??2*a.size)*(a.sizeScale??1),{at,p}=fishFrame(a,L);
 const fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
 const c=Math.cos(a.pitch||0),s=-Math.sin(a.pitch||0);
 const world=([x,y,z])=>{
  const along=(x-a.x)*fx+(z-a.z)*fz,up=y-a.y;
  const shift=along*(c-1)-up*s;
  return {x:x+fx*shift,y:a.y+along*s+up*c,z:z+fz*shift};
 };
 return {p,L,at:(u,h,w)=>world(at(u,h,w))};
}

export function fishHead(a){
 const {at,p,L}=fishPose(a);
 const eye=at(p.eye[0],p.eye[1],p.flat?fishSection(p,p.eye[0])[1]*p.ratio:0);
 return {eye,lip:at(0,p.upper[0]),radius:.5*p.jaw[0]*L};
}

export function drawCoastalFish(out,a,L,density,dist,oval){
 const {at,p,phase,origin,up,side,aft,bend,wet}=fishFrame(a,L);
 const make=(pos,axis,cross,thick,tint,tag,frame,mate,name)=>{
  const metal=tag[3]===-7?0:tag[3]===-6?.026:p.flat?.007:.087;
  const e=oval(out,...pos,...axis,...cross,thick/Math.hypot(...cross),...tint,density,.05,wet,.31,metal,0,.018);
  if(e){e.micro=true;e.fish={tag,frame,mate,name};}
 };
 const swing=Math.max(...bend.map(Math.abs));
 const height=p.height+(p.flat?swing:0),width=p.height*p.ratio+(p.flat?0:swing);
 make(plus(origin,scale(aft,.01*L)),scale(aft,-.45*L),
  scale(up,L*height),L*width,p.flank,[p.id,L,p.ratio,-5],bend,[...p.back,p.id===11||p.id===15?(a.gape??0):(a.rank??.5)+(a.sex==='M'?2:0)],'body');
 if(dist>17)return;
 for(const f of p.fins){
  const tail=f.name.startsWith('tail-');
  if(!tail&&(dist>8||(dist>3.8&&(f.side||f.name==='finlet'||f.name==='pelvic'))))continue;
  let a0,a1,b0,b1,lo=f.lo,hi=f.hi;
  if(f.upright){
   // Erect in the tangent plane at its short attachment. The distal
   // rim can sweep aft but the whole fan stays in the plane of symmetry.
   const u=(f.root[0]+f.edge[0])*.5;
   const along=scale(plus(aft,scale(up,tangent(bend,u))),L);
   const offset=scale(along,f.c-u);
   a0=plus(at(u,0,f.a),offset);a1=plus(at(u,0,f.b),offset);
   b0=delta(a0,scale(along,f.w));b1=plus(a0,scale(along,f.w));
  }else if(f.across){
   a0=at(f.c,f.a);a1=at(f.c,f.b);b0=at(f.c-f.w,0);b1=at(f.c+f.w,0);
  }else{
   const root=f.side?fishSection(p,f.a)[1]*p.ratio:0;
   const s=f.side||0,flare=s*(.042+.022*Math.sin(phase+s));
   a0=at(f.a,f.c,s*root*.88);a1=at(f.b,f.c,s*root+flare);
   b0=at(f.a,f.c-f.w);b1=at(f.a,f.c+f.w);
   if(p.flat){
    // The flounder's long fringes bend in the same plane as the
    // spine. Add its exact cubic residual relative to the fin chord.
    const du=f.b-f.a,dy=bezier(bend,f.b)-bezier(bend,f.a);
    const l=(du*tangent(bend,f.a)-dy)/(3*f.w),r=(dy-du*tangent(bend,f.b))/(3*f.w);
    const pad=1+Math.max(Math.abs(l),Math.abs(r));
    const swept=([a,b,c,d])=>[a/pad,(b+l)/pad,(c+r)/pad,d/pad];
    lo=swept(lo);hi=swept(hi);
    b0=at(f.a,f.c-f.w*pad);b1=at(f.a,f.c+f.w*pad);
   }
  }
  const kind=tail?1:f.side?2:f.across?3:f.upright?5:4;
  const rays=f.rays??(tail?13:f.side?12:p.flat?73:f.name==='finlet'?3:Math.round((f.b-f.a)*71));
  make(scale(plus(a0,a1),.5),scale(delta(a1,a0),.5),scale(delta(b1,b0),.5),L*.0027,
   p.id===6&&a.sex!=='M'?sable:f.color,[p.id,kind,rays,-6],lo,hi,f.name);
 }
 if(dist>5)return;
 // Raised corneas, both on the eyed side in the flatfish. The iris and
 // pupil are painted around the local pole and inherit the lens normal.
 for(const s of [-1,1]){
  const [u,h,r]=p.eye, y=h+(p.flat?s*.029:0), [m,radius]=fishSection(p,u);
  const lateral=Math.sqrt(Math.max(0,radius**2-(y-m)**2))*p.ratio;
  make(at(u,y,(p.flat?1:s)*(lateral-(p.flat?.1:.21)*r)),scale(aft,-r*L),scale(up,r*.93*L),
   r*L*(p.flat?.74:.6),[.41,.266,.082],[p.id,p.flat?1:s,0,-7],p.flat&&p.id>=9?
    [.32*Math.cos(a.gazeYaw??0)*Math.cos(a.gazePitch??0)*(a.gazeWeight??0),-.32*Math.sin(a.gazeYaw??0)*(a.gazeWeight??0),0,0]:p.id>=9?
    [.24*Math.cos(a.gazeYaw??0)*(a.gazeWeight??0),.28*Math.sin(a.gazePitch??0)*(a.gazeWeight??0),0,0]:[0,0,0,0],[0,0,0,0],'eye');
 }
}

// The editable examples use clay and mounted strokes, sharing the wild
// animal's stations and fin outlines. Work above the editor's minimum brush
// size, then undo that magnification on the part, retaining placement scale.
export function sculptFish(p,body,stamp,mount){
 const length=p.id===4?.33:p.id===5?.31:p.id===6?.28:.34;
 const detail=4.2,L=length*detail,datum=p.flat?.041:.225;
 body.transform.scale=body.transform.scale.map(s=>s/detail);
 const point=(u,y,w=0)=>p.flat?[-y*L,(datum+w)*L,(.44-u)*L]:[w*L,(datum+y)*L,(.44-u)*L];
 const sculpt=(mode,mat,u,y,w,du,h,d,blend=.009)=>{
  const size=p.flat?[h,d,du]:[d,h,du];
  stamp('sphere',mode,point(u,y,w),scale(size,L),mat,blend*L);
 };
 const top=p.flat?'scallop-shell':p.id===3?'drum-copper':p.id===6?'killifish-blue':'fish-dorsum';
 const fin=p.id===4||p.id===5?'pompano-gold':p.id===0?'mole-crab-shell':top;
 for(let i=1;i<stations.length-1;i++){
  const u=stations[i],[y,h]=fishSection(p,u);
  const radius=Math.min(u,.869-u,1.38*Math.max(u-stations[i-1],stations[i+1]-u));
  sculpt('add',top,u,y,0,radius,h,h*p.ratio,.013);
 }
 for(const u of [.077,.16,.265,.39,.515,.625,.73,.807]){
  const [y,h]=fishSection(p,u);
  if(p.flat)sculpt('paint','crab-speckle-cream',u,y,-h*.291,.13,h*1.46,h*.268,0);
  else{
   sculpt('paint','fish-silver',u,y-h,0,.148,h*1.27,h*p.ratio*1.8,0);
   if(p.id===4)sculpt('paint',fin,u,y-h*1.44,0,.139,h*.72,h*p.ratio*1.49,0);
  }
 }
 const ink='gull-hood-black';
 if(p.id===0||p.flat){
  for(let i=0;i<(p.flat?36:24);i++){
   const u=(p.flat?.127:.376)+(p.flat?.638:.445)*((i*.618)%1);
   const [y,h]=fishSection(p,u),v=Math.sin(i*15.95),r=p.flat?.019+.009*v:.010+.002*v;
   sculpt('paint',p.flat&&i%3?'mole-crab-shell':ink,u,y+h*(p.flat?.88*v:.45+.389*v),
    p.flat?h*.207:0,r,r,p.flat?.015:h,0);
  }
 }
 if(p.id===3)sculpt('paint',ink,.805,.016,0,.017,.017,.05,0);
 if(p.id===5)sculpt('paint',ink,.271,.051,0,.024,.024,.082,0);
 if(p.id===5||p.id===6)for(let u=.306;u<.789;u+=.094){
  const [y,h]=fishSection(p,u);
  sculpt('paint','fish-dorsum',u,y+h*.35,0,.018,.972*h,h*.74,0);
 }
 for(const s of [-1,1]){
  const [u,y,r]=p.eye,[m,h]=fishSection(p,u),v=y+(p.flat?s*.029:0);
  const w=Math.sqrt(h*h-(v-m)**2)*p.ratio*(p.flat?1:s);
  sculpt('add','fauna-eye-gloss',u,v,w,r,r,r*.77,.001);
 }
 const normal=p.flat?[0,1,0]:[1,0,0];
 for(const f of p.fins){
  const tail=f.name.startsWith('tail-');
  if(f.side||tail){
   const sign=f.b>0?1:-1;
   const base=f.side?point(f.a,-.013,f.side*fishSection(p,f.a)[1]*p.ratio):point(.817,sign*.016);
   const fan=p.tail[1]>.92;
   const end=f.side?point(f.b,-.024,f.side*(p.height*p.ratio+.058)):point(p.tail[3],f.b*(fan?.89:1));
   const axis=delta(end,base),span=Math.hypot(...axis);
   mount(body,f.name,base,scale(axis,1/span),f.side?(p.flat?[1,0,0]:[0,1,0]):normal,span,
    f.side?.218:fan?.153:.129,0,fin,'ribbon',fan?1.6:.95,f.side?.64:fan?.35:.7);
   if(tail&&fan&&sign>0){
    for(let j=-2;j<=2;j++){
     const h=j/3;
     const start=point(.849,.012*h),tip=point(p.tail[1]+(p.tail[3]-p.tail[1])*h*h,p.tail[0]*h);
     const ray=delta(tip,start),len=Math.hypot(...ray);
     mount(body,j===0?'tail-mid':'tail-ray-'+(j+2),start,scale(ray,1/len),normal,len,.201,0,fin,'ribbon',1.75,.34);
    }
   }
   continue;
  }
  // A sampling of the membrane forms a continuous editable root.
  const n=p.flat?13:6;
  for(let j=0;j<n;j++){
   const t=(j+.5)/n,section=f.upright?1-Math.sqrt(1-t):t;
   const l=bezier(f.root,section),r=bezier(f.edge,section);
   const u=f.a+t*(f.b-f.a),v=(l+r)*.5,w=Math.abs(l-r)*.56,b=Math.abs(f.b-f.a)/n;
   if(f.upright)sculpt('add',fin,v,0,u,w,.006,b,.005);
   else sculpt('add',fin,f.across?v:u,f.across?u:v,0,f.across?w:b,f.across?b:w,.008,.005);
  }
 }
}

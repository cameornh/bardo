// Original compositions for a circular stone. Reference material and
// distinctions between Tula sculpture and later accounts are in the
// rendering history. No repeated panel or image around the circumference.
import {randomSequence} from '../family.js';
import {StoneLoft} from './stone-loft.js';

const both=[-1,1],pi=Math.PI;

function feather(b,x,y,u,v,curl,w,h){
 const dx=u-x,dy=v-y,l=Math.sqrt(dx*dx+dy*dy),a=-dy/l,c=dx/l;
 const shaft=[x,y,x+dx*.39+a*curl,y+dy*.39+c*curl,x+dx*.68+a*curl,y+dy*.68+c*curl,u,v];
 b.curve(shaft,w,h,false,.39*w);
 b.curve(shaft,w*.28,h-.31,true,.16*w);
}

// One uninterrupted profile, from the hook at the beak to the long
// primaries. Coverts overlap the shoulder in the opposite direction.
function eagle(b,rand){
 const spread=.16*rand();
 for(let i=0;i<6;i++){
  const d=i/5;
  feather(b,-.19+.48*d,-.33,.32+.60*d,-.91+.37*d,.04,.093,.40+.11*d);
 }
 b.plate([-.55,.37,-.24,.64,.38,.43,.7,-.28,.54,-.52,.16,-.68,-.29,-.42,-.48,-.14],.44,.10,false,.37);
 b.curve([-.42,-.18,-.68,-.48,-.38,-.60,-.48,-.79],.10,.58,false,.065);
 for(let i=0;i<3;i++){
  const x=-.46-i*.112;
  b.curve([-.44,-.68,x,-.65,x-.19,-.69,x-.11,-.88],.047,.72,false,.013);
 }
 for(let i=0;i<8;i++){
  const t=i/7;
  feather(b,-.09+.34*t,.04+.51*t,.91,.64-1.03*t+spread*t,.08+.07*t,.112-t*.033,.53+.15*t);
 }
 b.plate([-.32,.21,.09,.59,.69,.47,.75,.15,.57,-.13,.19,-.21,-.22,-.11],.68,.065);
 // Engrave the long divisions last so the shoulder cannot swallow
 // the primaries when they overlap. Fan them out towards the tip.
 for(let i=0;i<7;i++){
  const t=i/6,z=.572-t*(.86-spread);
  b.curve([.068,.37-.503*t,.26,.51-.749*t,.52,z-.087,.877,z],.032,.267,true,.014);
 }
 b.curve([.009,.506,.44,.311,.441,-.021,.014,-.172],.051,.854);
 for(let i=0;i<4;i++){
  const y=.44-.148*i,x=-.089-.039*i;
  b.curve([x,y,x+.161,y+.034,x+.379,y-.064,x+.229,y-.123],.03,.249,true,.021);
 }
 for(let i=0;i<5;i++){
  const x=-.195+.120*i;
  b.curve([x,-.216,x+.047,-.37,x+.243,-.41,x+.217,-.527-.069*Math.sin(.69*i)],.022,.291,true);
 }
 b.oval(-.34,.40,.35,.38,.60,.065,false,.36);
 b.plate([-.47,.3,-.38,.08,-.73,.10,-.89,.02,-.81,.25],.62);
 b.plate([-.4,.50,-.68,.48,-.93,.29,-.91,-.02,-.83,-.12,-.78,.11,-.55,.18,-.41,.24],.84,.06);
 b.oval(-.62,.33,.077,.038,.39,.033,true);
 b.stud(-.34,.48,.147,.89);
 b.oval(-.34,.48,.041,.041,.78,.02);
 b.curve([-.66,.58,-.29,.81,.01,.67,.10,.86],.069,.96,false,.035);
 for(let i=0;i<3;i++)b.curve([-.18+.09*i,.64,.08+i*.16,.85,.22+i*.18,.84,.29+i*.21,.87],.038,.61);
 b.scroll(-.68,-.30,.17,pi*.62,1,.042,.49);
}

function mirror(b,rand){
 const n=rand()<.5?8:10,phase=(rand()-.5)*.46;
 b.oval(0,0,.865,.865,.34,.09,false,.19);
 for(let i=0;i<n;i++){
  const a=phase+i*2*pi/n;
  const points=[];
  for(const [t,d] of [[-.83,.55],[-.47,.86],[0,.96],[.47,.86],[.83,.55]]){
   points.push(d*Math.cos(a+t*pi/n),d*Math.sin(a+t*pi/n));
  }
  b.plate(points,i%2?.58:.68,.046);
  b.stud(.746*Math.cos(a),.746*Math.sin(a),.059,.78);
 }
 b.oval(0,0,.63,.63,.77,.083);
 b.oval(0,0,.52,.52,.23,.06,true);
 b.oval(0,0,.427,.427,.48,.054,false,.46);
 // Paired opposing hooks inside the mirror. The outer cuts stop short
 // of the polished centre and leave a raised spindle between them.
 for(const s of both){
  const t=b.inset(0,0,s,s);
  t.curve([-.315,.118,-.074,.54,.461,.041,.169,-.063],.042,.281,true,.022);
  t.stroke([-.243,.135,-.078,.19,.031,.117],.037,.846);
 }
 b.stud(0,0,.099,.852);
 for(const s of both){
  b.inset(0,0,s,s).scroll(.72,.7,.20,pi*.7,1,.048,.59);
  b.inset(0,0,s,s).scroll(.72,-.69,.21,-pi*.6,-1,.048,.59);
 }
}

// Butterfly breastplate with a stepped, cut-out edge and beaded ties.
function pectoral(b){
 for(const s of both){
  const t=b.inset(0,0,s,1);
  t.plate([.035,.29,.38,.67,.8,.61,.93,.3,.68,.24,.71,.04,.49,.04,.51,-.09,.8,-.11,.88,-.48,.34,-.62,.08,-.35],.57,.05,false,.46);
  t.stroke([.15,.24,.4,.51,.7,.46,.75,.34,.44,.27,.44,.18,.23,.16],.046,.28,true);
  t.stroke([.14,-.21,.45,-.45,.7,-.39],.038,.31,true);
  t.scroll(.355,-.14,.13,0,1,.058,.951);
  t.stroke([.245,-.13,.236,.045,.352,.046],.024,.37,true);
  t.stroke([.44,.119,.34,.31,.147,.115],.024,.422,true);
  t.stroke([.174,-.306,.363,-.528,.739,-.425,.728,-.306],.025,.311,true);
  for(let i=0;i<4;i++)t.stroke([.263+i*.065,-.026,.29+i*.065,-.105],.017,.34,true);
  t.stud(.57,.36,.063,.86);
  for(let i=0;i<4;i++)t.stud(.19+.17*i,.64+.23*Math.sin(.92*i),.083,.64);
  t.curve([.09,.46,.08,.72,.23,.75,.19,.88],.042,.81);
  feather(t,.10,-.34,.17,-.91,-.05,.095,.72);
 }
 b.box(0,.02,.13,.44,.83,.06,false,.103);
 for(let j=-2;j<=2;j++)b.box(0,.14*j,.119,.02,.58,.019,true);
 b.stud(0,.5,.13,.94);
}

function regalia(b,rand){
 const crest=5+Math.floor(4*rand()),tilt=.12+.32*rand();
 for(const s of both){
  const t=b.inset(0,0,s,1);
  for(let j=0;j<crest;j++){
   const f=(j+.5)/crest;
   feather(t,.42*f,.46,.95*f,.96-(1-Math.cos(f*pi))*.5*tilt,.045,.10,.46+.19*(1-f));
  }
  t.plate([.02,.44,.13,.81,.35,.79,.55,.56,.78,.41,.77,.28,.49,.36,.18,.39],.59);
  t.scroll(.255,.578,.144,.25,-1,.052,.80);
  for(let j=0;j<3;j++){
   t.oval(.54+j*.102,.46-j*.046,.058,.062,.76,.04);
  }
 }
 b.box(0,.38,.56,.12,.79,.046,false,.073);
 b.box(0,.40,.53,.027,.55,.025,true);
 for(let i=0;i<13;i++){
  b.box((i-6)*.076,.326,.023,.027,.42,.019,true,.012);
 }
 b.stud(0,.436,.124,.923);
}

function guardian(b,rand){
 const jaw=.33+rand()*.095,eye=.158+rand()*.049;
 const chin=-.54-rand()*.09;
 b.plate([-.52,.44,.52,.44,.46,-.21,jaw,chin+.07,.19,chin,-.19,chin,-jaw,chin+.07,-.46,-.21],.40,.125,false,.442);
 b.oval(0,-.29,.296,.229,.50,.102,false,.304);
 for(const s of both){
  const t=b.inset(0,0,s,1);
  // Sockets are scooped out behind the brow. The lids sit on a
  // separate ledge, with a deeper inner corner alongside the nose.
  t.plate([.045,.103,.17,.178,.339,.123,.377,.052,.326,-.01,.168,-.05,.081,-.014],.20,.057,true);
  t.curve([.049,.029,.148,-.044,.287,-.035,.396,.01],.037,.64,false,.017);
  t.curve([.038,.122,.112,.233,.31,.188,.382,.12],.069,.846,false,.040);
  t.plate([eye-.114,.055,eye-.043,.107,eye+.074,.114,eye+.121,.066,eye+.042,.013,eye-.048,.015],.542,.033);
  t.oval(eye,.067,.047,.044,.251,.029,true);
  t.curve([.07,-.17,.17,-.16,.29,-.11,.383,-.033],.064,.683,false,.042);
  t.plate([.2,-.128,.386,-.066,.366,-.202,.231,-.376,.199,-.311],.672,.06,false,.233);
  t.stroke([.235,-.20,.34,-.135],.017,.407,true);
  t.stroke([.242,-.258,.324,-.201],.016,.394,true);
  t.stroke([.17,-.239,.246,-.373,.173,-.494],.017,.315,true);
  t.stroke([.386,.23,.359,.296,.165,.309],.02,.355,true);
  t.oval(.513,-.093,.162,.216,.54,.06,false,.32);
  t.stud(.558,-.127,.161,.826);
  t.stud(.553,-.127,.068,.71);
  for(let i=0;i<8;i++){
   const a=i*pi*.25;
   t.oval(.558+.126*Math.cos(a),-.127+.126*Math.sin(a),.018,.018,.353,.014,true);
  }
  feather(t,.547,-.295,.464,-.62,-.055,.087,.70);
  t.scroll(.746,-.389,.202,pi*.27,-1,.052,.58);
  t.curve([.938,-.24,.86,.07,.584,.107,.83,.35],.057,.50);
  t.stroke([.17,chin,.23,-.795,.65,-.702,.9,-.84],.078,.48);
  for(let j=0;j<4;j++)t.oval(.13+.126*j,chin-.10-j*.046,.067,.088,.67,.06);
 }
 b.plate([-.061,.185,.061,.185,.098,-.056,.167,-.149,.093,-.217,0,-.244,-.093,-.217,-.167,-.149,-.098,-.056],.776,.086,false,.835);
 for(const s of both)b.oval(s*.104,-.182,.045,.024,.57,.022,true);
 b.plate([-.215,-.381,-.125,-.295,-.049,-.284,0,-.299,.049,-.284,.125,-.295,.215,-.381,.124,-.44,-.124,-.44],.784,.046,false,.345);
 b.curve([-.206,-.378,-.085,-.35,.085,-.35,.206,-.378],.021,.292,true);
 b.oval(0,chin+.071,.17,.053,.677,.038);
 b.stud(0,-.818,.114,.71);
 regalia(b,rand);
}

// A serpent's open jaws surround either a skull in profile or a knot
// of water. The lower jaw continues into the neighbouring wave course.
function serpent(b,rand,skull=true){
 for(let i=0;i<6;i++){
  const f=i/5;
  feather(b,.34,.20-.384*f,.64+Math.sin(pi*f)*.29,.86-1.57*f,.11-.21*f,.104,.455+.09*f);
 }
 b.curve([.31,.25,.85,-.08,.36,-.82,-.38,-.78],.193,.511,false,.09);
 for(let i=0;i<6;i++){
  const a=i*.292;
  b.stroke([.53*Math.cos(a)-.065,-.145-.50*Math.sin(a),.64*Math.cos(a)-.068,-.114-.695*Math.sin(a)],.028,.188,true);
 }
 b.plate([-.85,.201,-.876,.517,-.746,.63,-.56,.604,-.52,.46,-.237,.521,-.117,.708,.206,.69,.468,.442,.50,.094,.303,-.10,.199,.068,-.073,.276,-.348,.219],.57,.063,false,.38);
 b.plate([-.847,.24,-.745,.292,-.713,-.036,-.64,-.137,-.789,-.096],.835,.034);
 b.plate([-.537,.252,-.451,.27,-.478,.065,-.54,.133],.78,.037);
 b.stroke([-.833,.28,-.597,.309,-.373,.322,-.232,.38],.024,.25,true);
 b.stroke([-.247,.285,-.164,.476,-.189,.57],.029,.281,true);
 for(let j=0;j<3;j++)b.stroke([.254+.048*j,.337,.281+.053*j,.207],.017,.29,true);
 b.stud(-.697,.438,.098,.863);
 b.stud(.081,.402,.178,.89);
 b.oval(.066,.389,.064,.072,.805,.033);
 b.curve([-.31,.58,.1,1.027,.49,.76,.51,.44],.071,.776,false,.043);
 b.stroke([.19,-.022,.206,-.446,-.119,-.622,-.727,-.61],.102,.638,false,.078);
 b.plate([-.752,-.63,-.81,-.301,-.669,-.45,-.65,-.581],.823,.032);
 if(skull){
  const t=b.inset(-.258,-.214,-.403,.382);
  t.oval(-.14,.22,.697,.81,.47,.16,false,.23);
  t.plate([-.42,-.21,.525,.454,.842,.068,.639,-.134,.769,-.603,.728,-.794,-.064,-.787,-.409,-.592],.535,.093);
  t.oval(.027,.245,.327,.359,-.097,.156,true);
  t.curve([-.65,.445,-.416,.782,.249,.98,.433,.601],.055,.28,true);
  t.oval(-.559,.187,.086,.093,.228,.05,true);
  t.stroke([-.523,-.228,-.23,-.35,-.224,-.59],.045,.261,true);
  t.plate([.455,.16,.632,-.115,.396,-.123],.039,.055,true);
  t.box(.265,-.464,.452,.071,.143,.041,true);
  for(let i=0;i<4;i++)t.box(-.10+i*.242,-.492,.038,.259,.19,.038,true);
  t.stroke([-.657,.012,-.42,-.08,-.354,-.32],.112,.639);
 }else b.scroll(-.275,-.20,.362,-pi*.67,1,.085,.67);
}

function traveller(b,rand,seated){
 // Torso facing out, face in profile, with an ear plug, tall hooked
 // nose, feather bundle, skirt and a trailing foot or bent knee.
 const reach=seated?-.24:-.52;
 b.plate([-.29,.193,.21,.218,.394,-.031,.256,-.25,.32,-.416,-.258,-.42,-.177,-.06],.39,.045,false,.31);
 for(const s of both){
  const t=b.inset(0,0,s,1);
  const x=s>0?.635:.377;
  t.stroke([.136,-.382,x,reach,.428,-.80],.105,.546);
  t.box(.52,-.814,.197,.071,.664,.043);
  t.box(.44,-.694,.13,.038,.731);
 }
 b.plate([-.244,-.254,.315,-.254,.49,-.522,-.424,-.522],.659);
 for(let i=-2;i<=2;i++)b.stroke([.106*i,-.333,.154*i,-.48],.031,.39,true);
 b.box(.032,-.264,.326,.064,.759);
 b.stud(.038,-.26,.083,.852);
 for(let j=0;j<4;j++)feather(b,-.066,.671,-.717-.127*Math.sin(1.02*j),.87-j*.166,.075,.113,.52);
 b.plate([-.259,.679,.212,.636,.216,.428,.302,.321,.19,.321,.181,.204,.115,.154,-.059,.174,-.148,.262,-.276,.327],.63,.043,false,.397);
 b.stroke([.21,.276,.072,.277],.02,.438,true);
 b.oval(.099,.456,.085,.06,.241,.044,true);
 b.stroke([.032,.517,.21,.50],.033,.847);
 b.stud(-.201,.329,.121,.87);
 b.box(-.03,.63,.332,.081,.775,.059);
 b.stud(.177,.66,.106,.892);
 const n=3+Math.floor(3*rand());
 for(let i=0;i<n;i++)feather(b,-.224+.365*i/n,.689,-.328+.523*i/n,.887+.05*rand(),.033,.062,.64);
 b.stroke([-.184,.056,-.115,-.094,.201,-.095,.304,.033],.063,.737);
 b.scroll(.50,.387,.156,pi*1.015,1,.037,.576);
 b.stroke([.596,-.691,.597,.562],.038,.706);
 b.plate([.495,.567,.691,.567,.599,.93],.80);
 b.stroke([.247,.061,.416,-.017,.596,.092],.062,.675);
 b.box(.566,.077,.068,.091,.81);
 b.inset(-.408,-.127,.332,.341).stud(0,0,.92,.734);
 b.inset(-.414,-.13,.261,.268).scroll(0,0,.72,-.33,1,.129,.859);
}

function crossing(b,rand){
 traveller(b.inset(.043,.224,.868,.773),rand,true);
 for(let i=0;i<2;i++){
  const t=b.inset(-i*.09,-.541-i*.237,.995,.737);
  t.curve([-.793,.09,-.391,-.17,.33,.19,.676,.032],.093,.604,false,.127);
  t.plate([.556,.063,.635,.274,.951,.171,.963,.061,.747,.057,.914,-.053,.80,-.092,.565,-.087],.79,.043);
  t.stud(.703,.148,.064,.91);
  for(let j=0;j<6;j++)t.stroke([-.54+.17*j,.063,-.476+.17*j,-.076],.023,.301,true);
  t.scroll(-.774,.177,.183,-.931,-1,.039,.768);
 }
}

function plumes(b,rand){
 const n=4+Math.floor(3*rand());
 for(const side of both){
  const t=b.inset(0,0,side,1);
  for(let i=0;i<n;i++){
   const f=i/n;
   feather(t,.04+.242*f,-.56+.372*f,.84-.57*f,.078+.809*f,.137,.116,.44+.281*f);
  }
  t.scroll(.447,-.453,.29,.504,-1,.064,.693);
  t.curve([.06,-.49,.54,-.07,.949,-.128,.862,.477],.051,.661);
  t.box(.431,-.849,.354,.07,.55,.03);
 }
 b.stud(0,-.396,.156,.774);
}

// Bench procession. Shorten the muzzle and change the ears, hocks,
// train and coat together between the two profiles.
function prowler(b,rand,cat){
 const gait=.085*(2*rand()-1),s=cat?1:.84;
 const jaw=cat?-.83:-.995;
 if(cat){
  b.curve([.47,.23,.99,.02,1.07,.925,.50,.783],.078,.60,false,.065);
  b.scroll(.50,.636,.154,pi*.5,1,.044,.76);
 }else{
  feather(b,.446,.27,.996,-.397,.175,.132,.602);
  b.curve([.55,.36,.80,.397,.846,.04,1,.05],.052,.518,false,.024);
 }
 // Two different sets of planted paws under the shoulder and flank.
 for(const side of both){
  const x=side*.363;
  const paw=x-.22+side*gait;
  b.stroke([x,.072,x-.129,-.319,paw,-.71],.106,.421,false,.063);
  b.box(paw-.048,-.751,.143,.073,.555,.044,false,.06);
 }
 b.plate([-.67,.425,-.47,.58,-.21,.457,.312,.52,.591,.391,.654,.071,.423,-.285,.143,-.129,-.212,-.257,-.528,-.223],
  .48,.088,false,.389);
 for(const side of both){
  const x=side*.401;
  const paw=x+.087+side*gait;
  b.oval(x,.064,.235,.356,.605,.109,false,.303);
  b.stroke([x,.012,paw+.101,-.402,paw,-.691],.126,.69,false,.086);
  b.box(paw-.059,-.741,.183,.095,.747,.042,false,.061);
  for(let i=0;i<3;i++)b.stroke([paw-.178+.056*i,-.816,paw-.16+.056*i,-.732],.019,.35,true);
  b.box(paw+.041,-.56,.105,.045,.787);
  const joint=b.inset(x,.077,side,1);
  joint.curve([-.102,-.326,-.242,-.193,-.249,.193,-.013,.242],.029,.248,true);
  joint.curve([.001,.241,.216,.289,.189,-.144,.017,-.076],.03,.257,true);
  joint.oval(.014,.035,.066,.077,.845,.031);
 }
 b.curve([-.32,.282,-.15,.43,.02,.235,.31,.348],.037,.793);
 if(cat){
  for(let i=0;i<7;i++)b.stud(-.167+i*.057,.10+.089*Math.sin(i*1.66),.066,.867);
  for(let i=0;i<4;i++)b.oval(-.086+.146*i,.393-.086*Math.cos(i*1.48),.037,.04,.247,.025,true);
 }else{
  for(let i=-2;i<=2;i++){
   const x=i*.066;
   b.curve([x,.251,x+.067,.163,x-.044,.052,x+.075,-.071+.019*i],.022,.284,true);
  }
 }
 const t=b.inset(-.535,.386,1,s);
 if(cat){
  t.stud(.064,.262,.154,.794);
  t.oval(.067,.286,.061,.062,.423,.041,true);
 }else{
  t.plate([-.116,.175,.062,.666,.129,.109],.844,.049);
  t.stroke([-.014,.225,.043,.464],.033,.403,true);
 }
 t.oval(-.017,.014,.271,.292,.643,.074,false,.267);
 const tip=jaw+.535;
 t.plate([-.062,.067,tip,.051,tip-.039,-.107,-.041,-.179],.772,.045);
 t.box(tip+.007,.022,.075,.056,.912,.032);
 t.curve([-.098,-.146,-.045,-.364,tip,-.415,tip,-.351],.07,.637,false,.047);
 for(let i=0;i<3;i++){
  const x=tip+.042+i*.075;
  t.plate([x-.042,-.11,x+.036,-.127,x-.008,i===0?-.304:-.245],.898,.028);
 }
 t.stroke([-.121,-.168,-.034,-.114,-.005,.024],.024,.299,true);
 t.curve([-.065,-.194,.117,-.24,.18,-.085,.14,.035],.027,.261,true);
 t.oval(tip+.01,.007,.043,.039,.217,.023,true);
 t.stud(-.1,.105,.088,.946);
 t.stroke([-.229,.187,-.118,.245,.041,.125],.043,.873);
 t.stroke([.211,.113,.286,-.077,.237,-.391],.056,.78);
 t.stud(.214,-.439,.111,.866);
 for(let i=0;i<4;i++){
  t.oval(.246+.073*Math.sin(i*.9),.035-i*.093,.036,.036,.304,.023,true);
 }
 // Scroll and pointed drops in the hollow over the runner's back.
 b.curve([-.344,.739,-.123,.344,.301,1.102,.322,.671],.043,.615);
 b.scroll(.279,.679,.129,.021,-1,.036,.708);
 for(let j=0;j<3;j++)b.plate([-.09+.114*j,.852,.01+.114*j,.852,-.046+.114*j,.706+.044*j],.663,.036);
}

function march(loft,angle,rand){
 const hand=rand()>.5?1:-1,cat=rand()>.5;
 const a=.281+.045*rand(),c=.261+.058*rand(),j=.043*(rand()-.5);
 const bounds=[-.5*a,.5*a,.5-.5*c+j,.5+.5*c+j,1-.5*a];
 for(let i=0;i<4;i++){
  const left=bounds[i],right=bounds[i+1];
  const b=loft.panel(angle+hand*(left+right)*.5,hand*(right-left),-.726,.743);
  if(i===0||i===2)prowler(b,rand,i===0?cat:!cat);
  else if(i===1)eagle(b,rand);
  else traveller(b.inset(0,0,-1,1),rand,false);
  b.scroll(-.797,-.261,.133,.855,-1,.032,.453);
 }
 // One step course above the procession and a single shared causeway
 // below. Keep the spacing independent of the length of each stride.
 const n=10+Math.floor(5*rand());
 for(let i=0;i<n;i++){
  const t=loft.panel(angle+i/n,1/n,.71,.967);
  fret(t.inset(0,0,hand,1));
 }
 lintel(loft.panel(angle,1,-.98,-.614),29+Math.floor(5*rand()),rand(),-1);
}

// One coil crossing the closing meridian. Offset feathers and ventral
// scutes along its tangent, then give the changing negative spaces their
// own emblems. There is no vertical division through this course.
function coil(loft,angle,rand){
 const hand=rand()>.5?1:-1,amp=.344+.144*rand(),span=.327;
 const t=loft.panel(angle,hand*span,-.90,.90);
 const length=2/span,tip=length-.878;
 const y=x=>amp*Math.sin((x-.55)/(tip-.55)*4*pi+.373);
 const spine=[];
 for(let i=0;i<=84;i++){
  const x=.42+(tip-.42)*i/84;
  spine.push(x,y(x));
 }
 for(let i=0;i<4;i++){
  const x=.55+(tip-.55)*(.09+.25*i);
  const b=t.inset(x,i%2?.59:-.59,.298,.381);
  if(i===1||i===2)b.scroll(0,0,.84,i*pi,hand,.19,.563);
  else mirror(b,rand);
 }
 for(let i=0;i<24;i++){
  const x=.526+i*(tip-.7)/24,z=y(x),s=.143+.15*rand();
  feather(t,x,z+.048,x+.249,z+s+.271,-.086,.093,.453+.109*rand());
 }
 t.stroke(spine,.241,.773,false,.148);
 for(const side of both){
  const edge=[];
  for(let k=0;k<spine.length;k+=2)edge.push(spine[k],spine[k+1]+side*(.129-.045*k/spine.length));
  t.stroke(edge,.032,.854,false,.023);
 }
 const n=27+Math.floor(4*rand());
 for(let j=0;j<n;j++){
  const x=.608+j*(tip-.731)/n,r=.098-.032*j/n;
  t.stroke([x-.038,y(x-.038)-r,x+.030,y(x+.030)+r],.026,.321,true);
  if(j%3===2)t.oval(x+.05,y(x+.05),.039,.043,.876,.026);
 }
 for(let i=0;i<3;i++){
  const x=tip-.139+i*.09;
  t.oval(x,y(tip)+.028*i,.078,.158-i*.024,.76-.054*i,.044);
 }
 serpent(t,rand,rand()>.36);
}

// The warrior is read across three drums. The butterfly and dorsal
// mirror share the head's axis, with the arms between them. Carry the
// spacing of both hands down into the cords at the sides of the skirt.
function armour(loft,angle,rand){
 const chest=loft.panel(angle,.35),back=loft.panel(angle+.5,.317);
 chest.plate([-.95,.692,-.34,.931,.34,.931,.95,.692,.671,-.701,-.671,-.701],.347,.126,false,.19);
 for(const s of both){
  const a=loft.panel(angle+.244*s,.184*s);
  a.oval(0,.482,.752,.489,.38,.134,false,.38);
  a.box(.022,.059,.63,.479,.594,.094,false,.244);
  a.curve([-.473,.533,.309,.749,.645,.281,-.421,.187],.046,.228,true);
  a.stroke([-.426,.373,.308,.487],.044,.265,true);
  for(let j=0;j<3;j++)a.box(.009,-.058-.124*j,.694-j*.037,.062,.813-j*.045,.046);
  for(let j=0;j<7;j++)a.oval(.53-j*.177,-.169,.054,.036,.32,.019,true);
  a.box(.038,-.56,.491,.29,.726,.067,false,.108);
  a.oval(-.358,-.435,.222,.188,.783,.082,false,.313);
  for(let i=0;i<4;i++){
   a.box(.185,-.375-i*.122,.463,.066,.846,.036,false,.037);
   a.stroke([-.19,-.43-i*.12,.46,-.43-i*.12],.019,.412,true);
  }
  // A shaft gripped in one hand, a bound fan in the other.
  if(s===1){
   a.box(-.562,-.298,.059,.676,.84,.032);
   a.plate([-.793,.301,-.564,.728,-.326,.301],.842,.053);
   a.stroke([-.565,.588,-.565,.385],.025,.329,true);
  }else for(let j=0;j<4;j++)feather(a,-.411,-.549,-.933+j*.29,-.913,.078,.112,.669);
  const v=back.inset(0,0,s,1);
  v.stroke([.994,.884,-.742,-.782],.149,.47);
  v.stroke([.931,.754,-.712,-.765],.032,.266,true);
  const c=chest.inset(0,0,s,1);
  for(let j=0;j<4;j++)c.stud(.101+j*.162,.78+.026*j,.076,.748);
  for(let j=0;j<4;j++)feather(c,.152+.156*j,-.239,.093+.152*j,-.706,.06,.102,.65);
 }
 pectoral(chest.inset(0,.123,.934,.757));
 mirror(back.inset(0,.102,.876,.788),rand);
 // One belt passes behind both fists.
 for(let j=0;j<2;j++){
  const b=loft.panel(angle+j*.5,.372,-.985,-.668);
  b.box(0,0,1,.977,.612,.077);
  for(let i=-5;i<=5;i++)fret(b.inset(.177*i,0,.082,.85));
  b.stud(0,0,.034,.859);
 }
}

function greaves(loft,angle,rand){
 for(const s of both){
  const leg=loft.panel(angle+s*.085,.168*s);
  leg.plate([-.904,.982,.921,.982,.817,.372,.655,-.654,-.738,-.654,-.863,.261],.414,.119,false,.32);
  leg.oval(0,.221,.802,.273,.445,.102,false,.473);
  leg.curve([-.653,.174,-.34,.414,.33,.396,.655,.174],.039,.216,true);
  for(let i=0;i<3;i++){
   leg.stroke([-.699,-.048-.13*i,.692,-.271-.126*i],.106,.745);
   leg.stroke([-.66,-.105-.13*i,.632,-.312-.126*i],.023,.36,true);
  }
  leg.box(-.01,-.664,.866,.226,.701,.073,false,.151);
  leg.box(-.01,-.901,.946,.063,.91,.044);
  for(let j=0;j<5;j++){
   const w=.196-.012*j;
   leg.oval(-.688+.35*j,-.75,.207,w*.611,.851,.055,false,.274);
   leg.oval(-.688+.35*j,-.74,.084,.034,.639,.028,true);
  }
  leg.stroke([-.67,-.514,-.217,-.662,.59,-.52],.048,.938);
  const side=loft.panel(angle+s*.248,.162*s);
  for(let j=0;j<6;j++){
   const t=j/5;
   feather(side,-.712+1.388*t,.775,-.975+1.81*t,-.46-.48*Math.sin(t*pi),.223,.209,.548+.107*rand());
  }
  side.box(0,.754,.876,.139,.731,.069);
  for(let j=0;j<5;j++)side.stud(-.71+.355*j,.75,.106,.897);
 }
 const apron=loft.panel(angle,.247,.062,.993);
 apron.plate([-1,.99,1,.99,.764,.04,0,-.867,-.765,.04],.727,.061);
 apron.stroke([-.856,.868,-.632,.085,0,-.65,.632,.085,.856,.868],.047,.334,true);
 for(let j=-3;j<=3;j++){
  apron.box(.151*j,.631,.047,.213,.899,.034);
  apron.oval(.151*j,.281,.054,.093,.331,.031,true);
 }
 apron.stud(0,-.107,.228,.937);
 const train=loft.panel(angle+.5,.344);
 plumes(train.inset(0,0,.98,-1),rand);
 train.box(0,.79,.617,.127,.697,.054);
 for(let i=-3;i<=3;i++)train.stud(.168*i,.797,.077,.893);
}

function fret(b){
 b.stroke([-.91,-.76,-.91,-.07,-.52,-.07,-.52,.37,-.15,.37,-.15,.737,.876,.737,
  .876,-.716,.197,-.716,.197,.206,.485,.206],.106,.62);
 b.stroke([-.641,-.702,-.641,-.484,-.21,-.484,-.21,-.133],.081,.53);
}

function lintel(t,n,kind,side){
 t.box(0,0,1,.984,.30,.111);
 t.box(0,.85*side,1,.099,.604,.095);
 t.box(0,-.79*side,1,.118,.512,.102);
 for(let i=0;i<n;i++){
  const u=t.inset((2*i+1)/n-1,0,1/n,.683*side);
  if(kind<.33){
   u.stroke([-1.02,-.727,-.26,-.727,-.26,.676,.66,.676,.66,-.119,.196,-.119],.222,.747);
  }else if(kind<.66){
   u.oval(0,0,.792,.878,.758,.331);
   u.oval(0,0,.348,.486,.161,.235,true);
   u.box(.95,0,.153,.765,.545,.122);
  }else{
   u.plate([-.84,.764,.84,.764,.772,.033,0,-.813,-.772,.033],.674,.21);
   u.stroke([-.427,.293,0,-.214,.427,.293],.172,.248,true);
  }
 }
}

// Mouldings are turned continuously. Between them, the intervals are
// measured from a junction and paired around it, with a changing radius.
function band(loft,type,angle,rand){
 const n=type==='neck'?12:type==='base'?16:type==='crown'?18:24;
 const p=rand();
 const phase=angle+rand()/n;
 for(let i=0;i<n;i++){
  const a=phase+i/n,t=loft.panel(a,1/n,-.783,.783);
  if(type==='base')fret(t.inset(0,0,i<n/2?1:-1,1));
  else if(type==='crown'){
   t.plate([-.86,-1,-.866,.49,-.36,.96,.36,.96,.866,.49,.86,-1],.581,.12);
   t.stroke([-.43,-.87,-.43,.297,0,.665,.43,.297,.43,-.87],.107,.22,true);
   t.stroke([0,-.845,0,.228],.13,.784);
  }else if(type==='neck'){
   t.scroll(0,.03,.742,pi*.5,i<n/2?1:-1,.166,.704);
   t.stroke([-.06,.769,1.142,.769],.133,.668);
  }else if(p<.36){
   t.box(-.428,0,.392,.746,.72,.215);
   t.box(.352,0,.254,.546,.546,.19);
  }else if(p<.68){
   t.stroke([-1.11,.644,-.27,-.645,1.103,-.645],.202,.716);
   t.stroke([.013,.638,.717,.638],.177,.656);
  }else{
   t.oval(0,0,.798,.866,.737,.293);
   t.oval(0,0,.389,.426,.278,.152,true);
  }
 }
}

// Distribute roles over the whole court before choosing individual forms.
// A single narrative has different readings around the drum. The front
// has the deepest projection, an opposed medallion and two attendants.
const stories=[
 [guardian,traveller,mirror,plumes],
 [crossing,eagle,plumes,traveller],
 [eagle,plumes,pectoral,serpent],
 [serpent,mirror,traveller,eagle],
 [pectoral,serpent,guardian,plumes]
];
export function programme(site,rank,count,front){
 const rand=randomSequence(site.seed^0xa641ab);
 const roles=[0,1,2,3,4];
 const order=[rank%5];
 roles.splice(order[0],1);
 // Shorter columns omit scenes. Additional courses use a different
 // arrangement of the same cast before returning to a leading figure.
 while(order.length<count){
  if(!roles.length)roles.push(...[1,2,4,3,0].filter(i=>i!==order.at(-1)));
  order.push(...roles.splice(Math.floor(rand()*roles.length),1));
 }
 // Order the lower friezes by the figure above them. Some shafts
 // continue one figure, some alternate two processions with panels.
 const registers=Array(count).fill(null);
 registers[0]=[null,'coil','march','march','coil'][rank];
 registers[count-2]=['armour','march',null,'coil',null][rank];
 if(rank===0)registers[count-3]='greaves';
 return (type,joint,k=0)=>({
  register:type==='story'?registers[k]:null,
  type,seed:site.seed^Math.imul(joint+1,0x74ae3b5),
  angle:(site.a-front)/(2*pi),role:order[count-1-k]
 });
}
const friezes={march,coil,armour,greaves};
export function stockSize(type){
 return type==='story'?[768,240]:[384,type==='base'?104:type==='crown'?48:24];
}
export function carve(desc,pitch=1){
 const {type,seed,angle,role}=desc;
 const rand=randomSequence(seed);
 const tall=type==='story';
 const [around,rows]=stockSize(type);
 const loft=new StoneLoft(around/pitch,rows/pitch);
 if(!tall)band(loft,type,angle,rand);
 else if(desc.register)friezes[desc.register](loft,angle,rand);
 else{
  const width=.308+.034*rand(),rear=.237+.038*rand(),delta=.054*(rand()-.5);
  const a=width/2,b=.5-rear/2;
  const bounds=[-a,a,b+delta,1-b+delta,1-a];
  const shift=rand()>.5?1:-1;
  const cast=stories[role].slice();
  if(rand()<.5)[cast[1],cast[3]]=[cast[3],cast[1]];
  // Recess the ground in broad scoops. The rim of each one flows into
  // the stone framing the next figure, leaving a rounded shoulder.
  const lower=role===1?-.70:-.765,upper=role===3?.747:.819;
  for(let i=0;i<4;i++){
   const lo=bounds[i],hi=bounds[i+1],span=hi-lo;
   // The two flanks look towards the main figure. Interrupted ropes of
   // stone run down the arrises and end in double drilled studs.
   const t=loft.panel(angle+(lo+hi)*.5,span,lower,upper);
   t.box(0,0,1.02,1.06,.265,.076,false,.172);
   t.box(0,0,.899,.962,.073,.175,true,.269);
   for(const y of both){
    const strip=loft.panel(angle+(lo+hi)*.5,span,y>0?upper:-.985,y>0?.985:lower);
    lintel(strip,i?5:7,rand(),y);
   }
   const face=i===1?-1:i===3?1:shift;
   cast[i](t.inset(0,0,face*(.903+.041*rand()),.98),rand,i===0||rand()>.49);
   const tie=loft.panel(angle+lo,.035,lower,upper);
   tie.box(0,0,.687,.988,.29,.176);
   for(const side of both){
    tie.oval(0,side*.809,.82,.078,.649,.053);
    tie.oval(0,side*.809,.4,.034,.04,.029,true);
    tie.box(0,side*.664,.84,.032,.646,.03);
   }
   for(let j=0;j<7;j++)tie.stroke([-.39,-.56+j*.169,.39,-.451+j*.169],.047,.594);
  }
 }
 const depth=desc.register==='march'?.271:desc.register?.342:.312;
 return loft.finish(tall?depth:type==='base'?.151:type==='collar'?.077:.132,rand()*6.28,pitch);
}

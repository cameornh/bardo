// Shared by dune growth and the food web, including headless simulations.
export const nectarGuilds={
 'dune-sunflower':'foredune','railroad-vine':'pioneer',goldenaster:'foredune',
 'beach-evening-primrose':'pioneer','sea-rocket':'pioneer','gulf-lupine':'foredune','beach-croton':'pioneer','seaside-spurge':'pioneer',blanketflower:'foredune','coastal-groundcherry':'pioneer','seaside-goldenrod':'foredune','gopher-apple':'foredune','dune-blueberry':'scrub','woody-goldenrod':'scrub',frostweed:'scrub',
 'coastalplain-honeycombhead':'scrub','yaupon-holly':'woodland'
};
// Candidate leaf hosts from recorded larval host genera. The worker
// needs their leaves even where there is no nectar to collect.
export const mothHosts=new Set(['coastal-groundcherry','seabeach-amaranth','dune-sunflower']);
// Anthers that shed through small pores reward flower vibration.
export const poreFlowers=new Set(['dune-blueberry']);
// Approximate Gulf Coast windows. Start dates describe visible reproductive
// organs, not germination dates. End dates may extend into the following year.
const plants={
 'beach-evening-primrose':[91,305,352,'capsule'],
 blanketflower:[72,281,352,'seed'],
 'seaside-goldenrod':[214,311,369,'seed',.011],
 'coastalplain-honeycombhead':[209,313,380,'seed'],
 'adams-needle':[121,194],
 frostweed:[222,305,357,'seed',.012],
 'woody-goldenrod':[250,339,387,'seed',.013],
 'dune-sandspur':[169,259,331,'grain'], 'seabeach-amaranth':[164,247,320,'seed'],
 'seaside-spurge':[60,248,351,'capsule'],
 'beach-croton':[94,242,336,'capsule',.038],
 'coastal-groundcherry':[72,217,332,'fruit'],
 'beach-bean':[119,284,354,'pod',.11],
 'saltmarsh-bulrush':[105,228,325,'grain'],
 'sand-cordgrass':[66,132,201,'grain'],
 maidencane:[125,263,329,'grain'],
 'gulf-coast-spikerush':[55,257,354,'grain'],
 'duck-potato':[74,238,321,'seed',.049],
 'southern-cattail':[80,194,398,'seed'],
 pickerelweed:[88,266,326,'seed',.022],
 'sea-oxeye':[93,261,335,'seed'], saltgrass:[116,225,308,'grain'],
 'perennial-glasswort':[145,275,340,'seed'], saltwort:[107,240,312,'capsule'],
 'coastal-reed':[170,243,337,'grain'], 'sea-oats':[146,213,310,'grain'],
 'bitter-panic':[142,224,306,'grain'], 'gulf-bluestem':[226,269,345,'grain'],
 'smooth-cordgrass':[210,256,320,'grain'], needlerush:[70,142,232,'grain'],
 'railroad-vine':[103,215,309,'capsule'], 'beach-elder':[181,253,319,'seed'],
 goldenaster:[221,281,344,'seed'], 'dune-sunflower':[64,239,347,'seed'],
 'sea-rocket':[48,156,260,'pod'], 'sea-purslane':[116,218,307,'capsule'],
 'prickly-pear':[97,163,270,'fruit'], 'saw-palmetto':[95,199,296,'berry'],
 rosemary:[38,101,211,'berry'], 'sand-live-oak':[60,241,336,'acorn'],
 'yaupon-holly':[72,128,428,'fruit'],
 'sand-holly':[72,151,340,'fruit'],
 'red-bay':[86,139,309,'fruit'],
 'southern-live-oak':[59,111,355,'acorn'],
 'southern-magnolia':[96,180,337,'cone'],
 sparkleberry:[64,132,405,'fruit'],
 'dune-blueberry':[48,116,218,'berry'],
 'gopher-apple':[85,210,300,'fruit'],
 'myrtle-oak':[76,264,350,'acorn'],
 'chapman-oak':[69,120,330,'acorn'],
 'wax-myrtle':[44,242,410,'berry'], 'cabbage-palm':[139,220,375,'berry'],
 'dwarf-palmetto':[131,203,326,'berry'], 'needle-palm':[104,180,310,'berry'],
 'slash-pine':[42,240,333,'cone'], 'sand-pine':[35,213,384,'cone'],
 'saltmeadow-cordgrass':[195,254,323,'grain'], 'seashore-dropseed':[145,226,324,'grain'],
 'gulf-muhly':[244,294,356,'grain'], broomsedge:[219,267,363,'grain'],
 'beach-pennywort':[92,195,286,'seed'], 'gulf-lupine':[45,118,196,'pod']
};
// The first drupes are green. Ripe pigment crosses in as these same clusters mature.
const ripening={'southern-live-oak':267,'southern-magnolia':251,'chapman-oak':251,'dune-blueberry':142,'yaupon-holly':282,'sand-holly':233,'red-bay':249,sparkleberry:268,'saw-palmetto':244,'dwarf-palmetto':245,'needle-palm':238,'cabbage-palm':280};
const nutColors={grain:'#bb9a56',seed:'#756039',pod:'#8c8460',capsule:'#998455',
 fruit:'#a94761',berry:'#424154',acorn:'#976a42',cone:'#865c3d'};
const foliageWindows={'coastalplain-honeycombhead':[49,333],frostweed:[72,342],'chapman-oak':[80,400],'sand-holly':[70,320],'dune-sandspur':[88,335],'seabeach-amaranth':[95,325]};
function organFor(id){
 if(/^(oat-|spikelet-|panicle-|bract-|head-|bloom-|ray-|petal-|umbel-)/.test(id))return 'flower';
 if(id.startsWith('fruit-'))return 'fruit';
 return null;
}
export function plantWindow(species,id){
 // Deciduous crowns and annual patches retain bare stems in winter. The
 // fresh leaves, flowers and seed all use the same local phase offset.
 const foliage=foliageWindows[species];
 if(foliage&&id.startsWith('leaf-'))return foliage[0]*512+foliage[1]-foliage[0];
 const p=plants[species],organ=organFor(id);
 if(!p||!organ)return 0;
 const [start,end,finish]=p;
 if(organ==='fruit'&&!finish)return 0;
 // The rays drop before the disk dries. The spent disk persists into
 // winter, independently of whether any of its seeds were fertilized.
 if(species==='coastalplain-honeycombhead'){
  if(id.startsWith('ray-'))return start*512+end-13-start;
  if(organ==='fruit')return (end-10)*512+finish-end+10;
 }
 const ripe=ripening[species];
 // Overlapping cohorts share the same local seasonal clock. A terminal
 // bud develops into a cup and then a cluster of ripening follicles.
 const flush=ripe&&id.match(/-flush-([0-3])-/);
 if(flush){
  const group=Number(flush[1]);
  const first=start+Math.round(group*(end-start-39)/3);
  const open=first+12,set=first+39,colour=ripe+4*group;
  const interval=(a,b)=>a*512+(b-a);
  if(id.startsWith('bloom-bud-'))return interval(first,open+10);
  if(id.startsWith('bloom-cup-'))return interval(open,set);
  if(id.startsWith('fruit-green-'))return interval(set-6,colour+10);
  if(id.startsWith('fruit-ripe-'))return interval(colour,finish);
 }
 if(ripe&&id.startsWith('fruit-green-'))return end*512+ripe+10-end;
 if(ripe&&id.startsWith('fruit-ripe-'))return ripe*512+finish-ripe;
 return organ==='flower'?start*512+end-start+(species==='beach-evening-primrose'?night:0):end*512+finish-end;
}
// A high bit above all packed annual windows marks night-opening organs.
// Culling whole days uses the seasonal envelope. Picking, foraging and
// the two renderers additionally evaluate the current solar hour.
const night=262144;
export function nightOpening(hour,phase=.5){
 const t=(hour+24-17.5+.84*(phase-.5))%24;
 return Math.max(0,Math.min(1,t/1.5,(17-t)/2));
}
export function growthOnDay(code,day,x=0,z=0,hour){
 if(!code)return 1;
 const offset=(x*.073+z*.113)%1;
 const phase=offset<0?offset+1:offset;
 let open=1;
 if(code>=night){
  code-=night;
  if(hour!=null)open=nightOpening(hour,phase);
 }
 const t=(day-Math.floor(code/512)+8*phase-4+365)%365;
 return open*Math.max(0,Math.min(1,t/9,((code%512)-t)/12));
}
export const seasonVertex= `
 uniform float coastalDay,coastalHour;
 float organGrowth(float code,vec2 xz){
  if(code<=1.)return 1.;
  float phase=fract(dot(xz,vec2(.073,.113)));
  float opening=1.;
  if(code>=${night}.){
   code-=${night}.;
   float t=mod(coastalHour-17.5+.84*(phase-.5),24.);
   opening=clamp(min(t/1.5,(17.-t)/2.),0.,1.);
  }
  float age=mod(coastalDay-floor(code/512.)+8.*phase-4.,365.);
  return opening*clamp(min(age/9.,(mod(code,512.)-age)/12.),0.,1.);
 }`;
export const seasonCompute=`
fn organGrowth(window:f32,xz:vec2f,day:f32,hour:f32)->f32{
 if(window<=1.){return 1.;}
 var code=window;
 let phase=fract(dot(xz,vec2f(.073,.113)));
 var opening=1.;
 if(code>=${night}.){
  code-=${night}.;
  let t=(hour+24.-17.5+.84*(phase-.5))%24.;
  opening=clamp(min(t/1.5,(17.-t)/2.),0.,1.);
 }
 let d=day-floor(code/512.)+8.*phase-4.;
 let age=d-floor(d/365.)*365.;
 return opening*clamp(min(age/9.,(code%512.-age)/12.),0.,1.);
}`;
export function seasonalMarks(species,part){
 const plan=plants[species],marks=part.marks;
 if(!plan||!marks.length)return marks;
 // The same hinge carries a shoot and its terminal organs. Seasonal
 // geometry never adds mass or four coincident springs to the wind model.
 if(marks.some(m=>m.terminalCohort!=null)){
  const out=marks.slice();
  for(const [i,m] of marks.entries())if(m.terminalCohort!=null){
   const atTip=(phase,materialId,color)=>out.push({...m,
    id:phase+'-flush-'+m.terminalCohort+'-'+i,materialId,color,seasonHinge:i});
   atTip('bloom-bud','waxy-tepal','#e9ddb1');
   atTip('bloom-cup','waxy-tepal','#fff8df');
   atTip('fruit-green','berry-pulp','#a2a05b');
   atTip('fruit-ripe','berry-pulp','#c37d62');
  }
  return out;
 }
 // Explicit fruit geometry can share the terminal flower attachment.
 if(ripening[species]||species==='adams-needle'||species==='coastalplain-honeycombhead'||species==='sand-cordgrass'||species==='dune-sandspur'||species==='seabeach-amaranth'||species==='beach-evening-primrose'||species==='blanketflower'||species==='southern-cattail')return marks;
 const form=plan[3],grass=form==='grain';
 // Several petals share a flower base. Each flower gives rise to one fruit.
 const flowering=marks.filter(m=>organFor(m.id)==='flower');
 const woody=['berry','acorn','cone'].includes(form);
 // A grass sculpt can finish with a plain culm. Its last blade axil carries the spike.
 if(grass&&!flowering.length&&part.id.startsWith('culm-')){
  const blade=marks.findLast(m=>m.id.startsWith('blade-'));
  if(blade){
   const spike={...blade,kind:'dab',axis:[0,1,0],up:[1,0,0],curl:.08,flex:.24,
    length:blade.length*.36,width:.13,seasonHinge:marks.indexOf(blade)};
   return [...marks,{...spike,id:'bloom-season-'+blade.id,color:'#b4ae79'},
    {...spike,id:'fruit-season-'+blade.id,color:nutColors.grain,width:.19}];
  }
 }
 if(!flowering.length&&!woody)return marks;
 const anchors=flowering.length?flowering:marks.filter((m,i)=>i%4===1&&/^(leaf|twig|fascicle|needle-|spray-)/.test(m.id));
 const out=marks.slice(),seen=new Set();
 for(const m of anchors){
  const key=m.root.map(v=>Math.round(v*100)).join('/');
  if(seen.has(key)||seen.size>=8)continue;
  seen.add(key);
  const common={...m,kind:'dab',curl:.08,flex:.22,seasonHinge:marks.indexOf(m)};
  if(!flowering.length){
   const pine=form==='cone';
   out.push({...common,id:'bloom-season-'+m.id,color:pine?'#c8ac63':'#d2c8a2',length:pine?.044:.025,width:.30});
  }
  if(form==='fruit'&&marks.some(mark=>mark.id.startsWith('fruit-')))continue;
  // Grass spikelets ripen on the same stem. Pods and fruit hang from the former flower base.
  out.push({...common,id:'fruit-season-'+m.id,color:nutColors[form],
   axis:grass?m.axis:[m.axis[0]*.38,-.92,m.axis[2]*.38],
   up:grass?m.up:[.64,.12,.75],length:grass?m.length:plan[4]??(form==='cone'?.075:form==='fruit'?.052:form==='seed'?.030:.025),
   width:grass?m.width:form==='pod'?.18:form==='acorn'?.38:.57});
 }
 return out;
}

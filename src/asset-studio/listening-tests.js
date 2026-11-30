import {Vector3} from 'three';
import {asset, newStudioLibrary, part, stamp, transform} from './model.js';
import {listeningSpaces,roomLayout} from './listening-spaces.js';
import {exampleWorlds} from './example-worlds.js';

function listeningRoom() {
  const library = newStudioLibrary();
  library.assets = [];
  library.world = {groundMaterialId:'stone', wind:{speed:0,heading:0}, instances:[]};
  return library;
}

function specimen(library, id, name, positions, stamps, fixed = true) {
  const sculpt = asset(name);
  sculpt.id = id;
  const body = part(name, stamps);
  body.id = 'body';
  body.pivot = [...stamps[0].position];
  body.physics = {fixed};
  sculpt.parts = [body];
  library.assets.push(sculpt);
  for (const [i,position] of positions.entries()) {
    library.world.instances.push({id:i===0?id:id+'-'+i, assetId:id, transform:{...transform(), position}});
  }
}

const bars = [['cotton','Felt'], ['wood','Wood'], ['stone','Stone'], ['bronze','Bronze']];
function materialRoom() {
  const library = listeningRoom();
  for (const [i,[id,label]] of bars.entries()) {
    const x = (i-(bars.length-1)/2)*1.34;
    specimen(library, id, label+' bar', [[x,0,0]],
      [stamp('box','add',[0,.68,0],[.50,.10,.35],id,.02)], false);
  }
  const feet = library.world.instances.flatMap(({transform})=>[-.32,.32].map(offset=>[transform.position[0]+offset,0,0]));
  specimen(library,'stone-foot','Stone foot',feet,[
    stamp('box','add',[0,.29,0],[.085,.29,.26],'stone',.015)]);
  return library;
}

function addBell(library,z=0) {
  specimen(library,'bell','Bronze bell',[[0,0,z]],[stamp('sphere','add',[0,.91,0],[.38,.28,.38],'bronze',.025)]);
  specimen(library,'post','Bell post',[[0,0,z]],[stamp('box','add',[0,.34,0],[.14,.34,.14],'wood',.02)]);
}

function echoCourt() {
  const library = listeningRoom();
  addBell(library);
  // Three five-metre paths go around the left end, through the opening and through the right pier.
  for (const [id,name,x,y,w,h] of [
    ['jamb','Left jamb',-.83,.88,.23,.88], ['pier','Right pier',1.73,.88,1.13,.88], ['lintel','Lintel',.9,2.04,1.96,.28]
  ]) specimen(library,id,name,[[x,y,2]],[stamp('box','add',[0,0,0],[w,h,.18],'stone',0)]);
  return library;
}

function enclosedRoom(layout){
  const library=listeningRoom();
  library.world.groundMaterialId=layout.space.floor;
  for(const m of library.materials)if(m.id==='wood'||m.id==='stone'){
    m.grainDepth*=.36;m.fleckAmount*=.48;
  }
  // Upholstery is stretched across panels and cushions. Keep its acoustic
  // porosity, and render the finished cloth as a close surface at room scale.
  library.materials.push({...library.materials.find(m=>m.id==='cotton'),id:'felt-panel',name:'Woven upholstery',
    color:'#86584e',fiberLength:0,surfaceMode:'auto'});
  if(layout.space.id==='concert')library.materials.push({...library.materials.find(m=>m.id==='wood'),
    id:'varnished-wood',name:'Varnished timber',color:'#b88861',porosity:.12,roughness:.36});
  addBell(library,layout.sourceZ);
  const blocks=new Map();
  for(const {id,name,material,position,size} of layout.panels){
    let sculpt=blocks.get(name);
    if(!sculpt){
      sculpt=asset(name);
      const body=part(name,[stamp('box','add',[0,0,0],[.5,.5,.5],material,0)]);
      body.physics={fixed:true};sculpt.parts=[body];library.assets.push(sculpt);blocks.set(name,sculpt);
    }
    library.world.instances.push({id,assetId:sculpt.id,
      transform:{...transform(),position:[...position],scale:[...size]}});
  }
  return library;
}

function selectListeningSpace(id){
  const space=listeningSpaces.find(s=>s.id===id)??listeningSpaces[0];
  if(!space.size)return {spaceId:space.id};
  const layout=roomLayout(space),depth=space.size[2];
  const near=[.65,.40,Math.sqrt(25-.65**2)],back=[0,.40,depth/2-1-layout.sourceZ];
  return {spaceId:space.id,roomLayout:layout,create:()=>enclosedRoom(layout),
    startSeat:view=>bellAudition(view,space.id==='concert'?back:near),
    guide:'Strike the bell from the same five-metre seat in each room, or try a short handclap to hear the room decay on its own.',
    auditions:[
      {label:'Bell · reference seat',listen:view=>bellAudition(view,near)},
      closeBell,
      {label:'Clap · reference seat',listen:view=>({...bellAudition(view,near),kind:'clap'})},
      {label:'Bell · back of room',listen:view=>bellAudition(view,back)},
      {label:'Strike from here',listen:view=>bellAudition(view)}
    ]};
}

// Local stamp coordinates follow the live part when the player moves a specimen.
function strike(view, instanceId) {
  const group = view.groups.get(instanceId);
  const sculpt = view.library.assets.find(a => a.id === group?.userData.assetId);
  const body = sculpt?.parts.find(p => p.id === 'body');
  const object = group?.children.find(p => p.userData.partId === body?.id);
  const shape = body?.stamps[0];
  if (!object?.visible || !shape) return {message:'The sound source is missing from this placement.'};
  const point = new Vector3(...shape.position);
  point.y += shape.size[1]+.035;
  return {kind:'impact', point:object.localToWorld(point), size:.40, level:.86,
    material:view.library.materials.find(m => m.id === shape.materialId)};
}

function bellAudition(view, offset) {
  const cue = strike(view,'bell');
  if (cue.point && offset) {
    cue.target = cue.point;
    cue.ear = cue.point.clone().add(new Vector3(...offset));
  }
  return cue;
}

function coastalStop(view, stop) {
  const pose = view.garden?.land?.transectViewpoints()[stop];
  if (!pose) return {message:'The coast is unavailable in this world.'};
  return {ear:new Vector3(...pose.position), target:new Vector3(...pose.target)};
}

function birdCall(view, species) {
  const land = view.garden?.land, fauna = view.garden?.fauna?.sim;
  if (!land || !fauna) return {message:'The coast is unavailable in this world.'};
  let nearest, best = Infinity;
  for (const flock of [fauna.agents,fauna.placedLinks]) for (const bird of flock) {
    if (bird.speciesId !== species || bird.alive === false || bird.emerged === false || bird.visibility < .1) continue;
    const d = view.camera.position.distanceToSquared(bird);
    if (d < best) {nearest=bird; best=d;}
  }
  if (!nearest) return {message:'No active bird of this species is nearby. Try another call.'};
  const point = new Vector3().copy(nearest);
  const offset = view.camera.position.clone().sub(point);
  offset.y = 0;
  if (offset.lengthSq() < .001) offset.z = 1;
  const ear = point.clone().add(offset.setLength(3.2));
  ear.y = Math.max(point.y+.65,land.height(ear.x,ear.z)+1.55,(view.sea?.height(ear.x,ear.z)??0)+.6);
  return {ear,target:point,kind:nearest.speciesId,point,size:.24,level:.67};
}

const closeBell={label:'Bell · 0.5 m',listen:view=>bellAudition(view,[0,0,.5])};
const beach = exampleWorlds.find(t => t.id === 'wetland');
export const listeningTests = [
  {id:'audio-materials', name:'Sound · Material strikes', create:materialRoom, tool:'nudge',
    framing:{direction:[0,.48,1],groundMargin:.15},
    guide:'Compare the same strike on felt, wood, stone and bronze. Play physics to knock a bar off its supports and hear it land.',
    auditions:bars.map(([id,name])=>({label:'Strike '+name.toLowerCase(),listen:view=>strike(view,id)}))},
  {id:'audio-paths', name:'Sound · Walls and echoes', spaces:listeningSpaces,selectSpace:selectListeningSpace,create:echoCourt, tool:'camera',
    framing:{direction:[-1,.75,1.45],groundMargin:.35},
    guide:'Compare the same bell from three seats equally far away. Then orbit or walk and strike it again from your own position.',
    auditions:[['Open path',[-3,.40,4]],['Through doorway',[0,.40,5]],['Behind stone',[3,.40,4]],['Strike from here']]
      .map(([label,offset])=>({label,listen:view=>bellAudition(view,offset)}))
      .concat(closeBell,{label:'Clap · reference seat',listen:view=>({...bellAudition(view,[-3,.40,4]),kind:'clap'})})},
  {...beach,id:'audio-coast',name:'Sound · Coastal field listening',initialTransect:'beach',
    guide:'Listen at the surf and inland, or locate a living bird and hear its call. Change wind speed to hear the shore respond.',
    auditions:[
      {label:'At the surf',listen:view=>coastalStop(view,'beach')},
      {label:'Inland scrub',listen:view=>coastalStop(view,'scrub')},
      ...[['Gull call','laughing-gull'],['Tern call','royal-tern'],['Sanderling call','sanderling']]
        .map(([label,species])=>({label,listen:view=>birdCall(view,species)}))
    ]}
];

import {material,newStudioLibrary,stamp} from '../src/asset-studio/model.js';

// An open vessel built like a brush session, with two handles that grow the
// bounds and a last set of narrow paint strokes. All 32 strokes are editable.
export function coilVase(){
 const library=newStudioLibrary(),asset=library.assets[0],part=asset.parts[0];
 asset.id='coil-vase';asset.name='Coil vase';asset.spacing=.05;
 library.world.instances[0].assetId=asset.id;
 library.materials.push(
  material('red-slip','Red slip','#be623b',{roughness:.78}),
  material('sea-glaze','Deep teal glaze','#106266',{roughness:.21}),
  material('shell-slip','Shell slip','#ffe0ab',{roughness:.53}));
 part.id='vessel';part.name='Coiled clay';part.stamps=[];part.strokeStarts=[];
 function stroke(point,mode='add',id='red-slip'){
  part.strokeStarts.push(part.stamps.length);
  for(let i=0;i<64;i++){
   const [p,size]=point(i*Math.PI/32,i);
   part.stamps.push(stamp('sphere',mode,p,size,id,mode==='add'?.034:0));
  }
 }
 const profile=[.41,.42,.45,.50,.56,.63,.69,.735,.76,.77,.765,.75,.72,.67,.60,.51,.43,.37,.35,.35,.37,.42];
 const ring=(r,y,w,h=w)=>a=>[[r*Math.cos(a),y,r*Math.sin(a)],[w,h,w]];
 stroke(ring(.205,.097,.287,.088));
 for(const [i,r] of profile.entries())stroke(ring(r,.13+.081*i,i===21?.133:.108,.116));
 for(const sign of [-1,1])stroke((_,i)=>{
  const a=Math.PI*i/63;
  return [[sign*(.41+.43*Math.sin(a)+.14*(1-Math.cos(a))),1.43+.273*Math.cos(a),0],[.082,.087,.085]];
 });
 stroke(ring(.47,.182,.132,.077),'paint','sea-glaze');
 stroke(ring(.84,.621,.162,.064),'paint','shell-slip');
 stroke(ring(.862,.878,.175,.211),'paint','sea-glaze');
 stroke(ring(.81,1.14,.172,.065),'paint','shell-slip');
 stroke(a=>[[.858*Math.cos(a),.88+.116*Math.sin(7*a),.858*Math.sin(a)],[.076,.058,.076]],'paint','shell-slip');
 stroke(ring(.44,1.592,.12,.081),'paint','sea-glaze');
 stroke(ring(.42,1.86,.218,.127),'paint','sea-glaze');
 return library;
}

export function localPaint(i=0){
 return stamp('sphere','paint',[.09*Math.sin(i),.79+.045*Math.cos(i),.894],[.108,.107,.099],'bronze',0);
}
export function growRim(){
 return stamp('sphere','add',[1.18,1.39,.05],[.2,.15,.127],'red-slip',.071);
}

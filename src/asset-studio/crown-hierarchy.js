// Preserve whole paths before subdividing their ribbons. A spatial median
// through individual fragments can put the base, middle and tip of a leaf
// in three different clumps, or consume a thin trunk in a patch of foliage.
export function crownHierarchy(rows){
 const paths=new Map(),stems=[],leaves=[],ordered=[],splits=[];
 for(const e of rows){
  const key=e.part+':'+e.hinge;
  let path=paths.get(key);
  if(!path){
   path={rows:[],cx:0,cy:0,cz:0};
   paths.set(key,path);
   (e.hinge<0?stems:leaves).push(path);
  }
  path.rows.push(e);path.cx+=e.cx;path.cy+=e.cy;path.cz+=e.cz;
 }
 // Two crossed leaves can have almost identical centres. Their ends
 // reveal that the two silhouettes need separate representatives.
 for(const p of paths.values()){
  const first=p.rows[0],last=p.rows.at(-1);
  for(const axis of ['x','y','z']){
   p['c'+axis]/=p.rows.length;
   p['base'+axis]=first['c'+axis]-.93*first['a'+axis];
   p['tip'+axis]=last['c'+axis]+.93*last['a'+axis];
  }
 }
 function branch(items,grain,limit=Infinity){
  if(items.length===1){
   if(!grain)return branch(items[0].rows,true,limit);
   const lo=ordered.length;ordered.push(items[0]);
   return {lo,hi:lo+1};
  }
  let axis,span=-1;
  for(const key of grain?['cx','cy','cz']:['cx','cy','cz','basex','basey','basez','tipx','tipy','tipz']){
   let low=Infinity,high=-Infinity;
   for(const e of items){low=Math.min(low,e[key]);high=Math.max(high,e[key]);}
   if(high-low>span){axis=key;span=high-low;}
  }
  items.sort((a,b)=>a[axis]-b[axis]);
  // Prefer natural gaps over cutting a dense fan at the median.
  let mid=Math.ceil(items.length/2),best=0;
  for(let i=1;i<items.length;i++){
   const gap=(items[i][axis]-items[i-1][axis])*Math.sqrt(i*(items.length-i));
   if(gap>best){best=gap;mid=i;}
  }
  const scale=grain ? .14 : items[0].rows[0].hinge<0 ? 3 : 1;
  const score=Math.min(limit,span*scale*Math.sqrt(items.length));
  return pair(branch(items.slice(0,mid),grain,score),branch(items.slice(mid),grain,score),score);
 }
 function pair(left,right,score){
  const node={left,right,lo:left.lo,hi:right.hi,score};
  splits.push(node);
  return node;
 }
 const tree=stems.length&&leaves.length?pair(branch(stems,false),branch(leaves,false),Infinity):
  branch(stems.length?stems:leaves,false);
 // The parent bounds its children's score. Break ties in parent-first order.
 splits.reverse().sort((a,b)=>b.score-a.score).forEach((node,i)=>node.split=i+1);
 ordered.tree=tree;
 return {ordered,splits};
}

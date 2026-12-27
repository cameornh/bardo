import {StrandContacts} from '../../experiments/construction/strand-contact.js';
import {Box3} from 'three';

// One edge per axial constraint. A fork has two children at the same
// material point, never an edge connecting the ends of its two lobes.
// Equal-area radii preserve the section of a thin ribbon without
// requiring that it always meets another ribbon broadside.
const friction=.38;
function edge(a,b,r){
 return {a,b,p:[a.p,b.p],prev:[a.start??a.last,b.start??b.last],edges:[{r}],w:[0,0],box:new Box3()};
}

function body(st){
 const {nodes,links}=st.drape;
 const rows=st.drape.colliders??=links.filter(l=>!l.bend).map(({a,b})=>
  edge(a,b,Math.sqrt(Math.min(a.area,b.area)/Math.PI)));
 const inv=nodes.length/st.g.mass;
 for(const e of rows){
  // Grip and holdfast forces are constraints on massive tissue. Giving a
  // pin infinite mass makes a contact infinitesimally near it require
  // unbounded displacement at the other end of its span.
  e.w[0]=e.w[1]=inv;
 }
 return rows;
}

// Prescribed motion of an undisturbed shoot is a boundary condition.
// It has zero inverse mass, just like a fixed holdfast.
export function rootEdge(p,q,r,from=p,to=q){
 return edge({p,last:from},{p:q,last:to},r);
}
function swept(row){
 const {p,prev,box,edges}=row;
 box.setFromPoints(p).expandByPoint(prev[0]).expandByPoint(prev[1]).expandByScalar(edges[0].r);
 return row;
}
const solver=new StrandContacts({edges:[]});
function project(a,b){
 if(a.a===b.a||a.a===b.b||a.b===b.a||a.b===b.b)return;
 if(a.box.intersectsBox(b.box))solver.pair(a,0,0,b,friction);
}

// Rebuild the swept boxes during projection. An axial correction or
// a finger can move a span all the way through another in one step.
export function bladeContacts(bodies,boundaries=[]){
 const groups=bodies.map(body);
 const fixed=boundaries.map(swept);
 return ()=>{
  solver.count=0;
  for(const rows of groups)for(const e of rows)swept(e);
  for(let k=0;k<groups.length;k++){
   const group=groups[k];
   for(let i=0;i<group.length;i++){
    const a=group[i];
    for(let j=0;j<i;j++){
     const b=group[j];
     if(a.a.arc-b.b.arc>a.edges[0].r+b.edges[0].r||a.a.arc<b.a.arc)project(a,b);
    }
    for(let j=0;j<k;j++)for(const b of groups[j])project(a,b);
    for(const b of fixed)project(a,b);
   }
  }
  return solver.count;
 };
}

export function heldEdges(props,except){
 const out=[];
 for(const list of [props?.heldFronds,props?.dynamicGroups?.values()])if(list)for(const st of list){
  if(!st.held||!st.g.leaf||!st.drape||st===except)continue;
  for(const {a,b,bend} of st.drape.links)if(!bend)
   out.push(rootEdge(a.p,b.p,Math.sqrt(Math.min(a.area,b.area)/Math.PI),a.start??a.last,b.start??b.last));
 }
 return out;
}

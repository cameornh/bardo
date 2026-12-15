// Unilateral, zero-compliance XPBD contacts. Geometry and mass come from the
// simulation mesh, independent of the renderer and of triangle winding.
import {Triangle, Vector3} from 'three';

const vertex = 0, edge = 1, face = 2;
const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
const u = new Vector3(), v = new Vector3(), delta = new Vector3(), normal = new Vector3();
const closest = new Vector3(), bary = new Vector3(), oldDelta = new Vector3(), temp = new Vector3();
const tri = new Triangle(a,b,c), centre = new Vector3();

function point(feature, local, out, previous=false) {
  return out.fromArray(previous ? feature.body.previous : feature.body.positions, 3*feature.ids[local]);
}

// Coefficients describe the closest point on each feature. Opposite signed
// coefficients apply equal and opposite impulses, including on unequal masses.
function project(first, second, weights, amount) {
  let denominator=0, k=0;
  for (const feature of [first,second]) if (feature) {
    for (const id of feature.ids) denominator+=feature.body.inverseMass[id]*weights[k++]**2;
  }
  if (!denominator || amount<=0) return;
  const lambda=amount/denominator;
  k=0;
  for (const feature of [first,second]) if (feature) {
    const body=feature.body;
    for (const id of feature.ids) {
      const scale=body.inverseMass[id]*weights[k++]*lambda;
      if (!scale) continue;
      const i=3*id;
      body.positions[i]+=normal.x*scale;
      body.positions[i+1]+=normal.y*scale;
      body.positions[i+2]+=normal.z*scale;
    }
  }
}

// Test a swept vertex and face, or two swept edges, at their coplanar
// instant. Only accept points lying on both finite features at that instant.
// All four vertices move linearly over the fixed substep. A single sign
// change is bracketed here; this is not a general multi-root CCD solver.
const sample=[new Vector3(),new Vector3(),new Vector3(),new Vector3()];
const history=[new Vector3(),new Vector3(),new Vector3(),new Vector3()];
const end=[a,b,c,d];
const su=new Vector3(),sv=new Vector3(),sw=new Vector3(),sn=new Vector3();
function orientedVolume(points, edges) {
  su.subVectors(points[1],points[0]);
  sv.subVectors(edges?points[3]:points[2],edges?points[2]:points[0]);
  sw.subVectors(edges?points[0]:points[3],edges?points[2]:points[0]);
  return sn.crossVectors(su,sv).dot(sw);
}

function crossing(first,second,skin,edges,volumeNow) {
  if (edges) {
    point(first,0,history[0],true);point(first,1,history[1],true);
    point(second,0,history[2],true);point(second,1,history[3],true);
  } else {
    for(let i=0;i<3;i++) point(second,i,history[i],true);
    point(first,0,history[3],true);
  }
  const before=orientedVolume(history,edges);
  if (before*volumeNow>=0) return false;
  let lo=0,hi=1;
  for(let i=0;i<12;i++) {
    const t=(lo+hi)/2;
    for(let j=0;j<4;j++) sample[j].lerpVectors(history[j],end[j],t);
    if (orientedVolume(sample,edges)*before>0) lo=t;
    else hi=t;
  }
  let weights;
  if (edges) {
    const uu=su.lengthSq(),uv=su.dot(sv),vv=sv.lengthSq(),det=uu*vv-uv*uv;
    if(det<1e-10*uu*vv || det<=0) return false;
    const du=sw.dot(su),dv=sw.dot(sv);
    const s=(uv*dv-vv*du)/det,t=(uu*dv-uv*du)/det;
    if(s<0 || s>1 || t<0 || t>1) return false;
    weights=[1-s,s,t-1,-t];
  } else {
    if (!Triangle.getBarycoord(sample[3],sample[0],sample[1],sample[2],bary) ||
        Math.min(bary.x,bary.y,bary.z)<-1e-7) return false;
    weights=[1,-bary.x,-bary.y,-bary.z];
  }
  orientedVolume(end,edges);
  normal.copy(sn).normalize().multiplyScalar(Math.sign(before));
  // The signed gap is measured along the current separating normal, using
  // the material points at impact rather than unrelated end-of-step points.
  delta.set(0,0,0);
  let k=0;
  for (const feature of [first,second]) for(let i=0;i<feature.ids.length;i++)
    delta.addScaledVector(point(feature,i,temp),weights[k++]);
  project(first,second,weights,skin-delta.dot(normal));
  return true;
}

function vertexFace(node,surface,skin) {
  point(surface,0,a);point(surface,1,b);point(surface,2,c);point(node,0,d);
  u.subVectors(b,a);v.subVectors(c,a);normal.crossVectors(u,v);
  const length=normal.length();
  if (length<1e-12) return;
  const volume=delta.subVectors(d,a).dot(normal),gap=Math.abs(volume)/length;
  const travel=node.travel+surface.travel;
  if (gap>skin+travel) return;
  if (gap<=travel && crossing(node,surface,skin,false,volume)) return;
  if (gap>=skin || !tri.getBarycoord(d,bary) || Math.min(bary.x,bary.y,bary.z)<-1e-7) return;
  normal.multiplyScalar((volume<0?-1:1)/length);
  if (!volume && temp.subVectors(point(node,0,closest,true),point(surface,0,oldDelta,true)).dot(normal)<0)
    normal.negate();
  project(node,surface,[1,-bary.x,-bary.y,-bary.z],skin-gap);
}

function edgeEdge(first,second,skin) {
  point(first,0,a);point(first,1,b);point(second,0,c);point(second,1,d);
  u.subVectors(b,a);v.subVectors(d,c);delta.subVectors(a,c);
  const uu=u.lengthSq(), vv=v.lengthSq(), uv=u.dot(v);
  if (uu<1e-16 || vv<1e-16) return;
  const du=delta.dot(u), dv=delta.dot(v), det=uu*vv-uv*uv;
  const clamp=t=>Math.max(0,Math.min(1,t));
  let s=det>1e-10*uu*vv ? clamp((uv*dv-vv*du)/det) : 0;
  const t=clamp((uv*s+dv)/vv);
  s=clamp((uv*t-du)/uu);
  const volume=normal.crossVectors(u,v).dot(delta);
  delta.addScaledVector(u,s).addScaledVector(v,-t);
  const gap=delta.length(),travel=first.travel+second.travel;
  if (gap>skin+travel) return;
  if (gap<=travel && crossing(first,second,skin,true,volume)) return;
  if (gap>=skin) return;
  if (gap>1e-9) normal.copy(delta).multiplyScalar(1/gap);
  else {
    oldDelta.subVectors(point(first,0,closest,true).lerp(point(first,1,temp,true),s),
      point(second,0,bary,true).lerp(point(second,1,temp,true),t));
    if (oldDelta.lengthSq()>1e-18) normal.copy(oldDelta);
    if (normal.lengthSq()<1e-18) return;
    normal.normalize();
  }
  project(first,second,[1-s,s,t-1,-t],skin-gap);
}

function sphereFace(surface,sphere,skin) {
  const radius=sphere[3]+skin;
  if (surface.minX>sphere[0]+radius || surface.maxX<sphere[0]-radius ||
      surface.minY>sphere[1]+radius || surface.maxY<sphere[1]-radius ||
      surface.minZ>sphere[2]+radius || surface.maxZ<sphere[2]-radius) return;
  point(surface,0,a);point(surface,1,b);point(surface,2,c);
  centre.fromArray(sphere);tri.closestPointToPoint(centre,closest);
  normal.subVectors(closest,centre);
  const distance=normal.length();
  if (distance>=radius || !tri.getBarycoord(closest,bary)) return;
  if (distance>1e-9) normal.divideScalar(distance);
  else {
    tri.getNormal(normal);
    if (normal.dot(temp.subVectors(point(surface,0,delta,true),centre))<0) normal.negate();
  }
  project(surface,null,[bary.x,bary.y,bary.z],radius-distance);
}

function setBounds(feature) {
  const p=feature.body.positions, prev=feature.body.previous;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,travelSq=0;
  for (const id of feature.ids) {
    const i=id*3, x=p[i],y=p[i+1],z=p[i+2],px=prev[i],py=prev[i+1],pz=prev[i+2];
    x0=Math.min(x0,x,px);x1=Math.max(x1,x,px);
    y0=Math.min(y0,y,py);y1=Math.max(y1,y,py);
    z0=Math.min(z0,z,pz);z1=Math.max(z1,z,pz);
    travelSq=Math.max(travelSq,(x-px)**2+(y-py)**2+(z-pz)**2);
  }
  feature.minX=x0;feature.minY=y0;feature.minZ=z0;
  feature.maxX=x1;feature.maxY=y1;feature.maxZ=z1;feature.travel=Math.sqrt(travelSq);
}

function overlaps(f,g,pad) {
  return f.maxX+pad>=g.minX && g.maxX+pad>=f.minX && f.maxY+pad>=g.minY && g.maxY+pad>=f.minY &&
    f.maxZ+pad>=g.minZ && g.maxZ+pad>=f.minZ;
}

// The closest points supply a separating axis even for coplanar edges.
// Test the complete projected features on that axis: an approximate closest
// point or degenerate edge can only keep an extra candidate.
function separatedAtAnchor(f,g,distance) {
  if (f.type===edge) {
    point(f,0,a);point(f,1,b);point(g,0,c);point(g,1,d);
    u.subVectors(b,a);v.subVectors(d,c);delta.subVectors(a,c);
    const uu=u.lengthSq(),vv=v.lengthSq(),uv=u.dot(v);
    if (uu<1e-16 || vv<1e-16) return false;
    const du=u.dot(delta),dv=v.dot(delta),det=uu*vv-uv*uv;
    let s=det>1e-10*uu*vv ? Math.max(0,Math.min(1,(uv*dv-vv*du)/det)) : 0;
    const t=Math.max(0,Math.min(1,(uv*s+dv)/vv));
    s=Math.max(0,Math.min(1,(uv*t-du)/uu));
    delta.addScaledVector(u,s).addScaledVector(v,-t);
    const projectedGap=Math.min(delta.dot(a),delta.dot(b))-Math.max(delta.dot(c),delta.dot(d));
    return projectedGap>0 && projectedGap**2>distance**2*delta.lengthSq();
  }
  const node=f.type===vertex?f:g,surface=f.type===face?f:g;
  point(node,0,d);point(surface,0,a);point(surface,1,b);point(surface,2,c);
  tri.closestPointToPoint(d,closest);
  delta.subVectors(d,closest);
  const projectedGap=delta.dot(d)-Math.max(delta.dot(a),delta.dot(b),delta.dot(c));
  return projectedGap>0 && projectedGap**2>distance**2*delta.lengthSq();
}

function candidates(f,g,pad,pairs) {
  if (f.type+g.type!==2 || !overlaps(f,g,pad)) return;
  if (f.body===g.body) for (const id of f.ids) if(g.ids.includes(id)) return;
  if(!separatedAtAnchor(f,g,Math.sqrt(3)*pad+f.travel+g.travel)) pairs.push(f,g);
}

function testPair(f,g,skin) {
  if(f.body===g.body&&f.body.contactSleeping)return;
  if (!overlaps(f,g,skin)) return;
  if (f.type===edge) edgeEdge(f,g,skin);
  else if (f.type===vertex) vertexFace(f,g,skin);
  else vertexFace(g,f,skin);
}

// Dense meshes occupy a sparse 3-D hash grid. Store the three feature kinds
// in separate chains so a vertex only visits faces and an edge only edges.
// Oversized swept boxes take the direct path rather than flooding the grid.
class ContactGrid {
  constructor(capacity) {
    const slots=2**Math.ceil(Math.log2(capacity*4));
    this.head=new Int32Array(slots*3);this.mask=slots-1;
    this.next=new Int32Array(capacity*12);this.items=new Int32Array(this.next.length);
    this.seen=new Int32Array(capacity);this.oversized=[];
  }
  collect(features,skin,width,pairs) {
    const {head,seen,oversized,mask}=this;
    head.fill(-1);seen.fill(-1);oversized.length=0;
    let used=0;
    for (let i=0;i<features.length;i++) {
      const f=features[i];
      const x0=Math.floor((f.minX-skin)/width),x1=Math.floor(f.maxX/width);
      const y0=Math.floor((f.minY-skin)/width),y1=Math.floor(f.maxY/width);
      const z0=Math.floor((f.minZ-skin)/width),z1=Math.floor(f.maxZ/width);
      const cells=(x1-x0+1)*(y1-y0+1)*(z1-z0+1);
      if(cells>64) {
        for(let j=0;j<i;j++) candidates(f,features[j],skin,pairs);
        oversized.push(f);continue;
      }
      for(const g of oversized) candidates(f,g,skin,pairs);
      if(used+cells>this.next.length) {
        const next=new Int32Array(this.next.length*2),items=new Int32Array(next.length);
        next.set(this.next);items.set(this.items);this.next=next;this.items=items;
      }
      for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++) for(let z=z0;z<=z1;z++) {
        const slot=3*((Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&mask);
        for(let k=head[slot+2-f.type];k>=0;k=this.next[k]) {
          const j=this.items[k];
          if(seen[j]===i || j===i) continue;
          seen[j]=i;candidates(f,features[j],skin,pairs);
        }
        const key=slot+f.type;
        this.items[used]=i;this.next[used]=head[key];head[key]=used++;
      }
    }
  }
}

export class FabricContacts {
  constructor(skin=.002) {
    if (!Number.isFinite(skin) || skin<=0) throw Error('A positive fabric contact distance is required');
    this.skin=skin;
    this.surfaces=new Map();
    this.active=[];this.pairs=[];this.rebuild=true;
  }

  // faceEnabled lets a tear remove triangles without rebuilding the mesh.
  // Replace the registration to remesh an object. Node mass and pins are live.
  add(body,indices,faceEnabled=null,spheres=[]) {
    if (indices.length%3 || !indices.length) throw Error('Expected indexed fabric triangles');
    const vertices=new Map(),edges=new Map(),features=[];
    const make=(type,ids)=>{const f={type,ids,body,enabled:true};features.push(f);return f;};
    const faces=[];
    for (let i=0;i<indices.length;i+=3) {
      const ids=[indices[i],indices[i+1],indices[i+2]];
      if (new Set(ids).size!==3 || ids.some(id=>!Number.isInteger(id)||id<0||id>=body.count))
        throw Error('Invalid fabric triangle');
      const triangle=make(face,ids),boundary=[];
      for (let j=0;j<3;j++) {
        const id=ids[j],next=ids[(j+1)%3],key=Math.min(id,next)+','+Math.max(id,next);
        if (!vertices.has(id)) vertices.set(id,make(vertex,[id]));
        if (!edges.has(key)) edges.set(key,make(edge,[id,next]));
        boundary.push(vertices.get(id),edges.get(key));
      }
      faces.push({triangle,boundary});
    }
    let length=0;
    for (const e of edges.values()) length+=a.fromArray(body.rest,e.ids[0]*3).distanceTo(b.fromArray(body.rest,e.ids[1]*3));
    this.surfaces.set(body,{features,faces,faceEnabled,spheres,anchors:new Float32Array(body.positions.length),edgeLength:length/edges.size});
    this.updateSpacing();
  }

  updateSpacing() {
    this.rebuild=true;
    this.active.length=0;this.pairs.length=0;this.candidates=[];
    if(this.grid) this.grid.oversized.length=0;
    if(!this.surfaces.size) this.grid=null;
    const widths=Array.from(this.surfaces.values(),s=>s.edgeLength).sort((a,b)=>a-b);
    this.spacing=Math.max(this.skin,widths[Math.floor(widths.length/2)]||0);
  }
  remove(body) {if(this.surfaces.delete(body)) this.updateSpacing();}

  solve(spheres=[]) {
    if (!this.surfaces.size) return;
    if(this.surfaces.size===1&&!spheres.length){
      const [body,surface]=this.surfaces.entries().next().value;
      if(body.contactSleeping&&!surface.spheres.length&&!surface.faceEnabled)return;
    }
    const active=this.active, skin=this.skin;
    // A buffered neighbor list can be reused while every vertex stays inside
    // its anchor margin. Two endpoints can each move half the padding before
    // a previously excluded pair could enter the contact distance.
    const padding=Math.max(2*skin,this.spacing*.24),limit=padding/2;
    let rebuild=this.rebuild;
    for (const [body,surface] of this.surfaces) {
      const {features,faces,faceEnabled,spheres:localSpheres,anchors}=surface;
      if (faceEnabled) {
        let changed=false;
        for(let i=0;i<faces.length;i++) {
          const triangle=faces[i].triangle, enabled=!!faceEnabled(i);
          if(triangle.enabled!==enabled) changed=true;
          triangle.enabled=enabled;
        }
        if(changed) {
          for(const f of features) if(f.type!==face) f.enabled=false;
          for(const {triangle,boundary} of faces) if(triangle.enabled) for(const f of boundary) f.enabled=true;
          rebuild=true;
        }
      }
      if(spheres.length || localSpheres.length) {
        for (const {triangle:f} of faces) if (f.enabled) {
          setBounds(f);
          for (const s of spheres) sphereFace(f,s,skin);
          for (const s of localSpheres) sphereFace(f,s,skin);
        }
      }
      if(!rebuild) {
        for(let i=0;i<anchors.length;i++) if(Math.abs(body.positions[i]-anchors[i])>limit ||
          Math.abs(body.previous[i]-anchors[i])>limit) {rebuild=true;break;}
      }
    }
    if(rebuild) {
      active.length=0;
      for(const [body,{features,anchors}] of this.surfaces) {
        anchors.set(body.positions);
        for(const f of features) if(f.enabled) active.push(f);
      }
    }
    const pairs=this.pairs;
    if(rebuild) {
      for(const f of active) setBounds(f);
      const pad=skin+padding;
      pairs.length=0;
      if(active.length>512) {
        if(!this.grid || this.grid.seen.length<active.length) this.grid=new ContactGrid(active.length);
        this.grid.collect(active,pad,this.spacing,pairs);
      } else {
        active.sort((x,y)=>x.minX-y.minX);
        for (let i=0;i<active.length;i++) {
          const f=active[i];
          for(let j=i+1;j<active.length;j++) {
            const g=active[j];
            if(g.minX>f.maxX+pad) break;
            candidates(f,g,pad,pairs);
          }
        }
      }
      this.candidates=[...new Set(pairs)];
      this.rebuild=false;
    } else {
      for(const f of this.candidates) setBounds(f);
    }
    for(let i=0;i<pairs.length;i+=2) testPair(pairs[i],pairs[i+1],skin);
  }
}

// All registered objects predict together before contact projection and
// reconstruct velocities together afterwards. A strand can share the world
// with sheets while retaining its own centerline constraints and colliders.
export class FabricContactWorld {
  constructor(skin=.002) {
    this.contacts=new FabricContacts(skin);
    this.objects=new Map();
  }
  add(body,triangles,{faceEnabled,begin,collide,finish,spheres}={}) {
    if (triangles?.length) this.contacts.add(body,triangles,faceEnabled,spheres);
    else this.contacts.remove(body);
    this.objects.set(body,{begin,collide,finish,spheres});
  }
  remove(body) {this.objects.delete(body);this.contacts.remove(body);}
  step(dt,iterations,{forces={},probe=null,spheres=[]}={}) {
    for (const [body,options] of this.objects) {
      if (options.begin) options.begin(dt);
      else body.begin(dt,forces);
    }
    for (let i=0;i<iterations;i++) {
      for (const [body,options] of this.objects) {
        body.solve(dt);
        if (options.collide) options.collide(dt);
        else {
          const solids=options.spheres?.length ? (spheres.length ? spheres.concat(options.spheres) : options.spheres) : spheres;
          body.collide(probe,dt,this.contacts.skin,solids);
        }
      }
      this.contacts.solve(spheres);
    }
    for (const [body,options] of this.objects) {
      if (options.finish) options.finish(dt);
      else body.finish(dt);
    }
  }
}

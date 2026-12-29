// Local fish perception. Positions and escape signals are frozen for each fauna
// step so a startle cannot travel through an entire school in one update.
const CELL = 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function fishReach(length){
 return Math.min(CELL,Math.max(1.1,length*24));
}

// Both the conservative GPU mask and the fine CPU index can visit rows
// out of order. Equal distances must have the original coarse grid's
// order (x, then z, then most recently linked). Keep just five slots.
function consider(sense,p,d,ordered=false){
 const {nearest,distances}=sense,n=nearest.length;
 if(n===5&&(d>distances[4]||ordered&&d===distances[4]))return;
 let j=0;
 while(j<n){
  if(d<distances[j])break;
  if(!ordered&&d===distances[j]){
   const q=nearest[j],dx=Math.floor(p.x/CELL)-Math.floor(q.x/CELL),dz=Math.floor(p.z/CELL)-Math.floor(q.z/CELL);
   if(dx<0||(!dx&&(dz<0||(!dz&&p.ordinal>q.ordinal))))break;
  }
  j++;
 }
 if(j===5)return;
 for(let k=Math.min(4,n);k>j;k--){nearest[k]=nearest[k-1];distances[k]=distances[k-1];}
 nearest[j]=p;distances[j]=d;
}

export class FishNeighborhood {
 constructor() {
  this.cells = new Map();
  this.rows = [];
  this.index = new WeakMap();
  this.sense = {nearest: [], distances: []};
  this.count = 0;
 }

 clear() {
  this.indexed=false;
  this.prepared = null;
  this.candidates=null;
  this.count = 0;
 }

 add(a) {
  if (a.carried || a.gizmoDragged || a.alive === false) return;
  const i = this.count++;
  const row = this.rows[i] ??= {};
  this.index.set(a,i);
  row.ordinal=i;
  row.agent = a;
  row.reach = fishReach(clamp((a.len||.07)*(a.sizeScale??1),.035,.35));
  row.x = a.x; row.y = a.y; row.z = a.z;
  row.vx = a.vx || 0; row.vy = a.vy || 0; row.vz = a.vz || 0;
  row.escape = a.fishAlarmAt ?? -Infinity;
  row.escapeX = a.escapeX || 0; row.escapeY = a.escapeY ?? -1; row.escapeZ = a.escapeZ || 0;
  this.indexed=false;
 }

 // Build the JS grid only when a hunting predator or fallback search needs it.
 ensureCells(){
  if(this.indexed)return;
  this.cells.clear();
  this.fine?.clear();
  this.crowded=false;
  for(let i=0;i<this.count;i++){
   const row=this.rows[i];
   const key=Math.floor(row.x/CELL)+':'+Math.floor(row.z/CELL);
   row.next=this.cells.get(key);
   this.cells.set(key,i);
   row.population=row.next===undefined?1:this.rows[row.next].population+1;
   if(row.population>=32)this.crowded=true;
  }
  if(this.crowded){
   const fine=this.fine??=new Map(),radius=CELL/4;
   for(let i=0;i<this.count;i++){
    const row=this.rows[i],key=Math.floor(row.x/radius)+':'+Math.floor(row.z/radius);
    row.nextFine=fine.get(key);
    fine.set(key,row);
   }
  }
  this.indexed=true;
 }

 // A short search can certify the exact answer in a crowded school.
 // The nine cells contain the whole horizontal disk of radius CELL/4.
 // Five live neighbours inside that sphere beat every omitted row.
 // Sparse groups and exposed edges still use the complete search.
 readDense(a){
  const radius=CELL/4,r2=radius*radius;
  const x=Math.floor(a.x/radius),z=Math.floor(a.z/radius),{nearest,distances}=this.sense;
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
   let p=this.fine.get(i+':'+j);
   while(p){
    if(p.agent!==a&&p.agent.alive!==false&&p.agent.speciesId===a.speciesId){
     const d=(p.x-a.x)**2+(p.y-a.y)**2+(p.z-a.z)**2;
     if(d<r2)consider(this.sense,p,d);
    }
    p=p.nextFine;
   }
  }
  if(nearest.length===5)return true;
  nearest.length=distances.length=0;
  return false;
 }

 // A predator can consume a neighbor earlier in this same step. In that
 // case the reference search also finds a replacement for the missing fish.
 readPrepared(a,reach) {
  const i=this.index.get(a);
  if(i===undefined||i>=this.count)return false;
  const row=this.rows[i];
  if(row.agent!==a||a.x!==row.x||a.y!==row.y||a.z!==row.z||reach!==row.reach)return false;
  const {nearest,distances}=this.sense;
  for(let k=5*i;k<5*i+5;k++){
   const id=this.prepared[k];
   if(id<0)break;
   const p=this.rows[id];
   if(p.agent.alive===false||p.agent.speciesId!==a.speciesId){
    nearest.length=distances.length=0;
    return false;
   }
   nearest.push(p);
   const dx=p.x-a.x,dy=p.y-a.y,dz=p.z-a.z;
   distances.push(dx*dx+dy*dy+dz*dz);
  }
  return true;
 }

 // Conservative worker lists can span several ticks. Rank candidates using
 // today's frozen positions and the same cell traversal order for ties.
 readCandidates(a,reach){
  const i=this.index.get(a),origin=this.rows[i];
  if(i===undefined||i>=this.count||origin.agent!==a||a.x!==origin.x||a.y!==origin.y||a.z!==origin.z||reach!==origin.reach)return false;
  const words=Math.ceil(this.count/32);
  for(let word=0;word<words;word++){
   let bits=this.candidates[i*words+word];
   while(bits){
    const bit=31-Math.clz32(bits&-bits),index=32*word+bit,row=this.rows[index];
    bits&=bits-1;
    if(row.agent.alive===false||row.agent.speciesId!==a.speciesId)continue;
    const d=(row.x-a.x)**2+(row.y-a.y)**2+(row.z-a.z)**2;
    if(d<reach*reach)consider(this.sense,row,d);
   }
  }
  return true;
 }
 closestBait(predator, range, maxLength=Infinity) {
  this.ensureCells();
  let found, best = range*range;
  for (let x = Math.floor((predator.x-range)/CELL); x <= Math.floor((predator.x+range)/CELL); x++) {
   for (let z = Math.floor((predator.z-range)/CELL); z <= Math.floor((predator.z+range)/CELL); z++) {
    let i = this.cells.get(x + ':' + z);
    while (i !== undefined) {
     const p = this.rows[i]; i = p.next;
     if (p.agent.isPlaced || p.agent.alive === false || (p.agent.visibility ?? 1) < .1) continue;
     if((p.agent.len??0)*(p.agent.sizeScale??1)>maxLength)continue;
     const d2 = (p.x-predator.x)**2 + (p.y-predator.y)**2 + (p.z-predator.z)**2;
     if (d2 < best) { found = p.agent; best = d2; }
    }
   }
  }
  return found;
 }

 // Keep the closest visible few. A fish can join a passing group even when
 // it originated in a different habitat patch or was placed by the player.
 observe(a, time) {
  const out = this.sense;
  const {nearest, distances} = out;
  nearest.length = distances.length = 0;
  const length = clamp((a.len || .07) * (a.sizeScale ?? 1), .035, .35);
  const reach = fishReach(length);
  const headingX = Math.cos(a.yaw), headingZ = Math.sin(a.yaw);
  if (!(this.candidates && this.readCandidates(a,reach)) && !(this.prepared && this.readPrepared(a,reach))) {
   this.ensureCells();
   if(!(this.crowded&&this.readDense(a)))for (let x = Math.floor((a.x - reach) / CELL); x <= Math.floor((a.x + reach) / CELL); x++) {
    for (let z = Math.floor((a.z - reach) / CELL); z <= Math.floor((a.z + reach) / CELL); z++) {
     let i = this.cells.get(x + ':' + z);
     while (i !== undefined) {
      const p = this.rows[i];
      i = p.next;
      if (p.agent === a || p.agent.speciesId !== a.speciesId || p.agent.alive === false) continue;
      const dx = p.x-a.x, dy = p.y-a.y, dz = p.z-a.z;
      const d2 = dx*dx + dy*dy + dz*dz;
      if(d2<reach*reach)consider(out,p,d2,true);
     }
    }
   }
  }
  let x = 0, y = 0, z = 0, weight = 0, alarmAt = -Infinity;
  for (let j = 0; j < nearest.length; j++) {
   const p = nearest[j], d = Math.max(.001, Math.sqrt(distances[j]));
   const nx = (p.x-a.x)/d, ny = (p.y-a.y)/d, nz = (p.z-a.z)/d;
   const ahead = nx*headingX + nz*headingZ;
   const w = (1 - d/reach) * (.75 + .25*ahead);
   const separation = 2.35 * clamp((2.4*length-d)/(1.8*length), 0, 1);
   const attraction = .78 * clamp((d-4*length)/(8*length), 0, 1);
   const following = .75 * Math.max(0, ahead);
   x += w * ((attraction-separation)*nx + following*p.vx);
   y += w * ((attraction-separation)*ny + following*p.vy);
   z += w * ((attraction-separation)*nz + following*p.vz);
   weight += w;
   // Give the cue time to arrive, and let it expire. Relays retain the
   // original alarm time, preventing feedback from echoing indefinitely.
   const age = time - p.escape;
   if (age >= .07 && age < .6 && d < 12*length && p.escape > alarmAt) {
    alarmAt = p.escape; out.escapeX = p.escapeX; out.escapeY = p.escapeY; out.escapeZ = p.escapeZ;
   }
  }
  const norm = 1 / Math.max(.35, weight);
  out.x = x*norm; out.y = y*norm; out.z = z*norm;
  out.pace = clamp((out.x*headingX + out.z*headingZ)*.45, -.19, .32);
  out.alarmAt = alarmAt;
  return out;
 }
}

export function swimDepth(a, dt, bed, surface, target, feedTilt = 0, ceiling = surface) {
 const h = (a.height || .03) * (a.sizeScale ?? 1);
 const clearance = Math.min(a.speciesId==='southern-flounder' ? Math.max(.01,h*.46) : Math.max(.025,h*.75), Math.max(0,(surface-bed)*.33));
 const low = bed + clearance, high = Math.max(low, surface-clearance);
 const limit = Math.min(.85, .06 + .72*(a.speed || 0));
 const desired = clamp(1.7*(clamp(target,low,high)-a.y), -limit, limit);
 a.vy = (a.vy || 0) + (desired-(a.vy || 0))*(-Math.expm1(-4.2*dt));
 const bound = Math.max(high, Math.min(a.y, ceiling-clearance));
 a.y = clamp(a.y + a.vy*dt, low, bound);
 if ((a.y <= low && a.vy < 0) || (a.y >= bound && a.vy > 0)) a.vy = 0;
 // Studio forward pitch is positive nose-down.
 const pitch = feedTilt - Math.atan2(a.vy, Math.max(.1,a.speed || 0));
 a.pitch = (a.pitch || 0) + (clamp(pitch,-.67,.67)-(a.pitch || 0))*(-Math.expm1(-5*dt));
}

// Weak, discrete surface cues invite a short inspection. Remember the spot
// after the ripple decays and keep a stand-off distance as the fish approaches.
export function inspectRipple(a, sense, time) {
 if (sense?.kind === 'splash' && sense.threat > .055 && sense.threat < .3 &&
     time >= (a.nextInspection ?? 0) && (a.fear || 0) < .28) {
  a.inspectX = sense.threatX; a.inspectZ = sense.threatZ; a.inspectY = sense.threatY;
  a.inspectUntil = time + 1.8 + (a.rank ?? .5)*1.6;
  a.nextInspection = a.inspectUntil + 4;
 }
 return time < (a.inspectUntil ?? -Infinity);
}

export function pitchFishLobes(out, start, a) {
 const angle = -(a.pitch || 0);
 if (Math.abs(angle) < .001) return;
 const c = Math.cos(angle), s = Math.sin(angle), fx = Math.cos(a.yaw), fz = Math.sin(a.yaw);
 for (let i = start; i < out.length; i++) {
  const p = out[i];
  const forward = (p.cx-a.x)*fx + (p.cz-a.z)*fz, up = p.cy-a.y;
  const shift = forward*(c-1)-up*s;
  p.cx += fx*shift; p.cz += fz*shift; p.cy = a.y + forward*s + up*c;
  const along = p.ax*fx + p.az*fz, cross = p.sx*fx + p.sz*fz;
  const da = along*(c-1)-p.ay*s, ds = cross*(c-1)-p.sy*s;
  p.ax += fx*da; p.az += fz*da; p.ay = along*s + p.ay*c;
  p.sx += fx*ds; p.sz += fz*ds; p.sy = cross*s + p.sy*c;
 }
}

// A fast start is one tail bend and counterstroke. Sustained danger can keep
// the fish in cover or on the run, but a second start requires a new onset.
export function fishStartle(a, sense, threshold, time, dt) {
 if (sense.threat > threshold) {
  a.fear = Math.min(1, Math.max(a.fear || 0,sense.threat));
  a.threatX = sense.threatX; a.threatZ = sense.threatZ;
  if (!a.startleLatched && time >= (a.nextFastStart ?? 0)) {
   a.cStartTimer = .24;
   a.cStartDir = Math.cos(a.yaw)*(a.z-a.threatZ) - Math.sin(a.yaw)*(a.x-a.threatX) >= 0 ? 1 : -1;
   a.nextFastStart = time + 1.1;
   a.startleLatched = true;
  }
 } else if (sense.threat < threshold*.55) {
  a.startleLatched = false;
 }
 a.cStartTimer = Math.max(0,(a.cStartTimer || 0)-dt);
 return Math.min(1.1,(a.len || .1)*5) * Math.sin(Math.PI*a.cStartTimer/.24);
}

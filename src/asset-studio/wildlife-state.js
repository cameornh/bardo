import {Resident} from './coastal-fauna.js';
// One publication includes both sides of every transaction. Preserve identity
// for the objects shared by a school, a food cell, the picker and the renderer.
const external = new Set(['land','movingGrainNear','assignSupport','marshStand','marshAssets','marshCrowns','marshPlaced','fishNeighborhood','wildlife','perception','poseLag']);
const persistent = new Set(['_recruitClock','_lastStreamKey','_calcHunger','_hxThreatX','_hxThreatZ']);
const keep = key => !external.has(key) && (key[0]!=='_' || persistent.has(key));
const kindOf = o => Array.isArray(o)?'array':o instanceof Map?'map':o instanceof Set?'set':ArrayBuffer.isView(o)?'typed':'object';

export class WildlifeState {
 constructor(){
  this.ids=new WeakMap();this.nodes=new Map();this.last=[];this.serial=0;
  this.free=[];this.keyIds=new Map();this.keys=[];
 }
 bind(id,obj){this.nodes.set(id,obj);this.ids.set(obj,id);this.serial=Math.max(this.serial,id);}
 keyId(key){
  if(typeof key==='number')return ~key;
  let index=this.keyIds.get(key);
  if(index===undefined){index=this.keys.length;this.keys.push(key);this.keyIds.set(key,index);}
  return index;
 }
 encode(root){
  this.rows=[];this.count=0;this.retired=[];this.visited=0;
  this.values??=new Float64Array(65536);this.fields??=new Int32Array(this.values.length*2);
  const firstKey=this.keys.length;
  this.epoch=(this.epoch??0)+1;
  const id=this.visit(root);
  // Most nodes survive each publication. Avoid allocating an [id, object]
  // pair for every rig joint and record just to find the retired ones.
  if(this.visited!==this.nodes.size)for(const key of this.nodes.keys()){
   const entry=this.last[key];
   if(entry?.epoch===this.epoch)continue;
   const obj=this.nodes.get(key);
   if(obj.alive===false)this.rows.push({id:key,changes:['alive',false]});
   this.retired.push(key);this.free.push(key);this.ids.delete(obj);this.nodes.delete(key);delete this.last[key];
  }
  return {id,keys:this.keys.slice(firstKey),fields:this.fields.slice(0,2*this.count),values:this.values.slice(0,this.count),rows:this.rows,removed:this.retired};
 }
 visit(obj,id=this.ids.get(obj)){
  if(id===undefined){id=this.free.pop()??++this.serial;this.bind(id,obj);}
  let entry=this.last[id];
  if(entry?.epoch===this.epoch)return id;
  this.visited++;
  const fresh=!entry;
  if(fresh){
   entry={id,kind:obj instanceof Resident?'resident':kindOf(obj),old:[],keys:null,size:0,links:[]};
   this.last[id]=entry;
  }
  entry.epoch=this.epoch;entry.changes=null;entry.deleted=null;
  const kind=entry.kind;
  let size=0;
  if(kind==='object'||kind==='resident'){
   const keys=Object.keys(obj);
   let stable=entry.keys&&entry.count===keys.length;
   if(stable)for(let i=0;i<keys.length;i++)if(keys[i]!==entry.all[i]){stable=false;break;}
   if(!stable){
    // Preserve baselines by field name when a birth or a new behaviour
    // introduces a slot halfway through playback.
    const oldKeys=entry.keys,oldValues=entry.old;
    entry.count=keys.length;entry.all=keys;
    // The authored resident class declares its own data slots in one order.
    // Getters on an extended resident still use the general property path.
    const layout=this.residentLayout;
    const common=kind==='resident' && Object.getPrototypeOf(obj)===Resident.prototype &&
      layout && keys.length===layout.all.length && keys.every((key,i)=>key===layout.all[i]) &&
      keys.every(key=>!Object.getOwnPropertyDescriptor(obj,key).get);
    if(common){
     entry.all=layout.all;entry.keys=layout.names;entry.keyIds=layout.codes;entry.indices=layout.indices;
    }else{
     const names=[],indices=[];
     let allData=true;
     for(let i=0;i<keys.length;i++){
      const key=keys[i];
      if(Object.getOwnPropertyDescriptor(obj,key).get){allData=false;continue;}
      if(keep(key)){names.push(key);indices.push(i);}
     }
     entry.keys=names;entry.keyIds=names.map(k=>this.keyId(k));
     entry.indices=kind==='resident'&&allData?indices:null;
     if(entry.indices&&!layout)this.residentLayout={all:keys,names,codes:entry.keyIds,indices};
    }
    if(oldKeys){
     const prior=new Map(oldKeys.map((key,i)=>[key,oldValues[i]]));
     for(const k of oldKeys)if(!Object.hasOwn(obj,k))(entry.deleted??=[]).push(k);
     entry.old=entry.keys.map(k=>prior.get(k));
     entry.links=[];
    }
   }
   const old=entry.old,names=entry.keys,codes=entry.keyIds;
   const packed=entry.indices&&Object.values(obj);
   for(let i=0;i<names.length;i++){
    const key=names[i],value=packed?packed[entry.indices[i]]:obj[key];
    if(value===undefined&&old[i]===undefined)continue;
    if(value!==null&&typeof value==='object'){
     if(old[i]===value&&entry.links[i]!==undefined){
      const child=entry.links[i];
      if(this.last[child].epoch!==this.epoch)this.visit(value,child);
     }else{
      const child=this.visit(value);entry.links[i]=child;
      if(old[i]!==value){(entry.changes??=[]).push(key,{ref:child});old[i]=value;}
     }
    }else if(!Object.is(value,old[i])){
     if(typeof value==='number')this.number(id,codes[i],value);
     else if(value===undefined||typeof value==='function'){
      if(old[i]!==undefined)(entry.deleted??=[]).push(key);
     }else (entry.changes??=[]).push(key,value);
     old[i]=typeof value==='function'?undefined:value;
    }
   }
  }else{
   if(kind==='map'){
    for(const [key,value] of obj){
     this.field(entry,size,~size,key);size++;
     this.field(entry,size,~size,value);size++;
    }
   }else if(kind==='array'||kind==='typed'){
    // Rigs, histories and habitat grids are dominated by dense numeric
    // runs. Changed numbers keep the same binary format. Reference slots
    // must still be visited even when their object identity is unchanged.
    const old=entry.old;
    for(;size<obj.length;size++){
     const value=obj[size];
     if(typeof value==='number'){
      if(!Object.is(value,old[size])){this.number(id,~size,value);old[size]=value;}
     }else this.field(entry,size,~size,value);
    }
   }else for(const value of obj){this.field(entry,size,~size,value);size++;}
   for(let i=size;i<entry.size;i++)this.drop(entry,i);
  }
  if(fresh||entry.changes||entry.deleted||size!==entry.size){
   this.rows.push({id,kind,changes:entry.changes,deleted:entry.deleted,size,layout:fresh&&kind==='object'?entry.keys:undefined,type:kind==='typed'?obj.constructor.name:undefined});
  }
  entry.size=size;
  return id;
 }
 number(id,code,value){
  let i=this.count++;
  if(i===this.values.length){
   const values=new Float64Array(Math.max(1024,i*2)),fields=new Int32Array(2*values.length);
   values.set(this.values);fields.set(this.fields);this.values=values;this.fields=fields;
  }
  this.values[i]=value;this.fields[2*i]=id;this.fields[2*i+1]=code;
 }
 drop(entry,key){
  if(Object.hasOwn(entry.old,key)){delete entry.old[key];(entry.deleted??=[]).push(key);}
 }
 field(entry,key,code,value){
  const previous=entry.old[key];
  if(value!==null&&typeof value==='object'){
   if(value===previous && entry.links[key]!==undefined){
    const child=entry.links[key];
    if(this.last[child].epoch!==this.epoch)this.visit(value,child);
   }else{
    const id=this.visit(value);entry.links[key]=id;
    if(value!==previous)(entry.changes??=[]).push(key,{ref:id});
   }
  }else if(Object.is(value,previous))return;
  else if(value===undefined||typeof value==='function'){this.drop(entry,key);return;}
  else if(typeof value==='number'&&entry.kind!=='map'&&entry.kind!=='set'){
   this.number(entry.id,code,value);
  }else (entry.changes??=[]).push(key,value);
  entry.old[key]=value;
 }
 apply(patch){
  for(const key of patch.keys)this.keyId(key);
  for(const row of patch.rows)if(!this.nodes.has(row.id)){
   const obj=row.kind==='map'?new Map():row.kind==='set'?new Set():row.kind==='array'?[]:row.kind==='typed'?new globalThis[row.type](row.size):row.kind==='resident'?new Resident():Object.fromEntries((row.layout??[]).map(k=>[k,undefined]));
   this.bind(row.id,obj);
  }
  for(const row of patch.rows){
   const obj=this.nodes.get(row.id),map=row.kind==='map',indexed=map||row.kind==='set';
   const values=indexed?(map?Array.from(obj.entries()).flat(1):Array.from(obj)):obj;
   for(const key of row.deleted??[])delete values[key];
   const changes=row.changes;
   for(let i=0;i<(changes?.length??0);i+=2){
    const v=changes[i+1];values[changes[i]]=v&&typeof v==='object'?this.nodes.get(v.ref):v;
   }
   if(indexed){
    obj.clear();
    for(let i=0;i<row.size;i++)if(map){obj.set(values[i],values[i+1]);i++;}else obj.add(values[i]);
   }else if(row.kind==='array')obj.length=row.size;
  }
  const {fields,values}=patch;
  let id=-1,obj;
  for(let i=0,j=0;i<values.length;i++){
   const next=fields[j++],code=fields[j++];
   if(next!==id){id=next;obj=this.nodes.get(id);}
   obj[code<0?~code:this.keys[code]]=values[i];
  }
  for(const key of patch.removed){this.ids.delete(this.nodes.get(key));this.nodes.delete(key);delete this.last[key];}
  return this.nodes.get(patch.id);
 }
}

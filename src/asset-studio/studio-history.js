import {History,clone} from './model.js';

// Undo entries own a small mutable library and share immutable pages of
// unchanged brush operations. Never hand a page to a live, editable part.
const pageSize=64;
export class StudioHistory extends History{
 pages=new WeakMap();

 capture(library){
  const long=[];
  const assets=library.assets.map(a=>({...a,parts:a.parts.map(p=>{
   if(p.stamps.length<pageSize)return p;
   long.push(p.stamps);
   return {...p,stamps:null};
  })}));
  const snapshot=clone({...library,assets});
  let next=0;
  for(const a of snapshot.assets)for(const p of a.parts){
   if(p.stamps!==null)continue;
   const stamps=long[next++],previous=this.pages.get(stamps),pages=[];
   for(let i=0;i<stamps.length;i+=pageSize){
    const page=JSON.stringify(stamps.slice(i,i+pageSize));
    const prior=previous?.[pages.length];
    pages.push(page===prior?prior:page);
   }
   this.pages.set(stamps,pages);
   p.stamps={pages};
  }
  return snapshot;
 }

 restore(snapshot){
  for(const a of snapshot.assets)for(const p of a.parts){
   if(!p.stamps.pages)continue;
   const {pages}=p.stamps;
   p.stamps=pages.flatMap(page=>JSON.parse(page));
   this.pages.set(p.stamps,pages);
  }
  return snapshot;
 }
}

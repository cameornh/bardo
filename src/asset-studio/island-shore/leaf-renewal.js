// A pluck takes a blade, leaving its growth point in the shoot. Length
// is measured as a share of the intact blade at its current age. The
// regional producer has already paid for the new tissue, so recovering
// this share neither spends nutrients again nor creates a second deposit.
import {ALONG_DIR_X,ALONG_DIR_Z} from '../coastal-climate.js';
import {FAUNA_SECTOR_M} from '../coastal-food.js';

export const leafKey=(g,trait)=>(g.site?'cell/'+g.site.cell:'plant/'+g.id)+'/'+trait;
export function wound(tile,g,eco){
 const [x,y,z]=g.origin,id=g.frond;
 const clock=g.alga?'frondRenewal':'leafRenewal';
 const previous=tile.renewal?.get(id);
 if(previous)previous.replaced=true;
 return {x,y,z,clock,last:eco?.marineBudget?.[clock]??0,length:0};
}

// The journal can contain several successive harvests of one shoot.
// Each loose fragment survives independently of the current shoot.
export function bindWound(tile,cut){
 const w=cut.wound;
 if(!w||w.replaced)return;
 (tile.renewal??=new Map()).set(cut.id,w);
 if(w.length>0)tile.plucked.delete(cut.id);
}

export function bladeLength(e){
 const renewal=e.anchor?.renewal;
 return renewal?.size?renewal.get(leafKey(e.anchor,e.benthic[3]))?.length??1:1;
}

export function advanceShoots(props,land,sand){
 const eco=props.ecology,sea=props.view?.sea;
 if(!eco?.marineBudget||!props.cuts?.size)return;
 for(const [key,edits] of props.cuts){
  for(const {fringe} of edits){
   const w=fringe?.wound;
   if(!w||w.replaced||w.length>=1)continue;
   const {x,y,z,clock}=w,now=eco.marineBudget[clock];
   if(now==null||now===w.last)continue;
   const growth=now-w.last;
   // Charge each increment once even if the site was dry or buried.
   w.last=now;
   if(!(growth>0))continue;
   const level=sea?.height?.(x,z)??land.climate.seaLevelOffset;
   const bed=sand?.height?.(x,z)??land.height(x,z);
   if(level<=y||bed>y+.012||clock==='leafRenewal'&&bed<y-.04)continue;
   const along=x*ALONG_DIR_X+z*ALONG_DIR_Z;
   const sector=(land.shoreDistance(x,z)>225?'bay:':'gulf:')+Math.floor(along/FAUNA_SECTOR_M);
   const turbidity=eco.turbidityAt?.(sector,y,along)??0;
   const transmission=Math.exp(-Math.max(0,turbidity)*(level-y));
   const nutrients=Math.max(0,(eco.foodAt?.('marineNutrients',sector)??1)-.02);
   if(!nutrients)continue;
   const root=clock==='leafRenewal'?Math.max(0,(eco.canopyAt?.(sector,y,along)??1)-.15):nutrients;
   const gain=growth*transmission*root/(.18+root);
   if(!gain)continue;
   const tile=props.tiles.get(key);
   if(!w.length&&tile?.renewal?.get(fringe.id)===w)tile.plucked.delete(fringe.id);
   const prior=w.length;
   w.length=Math.min(1,prior+gain);
   if(!prior||w.length===1)props.signature=undefined;
  }
 }
}

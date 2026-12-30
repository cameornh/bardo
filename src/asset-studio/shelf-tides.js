import {coastalDatum,gulfTideState} from './coastal-climate.js';
import {randomSequence} from './family.js';
import {lunarClockHours} from './coastal-astronomy.js';

// The entire coast shares one backcast. Use midpoints within each
// interval, including the last half hour before the live handoff.
// Cache only the current forcing and the requested time resolutions.
export const browseInterval=.5;
const histories=new WeakMap();
export function shelfTides(land,hours,interval=browseInterval){
 const c=land.climate,clock=lunarClockHours(c);
 const tag=[clock,c.spinOffset,c.moonOffsetDeg,c.seaLevelOffset,c.prevailingWindSpeed,c.prevailingWindHeading].join('/');
 let cached=histories.get(land);
 if(cached?.tag!==tag){
  cached={tag,series:new Map()};
  histories.set(land,cached);
 }
 const n=Math.round(hours/interval);
 const prior=cached.series.get(interval);
 if(prior?.length>=n)return prior.subarray(prior.length-n);
 const heights=new Float32Array(n);
 for(let i=0;i<n;i++)heights[i]=coastalDatum(gulfTideState(c,interval*(i-n+.5)));
 cached.series.set(interval,heights);
 return heights;
}

export const surveyDay=(land,ago)=>Math.floor((lunarClockHours(land.climate)-ago)/24);

// A Poisson process has independent increments. In a backcast, key the
// incoming supply by site and solar day. This preserves the same external
// history when an older patch was unoccupied for a different length of
// time. During live stepping retain the residual through loading and edits.
export function encounter(clock,seed,stride,exposure,day){
 if(day!=null&&clock.day!==day){
  clock.day=day;clock.ordinal=0;clock.left=null;
 }
 const origin=clock.day==null?seed:seed^Math.imul(clock.day,0x9e3779b1);
 const mark=()=>origin^Math.imul(stride,(clock.ordinal??clock.count)+1);
 const event=mark();
 clock.left??=-Math.log1p(-randomSequence(event)());
 clock.left-=exposure;
 if(clock.left>0)return;
 clock.count++;
 if(clock.ordinal!=null)clock.ordinal++;
 clock.left-=Math.log1p(-randomSequence(mark())());
 return event;
}

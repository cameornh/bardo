// Each checkpoint measures complete draw intervals, including work on phase changes.
export function summarize(intervals,simSeconds){
 if(!intervals.length||intervals.some(x=>!Number.isFinite(x)||x<=0))throw Error('Invalid frame intervals');
 if(!Number.isFinite(simSeconds)||simSeconds<=0)throw Error('Physics clock failed to advance');
 const sorted=intervals.slice().sort((a,b)=>a-b),frames=sorted.length;
 const wallSeconds=intervals.reduce((a,b)=>a+b,0)/1000;
 return {frames,wallSeconds,simSeconds,fps:frames/wallSeconds,realtime:simSeconds/wallSeconds,
  p95:sorted[Math.ceil(frames*.95)-1],p99:sorted[Math.ceil(frames*.99)-1],maxMs:sorted.at(-1)};
}

export function checkFrame(ms,sim,previous,resources){
 if(!(ms>0&&ms<=2500))throw Error('Frame exceeded 2.5 s or clock invalid');
 if(!Number.isFinite(sim)||sim<previous)throw Error('Invalid physics clock');
 for(const [name,value] of Object.entries(resources)){
  if(!Number.isFinite(value)||value<0)throw Error('Invalid resource count for '+name);
 }
}

export function comparePhase(row,rows){
 // Compare like views after first-use compilation. Allow modest lazy allocations.
 const base=rows.find(r=>r.phase===row.phase&&r.lap===2);
 if(!base)return {};
 const delta={fpsRatio:row.fps/base.fps,speedRatio:row.realtime/base.realtime};
 for(const key of Object.keys(row.end))delta[key]=row.end[key]-base.end[key];
 return delta;
}

export function regression(row,previous){
 const d=row.delta;
 if(d.programs>16||d.textures>64||d.geometries>512)return 'Resource growth exceeded budget';
 // Two consecutive slow views are stronger evidence than one camera change.
 const slow=r=>r?.frames>=24&&r.delta.fpsRatio<.55&&r.delta.speedRatio<.6;
 if(slow(row)&&slow(previous))return 'Playback slowdown across consecutive views';
 if(row.frames>=60&&d.fpsRatio<.4&&d.speedRatio<.6)return 'Sustained playback slowdown';
}

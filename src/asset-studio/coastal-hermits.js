// One entry per whole gastropod shell, measured in metres of supported
// crab length. Decorative shell fragments and bivalves are not homes.
export function vacantShells(sites){
 return sites.filter(s=>s.slot%2===0).map(s=>s.len*(.73+.35*s.rank));
}

export function releaseShell(a,pool){
 if(!a.shellFit || !pool)return;
 pool.push(a.shellFit);
 a.shellFit=null;
}

// Use the smallest comfortable fit. The spare room is a model parameter.
function fit(pool,length){
 let best=-1;
 for(let i=0;i<pool.length;i++){
  if(pool[i]>=length && pool[i]<=length*1.35 && (best<0 || pool[i]<pool[best]))best=i;
 }
 return best;
}

export function settleHermit(sites,occupied,pool){
 for(const site of sites){
  if(occupied.has(site.slot))continue;
  const index=fit(pool,.72*site.len);
  if(index>=0)return {...site,shellFit:pool.splice(index,1)[0]};
 }
}

export function growHermits(c,hours){
 // Larger juveniles can free a shell for a smaller neighbour this tick.
 const young=c.residents.filter(a=>a.lifeStage==='juvenile' && a.energy>.5 && !a.carried && !a.isPlaced);
 young.sort((a,b)=>b.len*b.sizeScale-a.len*a.sizeScale || a.slot-b.slot);
 for(const a of young){
  const growth=Math.min(1,a.growth+hours/(.15*a.maxAge));
  const desired=a.len*(.6+.4*growth);
  if(desired>a.shellFit){
   const index=fit(c.vacantShells,desired);
   if(index>=0){
    const next=c.vacantShells[index];
    c.vacantShells[index]=a.shellFit;
    a.shellFit=next;
   }
  }
  a.sizeScale=Math.min(desired,a.shellFit)/a.len;
  a.growth=desired<=a.shellFit?growth:Math.max(a.growth,(a.sizeScale-.6)/.4);
  if(a.growth>=1)a.lifeStage='adult';
 }
}

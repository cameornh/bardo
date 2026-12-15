// Demonstrate the ordinary hand. Only the aim, grip size and timing are
// scripted. The picked material, flight, bond and subsequent failure are live.
export function archDrop(hand,tick,refresh){
 const n=Math.floor(tick/146),phase=tick%146;
 if(n>=5)return false;
 const side=n%2?1:-1,row=Math.floor(n/2);
 if(phase===0){
  const sx=side*.49,sz=-.91-row*.355,r=.15;
  refresh?.(sx,sz,r);
  const h=hand.grab(sx,sz,r);
  if(!h)return false;
  const x=side*[.215,.156,0][row],z=.31;
  h.targetX=x;h.targetZ=z;
 }else if(phase===97)hand.drop();
 return true;
}

// Shell coordinates in carapace widths. The cast retains the old
// walking joints and the final pair of paddles, with no eyes or flesh.
export const orange=tint=>[.97,.095+.18*tint,.008];
export const carapace=[.285,.155,.436];
export const clawTip=(side,h)=>[.717,.035+.027*h,.278*side];
export function swimmerLimbs(side,m){
 const leg=(x,y,z)=>[x,y,z*side];
 const sweep=m.paddle??0;
 return {
  spine:[leg(.007,.01,.32),leg(-.033,.012,.51)],
  arm:[leg(.1,0,.24),leg(.17,.018,.57),leg(.41,.013,.49)],
  paddle:[leg(-.12,0,.22),leg(-.33,.018+.14*m.stroke,.5),
   leg(-.53+.17*sweep,.02-.12*m.stroke,.58-.16*sweep)]
 };
}

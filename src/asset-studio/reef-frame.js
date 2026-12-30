// Carapace length in metres. The small last pair of legs on porcelain
// crabs does not carry weight. Both forms can push laterally or back up.
export function reefFrame(a){
 const L=a.len,feet=[];
 if(!a.reefMobile)for(const side of [-1,1])for(const i of [-1,0,1]){
  feet.push({hip:(.21*i-.12)*L,hipZ:side*(.41-.055*i*i)*L,up:-.045*L,
   f:(.52*i-.22)*L,z:side*(1.04-.095*i*i)*L,l1:.435*L,l2:.451*L,
   pole:.38*i-.16,outward:.34*side,pair:i?side:-side,side});
 }
 const f={walker:'reef',solverHz:60,tailless:true,lateral:true,length:L,feet,span:.39*L,
  massFraction:0,root:0,tailSpan:0,base:.52*a.height,reach:.31*L,bodyRadius:.39*L,
  inertia:.31*L*L,stride:.24*L,stepTime:.073,clearance:.105*L,sole:.023*L,
  contactTolerance:.32*L,maxTurn:5,turnResponse:14,variableCadence:true,
  wade:true,depth:a.height,frontalArea:a.height*a.width,planArea:L*a.width};
 if(!a.reefMobile)return f;
 // The longer rear legs brace the wider, flatter shield.
 f.bodyRadius=.55*L;f.inertia=.39*L*L;
 for(const side of [-1,1])for(let i=0;i<4;i++){
  const t=i-1.5;
  f.feet.push({hip:(.15*t-.08)*L,hipZ:side*(.565-.052*t*t)*L,up:-.066*L,
   f:(.44*t-.23)*L,z:side*(1.24-.104*t*t)*L,l1:.468*L,l2:.486*L,
   pole:.36*t-.15,outward:.41*side,pair:i%2?side:-side,side});
 }
 return f;
}

// Interior dimensions in metres. The same box faces and furnishings supply the
// visible architecture, acoustic boundaries and absorption areas.
export const listeningSpaces = [
  {id:'courtyard', name:'Open courtyard'},
  {id:'small', name:'Small furnished room', size:[6,3,8], floor:'wood', wall:'wood', ceiling:'felt-panel'},
  {id:'hallway', name:'Long stone hallway', size:[3.4,3.8,28], floor:'stone', wall:'stone', ceiling:'stone'},
  {id:'large', name:'Large masonry room', size:[16,7.5,22], floor:'stone', wall:'stone', ceiling:'stone'},
  {id:'concert', name:'Concert hall', size:[20,11,32], floor:'varnished-wood', wall:'varnished-wood', ceiling:'varnished-wood'}
];

export function roomLayout(space) {
  const [w,h,d]=space.size, panels=[];
  const add=(name,material,position,size,area=0,axis=null)=>panels.push({id:'room-panel-'+panels.length,name,material,position,size,area,axis});
  for(const side of [-1,1]) {
    add('Side wall',space.wall,[side*(w/2+.12),h/2,0],[.24,h,d],h*d,0);
    add('End wall',space.wall,[0,h/2,side*(d/2+.12)],[w+.48,h,.24],w*h,2);
  }
  add('Ceiling',space.ceiling,[0,h+.12,0],[w+.48,.24,d+.48],w*d,1);
  // Interior treatments contribute exposed one-sided area to the diffuse field.
  if(space.id==='small'){
    for(const side of [-1,1])for(const z of [-2.1,0,2.1])
      add('Fabric panel','felt-panel',[side*(w/2-.065),1.55,z],[.13,1.55,1.35],1.55*1.35);
    add('Low bench','wood',[-2.32,.26,.8],[.65,.52,2.7]);
    add('Upholstered cushion','felt-panel',[-2.32,.59,.8],[.67,.14,2.7],.67*2.7);
  }else if(space.id==='hallway'||space.id==='large'){
    for(const z of [-.35*d,-.12*d,.12*d,.35*d]){
      for(const side of [-1,1])add('Masonry pier','stone',[side*(w/2-.12),h/2,z],[.24,h,.42]);
      add('Vault rib','stone',[0,h-.18,z],[w,.36,.45]);
    }
  }else if(space.id==='concert'){
    for(let row=0;row<4;row++){
      const z=-1+row*3.2;
      for(const side of [-1,1]){
        const x=side*w*.26, length=w*.36;
        add('Upholstered seating','felt-panel',[x,.43,z],[length,.52,.78],length*.78);
        add('Seat back','wood',[x,.8,z+.37],[length,.85,.14]);
      }
    }
    for(const side of [-1,1]){
      add('Timber gallery','wood',[side*(w/2-.7),h*.48,0],[1.4,.35,d*.84]);
      add('Stage curtain','felt-panel',[side*w*.34,3.4,-d/2+.17],[w*.26,6.8,.34],w*.26*6.8);
    }
    for(const z of [-d*.39,-d*.24,-d*.09])
      add('Acoustic canopy','varnished-wood',[0,h*.75,z],[w*.65,.22,2.4],w*.65*2.4);
  }
  return {space,panels,sourceZ:-d/2+Math.min(3,.23*d)};
}

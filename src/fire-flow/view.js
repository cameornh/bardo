import {createPlume} from './plume.js';
import {ROOM} from '../asset-studio/material-air.js';

const temperature=['#132637','#244e70','#397e93','#e0784c','#ffc875','#fff1c9'];
const oxygen=['#a63428','#f69056','#eedfb2','#4d9d94','#235278'];
function color(stops,value){
 const u=(stops.length-1)*Math.min(1,Math.max(0,value)),i=Math.min(stops.length-2,Math.floor(u));
 const rgb=[1,3,5].map(j=>{
  const c=k=>parseInt(stops[k].slice(j,j+2),16);
  return Math.round(c(i)+(c(i+1)-c(i))*(u-i));
 });
 return 'rgb('+rgb.join(',')+')';
}
function arrows(ctx,g,z,vessel){
 const [nx,ny]=g.shape,skip=vessel?1:2;
 const scale=810/nx,thickness=2.6/scale;
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=thickness;
 ctx.beginPath();
 for(let y=0;y<ny;y+=skip)for(let x=0;x<nx;x+=skip){
  const k=g.index(x,y,z);
  if(!g.fluid[k])continue;
  const u=.5*(g.v[0][k]+g.v[0][k-1]),v=.5*(g.v[1][k]+g.v[1][k-g.stride[1]]);
  const speed=Math.hypot(u,v),length=skip*.87*Math.tanh(speed/(vessel ? .22:1.1));
  if(length<.06*skip)continue;
  const h=Math.min(length*.45,skip*.13);
  ctx.save();ctx.translate(x+.5,y+.5);ctx.rotate(Math.atan2(v,u));
  ctx.moveTo(-.5*length,0);ctx.lineTo(.5*length,0);
  ctx.lineTo(.5*length-h,h*.7);ctx.moveTo(.5*length,0);ctx.lineTo(.5*length-h,-h*.7);
  ctx.restore();
 }
 ctx.lineWidth=thickness*2.2;ctx.strokeStyle='#0b172363';ctx.stroke();
 ctx.lineWidth=thickness;ctx.strokeStyle='#fcffff';ctx.stroke();
}
function casing(ctx,g,z,box){
 const [nx,ny]=g.shape,w=nx*.016;
 ctx.lineCap='square';
 ctx.beginPath();
 for(const {a,k,sign,open} of g.sides){
  if(open||a===2||Math.floor(k/g.stride[2])-1!==z)continue;
  const x=k%g.stride[1]-1,y=Math.floor(k/g.stride[1])%(ny+2)-1;
  if(a===0){const X=x+.5+sign*(.5+w/2);ctx.moveTo(X,y);ctx.lineTo(X,y+1);}
  else{const Y=y+.5+sign*(.5+w/2);ctx.moveTo(x,Y);ctx.lineTo(x+1,Y);}
 }
 ctx.strokeStyle='#82919a';ctx.lineWidth=w;ctx.stroke();
 if(!box)return;
 // Section through the centre of the baffles, including firelight on
 // surfaces in contact with hot gas.
 ctx.shadowBlur=0;
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const k=g.index(x,y,z);
  if(!g.solid[k])continue;
  ctx.fillStyle='#44505a';ctx.fillRect(x-.01,y-.01,1.02,1.02);
  for(const d of [1,-1,g.stride[1],-g.stride[1]]){
   if(!g.fluid[k+d])continue;
   const heat=Math.min(1,box.energy[k+d]/box.capacity/750);
   ctx.fillStyle=color(['#778591','#aa7353','#ffa35a'],heat);
   if(Math.abs(d)===1)ctx.fillRect(x+(d>0 ? .9:0),y,.1,1);
   else ctx.fillRect(x,y+(d>0 ? .9:0),1,.1);
  }
 }
}
export function createView(ui){
 const canvas=ui('overlay'),ctx=canvas.getContext('2d'),layer=ui('plume');
 const slice=document.createElement('canvas'),map=slice.getContext('2d');
 let render;
 try{render=createPlume(layer);}catch(e){console.warn(e);}
 if(!render){
  ui('view').options[0].disabled=true;ui('view').value='heat';
  ui('view').options[0].textContent='WebGL2 unavailable';
 }
 return (model,vessel,samples)=>{
  const mode=vessel?'heat':ui('view').value,box=vessel?null:model;
  const {grid:g}=model,[nx,ny,nz]=g.shape,z=Math.floor(nz/2);
  const scale=810/nx;
  ctx.resetTransform();ctx.clearRect(0,0,900,900);ctx.save();
  ctx.translate(45,855);ctx.scale(scale,-scale);
  layer.hidden=mode!=='plume';
  let key;
  if(mode==='plume'){
   render(box,samples);
   key='Flame emission · suspended soot';
  }else{
   const air=mode==='air',palette=air?oxygen:temperature;
   const high=vessel?Math.ceil(Math.max(10,model.peakK-ROOM)/10)*10:1800;
   key=(air?'0%':'20 °C')+'<i style="background:linear-gradient(90deg,'+palette.join(',')+')"></i>'+(air?'100% of fresh air':(20+high)+' °C');
   if(slice.width!==nx||slice.height!==ny){slice.width=nx;slice.height=ny;}
   for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const k=g.index(x,y,z);
    const value=air?box.oxygen[k]/box.initialOxygen:
     (vessel?model.flow.temperature(k)-ROOM:box.energy[k]/box.capacity)/high;
    map.fillStyle=color(palette,value);map.fillRect(x,y,1,1);
   }
   ctx.drawImage(slice,0,0,nx,ny);
  }
  if(ui('legend').dataset.key!==key){
   ui('legend').innerHTML=key;ui('legend').dataset.key=key;
  }
  if(ui('vectors').checked)arrows(ctx,g,z,vessel);
  casing(ctx,g,z,box);
  ctx.restore();
 };
}

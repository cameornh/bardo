const $=id=>document.getElementById(id);
const status=document.querySelector('[role=status]');
$('start').onclick=()=>{
 const frame=document.createElement('iframe');
 frame.width=540;frame.height=360;
 $('start').disabled=true;$('stop').disabled=false;
 $('report').textContent='View / weather'.padEnd(16)+
  'FPS Sim Peak Draw Garden Reeds Crowns Props Models Render Physics Sea Fauna Agents Climate Switch Animals Tiles Builds Resets'.split(' ').map(x=>x.padStart(8)).join('')+'\n';
 const timer=setTimeout(()=>finish('Stopped after 90 seconds'),90000);
 function finish(message){
  if(!frame.isConnected)return;
  clearTimeout(timer);
  status.textContent=message;
  frame.contentWindow.dispatchEvent(new Event('pagehide'));
  frame.remove();
  $('stop').disabled=true;$('start').disabled=false;
 }
 $('stop').onclick=()=>finish('Stopped');
 document.onvisibilitychange=()=>{if(document.hidden)finish('Stopped while hidden');};
 frame.onload=()=>{
  const w=frame.contentWindow;
  w.profile={finish,status,report:$('report')};
  const fail=e=>finish('Stopped · '+(e.message||e.reason||e));
  w.addEventListener('error',fail);
  w.addEventListener('unhandledrejection',fail);
  const script=w.document.createElement('script');
  script.type='module';script.src=new URL('./studio-stall-scene.js',import.meta.url);
  script.onerror=()=>fail('Could not load profile');
  w.document.body.append(script);
 };
 status.textContent='Preparing Shell Island';
 frame.srcdoc='<!doctype html><style>body{margin:0}#asset-studio{display:block!important}#asset-studio > :not(.studio-viewport),.studio-viewport > :not(canvas){display:none!important}#asset-studio .studio-viewport{width:100vw;height:100vh}</style><canvas id="view"></canvas>';
 $('preview').replaceChildren(frame);
};

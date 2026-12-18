import {Quaternion,Vector3} from 'three';

// Join immediately for motion. Only a short, unused release changes selection.
// Both taps of a travel shortcut toggle, restoring the original selection.
export function handShift(join,toggleFast,toggle=()=>{}){
 let down=false,used=false,start=0,last=-Infinity;
 return {
  change(e){
   if(e.code!=='ShiftLeft'||e.repeat)return;
   if(e.type==='keydown'){
    if(down||e.ctrlKey||e.metaKey||e.target?.isContentEditable||
       /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return;
    down=true;start=e.timeStamp;used=!!e.altKey;
    join(true);
   }else if(down){
    down=false;
    join(false);
    const tap=!used&&e.timeStamp-start<=240;
    const double=tap&&start-last<=320;
    last=tap&&!double?e.timeStamp:-Infinity;
    if(tap)toggle();
    if(double)toggleFast();
   }
  },
  use(){used=true;last=-Infinity;},
  reset(){down=false;last=-Infinity;join(false);}
 };
}

// A browser cannot warp the OS pointer. Rebase the in-world cursor on
// the selected point and integrate subsequent motion in the camera frame.
export function resumeCursor(h,camera){
 const offset=new Vector3().subVectors(h.point,camera.position);
 h.distance=offset.length();
 h.direction=offset.normalize().applyQuaternion(new Quaternion().copy(camera.quaternion).invert());
}
export function moveCursor(h,camera,canvas,dx,dy){
 const v=h.direction,m=camera.projectionMatrix.elements;
 const scale=2*Math.max(.01,Math.abs(v.z));
 v.x+=scale*dx/(canvas.clientWidth*m[0]);
 v.y-=scale*dy/(canvas.clientHeight*m[5]);
 v.normalize();
}
export function placeCursor(h,camera){
 h.point.copy(h.direction).applyQuaternion(camera.quaternion).multiplyScalar(h.distance).add(camera.position);
}

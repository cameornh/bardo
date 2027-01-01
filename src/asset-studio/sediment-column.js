// A shell lag resists excavation. The supporting sand beneath an overwash
// sheet is accessible only in the uncut portion of the bed.
export function yieldingDepth(f){
 return f?(f.sheet??0)+(1-(f.cut??0))*((f.shoal??0)+.32):.32;
}

// Volume of the submerged cap of an ellipsoid divided by the local
// receiving annulus (pi * length * width). The rim collapses as the
// occupant withdraws. No transport outside the patch is implied.
export function displacedRim(length,width,span,height,depth){
 const t=Math.max(0,Math.min(1,depth/height));
 const volume=Math.PI*length*span*width/6*t*t*(3-2*t);
 return volume/(Math.PI*length*width);
}

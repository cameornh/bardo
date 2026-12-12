import test from 'node:test';
import assert from 'node:assert/strict';
import {finishResponse} from '../src/asset-studio/spectral-optics.js';

function strongest(cosine,spacing,min,max){
 let best=min;
 for(let nm=min+1;nm<=max;nm++)if(finishResponse(6,cosine,spacing,nm)>finishResponse(6,cosine,spacing,best))best=nm;
 return best;
}
test('two visible nacre orders travel toward shorter wavelengths at grazing incidence',()=>{
 // 350 nm aragonite plus 25 nm organic layer at normal incidence.
 const path=2*(350*1.63+25*1.43);
 assert.ok(Math.abs(strongest(1,1,530,690)-path/2)<2);
 assert.ok(Math.abs(strongest(1,1,380,475)-path/3)<2);
 assert.ok(strongest(.55,1,480,600)<strongest(1,1,530,690)-65);
 assert.ok(strongest(1,.86,480,600)<strongest(1,1,530,690)-65);
});

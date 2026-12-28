import {maskProfile} from '../../src/asset-studio/night-life/subtidal.js';

// A fixed cross section of the natural rank interval. Each portrait uses
// the same individual, pose, lamp and camera as the rest of the series.
export const portraits=[
 ['vault',.032,'High vault'],
 ['long',.15,'Weeping arches'],
 ['crest',.176,'Stepped crest'],
 ['keel',.302,'Swept temples'],
 ['shield',.392,'Shield brow'],
 ['brow',.49,'Scowl'],
 ['dome',.542,'Rounded temples'],
 ['flare',.593,'Flared brow'],
 ['arch',.695,'High cheeks'],
 ['arcade',.81,'Open arches'],
 ['grin',.88,'Rising grin'],
 ['wing',.924,'Winged cheeks']
].map(([slug,rank,name])=>{
 const {form,count,slots}=maskProfile(rank);
 const family=['Long faces','Broad brows','Upswept jaws'][form];
 return {rank,name,family,slots,habitat:family+' · '+count+' teeth',image:'../../../development/ecology/giltjaw-'+slug+'.webp'};
});

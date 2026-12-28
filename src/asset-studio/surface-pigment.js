// A stroke can absorb some of the base reflectance without changing its
// substance. Keep the linear RGB fractions with the stroke, never in the
// physical material table. Unmarked surfaces need no extra sample storage.
export function validatePigment(stroke){
 const p=stroke?.pigment;
 if(p!==undefined&&(!Array.isArray(p)||p.length!==3||
    ![0,1,2].every(i=>Number.isFinite(p[i])&&p[i]>=0&&p[i]<=1)))throw Error('Invalid stroke pigment');
}

export function addSurfaceMaterial(surface,id,pigment){
 const i=surface.materials.length;
 surface.materials.push(id);
 if(pigment)(surface.pigments??=[])[i]=pigment;
}

export function pigmentColor(color,p){
 if(p)color.setRGB(color.r*p[0],color.g*p[1],color.b*p[2]);
 return color;
}

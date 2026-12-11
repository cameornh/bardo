// A camera rising through the cloud base needs both signs of elevation.
// Give the depressed horizon extra rows. The square root keeps the most
// samples where cloud banks occupy only a fraction of a degree.
export const cloudLatitudeGLSL = `
 uniform float cloudBelow;
 float cloudLatitude(float elevation){
  float fraction=.32*cloudBelow;
  if(elevation<0. && fraction>.00001)
   return fraction*(1.-sqrt(clamp(-elevation/(1.57079633*cloudBelow),0.,1.)));
  return fraction+(1.-fraction)*sqrt(clamp(elevation/1.57079633,0.,1.));
 }
 float cloudElevation(float v){
  float fraction=.32*cloudBelow;
  if(v<fraction){
   float t=1.-v/fraction;
   return -1.57079633*cloudBelow*t*t;
  }
  float t=(v-fraction)/(1.-fraction);
  return 1.57079633*t*t;
 }`;

// Distance to the first forward intersection with a curved height surface,
// using the same local Earth approximation as the density march.
export const curvedHeightGLSL = `
 float surfaceRange(float eyeHeight,float dy,float height){
  float delta=height-eyeHeight;
  float disc=dy*dy+2.*delta/6371.;
  if(disc<0.)return 1.e6;
  float root=sqrt(disc);
  if(delta<0.)return dy<0.?2.*(-delta)/(root-dy):1.e6;
  if(delta==0.)return 0.;
  return dy>=0.?2.*delta/(root+dy):6371.*(root-dy);
 }
 // First continuous segment inside a curved altitude band within the query
 // range. A ray slightly below horizontal can emerge into a higher deck.
 vec2 curvedBand(float eye,float dy,float low,float high,float nearT,float farT){
  float tangent=-6371.*dy;
  float outer=tangent*tangent+12742.*(high-eye);
  if(outer<=0.)return vec2(0.);
  vec2 span=vec2(max(nearT,tangent-sqrt(outer)),min(farT,tangent+sqrt(outer)));
  float inner=tangent*tangent+12742.*(low-eye);
  if(inner>0.){
   float a=tangent-sqrt(inner),b=tangent+sqrt(inner);
   if(span.x<a)span.y=min(span.y,a);
   else span.x=max(span.x,b);
  }
  return span;
 }`;

export const cloudPlaybackFragment = `
 varying vec2 coord;
 uniform sampler2D older,newer;
 uniform float progress;
 void main(){
  gl_FragColor=mix(texture2D(older,coord),texture2D(newer,coord),progress);
 }`;

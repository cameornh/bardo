// Analytic [height, -dx, -dz] of the same displaced volumes as SandBearing.
export const MAX_RIMS=16;
export const bearingGLSL=`
 uniform int rimCount;
 uniform vec4 sandRims[${MAX_RIMS}];
 vec3 displacedBed(vec2 p){
  vec3 h=vec3(0.);
  for(int i=0;i<rimCount;i++){
   vec4 row=sandRims[i];
   vec2 d=p-row.xy;
   float u=dot(d,d)*row.z;
   if(u<20.)h+=row.w*exp(-u)*vec3(u,2.*row.z*(u-1.)*d);
  }
  return h;
 }
`;

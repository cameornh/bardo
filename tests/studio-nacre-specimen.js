// Two offset paraboloids, a connecting lip and five respiratory pores.
// The same object-space positions feed the bench and studio nacre finish.
import outline from './studio-nacre-outline.json';
const edge=outline.map((r,i)=>{
 const a=2*Math.PI*i/outline.length;
 return 'vec2('+[r*Math.cos(a),r*Math.sin(a)].map(n=>n.toFixed(6)).join(',')+')';
});
export const nacreSpecimenGLSL=`
const vec2 shellEdge[64]=vec2[64](${edge.join(',')});
float shellCross(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
bool insideLip(vec2 p){
 float az=atan(p.y,p.x+1.e-8);
 int i=int(floor(fract(az/6.2831853)*64.))%64;
 vec2 a=shellEdge[i],b=shellEdge[(i+1)%64];
 return shellCross(b-a,p-a)>=0.;
}
bool shellPore(vec2 p){
 for(int j=0;j<5;j++){
  float a=3.93+.235*float(j);
  vec2 d=(p-.86*vec2(cos(a),sin(a)))/vec2(.051,.034);
  if(dot(d,d)<1.)return true;
 }
 return false;
}
void shellFace(vec3 o,vec3 d,float curvature,float bottom,bool outer,
               inout float nearest,inout vec3 normal,inout bool backing){
 float a=curvature*dot(d.xy,d.xy);
 float b=2.*curvature*dot(o.xy,d.xy)+.085*d.x-d.z;
 float c=curvature*dot(o.xy,o.xy)+.085*o.x+bottom-o.z;
 float discriminant=b*b-4.*a*c;
 if(discriminant<0.)return;
 // This form also handles the axial ray and avoids cancellation near the pole.
 float q=-.5*(b+(b<0.?-1.:1.)*sqrt(discriminant));
 vec2 roots=vec2(abs(a)>.000001?q/a:1e6,abs(q)>.000001?c/q:1e6);
 for(int j=0;j<2;j++){
  float t=roots[j];vec2 h=o.xy+t*d.xy;
  if(t<=0.||t>=nearest||!insideLip(h)||shellPore(h))continue;
  nearest=t;normal=vec3(-2.*curvature*h-vec2(.085,0.),1.)*(outer?-1.:1.);backing=outer;
 }
}
bool shellHit(vec3 o,vec3 d,out float nearest,out vec3 normal,out bool backing){
 nearest=1e5;normal=vec3(0,0,1);backing=false;
 shellFace(o,d,.32,-.19,false,nearest,normal,backing);
 shellFace(o,d,.45,-.36,true,nearest,normal,backing);
 // Intersect the thin lip along the photographed outline. Most front-facing
 // rays cannot reach a nearer rim and avoid this loop.
 if(nearest==1e5||dot(o.xy+d.xy*nearest,o.xy+d.xy*nearest)>.78){
  for(int j=0;j<64;j++){
   vec2 a=shellEdge[j],edge=shellEdge[(j+1)%64]-a;
   float den=shellCross(d.xy,edge);if(abs(den)<1e-6)continue;
   float t=shellCross(a-o.xy,edge)/den,s=shellCross(a-o.xy,d.xy)/den;
   if(t<=0.||t>=nearest||s<0.||s>1.)continue;
   vec3 h=o+t*d;float r2=dot(h.xy,h.xy);
   if(h.z>=.45*r2-.36+.085*h.x&&h.z<=.32*r2-.19+.085*h.x){
    nearest=t;normal=vec3(edge.y,-edge.x,0.);backing=true;
   }
  }
 }
 return nearest<1e5;
}`;

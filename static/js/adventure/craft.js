import * as T from './vendor/three.js';
import { noise } from './lighting.js';

// Preserve instancing. Embroidery and fittings are selected by their linear
// pigment, while lanterns and windows use a reserved emissive instance colour.
export function finishMaterial(mat, light, actor, wind, clock) {
  mat.customProgramCacheKey = () => [actor, wind].join('/');
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light, { uClock: clock });
    s.vertexShader =
      'uniform float uClock; varying vec3 vLocal;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     vLocal=position;
     ${wind ? 'transformed*=smoothstep(.42,1.28,distance(cameraPosition,instanceMatrix[3].xyz));transformed.x+=.085*sin(uClock*1.7+instanceMatrix[3].z*.65+instanceMatrix[3].x*.4)*(.67+position.y);' : ''}`,
      );
    s.fragmentShader =
      `uniform float uClock,night;uniform vec3 sunDir,key;varying vec3 vLocal;
   ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     vec3 dye=diffuseColor.rgb;
     vec3 V=normalize(vViewPosition),L=mat3(viewMatrix)*sunDir;
     vec3 R=reflect(-V,normal);
     float facing=max(0.,dot(normal,V));
     float edge=pow(1.-min(facing,1.),2.35);
     float highlight=max(0.,dot(R,L));
     float backlight=smoothstep(-.5,.55,dot(normal,L));
     float trim=step(.93,dye.r)*step(.39,dye.g)*(1.-step(.47,dye.b));
     if(trim>.5){
       vec3 alloy=mix(vec3(.64,.27,.052),vec3(1.,.7,.24),.55+.44*R.y);
       float stripe=pow(max(0.,1.-abs(R.y-.44*R.x-.32)),7.);
       float sun=pow(highlight,27.);
       outgoingLight=outgoingLight*.45+alloy*(.085+.31*max(0.,R.y)+stripe*1.35+edge*1.02+3.*sun)*mix(1.,.48,night);
       outgoingLight+=key*pow(highlight,126.)*4.+vec3(.95,.74,.42)*stripe*stripe*.77;
     }
     ${
       actor
         ? `
      float soft=pow(max(.0,dot(R,normalize(vec3(-.65,.72,.42)))),14.);
      float hair=1.-smoothstep(.01,.049,dye.r);
      outgoingLight+=edge*(.038+backlight*.29)*key+vec3(.037,.12,.13)*edge;
      outgoingLight+=vec3(.81,.77,.64)*soft*(.055+.09*hair);
      outgoingLight+=dye*(.041+.16*max(normal.y,.0))*(1.-night*.64);
      outgoingLight+=vec3(.21,.088,.037)*smoothstep(.49,.54,dye.r)*(1.-smoothstep(.58,.74,dye.r))*(1.-night*.75);
     `
         : `
      if(dye.g>dye.r*1.11){
        outgoingLight*=.73+.55*(vLocal.y+.5);
        outgoingLight+=dye*key*pow(max(dot(L,-V),0.),4.)*.7;
      }
      if(dye.r>dye.g*1.58&&dye.b<.109&&trim<.5){
        float grain=dot(vLocal.xz,vec2(45.,67.))+sin(7.*vLocal.y+vLocal.z*11.)*.48;
        outgoingLight*=.96+.043*sin(grain*3.65)+.046*sin(grain);
      }
      if(dye.r>1.5)outgoingLight=vec3(1.,.37,.056)*(.92+night*3.25+.14*sin(3.*uClock));
     `
     }
     #include <opaque_fragment>`,
      );
  };
}

// The drum rim has concentric chisel marks and repeating lozenges. Lighting
// follows its real curved normals and the view vector, even during the intro.
export function drum(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: `
 varying vec2 st;varying vec3 N,E;
 void main(){
   st=uv; N=normalMatrix*normal;
   vec4 mv=modelViewMatrix*vec4(position,1.);E=-mv.xyz;
   gl_Position=projectionMatrix*mv;
 }`,
    fragmentShader: `
 varying vec2 st; varying vec3 N,E;uniform vec3 key,sunDir;uniform float night;
 ${noise}
 void main(){
  float x=st.x*60., y=cos(st.y*6.2831853);
  float u=2.*abs(fract(x)-.5),v=abs(y);
  float groove=abs(u+v*1.74-.82);
  float border=abs(v-.61);
  float inlay=1.-smoothstep(.024,.066,min(groove,min(border,abs(border-.115))));
  float bead=length(vec2(u,y*1.83));
  float enamel=1.-smoothstep(.13,.19,bead);
  float rough=.3+.4*valueNoise(st*vec2(1380.,173.));
  vec3 n=normalize(N),look=normalize(E),r=reflect(-look,n);
  float spec=pow(max(0.,dot(mat3(viewMatrix)*sunDir,r)),26.);
  float band=pow(max(0.,1.-abs(r.y-r.x*.23-.47)),6.);
  float rim=pow(1.-clamp(dot(look,n),.0,1.),2.);
  vec3 base=mix(vec3(.039,.057,.05),vec3(.38,.128,.027),smoothstep(.12,.95,rough));
  base*=.48+.42*max(r.y,.0)+band*1.37;
  vec3 gild=vec3(1.,.61,.165);
  vec3 c=mix(base,gild*(.51+band*1.31),inlay);
  c+=(spec*key*1.75+gild*rim*.61+band*gild*.39)*(.66+rough*.34);
  c*=1.-.44*night;
  c+=vec3(.19,1.3,1.)*enamel;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`,
  });
}

export function shimmer(geometry, uniforms) {
  return new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
    varying float flash;uniform float time,night;
    void main(){
      float a=position.x*4.+position.y;
      vec3 p=position+vec3(.28*cos(time+a),.24*sin(a+time*1.27),.21*cos(time*1.3-a));
      vec4 v=modelViewMatrix*vec4(p,1.);
      flash=(.56+.44*sin(time*1.71+a))*smoothstep(.65,2.4,-v.z)*(1.-smoothstep(12.,27.,-v.z));
      gl_PointSize=clamp((83.+night*57.)/max(.5,-v.z),2.,26.);
      gl_Position=projectionMatrix*v;
    }`,
      fragmentShader: `
     varying float flash;uniform float night;
     void main(){
       float r=length(gl_PointCoord-.5)*2.;
       gl_FragColor=vec4(mix(vec3(1.4,.89,.27),vec3(.68,1.4,.76),night),
          flash*(exp(-r*r*36.)+.36*exp(-r*r*4.8)));
       #include <colorspace_fragment>
     }`,
    }),
  );
}

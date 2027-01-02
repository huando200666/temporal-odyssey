import * as T from './vendor/three.js';

// All passes use the same linear-light palette. The sun in the sky, specular
// response of the sea and the shadow camera move together.
const skies = [
  {
    dir: [0.52, 0.58, -1],
    key: 0xffdf9d,
    power: 4.04,
    bounce: 0xffe1c3,
    fill: 0.85,
    ambient: 0xc4eaff,
    ground: 0x90a8a6,
    hemi: 1.21,
    zenith: 0x3a98cc,
    horizon: 0xffe2a8,
    fog: 0xadd4cf,
    haze: 0.016,
    deep: 0x0e637e,
    shore: 0x49c9b8,
  },
  {
    dir: [1, 0.155, -0.25],
    key: 0xffab5f,
    power: 4.45,
    bounce: 0xffb599,
    fill: 0.91,
    ambient: 0x9ecfff,
    ground: 0x987887,
    hemi: 1.36,
    zenith: 0x5f6d9d,
    horizon: 0xff9958,
    fog: 0xe4a68c,
    haze: 0.016,
    deep: 0x174063,
    shore: 0x42a7a8,
  },
  {
    dir: [1, 0.216, -0.34],
    key: 0x95d3ff,
    power: 1.52,
    bounce: 0x97c7ff,
    fill: 0.53,
    ambient: 0x87aaff,
    ground: 0x3d5789,
    hemi: 0.81,
    zenith: 0x081332,
    horizon: 0x395687,
    fog: 0x28506b,
    haze: 0.023,
    deep: 0x061b39,
    shore: 0x166077,
  },
];
export const noise = `
float hash(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973)); h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
}
float valueNoise(vec2 p){
 vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),mix(hash(q+vec2(0,1)),hash(q+vec2(1)),f.x),f.y);
}
float fbm(vec2 p){
 mat2 rot=mat2(1.62,1.18,-1.18,1.62);
 float n=.53*valueNoise(p);p=rot*p+3.6;
 n+=.26*valueNoise(p);p=rot*p+8.1;
 n+=.14*valueNoise(p);p=rot*p-1.;
 return n+.07*valueNoise(p);
}`;
export function lighting(scene, time) {
  const fill = new T.DirectionalLight(),
    hemi = new T.HemisphereLight(),
    sun = new T.DirectionalLight();
  fill.position.set(-4, 8, 14);
  sun.castShadow = true;
  scene.add(hemi, fill, sun);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 0.3, far: 138 });
  sun.shadow.bias = -0.00024;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 1.65;
  scene.fog = new T.FogExp2(0xb2d6ce, 0.018);
  const uniforms = { time, sunDir: { value: new T.Vector3() }, night: { value: 0 } };
  for (const k of ['zenith', 'horizon', 'deep', 'shore', 'key', 'fog'])
    uniforms[k] = { value: new T.Color() };
  const sky = new T.Mesh(
    new T.SphereGeometry(192, 36, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;uniform float time,night;uniform vec3 sunDir,zenith,horizon,key;
   ${noise}
   void main(){
     vec3 d=normalize(ray);float h=max(.0,d.y),angle=distance(sunDir,d);
     vec3 c=mix(horizon,zenith,1.-exp(-4.1*h));
     float halo=exp(-6.*angle);
     vec2 uv=d.xz/(h+.095)*.84+vec2(time*.006,0.);
     float f=fbm(uv*1.42+fbm(uv*2.93));
     float cloud=smoothstep(.36,.78,f)*smoothstep(.01,.22,h);
     vec3 lit=mix(mix(horizon,zenith,.42),mix(vec3(1.2,1.06,.92),vec3(.064,.13,.25),night),smoothstep(.33,.58,f));
     c=mix(c,lit,.92*cloud);
     c+=key*(1.-cloud*.53)*((1.2+night*-.89)*halo+2.*exp(-25.*angle));
     c+=key*(1.-smoothstep(.029,.032,angle))*5.;
     if(night>.5){
       vec2 star=d.xz/(.24+h)*165.;
       float a=hash(floor(star));
       c+=vec3(.66,.88,1.)*step(.98,a)*(1.-smoothstep(.012,.17,length(fract(star)-.5)))*smoothstep(.02,.18,h)*(1.-cloud)*(.8+.2*sin(time*2.+a*81.));
     }
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`,
    }),
  );
  sky.renderOrder = 50;
  scene.add(sky);
  function choose(i) {
    const l = skies[i] || skies[0];
    uniforms.sunDir.value.fromArray(l.dir).normalize();
    uniforms.night.value = Number(i === 2);
    for (const k of ['zenith', 'horizon', 'deep', 'shore', 'key', 'fog']) uniforms[k].value.set(l[k]);
    sun.position.copy(uniforms.sunDir.value).multiplyScalar(67);
    sun.color.set(l.key);
    sun.intensity = l.power;
    fill.color.set(l.bounce);
    fill.intensity = l.fill;
    hemi.color.set(l.ambient);
    hemi.groundColor.set(l.ground);
    hemi.intensity = l.hemi;
    scene.fog.color.set(l.fog);
    scene.fog.density = l.haze;
    sun.shadow.needsUpdate = true;
  }
  choose(0);
  return { sky, sun, uniforms, choose };
}

// Bloom is downsampled first. Radial lighting integrates only the visible sky
// from the depth buffer, so buildings and the canopy actually block sunlight.
export function film(renderer, atmosphere) {
  const { uniforms } = atmosphere;
  const canHDR = renderer.extensions.has('EXT_color_buffer_float');
  const pixelType = canHDR ? T.HalfFloatType : T.UnsignedByteType;
  const buffer = () => new T.WebGLRenderTarget(1, 1, { type: pixelType, depthBuffer: false });
  const screen = new T.WebGLRenderTarget(1, 1, {
    type: pixelType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const light = buffer(),
    blur = buffer(),
    wide = buffer();
  const full = new T.Scene(),
    view = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  full.add(quad);
  const src = { value: null },
    px = { value: new T.Vector2() },
    axis = { value: new T.Vector2() };
  const pos = { value: new T.Vector3() },
    gain = { value: 0 },
    hq = { value: 0 },
    portrait = { value: 0 };
  function shader(frag) {
    return new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...uniforms,
        src,
        px,
        axis,
        pos,
        gain,
        hq,
        portrait,
        depthMap: { value: screen.depthTexture },
        lightMap: { value: light.texture },
        wideMap: { value: wide.texture },
        hdr: { value: Number(canHDR) },
      },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        `varying vec2 v;uniform vec2 px,axis;uniform float hdr,gain,hq,night,portrait;uniform vec3 pos,key;
   uniform sampler2D src,depthMap,lightMap,wideMap;` + frag,
    });
  }
  const extract = shader(`
  void main(){
   vec3 c=vec3(0.);
   for(int i=0;i<4;++i){
     vec2 uv=v+px*(vec2(float(i%2),float(i/2))-.5)*2.;
     vec3 s=texture2D(src,uv).rgb;
     float l=max(max(s.x,s.y),s.z);
     c+=s*smoothstep(.46+.12*hdr,1.1+.28*hdr,l)*.25;
   }
   float shaft=0.;
   if(gain>.001){
    vec2 direction=pos.xy-v;
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    for(int i=0;i<22;i++){
      vec2 q=v+direction*((float(i)+jitter)/22.);
      float sky=step(.999945,texture2D(depthMap,q).r);
      shaft+=sky*(1.-float(i)/35.);
    }
    shaft*=gain*.054*exp(-1.55*length(direction));
   }
   gl_FragColor=vec4(min(c,vec3(5.)),shaft);
  }`);
  const gaussian = shader(`
   void main(){
    vec4 c=texture2D(src,v)*.227027;
    c+=(texture2D(src,v+axis*1.384615)+texture2D(src,v-axis*1.384615))*.316216;
    c+=(texture2D(src,v+axis*3.230769)+texture2D(src,v-axis*3.230769))*.070270;
    gl_FragColor=c;
   }`);
  const finish = shader(`
  float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
  float linearDepth(vec2 p){return .08/(1.-texture2D(depthMap,p).r*.999704);}
  void main(){
    vec4 glow=texture2D(lightMap,v);vec3 c=texture2D(src,v).rgb;
    // Edge-directed smoothing and a small contact term, limited to the near field.
    vec3 a=texture2D(src,v+vec2(px.x,0)).rgb,b=texture2D(src,v-vec2(px.x,0)).rgb;
    vec3 d=texture2D(src,v+vec2(0,px.y)).rgb,e=texture2D(src,v-vec2(0,px.y)).rgb;
    float contrast=abs(lum(a-b))+abs(lum(d-e));
    c=mix(c,(a+b+d+e)*.25,.32*smoothstep(.12,.6,contrast));
    float z=linearDepth(v);
    // Keep the avatar and the near rim in focus on the selection screen.
    if(portrait>.5&&z>5.6){
      float falloff=smoothstep(5.6,16.,z);
      vec2 radius=px*(.5+3.35*falloff);
      vec3 blur=c;float weight=1.;
      for(int i=0;i<12;i++){
        float k=float(i),t=k*2.4;
        vec2 sampleUV=v+vec2(cos(t),sin(t))*radius*sqrt((k+.5)/12.);
        float accept=smoothstep(5.,7.,linearDepth(sampleUV));
        blur+=texture2D(src,sampleUV).rgb*accept;weight+=accept;
      }
      c=blur/weight;
    }
    if(hq>.5&&z<26.){
     float occlusion=0.;
     for(int i=0;i<8;++i){
       float ang=float(i)*2.4;
       vec2 off=vec2(cos(ang),sin(ang))*px*(1.8+.75*float(i));
       float dz=z-linearDepth(v+off);
       occlusion+=smoothstep(.008,.12,dz)*(1.-smoothstep(.12,.9,dz));
     }
     c*=1.-.045*occlusion;
    }
    c+=glow.rgb*.15+key*glow.a*(.78-.61*night);
    if(hq>.5)c+=texture2D(wideMap,v).rgb*.145;
    float l=lum(c);
    c=mix(vec3(l),c,1.09);
    c+=vec3(.0015,.007,.012)*exp(-5.*l);
    c=max(c,vec3(0.));
    c=c*(1.54*c+.13)/(c*(1.42*c+.53)+.13);
    c*=1.-.24*dot(v-.5,v-.5);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`);
  let q = 0;
  function resize(level) {
    q = level;
    hq.value = Number(q === 2);
    const { width: w, height: h } = renderer.domElement;
    px.value.set(1 / w, 1 / h);
    screen.setSize(q ? w : 1, q ? h : 1);
    for (const target of [light, blur])
      target.setSize(q ? Math.ceil(w / 4) : 1, q ? Math.ceil(h / 4) : 1);
    wide.setSize(q === 2 ? Math.ceil(w / 8) : 1, q === 2 ? Math.ceil(h / 8) : 1);
  }
  function pass(material, from, to) {
    src.value = from.texture;
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(full, view);
  }
  function draw(scene, camera, focus) {
    portrait.value = Number(focus && q === 2);
    if (!q) {
      renderer.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(screen);
    renderer.render(scene, camera);
    pos.value.copy(uniforms.sunDir.value).multiplyScalar(150).add(camera.position).project(camera);
    const { x, y, z } = pos.value;
    gain.value = z > 1 ? 0 : Math.max(0, Math.min(1, (1.32 - Math.max(Math.abs(x), Math.abs(y))) * 3));
    pos.value.multiplyScalar(0.5).addScalar(0.5);
    pass(extract, screen, light);
    axis.value.set(1 / light.width, 0);
    pass(gaussian, light, blur);
    axis.value.set(0, 1 / light.height);
    pass(gaussian, blur, light);
    if (q === 2) {
      axis.value.set(4 / light.width, 0);
      pass(gaussian, light, blur);
      axis.value.set(0, 4 / light.height);
      pass(gaussian, blur, wide);
    }
    pass(finish, screen, null);
  }
  function dispose() {
    for (const obj of [screen, light, blur, wide, extract, gaussian, finish, quad.geometry])
      obj.dispose();
  }
  return { resize, draw, dispose };
}

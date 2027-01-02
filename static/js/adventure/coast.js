import * as T from './vendor/three.js';
import { noise } from './lighting.js';

const seaLevel = -1.62;
export function sea(scene, renderer, sky, uniforms) {
  const mirror = new T.PerspectiveCamera(),
    reflection = new T.WebGLRenderTarget(1, 1, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    });
  const mirrorVP = { value: new T.Matrix4() },
    reflecting = { value: 0 };
  const waves = new T.ShaderMaterial({
    uniforms: { ...uniforms, mirrorVP, reflecting, mirrorTex: { value: reflection.texture } },
    vertexShader: `varying vec3 world;varying vec4 refl;uniform mat4 mirrorVP;uniform float time;
   void main(){
     world=(modelMatrix*vec4(position,1.)).xyz;
     refl=mirrorVP*vec4(world,1.);
     world.y+=.046*sin(world.x*2.45+time*2.+world.z*.36)+.074*sin(world.x*1.63+time*1.39-world.z*.2);
     gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
    fragmentShader: `
   varying vec3 world;varying vec4 refl;
   uniform vec3 shore,deep,zenith,horizon,key,sunDir,fog;
   uniform float time,reflecting,night;uniform sampler2D mirrorTex;
   ${noise}
   float ripple(vec2 p){
    vec2 r=vec2(p.x*1.45,p.y*.61);
    float a=valueNoise(r+vec2(time*.54,time*.2));
    float b=valueNoise(r*2.87-vec2(time*.79,.083*time));
    float c=valueNoise(r*6.81+vec2(time*1.69,0.));
    return a+.41*b+.16*c+.23*sin(p.x*4.+time*2.5+a*3.+p.y*.75);
   }
   void main(){
     vec2 uv=world.xz;
     vec3 view=normalize(cameraPosition-world);
     float f=length(cameraPosition-world);
     float amp=.16*exp(-.018*f)+.015;
     float w=ripple(uv);
     vec3 n=normalize(vec3(w-ripple(uv+vec2(.083,0.)),.16/amp*.2,w-ripple(uv+vec2(0.,.11))));
     vec3 rd=reflect(-view,n);
     float fresnel=.1+.81*pow(1.-max(0.,dot(n,view)),3.5);
     vec3 env=mix(horizon,zenith,1.-exp(-max(0.,rd.y)*3.));
     if(reflecting>.5){
       vec2 mp=refl.xy/refl.w*.5+.5;
       mp+=n.xz*vec2(.18,.27)*min(1.,15./f);
       env=texture2D(mirrorTex,clamp(mp,.002,.998)).rgb;
     }
     float sun=max(0.,dot(rd,sunDir));
     float landY=.18*sin(uv.x*.36)*cos(uv.y*.34)+.07*sin(uv.y*.61)+.058*sin(1.45*uv.x+uv.y)
      +.5*clamp((-uv.y-6.)/9.,0.,1.)-3.6*pow(clamp((uv.x-15.)/12.,0.,1.),2.)-4.*clamp((length(uv)-26.)/7.,0.,1.);
     float depth=max(0.,world.y-landY);
     float shallows=exp(-depth*.92);
     vec3 c=mix(deep,shore,clamp(shallows+.5*exp(-.074*max(0.,uv.x-24.)),0.,1.));
     c+=shore*pow(abs(sin(uv.x*3.+uv.y*2.6+w*2.+time*.36)),16.)*.21*shallows;
     c=mix(c,env,clamp(fresnel+.16,0.,.91));
     c+=key*(.23*pow(sun,20.)+1.4*pow(sun,290.)+4.*pow(sun,1750.));
     float front=.16+.17*sin(uv.y*.61+time*1.62)+.18*valueNoise(vec2(uv.y*2.,time));
     float foam=(1.-smoothstep(.01,.29,abs(depth-front)))*smoothstep(.24,.88,w);
     foam+=.4*(1.-smoothstep(.0,.14,abs(depth-front-.38)))*w;
     c=mix(c,mix(vec3(1.32,1.48,1.36),vec3(.11,.65,.91),night),clamp(foam,0.,1.));
     c=mix(c,fog,1.-exp(-.0002*f*f));
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`,
  });
  const water = new T.Mesh(new T.PlaneGeometry(236, 236, 120, 96).rotateX(-Math.PI / 2), waves);
  water.renderOrder = 35;
  water.position.y = seaLevel;
  scene.add(water);
  const forward = new T.Vector3(),
    look = new T.Vector3(),
    clip = new T.Vector4(),
    corner = new T.Vector4();
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -seaLevel + 0.02);
  let level = 0;
  function resize(q) {
    level = q;
    reflecting.value = 0;
    const w = renderer.domElement.width,
      h = renderer.domElement.height;
    const ratio = Math.min(0.65, 900 / w, 650 / h);
    reflection.setSize(q === 2 ? Math.round(w * ratio) : 1, q === 2 ? Math.round(h * ratio) : 1);
  }
  function render(camera) {
    camera.getWorldDirection(forward);
    reflecting.value = 0;
    // Avoid an entire scene pass inland. The mirrored view is clipped at the water line.
    if (level !== 2 || camera.position.y < seaLevel + 0.05 || (camera.position.x < 6 && forward.x < 0.4))
      return;
    mirror.position.copy(camera.position);
    mirror.position.y = 2 * seaLevel - camera.position.y;
    forward.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(look.copy(mirror.position).add(forward));
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    const cp = plane.clone().applyMatrix4(mirror.matrixWorldInverse);
    clip.set(cp.normal.x, cp.normal.y, cp.normal.z, cp.constant);
    const e = mirror.projectionMatrix.elements;
    corner.set(
      (Math.sign(clip.x) + e[8]) / e[0],
      (Math.sign(clip.y) + e[9]) / e[5],
      -1,
      (1 + e[10]) / e[14],
    );
    clip.multiplyScalar(2 / clip.dot(corner));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    const previous = renderer.getRenderTarget();
    water.visible = false;
    sky.position.copy(mirror.position);

    try {
      renderer.setRenderTarget(reflection);
      renderer.render(scene, mirror);
      reflecting.value = 1;
    } finally {
      renderer.setRenderTarget(previous);
      water.visible = true;
      sky.position.copy(camera.position);
    }
  }
  return { resize, render, dispose: () => reflection.dispose() };
}

// A small sewn sail and a curved wooden hull. The silhouette is also reflected.
export function maritime(scene, kit, clock) {
  const { part: p, beam, batch } = kit;
  const islands = new T.Group();
  scene.add(islands);
  let seed = 17431;
  const rand = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296;
  for (const [x, z, h, w] of [
    [41, -25, 13, 7],
    [45, -20, 8, 5],
    [59, 11, 11, 8],
    [57, 18, 14, 8],
    [49, 24, 10, 10],
    [38, 13, 4, 3],
    [54, -6, 4, 3],
    [71, -10, 11, 6],
    [44, -14, 3, 3],
  ]) {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        k = rand(),
        r = w * (0.09 + 0.25 * k),
        y = h * (1 - k * 0.5);
      const dx = x + Math.cos(a) * r,
        dz = z + Math.sin(a) * r;
      p(
        islands,
        'stone',
        i % 2 ? 0x415854 : 0x39474a,
        dx,
        seaLevel + y * 0.14,
        dz,
        w * 0.8,
        y * 1.7,
        w * 0.79,
        rand() * 0.29,
        0,
        a,
      );
      p(
        islands,
        'crown',
        i % 2 ? 0x245c44 : 0x357343,
        dx,
        seaLevel + y * 0.82,
        dz,
        w * 0.57,
        y * 0.32,
        w * 0.63,
        0,
        0,
        a,
      );
    }
  }
  batch(islands, false, false, 15);
  const boats = [];
  for (const [x, z, scale, yaw] of [
    [34, -5, 0.85, 0.16],
    [45, 5, 0.61, -0.38],
    [36, -17, 0.52, 0.3],
  ]) {
    const boat = new T.Group(),
      hull = new T.Group();
    scene.add(boat);
    boat.add(hull);
    boat.scale.setScalar(scale);
    boat.position.set(x, seaLevel, z);
    boat.rotation.y = yaw;
    const wood = 0x49291b;
    // Continuous shell from keel to gunwale and stitched strips of
    // canvas. Adjacent panels share their boundary positions.
    const positions = [],
      colors = [];
    function patch(a, b, c, d, tint) {
      const col = new T.Color(tint);
      for (const point of [a, b, c, a, c, d]) {
        positions.push(...point);
        colors.push(col.r, col.g, col.b);
      }
    }
    const ribs = [
      [0.43, -0.25],
      [0.89, 0.06],
      [1, 0.36],
      [1.005, 0.425],
      [0.95, 0.485],
    ];
    function plank(u, j, side) {
      const [k, y] = ribs[j];
      return [
        side * k * 0.74 * (1 - 0.952 * u * u),
        y + 0.54 * u * u + 0.11 * u ** 8,
        u * (2.37 + 0.54 * y),
      ];
    }
    for (let i = 0; i < 32; i++) {
      const a = i / 16 - 1,
        b = (i + 1) / 16 - 1;
      for (const side of [-1, 1]) {
        for (let j = 0; j < 4; j++)
          patch(
            plank(a, j, side),
            plank(a, j + 1, side),
            plank(b, j + 1, side),
            plank(b, j, side),
            [0x37211b, wood, 0xe0a24b, 0x772e19][j],
          );
      }
      patch(plank(a, 4, 1), plank(b, 4, 1), plank(b, 4, -1), plank(a, 4, -1), 0x8d4223);
    }
    beam(hull, 'stick', wood, [0, 0.21, -0.68], [0, 5.64, -0.68], 0.106);
    beam(hull, 'stick', wood, [0, 0.83, 2.54], [0, 5.3, -0.68], 0.028);
    beam(hull, 'stick', wood, [0, 0.83, -2.54], [0, 5.3, -0.68], 0.025);
    function canvas(u, t) {
      return [
        0.43 * Math.sin(Math.PI * u) * (0.81 + 0.19 * Math.sin(t * Math.PI)),
        1.21 + t * 3.82 - 0.29 * u + 0.11 * Math.sin(u * Math.PI),
        -0.65 + u * (2.48 - 0.99 * t),
      ];
    }
    for (let k = 0; k < 5; k++) {
      const a = k / 5;
      for (let j = 0; j < 14; j++) {
        const u = j / 14,
          v = (j + 1) / 14;
        for (const [y0, y1, color] of [
          [a, a + 0.016, 0x642c19],
          [a + 0.016, a + 0.047, 0xb35828],
          [a + 0.047, a + 0.2, k % 2 ? 0xfcd692 : 0xebbb76],
        ]) {
          patch(canvas(u, y0), canvas(v, y0), canvas(v, y1), canvas(u, y1), color);
        }
      }
    }
    for (let j = 0; j < 7; j++) {
      const u = j / 7,
        v = (j + 1) / 7;
      const small = (u, y) => [
        0.195 * Math.sin(u * Math.PI),
        1.16 - u * 0.13 + y * (2.71 - 2.45 * u),
        -0.78 - u * 1.24,
      ];
      patch(small(u, 0), small(v, 0), small(v, 1), small(u, 1), 0xe69952);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    boat.add(new T.Mesh(geo, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })));
    p(hull, 'box', 0xad321e, 0, 5.43, -0.2, 0.04, 0.26, 1);
    p(hull, 'box', 0x48251c, 0, 0.77, 1.04, 0.97, 0.45, 1.21);
    p(hull, 'box', 0xb86a32, 0, 1.04, 1.04, 1.19, 0.12, 1.4);
    for (let j = 0; j < 3; j++)
      p(hull, 'box', 0xffb743, 0, 0.774, 0.689 + j * 0.353, 0.988, 0.24, 0.163);
    batch(hull, false, false);
    boats.push(boat);
  }
  return () =>
    boats.forEach((b, i) => {
      b.position.y = seaLevel + 0.09 * Math.sin(clock.value * 1.17 + i);
      b.rotation.z = 0.045 * Math.sin(clock.value * 0.73 + i);
    });
}

import * as T from './vendor/three.js';
import { actor, group, primitives, V } from './models.js';
const { cos, sin, PI, abs, max, min, hypot } = Math,
  TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export function world(canvas, cfg, quality) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: quality > 0,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.08, 270);
  const kit = primitives(),
    { part: p, beam, batch } = kit;
  const land = group(scene),
    grove = group(scene),
    grass = group(scene),
    far = group(scene);
  const obstacles = [],
    dynamic = [],
    heroes = {};
  let seed = 4549;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function pick(a) {
    return a[Math.floor(rand() * a.length)];
  }
  const { radius, coast } = cfg.bounds;
  function height(x, z) {
    return (
      0.18 * sin(x * 0.36) * cos(z * 0.34) +
      0.07 * sin(z * 0.61) +
      0.058 * sin(1.45 * x + z) +
      3.8 * clamp((-x - 4) / 14) ** 1.7 +
      0.5 * clamp((-z - 6) / 9) -
      3.6 * clamp((x - coast + 7) / 12) ** 2 -
      4 * clamp((hypot(x, z) - 26) / 7)
    );
  }
  const path = (x, z) =>
    min(
      abs(x - 0.55 * sin(0.46 * z)),
      abs(z - 1 + (x < 0 ? x / -3 : x / 5) + 0.48 * sin(0.53 * x)),
      hypot(x, z - 1) - 2,
    );
  function block(x, z, r, depth = 0) {
    obstacles.push({ x, z, r, depth });
  }
  function clear(x, z, r = 0.37) {
    if (hypot(x, z) > radius || x > coast) return false;
    return !obstacles.some((b) =>
      b.depth ? abs(x - b.x) < b.r + r && abs(z - b.z) < b.depth + r : hypot(x - b.x, z - b.z) < r + b.r,
    );
  }
  const fill = new T.DirectionalLight(0xffefdb, 0.68);
  fill.position.set(5, 9, 16);
  scene.add(fill);
  const hemi = new T.HemisphereLight(0xfff9e4, 0x8d9e99, 1.78),
    sun = new T.DirectionalLight(0xffe4ac, 2.05);
  sun.position.set(-21, 29, -12);
  sun.castShadow = true;
  scene.add(sun, hemi);
  Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 31, bottom: -31, near: 0.2, far: 90 });
  sun.shadow.bias = -0.00042;
  sun.shadow.normalBias = 0.028;
  sun.shadow.radius = 2.2;
  scene.fog = new T.FogExp2(0xc0dbcc, 0.022);
  const time = { value: 0 };
  const sky = new T.Mesh(
    new T.SphereGeometry(185, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { time },
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;uniform float time;
  float hash(vec2 p){return fract(sin(dot(p,vec2(41.,97.)))*31592.12);}
  float n(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 a=floor(p);
  return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),f.x),f.y);}
  void main(){vec3 d=normalize(dir);float h=max(0.,d.y);
  vec3 c=mix(vec3(.99,.91,.69),vec3(.18,.58,.79),smoothstep(0.,.52,h));
  vec2 uv=d.xz/(.08+h)*2.+time*.015;float v=n(uv)*.55+n(uv*2.)*.24+n(uv*4.)*.14+n(uv*9.)*.07;
  c=mix(c,vec3(1.,.975,.878),smoothstep(.48,.68,v)*smoothstep(.04,.3,h)*.89);
  float s=max(0.,dot(d,normalize(vec3(.44,.32,-1.))));
  c+=vec3(1.,.65,.24)*(.46*pow(s,12.)+.37*pow(s,180.)+smoothstep(.998,.9985,s));
  gl_FragColor=vec4(c,1.);}`,
    }),
  );
  scene.add(sky);
  // Continuous elevation mesh with seeded soil, sand, grass and meandering trails.
  const grid = quality === 0 ? 105 : 182;
  const ground = new T.PlaneGeometry(72, 72, grid, grid);
  ground.rotateX(-PI / 2);
  const pos = ground.attributes.position,
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = height(x, z);
    pos.setY(i, y);
    const c = new T.Color(0x618839).lerp(
      new T.Color(0xa3b449),
      0.46 + 0.26 * sin(x * 0.8 + cos(z)) + 0.22 * sin(z * 1.2),
    );
    c.lerp(new T.Color(0xd5a664), clamp((1.82 - path(x, z) + rand() * 0.4) * 1.47));
    c.lerp(new T.Color(0xf1d294), clamp((x - 15.8) * 0.42 + sin(z) * 0.21));
    c.multiplyScalar(0.87 + rand() * 0.18);
    colors.push(...c.toArray());
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  const groundMat = new T.MeshLambertMaterial({ vertexColors: true });
  groundMat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 soil;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n soil=position;');
    s.fragmentShader =
      'varying vec3 soil;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb*=.92+.16*fract(sin(dot(floor(soil.xz*55.),vec2(121.3,43.1)))*4375.1);',
      );
  };
  const earth = new T.Mesh(ground, groundMat);
  earth.receiveShadow = true;
  scene.add(earth);
  const water = new T.Mesh(
    new T.PlaneGeometry(260, 260, 54, 54).rotateX(-PI / 2),
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `uniform float time;varying vec3 v;
   void main(){v=position;v.y+=.095*sin(v.x*1.5+v.z*.5+time*1.2);gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
      fragmentShader: `varying vec3 v; uniform float time;
   void main(){float a=sin(v.x*4.+2.*sin(v.z*1.7+time)+1.75*time)*sin(v.z*12.+time*.68+v.x*1.6);
   float f=distance(cameraPosition.xz,v.xz);
   vec3 c=mix(vec3(.18,.71,.68),vec3(.06,.42,.55),smoothstep(23.,38.,v.x));
   c+=.12*a+.54*smoothstep(.87,1.,a)+.4*smoothstep(.93,1.,sin(v.x*3.+time*1.8+sin(v.z)))*(1.-smoothstep(23.,26.,v.x));
   gl_FragColor=vec4(mix(c,vec3(.77,.86,.8),smoothstep(12.,96.,f)),1.);}`,
    }),
  );
  water.position.y = -1.62;
  scene.add(water);
  // Karst ridges, layered with distance fog. Each silhouette has its own taper.
  for (let i = 0; i < 78; i++) {
    const a = i * 2.4,
      r = 36 + rand() * 57,
      x = r * cos(a),
      z = r * sin(a);
    if (x > 25 && abs(z) < 35) continue;
    const h = 7 + rand() * 23 + (x < 0 ? 7 : 0),
      w = 8 + rand() * 13;
    const hue = pick([0x28504c, 0x375446, 0x486854, 0x486459]);
    p(far, 'stone', hue, x, h * 0.11 - 4, z, w, h * 1.61, w * 0.92, rand() * 0.28 - 0.14, 0, a);
    p(far, 'crown', 0x41644a, x, h * 0.65 - 4, z, w * 0.81, h * 0.52, w * 0.72, 0, 0, a);
  }
  for (let i = 0; i < 62; i++) {
    const a = i * 2.4,
      r = 26 + rand() * 3,
      x = r * cos(a),
      z = r * sin(a);
    if (x > 14 || z > 20) continue;
    p(
      land,
      'stone',
      pick([0x405745, 0x687456, 0x606554]),
      x,
      height(x, z),
      z,
      5 + rand() * 5,
      5 + rand() * 9,
      7,
      rand() - 0.5,
      a,
    );
    block(x * 0.95, z * 0.95, 3.25);
  }
  const wood = 0x603820,
    light = 0xbb7339,
    reeds = 0xda9e4d,
    deep = 0x402c24;
  function house(x, z, sign) {
    const y = height(x, z) + 0.12,
      g = group(land, x, y, z);
    g.rotation.y = (sign * PI) / 2;
    block(x, z, 2.52, 3.7);
    block(x + sign * 3.22, z, 1.11, 1.1);
    for (const i of [-1, 1])
      for (let j = -3; j <= 3; j += 1.5) {
        p(g, 'stick', wood, j, 1.15, 1.79 * i, 0.22, 4.7, 0.22);
        p(g, 'stick', reeds, j, 2.75, 1.79 * i, 0.241, 0.091, 0.241);
      }
    p(g, 'box', wood, 0, 1.08, 0, 6.87, 0.3, 4.73);
    p(g, 'box', light, 0, 2.22, -0.26, 6.05, 2.06, 2.94);
    for (let i = -16; i <= 16; i++)
      p(g, 'box', i % 3 ? 0xa96832 : 0x8e522f, i * 0.185, 2.25, 1.25, 0.147, 2.04, 0.11);
    p(g, 'box', deep, 0, 2.1, 1.36, 1.31, 1.81, 0.15);
    for (const i of [-1, 1]) {
      p(g, 'box', deep, i * 1.97, 2.37, 1.34, 1.25, 0.94, 0.12);
      for (let j = -2; j <= 2; j++)
        p(g, 'box', wood, i * 1.97 + j * 0.223, 2.4, 1.44, 0.071, 0.97, 0.11);
      for (let j = 0; j < 8; j++)
        p(g, 'stick', wood, (0.94 + j * 0.337) * i, 1.65, 2.2, 0.098, 0.9, 0.098);
      p(g, 'box', light, 2.1 * i, 2.08, 2.2, 2.55, 0.128, 0.15);
      p(g, 'box', wood, 0, 4, 1.24 * i, 7.8, 0.22, 3.74, 0, i * 0.7);
      for (let j = -28; j <= 28; j++) {
        const dy = 0.0014 * j * j;
        p(
          g,
          'box',
          pick([0xce9448, 0xd8a154, 0xb87733, 0xe2ad5a]),
          j * 0.14,
          4.04 + dy,
          1.32 * i,
          0.173,
          0.29,
          3.83 + rand() * 0.25,
          0,
          i * 0.7,
        );
      }
      for (const side of [-1, 1])
        beam(g, 'stick', wood, [side * 3.89, 3.56, i * 2.86], [side * 3.89, 6.6, -i * 0.67], 0.164);
      p(g, 'box', 0xa1331e, i * 2.94, 2.46, 1.98, 0.53, 1.56, 0.075);
      p(g, 'box', 0xffc951, i * 2.94, 2.44, 2.031, 0.281, 0.281, 0.04, PI / 4);
    }
    p(g, 'stick', wood, 0, 5.44, 0, 0.24, 8, 0.24, PI / 2);
    for (let i = 0; i < 6; i++)
      p(g, 'box', light, 0, 1.07 - i * 0.21, 2.43 + 0.314 * i, 1.6, 0.15, 0.38);
  }
  house(-8.4, 4, 1);
  house(8.4, 5, -1);
  house(-9.8, -9, 1);
  house(10, -10, -1);
  house(-12, 14, 1);
  function tree(x, z, scale) {
    const y = height(x, z) - 0.17,
      s = scale;
    block(x, z, s * 0.448);
    const g = group(land, x, y, z),
      leaves = group(grove, x, y, z);
    g.scale.setScalar(s);
    leaves.scale.setScalar(s);
    beam(g, 'pole', wood, [0, 0, 0], [0.25, 3.35, 0], 0.82);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        dx = cos(a) * 1.69,
        dz = sin(a) * 1.69,
        h = 3.95 + rand() * 1.83;
      beam(g, 'pole', wood, [0.18, 1.84, 0], [dx, h, dz], 0.312);
      beam(g, 'pole', wood, [0, 1, 0], [dx * 0.55, 0, dz * 0.55], 0.284);
      p(
        leaves,
        'crown',
        pick([0x3c763e, 0x296445, 0x31633c, 0x4e8746]),
        dx,
        h,
        dz,
        3.88,
        2.42,
        3.86,
        rand() * 0.37,
        0,
        a,
      );
      for (let j = 0; j < 4; j++)
        p(
          leaves,
          'stone',
          pick([0x6f9a42, 0x87a43f, 0x4e8938, 0x82a640]),
          dx + rand() * 2 - 1,
          h + 0.8 + rand() * 0.4,
          dz + rand() * 2 - 1,
          2.42,
          1.6,
          2.2,
          rand() * 0.4,
          0,
          a,
        );
    }
    p(leaves, 'crown', 0x759c43, 0, 6.3, 0, 4.2, 2.13, 3.89);
  }
  tree(-5.2, -2.9, 1.36);
  tree(5.35, -4.39, 1.04);
  tree(-5, 12, 1.24);
  tree(5.5, 13.7, 1.3);
  for (let i = 0; i < 76; i++) {
    const a = i * 2.4,
      r = 18 + rand() * 7,
      x = r * cos(a),
      z = r * sin(a);
    if (x < 16 && clear(x, z, 1.65) && path(x, z) > 2.6 && hypot(x, z + 14) > 4)
      tree(x, z, 0.57 + rand() * 0.84);
  }
  for (const [x, z] of [
    [-4, 8],
    [5, 9],
    [-4, -9],
    [5, -13],
    [-15, -9],
    [13, 2],
    [-13, 1],
    [-14, 10],
    [14, -7],
  ]) {
    block(x, z, 1.13);
    for (let i = 0; i < 10; i++) {
      const a = x + rand() * 1.68 - 0.84,
        b = z + rand() * 1.68 - 0.84,
        h = 4 + rand() * 3,
        y = height(a, b);
      p(land, 'stick', i % 2 ? 0x6b983e : 0x416b34, a, y + h * 0.5, b, 0.123, h, 0.123);
      for (let k = 1; k < h; k += 0.63) {
        p(land, 'stick', 0xa2b548, a, y + k, b, 0.139, 0.06, 0.132);
        if (k > 1.85)
          for (let j = 0; j < 3; j++)
            p(
              grove,
              'leaf',
              pick([0x679b38, 0x7eaa38, 0x458a31]),
              a + rand() - 0.5,
              y + k,
              b + rand() - 0.5,
              0.15,
              1,
              0.19,
              rand() * 2.9,
              rand(),
              rand(),
            );
      }
    }
  }
  for (let i = 0; i < 7500; i++) {
    const x = rand() * 41 - 24,
      z = rand() * 45 - 22.5,
      y = height(x, z),
      d = path(x, z);
    if (d < 1.44 + rand() * 0.62) {
      if (i % 6 === 0 && d > 0.42)
        p(
          land,
          'stone',
          pick([0xba8c57, 0xe5bb7d, 0xd6b483]),
          x,
          y,
          z,
          0.2 + rand() * 0.2,
          0.042,
          0.127,
          0,
          0,
          x,
        );
      continue;
    }
    const s = 0.135 + rand() * 0.373;
    for (const j of [-1, 1])
      p(
        grass,
        'leaf',
        pick([0x53842e, 0x80aa2e, 0x699331, 0xadbb40]),
        x + j * 0.09,
        y + s * 0.32,
        z,
        0.096,
        s,
        0.096,
        j * 0.44,
        0.24,
        x,
      );
    if (i % 8 === 0)
      p(grass, 'stone', pick([0xffd03d, 0xfff4c6, 0xe17741]), x, y + s * 0.81, z, 0.127, 0.111, 0.115);
  }
  for (let i = 0; i < 142; i++) {
    const x = rand() * 43 - 22,
      z = rand() * 43 - 21;
    if (
      path(x, z) < 2.27 ||
      !clear(x, z, 1.22) ||
      cfg.items.some((o) => hypot(x - o.at[0], z - o.at[1]) < 3)
    )
      continue;
    const s = rand() * 0.86 + 0.28;
    p(
      land,
      'stone',
      pick([0x667568, 0x858561, 0x637260]),
      x,
      height(x, z),
      z,
      s * 1.6,
      s * 1.3,
      s * 1.38,
      0.36,
      x,
      z,
    );
    block(x, z, s * 0.82);
  }
  // Bronze drum gate. Concentric inlaid rings and radial sun rays.
  const gold = new T.MeshBasicMaterial({ color: 0xffe795 }),
    mint = new T.MeshBasicMaterial({ color: 0x83fff1 });
  const portal = group(scene, 0, height(0, 15) + 2.68, 15),
    rays = group(portal);
  p(portal, 'band', 0x93652a, 0, 0, 0, 5.4, 5.4, 5.4);
  for (const w of [4.98, 5.63]) p(portal, 'hoop', gold, 0, 0, 0.032, w, w, 2);
  p(portal, 'hoop', mint, 0, 0, 0, 4.56, 4.56, 2);
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48;
    p(
      rays,
      'leaf',
      gold,
      2.7 * cos(a),
      2.7 * sin(a),
      0,
      i % 4 ? 0.217 : 0.383,
      i % 4 ? 0.62 : 1.27,
      0.24,
      a - PI / 2,
    );
  }
  for (const i of [-1, 1]) {
    p(land, 'stone', 0x756145, i * 2.45, 0.33, 15, 1.46, 2.87, 1.61);
    block(i * 2.45, 15, 0.7);
  }
  dynamic.push((t) => {
    rays.rotation.z = t * 0.046;
  });
  const places = cfg.items.map((o, i) => {
    const [x, z] = o.at,
      y = height(x, z),
      g = group(scene, x, y, z);
    block(x, z, 1.17);
    for (let j = 0; j < 3; j++)
      p(
        land,
        'stick',
        j === 1 ? 0xbb8640 : 0x4e5750,
        x,
        y + j * 0.18,
        z,
        2.69 - j * 0.25,
        0.227,
        2.69 - j * 0.25,
      );
    if (o.id === 'eggs') {
      p(land, 'ball', 0x9e783d, x, y + 0.55, z, 2.25, 0.67, 2.25);
      for (let j = 0; j < 100; j++) {
        const a = j * 2.4,
          r = Math.sqrt(j / 100) * 0.9;
        p(
          land,
          'egg',
          0xffefd1,
          x + cos(a) * r,
          y + 1.07 - 0.29 * r * r,
          z + sin(a) * r,
          0.173,
          0.23,
          0.173,
        );
      }
    } else {
      for (let j = -2; j < 3; j++)
        p(
          land,
          'cone',
          i === 1 ? 0x229a9d : 0x49834c,
          x + j * 0.307,
          y + 0.83,
          z + 0.15 * sin(j),
          0.81,
          1.45 - 0.27 * abs(j),
          0.88,
          i === 1 ? -0.58 : 0,
        );
    }
    const m = group(g, 0, 2);
    p(m, 'leaf', mint, 0, 0, 0, 0.46, 0.96, 0.46);
    p(m, 'hoop', gold, 0, 0, 0, 0.88, 0.88, 0.88);
    dynamic.push((t) => {
      m.rotation.y = t * 1.4;
      m.position.y = 1.99 + 0.113 * sin(3 * t + i);
    });
    return m;
  });
  const npc = actor(scene, 'keeper', kit),
    [nx, nz] = cfg.npc.at;
  npc.root.position.set(nx, height(nx, nz), nz);
  block(nx, nz, 0.43);
  for (const kind of ['male', 'female']) heroes[kind] = actor(scene, kind, kit);
  const wind = batch(grove, true, true, 16),
    breeze = batch(grass, true, false, 12);
  batch(land, false, true, 18);
  batch(far, false, false, 32);
  const lod = Object.entries(kit.geometry).filter(([k]) =>
    ['crown', 'stone', 'stick', 'pole'].includes(k),
  );
  const lightweight = {
    crown: new T.IcosahedronGeometry(0.5, 0),
    stone: new T.IcosahedronGeometry(0.5, 0),
    stick: new T.CylinderGeometry(0.5, 0.5, 1, 5),
    pole: new T.CylinderGeometry(0.32, 0.5, 1, 5),
  };
  for (const parent of [grove, land, far])
    for (const item of parent.children) {
      const key = lod.find(([k, geo]) => geo === item.geometry)?.[0];
      if (key) item.userData.lod = key;
    }
  const dust = new T.BufferGeometry(),
    dots = [];
  for (let i = 0; i < 640; i++) dots.push(rand() * 38 - 19, rand() * 5, rand() * 38 - 19);
  dust.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({ color: 0xffeda3, size: 0.059, transparent: true, opacity: 0.87 }),
  );
  scene.add(motes);
  function resize(q = quality) {
    quality = q;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.setPixelRatio(
      min(devicePixelRatio, [0.76, 1.15, 1.65][q], Math.sqrt([570000, 1420000, 2700000][q] / (w * h))),
    );
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.shadowMap.enabled = q !== 0;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const res = q === 2 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== res) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(res, res);
    }
    for (const parent of [grove, land, far])
      for (const item of parent.children) {
        const k = item.userData.lod;
        if (k) item.geometry = q === 0 ? lightweight[k] : kit.geometry[k];
      }
    grass.visible = q !== 0;
    dust.setDrawRange(0, [90, 350, 640][q]);
  }
  resize();
  const halo = new T.Mesh(
    new T.CircleGeometry(0.42, 24),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.25, color: 0x312617, depthWrite: false }),
  );
  halo.rotation.x = -PI / 2;
  scene.add(halo);
  function draw(t, dt, state, player, intro, talk) {
    const { x, z, yaw, pitch, angle, speed, distance } = player;
    const y = height(x, z),
      hero = heroes[state.avatar || 'male'];
    Object.values(heroes).forEach((h) => (h.root.visible = h === hero));
    hero.root.position.set(x, y, z);
    hero.root.rotation.y = angle;
    hero.animate(t, dt, speed, player.action > 0);
    halo.position.set(x, y + 0.039, z);
    halo.rotation.set(
      -Math.PI / 2 + Math.atan((height(x, z + 0.25) - height(x, z - 0.25)) * 2),
      -Math.atan((height(x + 0.25, z) - height(x - 0.25, z)) * 2),
      0,
    );
    portal.visible = intro !== null || Math.abs(camera.position.z - 15) > 0.74;
    // Keep foreground scenery from covering the avatar when a camera crosses the portal.
    if (intro === null && Math.abs(z - 15) > 2.3 && (camera.position.z - 15) * (z - 15) < 0)
      portal.visible = false;
    npc.animate(t, dt, 0, talk);
    npc.root.rotation.y = Math.atan2(x - nx, z - nz);
    places.forEach((m, i) => {
      m.visible = state.viewed && !state.found.includes(cfg.items[i].id);
    });
    const dir = V(sin(yaw), 0, cos(yaw));
    let target = V(x, y + 1.32, z),
      len = distance;
    // Shorten the boom when a trunk, rock, slope or house lies between camera and hero.
    for (let k = 0.65; k < distance; k += 0.215) {
      const a = x + dir.x * k,
        b = z + dir.z * k;
      if (
        height(a, b) > y + 0.78 + pitch * k ||
        obstacles.some((o) =>
          o.depth
            ? abs(a - o.x) < o.r + 0.3 && abs(b - o.z) < o.depth + 0.3
            : hypot(a - o.x, b - o.z) < o.r + 0.12,
        )
      ) {
        len = k;
        break;
      }
    }
    camera.position.set(x + dir.x * len, y + 1.45 + pitch * len, z + dir.z * len);
    if (intro !== null) {
      const a = intro,
        wide = camera.aspect > 1;
      if (a === 0) {
        camera.position.set(x + 0.45, y + 1.35, z + (wide ? 3.33 : 4.7));
        target.set(x - (wide ? 0.61 * camera.aspect : 0), y + (wide ? 1.17 : 0.25), z);
      } else {
        camera.position.lerp(V(9, 10, 22), 1 - a);
        target.lerp(V(0, 2, -6), 1 - a);
      }
    }
    if (talk) {
      const a = npc.root.rotation.y + 0.3;
      camera.position.set(nx + 2.58 * sin(a), npc.root.position.y + 1.67, nz + 2.58 * cos(a));
      target.set(nx, npc.root.position.y + 1.21, nz);
      hero.root.visible = false;
      halo.visible = false;
    }
    camera.lookAt(target);
    sky.position.copy(camera.position);
    for (const animation of dynamic) animation(t);
    wind.value = breeze.value = time.value = t;
    motes.position.y = sin(t * 0.51) * 0.65;
    motes.position.x = cos(t * 0.41);
    renderer.render(scene, camera);
  }
  function project([x, z]) {
    const pt = V(x, height(x, z) + 2.66, z).project(camera);
    if (pt.z > 1 || pt.z < 0 || abs(pt.x) > 0.82) return null;
    return [(pt.x + 1) * 50, (1 - pt.y) * 50];
  }
  function dispose() {
    const all = new Set();
    scene.traverse((o) => {
      if (o.geometry) all.add(o.geometry);
      if (o.material) all.add(o.material);
      if (o.isInstancedMesh) o.dispose();
    });
    all.forEach((m) => m.dispose());
    sun.shadow.dispose();
    Object.values(lightweight).forEach((m) => m.dispose());
    kit.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, resize, dispose, project, clear, info: renderer.info };
}

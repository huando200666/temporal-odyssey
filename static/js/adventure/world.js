import { landmarks } from './landmarks.js';
import { foliage } from './foliage.js';
import { drum, shimmer } from './craft.js';
import { lighting, film, noise } from './lighting.js';
import { sea, maritime } from './coast.js';
import * as T from './vendor/three.js';
import { actor, group, primitives, V } from './models.js';
const { cos, sin, PI, abs, max, min, hypot } = Math,
  TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export function world(canvas, cfg, quality, bytes, travelers) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.08, 270);
  const time = { value: 0 };
  const atmosphere = lighting(scene, time);
  const { sun, sky, uniforms } = atmosphere;
  renderer.info.autoReset = false;
  const kit = primitives(uniforms),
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
  const post = film(renderer, atmosphere);
  const water = sea(scene, renderer, sky, uniforms);
  dynamic.push(maritime(scene, kit, time));

  function setLight(value) {
    atmosphere.choose(value);
  }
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
    const c = new T.Color(0x326b38).lerp(
      new T.Color(0x87a53a),
      0.46 + 0.26 * sin(x * 0.8 + cos(z)) + 0.22 * sin(z * 1.2),
    );
    c.lerp(new T.Color(0xdba365), clamp((1.82 - path(x, z) + rand() * 0.4) * 1.47));
    c.lerp(new T.Color(0xf1d294), clamp((x - 15.8) * 0.42 + sin(z) * 0.21));
    c.multiplyScalar(0.87 + rand() * 0.18);
    colors.push(...c.toArray());
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  const economy = { value: 0 };
  const groundMat = new T.MeshLambertMaterial({ vertexColors: true });
  groundMat.onBeforeCompile = (s) => {
    s.uniforms.night = uniforms.night;
    s.uniforms.economy = economy;
    s.vertexShader =
      'attribute vec3 ambientField; varying vec3 pool,soil;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n soil=position;pool=ambientField;',
      );
    s.fragmentShader =
      'uniform float night,economy; varying vec3 pool,soil;\n' +
      noise +
      '\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
       vec2 uv=soil.xz;
       if(economy>.5){
        diffuseColor.rgb*=.84+.32*valueNoise(uv*5.);
       }else{
       float dust=valueNoise(uv*31.);
       float grit=valueNoise(uv*9.+dust*.86);
       float macro=fbm(uv*1.78);
       float sunflecks=valueNoise(uv*3.14+grit*.32);
       float patches=.49+.63*macro+.21*grit+.19*dust;
       patches+=.31*smoothstep(.63,.83,sunflecks);
       diffuseColor.rgb*=patches;
       diffuseColor.rgb+=vec3(.09,.08,.045)*smoothstep(.79,.94,grit)*dust;}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       outgoingLight*=pool.x;
       outgoingLight+=diffuseColor.rgb*vec3(1.,.55,.13)*pool.y*(.075+.97*night);
       outgoingLight+=vec3(.045,.205,.15)*pool.z;
       #include <opaque_fragment>`,
        );
  };
  const earth = new T.Mesh(ground, groundMat);
  earth.receiveShadow = true;
  scene.add(earth);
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
  const amber = new T.MeshBasicMaterial({ color: new T.Color(2.01, 0.42, 0.01) });
  const lamps = [];
  const wood = 0x603820,
    light = 0xbb7339,
    reeds = 0xda9e4d,
    deep = 0x402c24;
  function house(x, z, sign) {
    const y = height(x, z) + 0.12,
      g = group(land, x, y, z);
    g.rotation.y = (sign * PI) / 2;
    block(x, z, 2.52, 3.7);
    lamps.push([x + sign * 3.58, z]);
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
      p(g, 'box', amber, i * 1.97, 2.37, 1.34, 1.25, 0.94, 0.12);
      for (const h of [2.12, 2.57]) p(g, 'box', wood, i * 1.97, h, 1.43, 1.32, 0.057, 0.091);
      const lx = i * 0.97;
      p(g, 'stick', wood, lx, 2.81, 2.39, 0.038, 0.7, 0.038);
      p(g, 'egg', amber, lx, 2.58, 2.39, 0.346, 0.48, 0.35);
      for (const h of [2.36, 2.8]) p(g, 'stick', deep, lx, h, 2.39, 0.224, 0.052, 0.224);
      p(g, 'stick', 0xbc3419, lx, 2.235, 2.39, 0.047, 0.214, 0.047);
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
    for (const j of [-1, 1]) {
      beam(g, 'stick', deep, [j * 0.63, 1.041, 2.26], [j * 0.63, -0.16, 4.14], 0.17);
      for (let k = -8; k <= 8; k++)
        p(g, 'box', k % 2 ? 0x8a4c2b : 0x96502c, 3.04 * j, 2.22, -0.24 + k * 0.17, 0.092, 2, 0.14);
      for (const h of [1.38, 2.97]) p(g, 'box', wood, 3.1 * j, h, -0.28, 0.121, 0.165, 3.18);
    }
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
  // Keep the steps and their approaches clear without consuming additional
  // random numbers from the existing level sequence.
  for (const sprout of grass.children.slice()) {
    if (lamps.some(([a, b]) => abs(a - sprout.position.x) < 1.22 && abs(b - sprout.position.z) < 1.17))
      grass.remove(sprout);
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
  const gold = new T.MeshBasicMaterial({ color: 0xffcb54 }),
    mint = new T.MeshBasicMaterial({ color: 0x83fff1 });
  gold.color.multiplyScalar(1.56);
  mint.color.multiplyScalar(1.55);
  const portal = group(scene, 0, height(0, 15) + 2.49, 15),
    rays = group(portal);
  p(portal, 'band', drum(uniforms), 0, 0, 0, 5.4, 5.4, 5.4);
  for (const w of [4.8, 6.01]) p(portal, 'hoop', gold, 0, 0, 0, w, w, 3);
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
      i % 4 ? 0.48 : 0.85,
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
    } else if (o.id === 'sea') {
      // Carved wave crests face the village path. Progress stays tied to
      // the original, unchanged trigger on the shore.
      for (let k = -1; k <= 1; k++) {
        const crest = group(land, x + 0.32 * k, y + 0.419, z + 0.32 * k);
        crest.rotation.y = -1.17;
        const scale = k === 0 ? 1 : 0.72;
        crest.scale.setScalar(scale);
        for (let j = 0; j < 14; j++) {
          const a = (j / 13) * PI * 1.33;
          const r = 0.54 - (0.28 * j) / 13;
          const h = 0.392 + r * sin(a);
          p(crest, 'egg', j % 2 ? 0x128681 : 0x148f92, -0.06 - r * cos(a), h, 0, 0.34, 0.31, 0.39);
          p(
            crest,
            'egg',
            j > 11 ? 0xffca6b : 0x8df7df,
            -0.06 - (r + 0.136) * cos(a),
            h + sin(a) * 0.136,
            0.01,
            0.119,
            0.133,
            0.344,
          );
        }
        p(crest, 'ball', 0x128581, -0.32, 0.239, 0, 0.864, 0.563, 0.428);
        for (let j = 0; j < 3; j++)
          p(crest, 'egg', 0x4fd6bd, 0.15 + j * 0.15, 0.18 + j * 0.113, 0.08, 0.154, 0.199, 0.162);
      }
    } else {
      for (let j = -2; j < 3; j++)
        p(
          land,
          'cone',
          j % 2 ? 0x49834c : 0x2d6b59,
          x + j * 0.307,
          y + 0.83,
          z + 0.15 * sin(j),
          0.81,
          1.45 - 0.27 * abs(j),
          0.88,
          0,
        );
    }
    // Brass rivets and a thin turquoise inlay around each memory pedestal.
    for (let j = 0; j < 24; j++) {
      const a = (TAU * j) / 24;
      p(land, 'egg', 0xffcb69, x + 1.214 * cos(a), y + 0.205, z + 1.214 * sin(a), 0.082, 0.085, 0.082);
    }
    p(g, 'hoop', gold, 0, 0.426, 0, 2.192, 2.192, 0.74, 0, PI / 2);
    const m = group(g, 0, 2);
    p(m, 'leaf', mint, 0, 0, 0, 0.46, 0.96, 0.46);
    p(m, 'hoop', gold, 0, 0, 0, 0.88, 0.88, 0.88);
    dynamic.push((t) => {
      m.rotation.y = t * 1.4;
      m.position.y = 1.99 + 0.113 * sin(3 * t + i);
    });
    return m;
  });
  const sites = landmarks(scene, cfg, kit, height, block, bytes, uniforms);
  const npc = actor(scene, 'keeper', kit),
    [nx, nz] = cfg.npc.at;
  npc.root.position.set(nx, height(nx, nz), nz);
  block(nx, nz, 0.43);
  for (const kind of ['male', 'female']) {
    heroes[kind] = travelers?.[kind] || actor(scene, kind, kit);
    if(travelers?.[kind])scene.add(heroes[kind].root);
  }
  // Ground occlusion, candle pools and the portal are baked into two
  // vertex channels. This gives mobile devices localized light without
  // evaluating dozens of point lights on every fragment.
  const ambient = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    let ao = 1,
      light = 0;
    for (const b of obstacles) {
      const dx = x - b.x,
        dz = z - b.z;
      const d = dx * dx + dz * dz;
      if (d < 64) ao = Math.min(ao, 1 - 0.71 * Math.exp(-d / (0.78 + 1.56 * b.r * b.r)));
    }
    for (const [a, b] of lamps) light += Math.exp(-((x - a) ** 2 + (z - b) ** 2) * 0.205);
    ambient.push(ao, light, Math.exp(-0.46 * (x * x + (z - 15) ** 2)));
  }
  ground.setAttribute('ambientField', new T.Float32BufferAttribute(ambient, 3));
  const detail = foliage(scene, time, kit, grove, grass);
  const wind = batch(grove, true, true, 16),
    breeze = batch(grass, true, false, 12);
  batch(land, false, true, 18);
  batch(far, false, false, 32);
  // Lower the cost of animated figures and small ornaments as well as
  // buildings. All levels reuse the exact same transforms and colliders.
  const lightweight = {
    crown: new T.IcosahedronGeometry(0.5, 0),
    stone: new T.IcosahedronGeometry(0.5, 0),
    stick: new T.CylinderGeometry(0.5, 0.5, 1, 6),
    pole: new T.CylinderGeometry(0.32, 0.5, 1, 5),
    egg: new T.SphereGeometry(0.5, 6, 4),
    ball: new T.SphereGeometry(0.5, 11, 8),
    cloth: new T.CylinderGeometry(0.5, 0.387, 1, 12),
    hoop: new T.TorusGeometry(0.5, 0.009, 4, 52),
    band: new T.TorusGeometry(0.5, 0.055, 12, 96),
  };
  const lod = [];
  const keys = new Map(Object.keys(lightweight).map((k) => [kit.geometry[k], k]));
  scene.traverse((item) => {
    const k = keys.get(item.geometry);
    if (k) lod.push([item, k]);
  });
  const dust = new T.BufferGeometry(),
    dots = [];
  for (let i = 0; i < 640; i++) dots.push(rand() * 38 - 19, rand() * 5, rand() * 38 - 19);
  dust.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  const motes = shimmer(dust, uniforms);
  scene.add(motes);
  function resize(q = quality) {
    quality = q;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.setPixelRatio(
      min(
        q === 2 ? max(1.31, devicePixelRatio) : devicePixelRatio,
        [0.76, 1.15, 1.65][q],
        Math.sqrt([570000, 1420000, 2700000][q] / (w * h)),
      ),
    );
    renderer.setSize(w, h, false);
    post.resize(q);
    water.resize(q);
    renderer.shadowMap.needsUpdate = true;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.shadowMap.enabled = q !== 0;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const res = q === 2 ? Math.min(2048, renderer.capabilities.maxTextureSize) : 1024;
    if (sun.shadow.mapSize.x !== res) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(res, res);
    }
    for (const [item, k] of lod) item.geometry = q === 0 ? lightweight[k] : kit.geometry[k];
    economy.value = Number(q === 0);
    detail(q);
    grass.visible = q !== 0;
    dust.setDrawRange(0, [90, 350, 640][q]);
  }
  resize();
  const halo = new T.Mesh(
    new T.CircleGeometry(0.58, 24),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 st;void main(){gl_FragColor=vec4(.012,.009,.004,.53*(1.-smoothstep(.07,.49,length(st-.5))));}',
    }),
  );
  halo.rotation.x = -PI / 2;
  scene.add(halo);
  // Reuse the stationary shadow map between small idle animations.
  renderer.shadowMap.autoUpdate = false;
  let shadowTime = -1,
    shadowHero = null,
    shadowX,
    shadowZ,
    shadowTalk;
  function draw(t, dt, state, player, intro, talk) {
    const { x, z, yaw, pitch, angle, speed, distance } = player;
    const y = height(x, z),
      hero = heroes[state.avatar || 'male'];
    Object.values(heroes).forEach((h) => (h.root.visible = h === hero));
    halo.visible = true;
    hero.root.position.set(x, y, z);
    const turning = Math.abs(Math.sin(angle - hero.root.rotation.y)) > 0.08;
    hero.root.rotation.y = angle;
    const pose = intro === 0 ? 'wave' : talk ? 'talk' : turning && speed < .15 ? 'turn' : null;
    hero.animate(t, dt, speed, player.action > 0, pose);
    halo.position.set(x, y + 0.039, z);
    halo.rotation.set(
      -Math.PI / 2 + Math.atan((height(x, z + 0.25) - height(x, z - 0.25)) * 2),
      -Math.atan((height(x + 0.25, z) - height(x - 0.25, z)) * 2),
      0,
    );
    sites.update(t, dt, state, player, quality);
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
        camera.position.set(x + 0.45, y + 1.35, z + (wide ? 3.29 : 5.58));
        target.set(x - (wide ? 0.61 * camera.aspect : 0), y + (wide ? 1.07 : 0.441), z);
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
    portal.visible = intro !== null || Math.abs(camera.position.z - 15) > 0.74;
    // Keep foreground scenery from covering the avatar when a camera crosses the portal.
    if (intro === null && Math.abs(z - 15) > 2.3 && (camera.position.z - 15) * (z - 15) < 0)
      portal.visible = false;
    camera.lookAt(target);
    sky.position.copy(camera.position);
    for (const animation of dynamic) animation(t);
    wind.value = breeze.value = time.value = t;
    motes.position.y = sin(t * 0.51) * 0.65;
    motes.position.x = cos(t * 0.41);
    if (
      quality &&
      (t - shadowTime > 0.14 ||
        hero !== shadowHero ||
        x !== shadowX ||
        z !== shadowZ ||
        talk !== shadowTalk ||
        sun.shadow.needsUpdate)
    ) {
      renderer.shadowMap.needsUpdate = true;
      shadowTime = t;
      shadowHero = hero;
      shadowX = x;
      shadowZ = z;
      shadowTalk = talk;
      sun.shadow.needsUpdate = false;
    }
    renderer.info.reset();
    water.render(camera);
    post.draw(scene, camera, intro === 0 || talk);
  }
  function project([x, z]) {
    const pt = V(x, height(x, z) + 2.66, z).project(camera);
    if (pt.z > 1 || pt.z < 0 || abs(pt.x) > 0.82) return null;
    return [(pt.x + 1) * 50, (1 - pt.y) * 50];
  }
  function dispose() {
    Object.values(travelers||{}).forEach(t=>t.dispose());
    const all = new Set();
    scene.traverse((o) => {
      if (o.geometry) all.add(o.geometry);
      if (o.material) all.add(o.material);
      if (o.isInstancedMesh) o.dispose();
    });
    all.forEach((m) => m.dispose());
    sites.dispose();
    post.dispose();
    water.dispose();
    sun.shadow.dispose();
    Object.values(lightweight).forEach((m) => m.dispose());
    kit.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, resize, setLight, dispose, project, clear, info: renderer.info };
}

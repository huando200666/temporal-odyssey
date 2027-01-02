import { finishMaterial } from './craft.js';
import * as T from './vendor/three.js';
export const V = (...args) => new T.Vector3(...args);
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  parent.add(o);
  o.position.set(x, y, z);
  return o;
}
export function primitives(uniforms) {
  const geometry = {
    box: new T.BoxGeometry(),
    stone: new T.DodecahedronGeometry(0.5, 0),
    crown: new T.IcosahedronGeometry(0.5, 1),
    egg: new T.SphereGeometry(0.5, 8, 6),
    ball: new T.SphereGeometry(0.5, 22, 16),
    stick: new T.CylinderGeometry(0.5, 0.5, 1, 10),
    pole: new T.CylinderGeometry(0.32, 0.5, 1, 8),
    leaf: new T.OctahedronGeometry(0.5),
    cone: new T.ConeGeometry(0.5, 1, 8),
    cloth: new T.CylinderGeometry(0.5, 0.387, 1, 28),
    hoop: new T.TorusGeometry(0.5, 0.009, 8, 128),
    band: new T.TorusGeometry(0.5, 0.055, 32, 192),
  };
  const mats = new Map();
  function part(parent, type, color, x, y, z, w, h, d, rz = 0, rx = 0, ry = 0) {
    if (!mats.has(color))
      mats.set(
        color,
        color.isMaterial ? color : new T.MeshLambertMaterial({ color, flatShading: type === 'stone' }),
      );
    const m = new T.Mesh(geometry[type], mats.get(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.rotation.set(rx, ry, rz, 'YXZ');
    m.castShadow = !color.isMeshBasicMaterial;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function beam(parent, type, color, a, b, diam) {
    const dir = V(...b).sub(V(...a));
    const mid = V(...a).lerp(V(...b), 0.5);
    const m = part(parent, type, color, ...mid.toArray(), diam, dir.length(), diam);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
    return m;
  }
  // Replace material-per-part meshes with geometry batches and linear instance colours.
  function batch(g, wind = false, shadows = true, cell = 0) {
    g.updateWorldMatrix(true, true);
    const groups = new Map(),
      inv = g.matrixWorld.clone().invert();
    g.traverse((o) => {
      if (!o.isMesh) return;
      const xy = o.matrixWorld.elements;
      const key =
        o.geometry.id + (cell ? ':' + Math.round(xy[12] / cell) + ':' + Math.round(xy[14] / cell) : '');
      const arr = groups.get(key) || [];
      arr.geo = o.geometry;
      arr.push([inv.clone().multiply(o.matrixWorld), o.material.color]);
      groups.set(key, arr);
    });
    g.clear();
    const mat = new T.MeshLambertMaterial();
    const clock = { value: 0 };
    finishMaterial(mat, uniforms, !cell, wind, wind ? clock : uniforms.time);
    for (const parts of groups.values()) {
      const geo = parts.geo;
      const m = new T.InstancedMesh(geo, mat, parts.length);
      parts.forEach(([tr, c], i) => {
        m.setMatrixAt(i, tr);
        m.setColorAt(i, c);
      });
      m.castShadow = shadows;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      g.add(m);
    }
    return clock;
  }
  return {
    geometry,
    part,
    beam,
    batch,
    dispose: () => {
      Object.values(geometry).forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
export function actor(parent, kind, kit) {
  const { part: p, beam, batch } = kit,
    female = kind === 'female' || kind === 'storyteller',
    elder = kind === 'keeper' || kind === 'fisher';
  const root = group(parent),
    rig = group(root, 0, 0.86),
    head = group(rig, 0, 0.821);
  const hair = elder ? 0xe2d8bb : 0x211b23,
    skin = 0xc78052,
    ink = 0x211923,
    boot = 0x462827;
  const jade =
      kind === 'fisher'
        ? 0x1a6370
        : kind === 'storyteller'
          ? 0x9d4c18
          : kind === 'scribe'
            ? 0x30385a
            : female
              ? 0x9d2933
              : elder
                ? 0x745532
                : 0x125252,
    gold = 0xffcb69,
    accent = female ? 0x115355 : 0xaf3323,
    hem = 0x1c2a36;
  const body = group(rig);
  p(body, 'cloth', jade, 0, 0.33, 0, 0.56, 0.64, 0.343);
  p(body, 'ball', skin, 0, 0.644, 0, 0.22, 0.28, 0.21);
  for (const i of [-1, 1]) {
    p(body, 'box', gold, 0.105 * i, 0.505, 0.19, 0.033, 0.35, 0.022, -i * 0.75);
    p(body, 'box', accent, 0.126 * i, 0.532, 0.173, 0.086, 0.355, 0.025, -i * 0.75);
    p(body, 'ball', jade, i * 0.247, 0.52, 0, 0.21, 0.23, 0.35);
    p(body, 'ball', gold, i * 0.255, 0.556, 0, 0.244, 0.105, 0.384, -i * 0.32);
  }
  // Crossed woven border, small studs and a sun pendant.
  for (const i of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const f = j / 5;
      p(body, 'ball', gold, i * (0.043 + f * 0.137), 0.41 + 0.15 * f, 0.203, 0.021, 0.021, 0.012);
      p(body, 'ball', gold, i * (0.032 + f * 0.16), 0.112, 0.165 - 0.08 * f * f, 0.024, 0.024, 0.022);
    }
    p(body, 'ball', accent, 0.286 * i, 0.513, 0.013, 0.205, 0.072, 0.38, -i * 0.27);
    p(body, 'ball', gold, 0.295 * i, 0.482, 0.016, 0.193, 0.047, 0.368, -i * 0.27);
    p(body, 'box', gold, -0.116 + 0.049 * i, -0.24, 0.223, 0.013, 0.445, 0.013, -0.09, -0.14);
    p(body, 'box', accent, i * 0.174, -0.15, 0.161, 0.042, 0.214, 0.03, -i * 0.16, -0.14);
    p(body, 'box', gold, i * 0.15, -0.167, 0.176, 0.056, 0.056, 0.023, Math.PI / 4);
  }
  p(body, 'hoop', gold, 0, 0.279, 0.189, 0.168, 0.168, 0.122);
  p(body, 'ball', boot, 0, 0.279, 0.185, 0.153, 0.153, 0.027);
  for (let j = 0; j < 6; j++)
    p(body, 'leaf', gold, 0, 0.279, 0.204, 0.033, 0.138, 0.016, (j * Math.PI) / 6);
  p(body, 'ball', 0x29c4a1, 0, 0.279, 0.213, 0.059, 0.059, 0.021);
  // Woven sash, bronze disk, embroidered back panel and split tails.
  for (const [y, w, c] of [
    [0.075, 0.449, gold],
    [0.05, 0.452, accent],
    [-0.036, 0.475, gold],
  ]) {
    p(body, 'stick', c, 0, y, 0, w + 0.045, c === accent ? 0.14 : 0.034, 0.343);
  }
  p(body, 'stick', gold, 0, 0.025, 0.175, 0.134, 0.041, 0.134, 0, Math.PI / 2);
  p(body, 'stick', 0x127e79, 0, 0.025, 0.2, 0.075, 0.02, 0.075, 0, Math.PI / 2);
  p(body, 'cloth', jade, 0, -0.135, 0, 0.46, 0.29, 0.321, Math.PI);
  p(body, 'cloth', gold, 0, -0.28, 0, 0.595, 0.032, 0.411);
  p(body, 'box', accent, -0.117, -0.24, 0.21, 0.105, 0.457, 0.022, -0.09, -0.14);
  p(body, 'box', gold, -0.13, -0.435, 0.238, 0.11, 0.025, 0.03, -0.09);
  p(body, 'box', accent, 0, 0.275, -0.189, 0.32, 0.431, 0.04, 0, -0.13);
  p(body, 'stick', gold, 0, 0.295, -0.23, 0.238, 0.021, 0.238, 0, Math.PI / 2);
  p(body, 'stick', jade, 0, 0.295, -0.246, 0.19, 0.021, 0.19, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++)
    p(body, 'leaf', gold, 0, 0.295, -0.262, 0.061, 0.178, 0.021, (i * Math.PI) / 4);
  p(head, 'ball', skin, 0, 0.001, 0.024, 0.39, 0.463, 0.377);
  p(head, 'ball', hair, 0, 0.084, -0.034, 0.436, 0.451, 0.414);
  p(head, 'ball', hair, 0, 0.28, -0.095, 0.238, 0.199, 0.22);
  p(head, 'stick', gold, 0, 0.227, -0.093, 0.198, 0.047, 0.2);
  p(head, 'stick', accent, 0, 0.13, 0.006, 0.45, 0.074, 0.431);
  p(head, 'stick', gold, 0, 0.164, 0.006, 0.455, 0.019, 0.437);
  p(head, 'box', gold, 0, 0.125, 0.22, 0.079, 0.079, 0.019, Math.PI / 4);
  p(head, 'box', jade, 0, 0.124, 0.233, 0.044, 0.044, 0.01, Math.PI / 4);
  p(head, 'ball', 0x8e3e32, 0, -0.115, 0.19, 0.074, 0.013, 0.018);
  p(head, 'ball', 0xe3a378, 0, -0.052, 0.209, 0.039, 0.054, 0.036);
  for (const i of [-1, 1]) {
    p(head, 'ball', skin, i * 0.194, -0.016, 0.012, 0.063, 0.112, 0.05);
    p(head, 'ball', ink, i * 0.081, 0.004, 0.196, 0.048, 0.051, 0.022);
    p(head, 'ball', 0xffffff, i * 0.081 + 0.006, 0.015, 0.207, 0.014, 0.014, 0.009);
    p(head, 'ball', hair, i * 0.083, 0.045, 0.19, 0.089, 0.018, 0.026, i * 0.14);
    p(head, 'ball', hair, i * 0.176, 0.05, 0.076, 0.072, 0.168, 0.116, i * -0.11);
    p(head, 'hoop', gold, i * 0.201, -0.086, 0.05, 0.066, 0.094, 0.08);
    if (female) p(head, 'leaf', gold, i * 0.201, -0.15, 0.05, 0.036, 0.085, 0.044);
    if (elder) p(head, 'ball', hair, i * 0.057, -0.091, 0.192, 0.155, 0.055, 0.06, -i * 0.25);
  }
  if (elder) {
    p(head, 'cone', hair, 0, -0.232, 0.138, 0.293, 0.371, 0.19, Math.PI, 0.1);
    p(head, 'cone', 0xd7ae64, 0, 0.3, 0, 0.97, 0.334, 0.97);
    p(head, 'stick', 0x926532, 0, 0.147, 0, 0.958, 0.032, 0.958);
  } else {
    for (let n = 0; n < 3; n++) {
      p(
        head,
        'leaf',
        n === 0 ? 0xffdf95 : gold,
        0.22 + n * 0.027,
        0.28 - n * 0.053,
        -0.02,
        0.085,
        0.381,
        0.048,
        -0.37 - n * 0.27,
        -0.23,
      );
    }
    if (female) p(head, 'ball', hair, 0, -0.19, -0.181, 0.32, 0.73, 0.169, 0, 0.18);
  }
  if (!elder) {
    for (const i of [-1, 1]) {
      for (let j = 1; j <= 4; j++) {
        const a = j * 0.235;
        p(
          head,
          'box',
          gold,
          i * 0.228 * Math.sin(a),
          0.128,
          0.006 + 0.22 * Math.cos(a),
          0.029,
          0.029,
          0.014,
          Math.PI * 0.25,
          0,
          i * a,
        );
      }
      p(head, 'ball', hair, 0.125 * i, 0.089, 0.149, 0.067, 0.13, 0.044, -i * 0.52);
      p(head, 'ball', 0x29b098, 0.201 * i, -0.132, 0.05, 0.039, 0.054, 0.04);
    }
    p(head, 'stick', accent, 0, 0.269, -0.093, 0.248, 0.034, 0.231);
    p(head, 'stick', gold, 0, 0.287, -0.093, 0.245, 0.014, 0.229);
    p(head, 'ball', gold, 0, 0.376, -0.091, 0.062, 0.067, 0.062);
  }
  if (kind === 'scribe') {
    p(head, 'stick', ink, 0, 0.256, 0, 0.5, 0.205, 0.46);
    p(head, 'stick', gold, 0, 0.208, 0, 0.51, 0.031, 0.475);
    p(head, 'box', ink, 0, 0.349, 0, 0.616, 0.057, 0.51);
    p(body, 'box', 0x693c25, -0.13, 0.176, 0.2, 0.26, 0.36, 0.061, 0.16);
    p(body, 'box', 0xffebac, -0.13, 0.176, 0.237, 0.201, 0.308, 0.025, 0.16);
  }
  if (kind === 'storyteller') p(head, 'cone', 0xcb9146, 0, 0.323, -0.05, 0.869, 0.323, 0.869);
  const tails = group(rig, 0, 0.57, -0.195);
  for (const i of [-1, 1]) {
    p(tails, 'box', accent, i * 0.123, -0.34, 0, 0.072, 0.679, 0.023, i * 0.225);
    p(tails, 'box', gold, i * 0.19, -0.63, 0, 0.074, 0.033, 0.027, i * 0.225);
  }
  const limbs = [];
  for (const i of [-1, 1]) {
    const arm = group(rig, i * 0.29, 0.495, 0),
      leg = group(rig, i * 0.134, -0.132, 0),
      knee = group(leg, 0, -0.313, 0);
    p(arm, 'pole', jade, 0, -0.117, 0, 0.223, 0.26, 0.223, Math.PI);
    p(arm, 'stick', gold, 0, -0.222, 0, 0.227, 0.038, 0.227);
    p(arm, 'stick', skin, 0, -0.348, 0.021, 0.126, 0.255, 0.128, 0, -0.15);
    p(arm, 'stick', boot, 0, -0.402, 0.031, 0.151, 0.145, 0.142, 0, -0.15);
    p(arm, 'stick', gold, 0, -0.452, 0.044, 0.156, 0.04, 0.146, 0, -0.15);
    p(arm, 'ball', skin, 0, -0.515, 0.059, 0.129, 0.169, 0.139);
    p(arm, 'stick', gold, 0, -0.341, 0.021, 0.158, 0.021, 0.149, 0, -0.15);
    p(arm, 'stick', gold, 0, -0.377, 0.029, 0.158, 0.012, 0.149, 0, -0.15);
    p(arm, 'ball', skin, -i * 0.04, -0.489, 0.107, 0.072, 0.095, 0.07);
    p(arm, 'stick', accent, 0, -0.19, 0, 0.219, 0.022, 0.219);
    if (elder && i === 1) {
      beam(arm, 'stick', boot, [0.06, -1.35, 0.14], [0.06, 0.414, 0.14], 0.05);
      p(arm, 'hoop', gold, 0.06, 0.481, 0.14, 0.211, 0.211, 0.211);
      p(arm, 'leaf', 0x54eebc, 0.06, 0.475, 0.14, 0.082, 0.172, 0.087);
    }
    p(leg, 'pole', hem, 0, -0.14, 0, 0.234, 0.391, 0.24);
    p(knee, 'stick', boot, 0, -0.17, 0, 0.16, 0.373, 0.169);
    p(knee, 'stick', gold, 0, -0.098, 0, 0.169, 0.044, 0.176);
    p(knee, 'ball', boot, 0, -0.349, 0.045, 0.195, 0.137, 0.314);
    for (const g of [arm, leg, knee]) {
      // Keep articulating joints as distinct batches.
      if (g === leg) leg.remove(knee);
      batch(g);
      if (g === leg) leg.add(knee);
    }
    limbs.push({ arm, leg, knee, i });
  }
  batch(head);
  batch(body);
  batch(tails);
  let step = 0,
    pace = 0,
    talk = 0;
  function animate(t, dt, speed = 0, interact = false) {
    pace = T.MathUtils.damp(pace, Math.min(1, speed * 0.207), 10, dt);
    talk = T.MathUtils.damp(talk, interact ? 1 : 0, 12, dt);
    step += dt * (6 + pace * 6);
    const wave = Math.sin(step) * pace;
    rig.position.y = 0.86 + Math.sin(t * 2) * 0.012 + Math.abs(wave) * 0.048;
    rig.rotation.x = 0.125 * pace;
    head.rotation.y = Math.sin(t * 1.25) * 0.092;
    head.rotation.x = 0.05 * Math.sin(t * 2.45) + talk * 0.125 * Math.sin(t * 6);
    tails.rotation.x = 0.25 + 0.56 * pace + 0.1 * Math.sin(4 * t);
    tails.rotation.z = 0.085 * Math.sin(3 * t);
    for (const { arm, leg, knee, i } of limbs) {
      arm.rotation.x = wave * i * 0.72 - 0.086 - (i === -1 ? talk * (1.06 + 0.25 * Math.sin(t * 5)) : 0);
      arm.rotation.z = i * (0.127 + 0.034 * Math.sin(t * 2) + 0.07 * pace);
      leg.rotation.x = -wave * i * 0.74 - 0.16 * pace;
      knee.rotation.x = Math.max(0, Math.cos(step) * i) * pace * 0.84;
    }
  }
  return { root, animate };
}

// Generate a compact, standard glTF 2.0 binary. Units are metres.
// All repeated parts reference shared meshes and PBR materials.
import * as T from '../static/js/adventure/vendor/three.js';
import fs from 'node:fs';
const out = {
  asset: { version: '2.0', generator: 'Temporal Odyssey · source hall' },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  accessors: [],
  bufferViews: [],
  materials: [],
  buffers: [],
};
let offset = 0;
const chunks = [],
  cache = {},
  geos = {},
  meshes = {};
function data(array, type, target) {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const view =
    out.bufferViews.push({ buffer: 0, byteLength: bytes.length, byteOffset: offset, target }) - 1;
  const pad = (4 - (bytes.length % 4)) % 4;
  chunks.push(bytes, Buffer.alloc(pad));
  offset += bytes.length + pad;
  const stride = type === 'VEC3' ? 3 : type === 'VEC2' ? 2 : 1;
  const acc = {
    bufferView: view,
    componentType: type === 'SCALAR' ? 5123 : 5126,
    count: array.length / stride,
    type,
  };
  if (type === 'VEC3') {
    acc.min = [0, 1, 2].map((k) => Math.min(...array.filter((_, i) => i % 3 === k)));
    acc.max = [0, 1, 2].map((k) => Math.max(...array.filter((_, i) => i % 3 === k)));
  }
  return out.accessors.push(acc) - 1;
}
for (const [k, g] of Object.entries({
  beam: new T.BoxGeometry(),
  round: new T.CylinderGeometry(0.5, 0.5, 1, 14),
  disk: new T.TorusGeometry(0.5, 0.021, 6, 52),
  gem: new T.OctahedronGeometry(0.5),
})) {
  const attrs = g.attributes;
  const a = {
    POSITION: data(attrs.position.array, 'VEC3', 34962),
    NORMAL: data(attrs.normal.array, 'VEC3', 34962),
    TEXCOORD_0: data(attrs.uv.array, 'VEC2', 34962),
  };
  geos[k] = { attributes: a };
  if (g.index) geos[k].indices = data(g.index.array, 'SCALAR', 34963);
}
const palette = {
  gold: [0xf0ad42, 0.6, 0.29],
  teal: [0x185855, 0.13, 0.59],
  oak: [0x572d1c, 0, 0.8],
  red: [0x922e1c, 0.09, 0.53],
  tile: [0x273e3c, 0.19, 0.41],
  stone: [0x706253, 0, 0.85],
  paper: [0xf3d594, 0, 0.78],
  amber: [0xff9f25, 0.15, 0.38],
};
let root;
function model(name) {
  root = { name, children: [] };
  out.scenes[0].nodes.push(out.nodes.push(root) - 1);
}
function part(type, pigment, x, y, z, w, h, d, rz = 0, rx = 0, ry = 0) {
  const [hex, metallicFactor, roughnessFactor] = palette[pigment];
  const material = (cache[pigment] ??=
    out.materials.push({
      name: pigment,
      pbrMetallicRoughness: {
        baseColorFactor: [...new T.Color(hex).toArray(), 1],
        metallicFactor,
        roughnessFactor,
      },
      emissiveFactor:
        pigment === 'amber' ? [1, 0.29, 0.015] : pigment === 'gold' ? [0.13, 0.05, 0.012] : [0, 0, 0],
    }) - 1);
  const mesh = (meshes[type + pigment] ??=
    out.meshes.push({ name: type + '-' + pigment, primitives: [{ ...geos[type], material }] }) - 1);
  const rotation = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).toArray();
  root.children.push(out.nodes.push({ mesh, translation: [x, y, z], scale: [w, h, d], rotation }) - 1);
}
const box = (...args) => part('beam', ...args);
function seal(x, y, z, s) {
  part('round', 'teal', x, y, z, s, 0.085, s, 0, Math.PI / 2);
  for (const r of [1, 0.75, 0.34]) part('disk', 'gold', x, y, z + 0.057, s * r, s * r, s * 0.6);
  for (let i = 0; i < 8; i++)
    part('gem', 'gold', x, y, z + 0.07, 0.087 * s, 0.72 * s, 0.082, (i * Math.PI) / 8);
  for (let i = 0; i < 24; i++)
    part(
      'gem',
      'gold',
      x + 0.433 * s * Math.cos((i * Math.PI) / 12),
      y + 0.433 * s * Math.sin((i * Math.PI) / 12),
      z + 0.062,
      0.065 * s,
      0.094 * s,
      0.056,
      (i * Math.PI) / 12,
    );
}
model('Temple');
for (let i = 0; i < 3; i++) box('stone', 0, 0.09 + i * 0.185, 0, 7.7 - i * 0.58, 0.18, 5.55 - i * 0.56);
box('oak', 0, 2.17, -0.97, 5.95, 3.42, 0.42);
for (let i = -15; i <= 15; i++) box(i % 2 ? 'teal' : 'red', i * 0.19, 2.21, -0.71, 0.16, 3.26, 0.17);
for (const sign of [-1, 1]) {
  for (const col of [1.61, 2.92]) {
    const x = sign * col;
    part('round', 'red', x, 2.18, 1.69, 0.32, 3.68, 0.32);
    for (const h of [0.61, 0.89, 3.38, 3.67]) part('round', 'gold', x, h, 1.69, 0.41, 0.089, 0.41);
    part('round', 'stone', x, 0.597, 1.69, 0.55, 0.28, 0.55);
    box('oak', x, 3.65, 0.05, 0.24, 0.28, 4.66);
  }
  box('oak', sign * 2.41, 3.28, 1.86, 1.46, 0.155, 0.19);
  box('gold', sign * 2.41, 3.13, 1.86, 1.41, 0.048, 0.12);
  for (const y of [2.68, 2.05]) box('gold', sign * 2.26, y, 1.91, 0.43, 0.078, 0.42);
  part('round', 'amber', sign * 2.26, 2.36, 1.91, 0.394, 0.56, 0.394);
  part('round', 'gold', sign * 2.26, 2.035, 1.91, 0.044, 0.612, 0.044);
  for (let j = 0; j < 6; j++) box('red', sign * (1.77 + j * 0.2), 0.97, 1.85, 0.075, 0.83, 0.075);
  box('oak', sign * 2.33, 1.39, 1.85, 1.39, 0.11, 0.13);
}
for (const [s, y] of [
  [1, 4.25],
  [0.74, 5.46],
]) {
  box('oak', 0, y - 0.16, 0, 6.45 * s, 0.5, 3.34 * s);
  for (const sign of [-1, 1])
    for (let i = -17; i <= 17; i++) {
      const t = i / 17;
      const h = y + s * (0.78 * t * t * t * t);
      box(
        i % 3 ? 'tile' : 'teal',
        i * 0.236 * s,
        h,
        sign * 1.19 * s,
        0.256 * s,
        0.225 * s,
        3.11 * s,
        0,
        sign * 0.58,
      );
      box('gold', i * 0.236 * s, h - 0.822 * s, sign * 2.462 * s, 0.26 * s, 0.101 * s, 0.152 * s);
    }
  box('gold', 0, y + 0.91 * s, 0, 7.33 * s, 0.16, 0.19);
  for (const sign of [-1, 1])
    box('gold', sign * 3.94 * s, y + 1.26 * s, 0, 1.18 * s, 0.15, 0.2, sign * 0.84);
}
seal(0, 2.27, -0.307, 2.36);
box('oak', 0, 0.96, 0.66, 2.6, 0.8, 0.9);
box('gold', 0, 1.39, 0.66, 2.78, 0.076, 1.03);
for (const x of [-0.75, 0, 0.75]) part('round', 'teal', x, 1.52, 0.68, 0.51, 0.19, 0.51);
model('Archive');
box('oak', 0, 1.8, -0.64, 3.74, 3.6, 0.19);
for (const h of [0.12, 0.86, 1.56, 2.28, 3.04, 3.54]) box('red', 0, h, -0.42, 3.83, 0.116, 0.76);
for (let i = -2; i <= 2; i++) box('oak', i * 0.936, 1.8, -0.42, 0.115, 3.58, 0.69);
for (let j = 0; j < 4; j++)
  for (let i = -15; i <= 15; i++) {
    if (i % 8 === 0) continue;
    const h = 0.36 + 0.16 * Math.sin(j * 8 + i * 0.57);
    box(
      ['paper', 'teal', 'red', 'paper'][Math.abs(i) % 4],
      i * 0.117,
      0.206 + j * 0.719 + h / 2,
      -0.259,
      0.097,
      h,
      0.31,
    );
    box('gold', i * 0.117, 0.278 + j * 0.719, -0.094, 0.1, 0.032, 0.021);
  }
box('oak', 0, 1.12, 1.07, 3.2, 0.16, 1.24);
for (const x of [-1.36, 1.36]) for (const z of [0.73, 1.42]) box('red', x, 0.52, z, 0.166, 1.04, 0.166);
box('paper', 0, 1.213, 1.124, 1.54, 0.033, 0.744);
for (const x of [-0.76, 0.76])
  part('round', 'gold', x, 1.26, 1.124, 0.086, 0.852, 0.086, 0, Math.PI / 2);
for (let i = -6; i <= 6; i++)
  box('oak', i * 0.099, 1.235, 1.11, 0.025, 0.008, 0.31 + Math.abs(Math.sin(i * 2)) * 0.23);
seal(0, 3.26, 0.025, 0.71);
out.buffers.push({ byteLength: offset });
const json = Buffer.from(JSON.stringify(out)),
  len = (json.length + 3) & ~3;
const header = Buffer.alloc(20);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + len + offset, 8);
header.writeUInt32LE(len, 12);
header.write('JSON', 16);
const bin = Buffer.alloc(8);
bin.writeUInt32LE(offset);
bin.write('BIN', 4);
fs.writeFileSync(
  'static/js/adventure/sanctuary.glb',
  Buffer.concat([header, json, Buffer.alloc(len - json.length, 32), bin, ...chunks]),
);

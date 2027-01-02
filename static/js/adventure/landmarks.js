import * as T from './vendor/three.js';
import { actor, group } from './models.js';
import { noise } from './lighting.js';
// A small reader for the indexed, uncompressed GLB subset exported by
// scripts/build-sanctuary.mjs. Keep geometry and materials shared by instances.
function readModels(bytes) {
  const view = new DataView(bytes),
    n = view.getUint32(12, true);
  if (
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== bytes.byteLength
  )
    throw Error('Mô hình chưa tải đủ. Hãy tải lại.');
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, n)));
  const geometries = new Map(),
    models = {};
  // Repeated fibre texture in linear space. The same 1K tile is shared by both halls.
  const texels = new Uint8Array(1024 * 1024);
  for (let y = 0; y < 1024; y++)
    for (let x = 0; x < 1024; x++) {
      const k = y * 1024 + x;
      texels[k] =
        213 +
        13 * Math.sin(x * 0.61 + Math.sin(y * 0.07) * 2) +
        11 * Math.sin(x * 0.16 + y * 0.008) +
        (Math.imul(k, 2971215073) >>> 28);
    }
  const tile = new T.DataTexture(texels, 1024, 1024, T.RedFormat);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.needsUpdate = true;
  function attr(i) {
    const a = doc.accessors[i],
      b = doc.bufferViews[a.bufferView],
      size = { VEC2: 2, VEC3: 3, SCALAR: 1 }[a.type];
    const Arr = a.componentType === 5126 ? Float32Array : Uint16Array;
    return new T.BufferAttribute(new Arr(bytes, 28 + n + b.byteOffset, a.count * size), size);
  }
  const mats = doc.materials.map((m) => {
    const p = m.pbrMetallicRoughness;
    const mat = new T.MeshStandardMaterial({
      color: new T.Color().fromArray(p.baseColorFactor),
      roughness: p.roughnessFactor,
      metalness: p.metallicFactor,
      emissive: new T.Color().fromArray(m.emissiveFactor),
    });
    if (['oak', 'red', 'tile', 'teal'].includes(m.name)) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.fibre = { value: tile };
        shader.vertexShader =
          'varying vec2 vWood;\n' +
          shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vWood=uv;');
        shader.fragmentShader =
          'varying vec2 vWood;uniform sampler2D fibre;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            '#include <color_fragment>\n diffuseColor.rgb*=texture2D(fibre,vWood).r;',
          );
      };
    }
    return mat;
  });
  for (const id of doc.scenes[0].nodes) {
    const base = doc.nodes[id],
      root = new T.Group(),
      batches = new Map();
    models[base.name] = root;
    for (const j of base.children) {
      const o = doc.nodes[j],
        matrix = new T.Matrix4().compose(
          new T.Vector3().fromArray(o.translation),
          new T.Quaternion().fromArray(o.rotation),
          new T.Vector3().fromArray(o.scale),
        );
      if (!batches.has(o.mesh)) batches.set(o.mesh, []);
      batches.get(o.mesh).push(matrix);
    }
    for (const [key, matrices] of batches) {
      const p = doc.meshes[key].primitives[0],
        a = p.attributes;
      if (!geometries.has(a.POSITION)) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', attr(a.POSITION));
        g.setAttribute('normal', attr(a.NORMAL));
        g.setAttribute('uv', attr(a.TEXCOORD_0));
        if (p.indices !== undefined) g.setIndex(attr(p.indices));
        geometries.set(a.POSITION, g);
      }
      const mesh = new T.InstancedMesh(geometries.get(a.POSITION), mats[p.material], matrices.length);
      matrices.forEach((tr, i) => mesh.setMatrixAt(i, tr));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }
  return { ...models, dispose: () => tile.dispose() };
}
export function landmarks(scene, c, kit, height, block, bytes, uniforms) {
  const { part: p, beam, batch } = kit,
    { Temple, Archive, dispose } = readModels(bytes);
  const [tx, tz] = c.places.temple.at,
    [ax, az] = c.places.archive.at;
  Temple.position.set(tx, height(tx, tz) - 0.13, tz - 2.35);
  Archive.position.set(ax - 2.23, height(ax, az), az);
  Archive.rotation.y = 1.34;
  Archive.scale.setScalar(0.83);
  scene.add(Temple, Archive);
  block(tx, tz - 2.45, 3.34, 1.89);
  block(ax - 1.95, az, 1.34, 1.48);
  const ornaments = group(scene),
    lit = new T.MeshBasicMaterial({ color: new T.Color(0.35, 2.1, 1.53) });
  const shards = c.items.map((item, i) =>
    p(Temple, 'leaf', lit, (i - 1) * 0.75, 1.91, 0.68, 0.23, 0.58, 0.23),
  );
  const cast = [
    [c.places.archive, 'scribe', 0, 0],
    [c.items.find((o) => o.id === 'forest'), 'storyteller', 1.89, 0.07],
    [c.items.find((o) => o.id === 'sea'), 'fisher', -1.64, -0.82],
  ].map(([place, kind, dx, dz]) => {
    const npc = actor(scene, kind, kit),
      x = place.at[0] + dx,
      z = place.at[1] + dz;
    npc.root.position.set(x, height(x, z), z);
    block(x, z, 0.36);
    if (kind === 'fisher') {
      beam(
        ornaments,
        'stick',
        0x964916,
        [x + 0.56, height(x, z), z],
        [x + 0.95, height(x, z) + 2.54, z + 0.82],
        0.046,
      );
    }
    return { npc, x, z };
  });
  // A spring descending from the forest into the valley. Terrain samples
  // follow both banks. The footbridge keeps the north trail readable.
  const stream = group(scene);
  function ribbon(count, at, fall) {
    const pts = [],
      uv = [],
      idx = [];
    for (let i = 0; i <= count; i++) {
      for (let j = 0; j <= 6; j++) {
        pts.push(...at(i / count, j / 6 - 0.5));
        uv.push(i / count, j / 6);
        const a = i * 7 + j;
        if (j < 6 && i < count) idx.push(a, a + 1, a + 7, a + 1, a + 8, a + 7);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { ...uniforms, fall: { value: fall } },
      vertexShader:
        'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 st;uniform float time,fall,night;
     ${noise}
     void main(){
       vec2 flow=vec2(st.x*(56.-50.*fall)-time*(1.6+3.*fall),st.y*(12.+27.*fall));
       float n=fbm(flow);
       float foam=smoothstep(.29,.52,abs(st.y-.5))+.75*smoothstep(.62,.82,n)+fall*.44;
       vec3 c=mix(vec3(.016,.34,.38)*(.56+n),vec3(.79,1.,.93),clamp(foam,0.,1.));
       gl_FragColor=vec4(c*(1.-night*.66),1.);
       #include <colorspace_fragment>
     }`,
    });
    stream.add(new T.Mesh(g, m));
  }
  const bend = (x) => -6.33 - 10.94 * (1 - Math.exp(-(x + 21) * 0.208)) + 0.86 * Math.sin(x * 0.41 + 2);
  ribbon(
    220,
    (u, v) => {
      const x = -21 + u * 44,
        z = bend(x) + 1.68 * v;
      return [x, height(x, z) + 0.063, z];
    },
    0,
  );
  const z0 = bend(-21);
  ribbon(
    42,
    (u, v) => [-21.9 + 0.98 * u * u, height(-21, z0) + 4.96 * (1 - u) + 0.05, z0 + v * (1.1 + u * 0.66)],
    1,
  );
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++)
      p(
        ornaments,
        'stone',
        i % 2 ? 0x455649 : 0x426152,
        -22.16 + i * 0.026,
        height(-21, z0) + i * 0.97,
        z0 + side * 1.37,
        2.14,
        2.18,
        1.38,
        side * 0.26,
      );
  for (let i = -7; i <= 7; i++)
    p(
      ornaments,
      'box',
      i % 2 ? 0x945c32 : 0x6e432b,
      0,
      height(0, bend(0)) + 0.139,
      bend(0) + i * 0.21,
      2.45,
      0.13,
      0.19,
    );
  batch(ornaments, false, true, 12);
  return {
    dispose,
    update(t, dt, state, player, q) {
      cast.forEach(({ npc, x, z }) => {
        const d = Math.hypot(player.x - x, player.z - z);
        npc.root.visible = d < (q === 0 ? 10 : 19);
        if (!npc.root.visible) return;
        npc.root.rotation.y = Math.atan2(player.x - x, player.z - z);
        npc.animate(t, dt, 0, d < 3.3);
      });
      shards.forEach((m, i) => {
        m.visible = state.found.includes(c.items[i].id);
        m.rotation.y = t + i;
        m.position.y = 1.99 + 0.075 * Math.sin(t * 1.94 + i);
      });
      for (const building of [Temple, Archive]) {
        const distance = Math.hypot(player.x - building.position.x, player.z - building.position.z);
        building.visible = q > 0 || distance < 27;
        for (const mesh of building.children)
          if (mesh.isInstancedMesh)
            mesh.visible =
              mesh.count < 14 ||
              (mesh.geometry.attributes.position.count === 24 && building === Temple) ||
              distance < (q === 0 ? 11 : 20);
      }
    },
  };
}

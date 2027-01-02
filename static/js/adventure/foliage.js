import * as T from './vendor/three.js';

// Reuse the same sprig geometry at different scales. Its random stream must
// remain independent of the terrain, so graphics never affect collisions.
export function foliage(scene, clock, kit, grove, grass) {
  let seed = 5137;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function sprays(leaves, source, type) {
    const positions = [],
      colors = [];
    function put(x, y, z, gain) {
      positions.push(x, y, z);
      colors.push(gain, gain, gain);
    }
    function leaf(x, y, z, angle, w, h, l) {
      const c = Math.cos(angle),
        s = Math.sin(angle),
        dx = l * s,
        dz = l * c;
      const shade = 0.76 + 0.46 * r();
      put(x, y, z, shade * 0.51);
      put(x + dx * 0.42 - w * c, y + h * 0.72, z + dz * 0.42 + w * s, shade);
      put(x + dx, y + h, z + dz, 1.68 * shade);
      put(x + dx, y + h, z + dz, 1.59 * shade);
      put(x + dx * 0.42 + w * c, y + h * 0.68, z + dz * 0.42 - w * s, 0.85 * shade);
      put(x, y, z, 0.42 * shade);
    }
    if (leaves) {
      for (let k = 0; k < 146; k++) {
        const a = r() * 6.28,
          b = 2 * r() - 1,
          m = 0.43 * Math.sqrt(1 - b * b);
        leaf(
          m * Math.sin(a),
          b * 0.43,
          m * Math.cos(a),
          a + r() - 0.5,
          0.019 + 0.026 * r(),
          b * 0.099 + r() * 0.09 - 0.041,
          0.057 + r() * 0.067,
        );
      }
    } else {
      for (let k = 0; k < 9; k++)
        leaf(
          (r() - 0.5) * 0.68,
          0,
          (r() - 0.5) * 0.68,
          k * 2.4,
          0.035 + r() * 0.035,
          0.31 + r() * 0.51,
          0.062 + r() * 0.17,
        );
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.seasonTime = clock;
      s.vertexShader =
        'uniform float seasonTime;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
       transformed.x+=.028*(position.y+.66)*sin(seasonTime*1.86+instanceMatrix[3].z+position.y*4.+instanceMatrix[3].x*.31);`,
        );
    };
    const g = new T.Group();
    const cells = new Map();
    scene.add(g);
    source.updateMatrixWorld(true);
    source.traverse((o) => {
      if (o.geometry !== kit.geometry[type]) return;
      const m = o.matrixWorld.clone(),
        p = m.elements;
      if (!leaves) {
        if (o.position.y < -1 || o.position.x > 15.8 || r() < 0.51) return;
        m.makeScale(0.73 + r() * 0.5, o.scale.y * 1.58, 0.69 + r() * 0.5);
        m.setPosition(o.position.x, o.position.y - o.scale.y * 0.33, o.position.z);
      }
      const pos = Math.round(p[12] / 13) + ',' + Math.round(p[14] / 13);
      if (!cells.has(pos)) cells.set(pos, []);
      const color = leaves
        ? new T.Color().setHSL(
            0.213 + 0.09 * r(),
            0.49 + 0.19 * r(),
            0.24 + 0.11 * r(),
            T.SRGBColorSpace,
          )
        : o.material.color.clone();
      cells.get(pos).push([m, color]);
    });
    for (const parts of cells.values()) {
      const mesh = new T.InstancedMesh(geo, mat, parts.length);
      parts.forEach(([matrix, c], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, c);
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      g.add(mesh);
    }
    return g;
  }
  const trees = sprays(true, grove, 'crown'),
    field = sprays(false, grass, 'leaf');
  return (level) => {
    trees.visible = level > 0;
    field.visible = level === 2;
  };
}

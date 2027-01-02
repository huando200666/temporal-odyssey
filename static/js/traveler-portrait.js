// A higher detail costume for the map and the rotating character picker.
// The adventure rig keeps its authored bone names, motion clips and UNETI texture.
import * as T from './adventure/vendor/three.js';
const { sin, cos, PI, pow, exp, abs } = Math;
const V = (...p) => new T.Vector3(...p);
const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.max(0, Math.min(1, t));

const color = (c) => new T.Color(c);
const FACE = 1,
  HAIR = 2,
  SATIN = 3,
  GOLD = 4;
const skin = 0xffcea4,
  cream = 0xfffaff,
  blue = 0x2449a9,
  ink = 0x24294f,
  navy = 0x293462,
  brass = 0xffb744;

// A single indexed skinned mesh. The longitudinal seams share vertices and normals.
function sculpture() {
  const positions = [],
    colors = [],
    joints = [],
    weights = [],
    indices = [],
    uvs = [],
    kinds = [];
  let bone = 4;
  function grid(n, m, point, c, kind = 0, flip = false, badge = false) {
    const first = positions.length / 3;
    const solid = typeof c !== 'function' ? color(c) : null;
    for (let i = 0; i <= m; i++)
      for (let j = 0; j < n; j++) {
        const u = j / n,
          v = i / m,
          angle = u * PI * 2;
        const p = point(angle, v);
        positions.push(...p);
        const tint = solid || c(angle, v, ...p);
        colors.push(tint.r, tint.g, tint.b);
        // Blend both sides of the knee without introducing a visible seam in the trousers.
        const knee = bone === 11 || bone === 14 ? smooth(clamp((0.419 - p[1]) / 0.154)) : 0;
        joints.push(bone, knee ? bone + 1 : 0, 0, 0);
        weights.push(1 - knee, knee, 0, 0);
        kinds.push(kind);
        if (badge) uvs.push(0.75 + 0.196 * v * sin(angle), 0.72 - 0.196 * v * cos(angle));
        else uvs.push(0.05, 0.05);
        if (i === m) continue;
        const a = first + i * n + j,
          b = first + i * n + ((j + 1) % n);
        if (flip) indices.push(a, a + n, b, b, a + n, b + n);
        else indices.push(a, b, a + n, b, b + n, a + n);
      }
  }
  function ball(c, x, y, z, rx, ry, rz, kind = 0, n = 14, m = 9, tilt = 0) {
    grid(
      n,
      m,
      (a, t) => {
        const h = (t - 0.5) * (PI - 0.0001),
          u = sin(a) * cos(h) * rx,
          v = sin(h) * ry;
        return [
          x + u * cos(tilt) - v * sin(tilt),
          y + u * sin(tilt) + v * cos(tilt),
          z + cos(a) * cos(h) * rz,
        ];
      },
      c,
      kind,
    );
  }
  // Closed cross sections with interpolated centre and radii. Rings run bottom to top.
  function lathe(c, profile, kind = 0, n = 28, shape = null) {
    grid(
      n,
      profile.length - 1,
      (a, t) => {
        const [y, w, d, z = 0, x = 0] = profile[Math.round(t * (profile.length - 1))];
        const p = [x + w * sin(a), y, z + d * cos(a)];
        return shape ? shape(p, a, t) : p;
      },
      c,
      kind,
    );
  }
  // Sweep an elliptical brush along a 3D spline, parallel-transporting its frame.
  function sweep(c, points, width, depth = width, kind = 0, n = 10, m = 10, front = [0, 0, 1]) {
    const guide = new T.CatmullRomCurve3(
      points.map((p) => V(...p)),
      false,
      'catmullrom',
      0.52,
    );
    const axes = [];
    let out = V(...front).normalize();
    for (let i = 0; i <= m; i++) {
      const t = i / m,
        tangent = guide.getTangent(t).normalize();
      let across = tangent.clone().cross(out);
      if (across.lengthSq() < 1e-5) across = tangent.clone().cross(V(0, 1, 0));
      across.normalize();
      out = across.clone().cross(tangent).normalize();
      axes.push([guide.getPoint(t), across, out]);
    }
    grid(
      n,
      m,
      (a, t) => {
        const [p, r, f] = axes[Math.round(t * m)];
        const w = typeof width === 'number' ? width : width(t);
        const d = typeof depth === 'number' ? depth : depth(t);
        return p
          .clone()
          .addScaledVector(r, sin(a) * w)
          .addScaledVector(f, cos(a) * d)
          .toArray();
      },
      c,
      kind,
    );
  }
  function badge(x, y, z, r, tilt) {
    grid(
      28,
      1,
      (a, v) => [x + r * v * sin(a) * cos(tilt), y + r * v * cos(a), z - r * v * sin(a) * sin(tilt)],
      cream,
      0,
      false,
      true,
    );
  }
  function finish(g) {
    const put = (name, array, size) => g.setAttribute(name, new T.Float32BufferAttribute(array, size));
    put('position', positions, 3);
    put('color', colors, 3);
    put('uv', uvs, 2);
    put('surface', kinds, 1);
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
    put('skinWeight', weights, 4);
    g.setIndex(indices);
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }
  return {
    ball,
    lathe,
    sweep,
    badge,
    finish,
    setBone(i) {
      bone = i;
    },
  };
}

// Soft, broad cheeks and a tapered chin. The complexion is painted onto the vertices.
function face({ ball, lathe, setBone }) {
  setBone(4);
  const complexion = (a, t, x, y, z) => {
    const tint = color(0xffd3ad);
    const blush = exp(-pow((abs(x) - 0.264) / 0.089, 2) - pow((y - 1.329) / 0.058, 2)) * clamp(z * 6);
    const warm = clamp((1.28 - y) * 3.2 + pow(abs(x) * 2, 4) * 0.48 + Math.max(0, y - 1.55) * 1.9);
    return tint.lerp(color(0xf59a77), warm).lerp(color(0xff7f72), blush * 0.84);
  };
  lathe(
    complexion,
    [
      [1.079, 0.001, 0.001, 0.101],
      [1.085, 0.072, 0.088, 0.098],
      [1.098, 0.137, 0.15, 0.09],
      [1.12, 0.197, 0.209, 0.078],
      [1.15, 0.258, 0.262, 0.056],
      [1.19, 0.318, 0.307, 0.036],
      [1.235, 0.365, 0.337, 0.025],
      [1.28, 0.397, 0.356, 0.019],
      [1.326, 0.419, 0.367, 0.016],
      [1.383, 0.43, 0.376, 0.012],
      [1.437, 0.435, 0.381, 0.008],
      [1.505, 0.435, 0.385, 0.003],
      [1.574, 0.431, 0.384],
      [1.638, 0.422, 0.375],
      [1.704, 0.402, 0.35],
      [1.78, 0.357, 0.311],
      [1.84, 0.283, 0.25],
      [1.9, 0.19, 0.175],
      [1.937, 0.01, 0.01],
    ],
    FACE,
    56,
    ([x, y, z], a) => [x, y, z + Math.max(0, cos(a)) * sin(a) ** 2 * 0.064],
  );
  for (const s of [-1, 1]) {
    ball(0xffb18a, s * 0.422, 1.395, 0.003, 0.071, 0.091, 0.061, 0, 18, 12, -s * 0.15);
    ball(0xe78568, s * 0.451, 1.394, 0.049, 0.029, 0.049, 0.016);
    ball(0xffb691, s * 0.442, 1.371, 0.057, 0.023, 0.027, 0.013);
  }
  ball(0xffbf94, 0, 1.349, 0.381, 0.028, 0.022, 0.021, 0, 16, 9);
}

// Paint the face at high resolution in bind-pose coordinates. Blink only the eye
// layer, so the eyebrows, blush, nose, head outline and hair stay completely still.
function expression(female) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.setTransform(1.024, 0, 0, 1.024, 512, 0);
  const fill = (d, paint) => {
    g.fillStyle = paint;
    g.fill(new Path2D(d));
  };
  const oval = (x, y, w, h, paint, r = 0) => {
    g.fillStyle = paint;
    g.beginPath();
    g.ellipse(x, y, w, h, r, 0, PI * 2);
    g.fill();
  };
  const fade = (y0, y1, stops) => {
    const gradient = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([a, b]) => gradient.addColorStop(a, b));
    return gradient;
  };
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    // Brows
    fill(
      'M 85 444 Q 150 365 234 428 Q 244 436 230 434 Q 152 400 93 449 Q 85 455 85 444',
      female ? '#482035' : '#382028',
    );
    // Eyes. A soft lid shadow, warm sclera, iris, pupil and two catch lights.
    g.save();
    g.translate(164, 561);
    g.rotate(-0.044);
    if (female) g.scale(1.05, 1.025);
    g.shadowBlur = 12;
    g.shadowColor = '#99443175';
    g.shadowOffsetY = -5;
    const opening = 'M-83 19 C-89-118 55-128 79-26 Q89 15 66 48 C34 85-47 86-72 52 Q-81 40-83 19Z';
    fill(
      opening,
      fade(-76, 71, [
        [0, '#ae8984'],
        [0.42, '#fff9ee'],
        [1, '#fff6ea'],
      ]),
    );
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
    g.save();
    g.clip(new Path2D(opening));
    const iris = fade(-82, 69, [
      [0, '#190f20'],
      [0.45, '#382237'],
      [0.76, '#784022'],
      [1, '#da8d42'],
    ]);
    oval(-9, -5, 67, 83, '#301420');
    oval(-9, -5, 61, 77, iris);
    oval(-8, -14, 46, 60, '#271520');
    fill('M-57 28 Q-15 74 40 29 Q-4 90-57 28', '#ffbc60');
    oval(-10, 54, 19, 5, '#ffdf85');
    oval(-9, -44, 55, 23, '#75608355', -0.16);
    oval(-9 - 23 * s, -39, 18, 19, '#ffffff');
    oval(-9 + 24 * s, -19, 8.5, 8.5, '#ffe9c8');
    oval(-9 + 29 * s, 29, 5.4, 5.4, '#ffffffd0');
    g.restore();
    fill('M-82 19 C-93-110 60-129 82-23 Q87 0 77 21 C82-81-43-107-77-17Z', '#301721');
    if (female) {
      fill(
        'M-79-15 C-52-100 31-105 73-51 Q96-32 107-57 Q111-27 82-22 Q98-19 106-29 Q98-5 78-10 C47-94-36-74-79-15',
        '#301423',
      );
    }
    g.restore();
    oval(267, 659, 12, 5.4, '#fff4d8bd', -0.18);
    oval(293, 651, 6, 4, '#fff4d8cd');
    g.restore();
  }
  // A curved, open smile, with a warm inner shadow.
  const mouth = 'M-72 718 Q-67 710-58 714 Q 0 734 61 711 Q78 707 71 721 C44 797-40 799-72 718Z';
  fill(mouth, '#802d37');
  g.save();
  g.clip(new Path2D(mouth));
  oval(5, 779, 49, 31, '#ff7772');
  oval(4, 775, 30, 17, '#ff9581');
  fill('M-57 714 Q0 730 57 710 L47 730 Q0 745-48 732Z', '#fffcdf');
  g.restore();
  oval(1, 794, 26, 5, '#fff0c2b0');
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function hairdo({ ball, lathe, sweep, setBone }, female) {
  setBone(4);
  const root = female ? 0x301b26 : 0x211c2b;
  const gloss = female ? 0x694035 : 0x4a3541;
  const base = female ? 0x43262a : 0x302434;
  const dome = Array.from({ length: 19 }, (_, i) => [i, 1, 1]);
  lathe(
    (a, t) => color(root).lerp(color(base), Math.min(1, t * 1.5)),
    dome,
    HAIR,
    48,
    (_, a, t) => {
      const front = smooth(clamp((cos(a) - 0.21) / 0.63));
      const end = 2.34 - (0.52 * (cos(a) + 1)) / 2 - 0.588 * front - 0.045 * sin(a * 7);
      const theta = 0.0005 + (1 - t) * end;
      return [
        0.472 * sin(theta) * sin(a),
        1.548 + 0.473 * cos(theta),
        -0.035 + 0.455 * sin(theta) * cos(a),
      ];
    },
  );
  // The silhouette comes from tapered, swept locks. The colour changes along
  // each strand and across its section rather than a uniform plastic shell.
  function lock(points, w, d, tint = 0.62, front = [0, 0, 1], segments = 14) {
    const shade = (a, t) => {
      const band = Math.max(0, cos(a));
      const shine = exp(-pow((t - 0.51 - 0.044 * sin(a * 2)) / 0.085, 2));
      return color(root).lerp(color(gloss), tint * band * (0.29 + 0.58 * sin(t * PI) + 0.27 * shine));
    };
    const shape = (t) => 0.002 + pow(Math.max(0, sin(PI * pow(t, 0.84))), 0.837);
    sweep(
      shade,
      points,
      (t) => w * shape(t),
      (t) => d * shape(t),
      HAIR,
      12,
      segments,
      front,
    );
  }
  for (const s of [-1, 1]) {
    lock(
      [
        [0.21 * s, 1.91, 0.09],
        [0.4 * s, 1.782, 0.141],
        [0.437 * s, 1.602, 0.12],
        [0.386 * s, 1.363, 0.186],
      ],
      0.094,
      0.094,
      0.54,
    );
    lock(
      [
        [0.24 * s, 1.85, 0.192],
        [0.416 * s, 1.652, 0.224],
        [0.388 * s, 1.48, 0.23],
        [0.362 * s, 1.396, 0.215],
      ],
      0.051,
      0.052,
      0.7,
    );
    for (let i = 0; i < 4; i++) {
      const a = 1.66 + i * 0.39;
      const v = (r, y, k = 0) => [s * r * sin(a + k), y, -0.035 + r * cos(a + k)];
      lock(
        [
          v(0.24, 1.918),
          v(0.415, 1.743, 0.12),
          v(0.454, 1.508, 0.03),
          v(0.403, 1.326 - i * 0.037, -0.02),
        ],
        0.115,
        0.06,
        0.52,
        [s * sin(a), 0, cos(a)],
      );
    }
  }
  if (female) {
    // Half-moon fringe, flyaways, ponytail, woven blue ribbon and a small flower pin.
    lock(
      [
        [0.17, 1.935, 0.139],
        [-0.084, 1.913, 0.235],
        [-0.254, 1.736, 0.325],
        [-0.396, 1.571, 0.216],
        [-0.442, 1.482, 0.09],
      ],
      0.158,
      0.105,
      0.86,
    );
    lock(
      [
        [0.188, 1.937, 0.161],
        [0.093, 1.811, 0.365],
        [-0.11, 1.681, 0.41],
        [-0.326, 1.562, 0.31],
      ],
      0.092,
      0.064,
      0.8,
    );
    lock(
      [
        [0.12, 1.932, 0.118],
        [0.294, 1.865, 0.246],
        [0.392, 1.686, 0.272],
        [0.392, 1.491, 0.218],
      ],
      0.112,
      0.092,
      0.83,
    );
    lock(
      [
        [0.124, 1.902, 0.241],
        [0.215, 1.756, 0.376],
        [0.343, 1.628, 0.323],
        [0.384, 1.575, 0.306],
      ],
      0.073,
      0.062,
      0.74,
    );
    lock(
      [
        [0.11, 1.839, 0.252],
        [0.101, 1.77, 0.393],
        [0.026, 1.62, 0.402],
        [-0.019, 1.604, 0.408],
      ],
      0.036,
      0.033,
      0.97,
    );
    for (const s of [-1, 1]) {
      lock(
        [
          [s * 0.32, 1.687, 0.251],
          [s * 0.389, 1.493, 0.244],
          [s * 0.36, 1.256, 0.206],
          [s * 0.422, 1.16, 0.22],
        ],
        0.039,
        0.034,
        0.88,
      );
    }
    ball(base, 0.162, 1.873, -0.291, 0.184, 0.171, 0.142, HAIR, 20, 14);
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * 0.076;
      lock(
        [
          [0.125 + x, 1.894, -0.3],
          [0.313 + x, 1.846, -0.432],
          [0.376 + x, 1.52, -0.472],
          [0.353 + x, 1.236, -0.414],
          [0.436 + x, 1.077 - 0.014 * k, -0.342],
          [0.626 + x * 0.56, 1.02 + 0.031 * k, -0.29],
        ],
        0.106,
        0.103,
        0.68 + k * 0.07,
        [0, 0, -1],
        22,
      );
    }
    for (const s of [-1, 1]) {
      ball(blue, 0.19 + s * 0.112, 1.99, -0.264, 0.143, 0.086, 0.07, SATIN, 16, 10, s * 0.55);
      ball(0x5887dc, 0.19 + s * 0.125, 2.006, -0.221, 0.097, 0.033, 0.025, SATIN, 12, 8, s * 0.56);
    }
    ball(brass, 0.19, 1.972, -0.217, 0.054, 0.06, 0.054, GOLD);
    for (let k = 0; k < 5; k++) {
      const a = (k * PI * 2) / 5;
      ball(
        0xfffbda,
        0.355 + 0.042 * sin(a),
        1.668 + 0.042 * cos(a),
        0.361 - 0.018 * sin(a),
        0.024,
        0.038,
        0.019,
        SATIN,
        10,
        7,
        -a,
      );
    }
    ball(brass, 0.355, 1.668, 0.389, 0.028, 0.028, 0.018, GOLD);
  } else {
    // Short tousled cut with an off-centre part and a double crown tuft.
    for (const s of [-1, 1]) {
      lock(
        [
          [s * 0.19, 1.92, 0.04],
          [s * 0.39, 1.802, 0.072],
          [s * 0.462, 1.66, 0.084],
          [s * 0.539, 1.614, 0.038],
        ],
        0.093,
        0.082,
        0.52,
      );
      lock(
        [
          [s * 0.296, 1.806, 0.017],
          [s * 0.455, 1.679, 0.084],
          [s * 0.461, 1.551, 0.066],
          [s * 0.5, 1.492, -0.038],
        ],
        0.068,
        0.073,
        0.51,
      );
      lock(
        [
          [s * 0.212, 1.934, 0.011],
          [s * 0.349, 1.891, 0.106],
          [s * 0.462, 1.864, 0.066],
        ],
        0.066,
        0.065,
        0.72,
      );
    }
    lock(
      [
        [0.037, 1.93, -0.05],
        [-0.051, 2.061, 0.006],
        [-0.164, 2.129, -0.005],
        [-0.252, 2.1, -0.066],
      ],
      0.049,
      0.039,
      0.86,
    );
    lock(
      [
        [-0.013, 1.94, -0.083],
        [0.022, 2.077, -0.036],
        [0.105, 2.134, -0.051],
      ],
      0.038,
      0.026,
      0.92,
    );
    lock(
      [
        [0.126, 1.934, 0.017],
        [-0.09, 1.972, 0.12],
        [-0.336, 1.798, 0.223],
        [-0.436, 1.666, 0.136],
        [-0.522, 1.666, 0.093],
      ],
      0.122,
      0.116,
      0.7,
    );
    lock(
      [
        [0.05, 1.942, 0.027],
        [0.27, 1.896, 0.166],
        [0.392, 1.748, 0.233],
        [0.442, 1.52, 0.136],
      ],
      0.14,
      0.099,
      0.8,
    );
    lock(
      [
        [0.071, 1.946, 0.113],
        [0.219, 1.854, 0.31],
        [0.305, 1.7, 0.36],
        [0.368, 1.535, 0.276],
      ],
      0.092,
      0.079,
      0.93,
    );
    lock(
      [
        [0.09, 1.946, 0.048],
        [-0.143, 1.893, 0.286],
        [-0.325, 1.736, 0.323],
        [-0.389, 1.529, 0.244],
      ],
      0.121,
      0.089,
      0.74,
    );
    lock(
      [
        [0.08, 1.906, 0.164],
        [-0.035, 1.803, 0.366],
        [-0.191, 1.715, 0.405],
        [-0.342, 1.544, 0.312],
      ],
      0.097,
      0.076,
      0.93,
    );
    lock(
      [
        [0.051, 1.934, 0.121],
        [0.102, 1.822, 0.35],
        [0.172, 1.712, 0.397],
        [0.255, 1.652, 0.367],
      ],
      0.078,
      0.063,
      0.86,
    );
    lock(
      [
        [0.058, 1.921, 0.208],
        [0.013, 1.803, 0.417],
        [-0.089, 1.691, 0.435],
        [-0.186, 1.594, 0.386],
      ],
      0.079,
      0.057,
      0.81,
    );
    lock(
      [
        [0.047, 1.859, 0.326],
        [0.048, 1.75, 0.433],
        [0.072, 1.658, 0.419],
        [0.06, 1.597, 0.413],
      ],
      0.046,
      0.042,
      0.99,
    );
  }
}
// Keep the source hierarchy for all seven motion clips. Refit its rest lengths
// for a chibi figure, without scaling bones or stretching limbs during playback.
function fitRig(actor) {
  const rest = [
    [0, 0.566, 0],
    [0, 0.181, 0],
    [0, 0.199, 0],
    [0, 0.106, 0],
    [0, 0.405, 0],
  ];
  for (const s of [1, -1])
    rest.push([s * 0.255, 0.023, 0], [s * 0.065, -0.205, 0], [s * 0.018, -0.165, 0.018]);
  for (const s of [1, -1]) rest.push([s * 0.123, -0.031, 0], [0, -0.193, 0], [0, -0.206, 0.023]);
  actor.skeleton.bones.forEach((bone, i) => bone.position.fromArray(rest[i]));
  actor.root.updateMatrixWorld(true);
  actor.skeleton.calculateInverses();
}

function outfit({ ball, sweep, lathe, badge, setBone }) {
  setBone(0);
  ball(0x263159, 0, 0.558, -0.007, 0.222, 0.081, 0.125);
  setBone(2);
  const shirt = (a, t, x, y) => {
    const shadow = clamp((y - 0.839) * 4.1 + pow(abs(x) * 4.22, 4) * 0.54);
    return color(0xfffdf7).lerp(color(0xabadd4), shadow * 0.77);
  };
  lathe(
    shirt,
    [
      [0.534, 0.18, 0.136],
      [0.543, 0.226, 0.164],
      [0.563, 0.247, 0.17],
      [0.588, 0.245, 0.173],
      [0.623, 0.254, 0.185],
      [0.656, 0.241, 0.177],
      [0.72, 0.233, 0.172],
      [0.833, 0.228, 0.17],
      [0.91, 0.239, 0.167],
      [0.962, 0.258, 0.155],
      [1.006, 0.238, 0.145],
      [1.042, 0.175, 0.124],
      [1.069, 0.105, 0.102],
    ],
    0,
    30,
    ([x, y, z], a) => {
      const f = exp(-pow((y - 0.651) / 0.064, 2)) * 0.009 * sin(a * 6 + y * 21);
      return [x, y + f, z + f * 0.5];
    },
  );
  ball(0xeb946b, 0, 1.071, 0, 0.101, 0.103, 0.099);
  lathe(
    blue,
    [
      [1.003, 0.112, 0.113],
      [1.032, 0.151, 0.125],
      [1.081, 0.135, 0.106],
      [1.086, 0.089, 0.089],
    ],
    SATIN,
  );
  sweep(
    blue,
    [
      [0, 0.836, 0.168],
      [0, 0.965, 0.157],
      [0, 1.02, 0.135],
    ],
    0.023,
    0.01,
    SATIN,
    12,
    6,
  );
  for (let i = 0; i < 2; i++) ball(cream, 0, 0.867 + 0.051 * i, 0.178 - i * 0.004, 0.01, 0.011, 0.005);
  for (const s of [-1, 1]) {
    sweep(
      blue,
      [
        [s * 0.02, 0.949, 0.182],
        [s * 0.081, 0.967, 0.17],
        [s * 0.125, 1.023, 0.113],
        [s * 0.083, 1.071, 0.057],
      ],
      (t) => 0.004 + 0.063 * pow(sin(t * PI), 0.86),
      0.021,
      SATIN,
      12,
      10,
    );
    sweep(
      0xb9dbff,
      [
        [s * 0.023, 0.942, 0.198],
        [s * 0.097, 0.923, 0.178],
        [s * 0.158, 0.979, 0.139],
      ],
      0.005,
      0.005,
      0,
      6,
      8,
    );
    // Backpack straps have a dark welt and small metal adjusters.
    const strap = [
      [s * 0.215, 0.653, 0.016],
      [s * 0.205, 0.69, 0.103],
      [s * 0.205, 0.779, 0.132],
      [s * 0.202, 0.964, 0.125],
      [s * 0.197, 1.047, 0.043],
      [s * 0.199, 1.043, -0.092],
      [s * 0.181, 0.923, -0.186],
    ];
    sweep(ink, strap, 0.036, 0.026, 0, 12, 14);
    sweep(
      0x365794,
      strap.map(([x, y, z]) => [x, y + 0.009, z + 0.013]),
      0.026,
      0.023,
      SATIN,
      12,
      14,
    );
    ball(brass, s * 0.205, 0.761, 0.165, 0.04, 0.021, 0.011, GOLD);
    sweep(
      0x4572d1,
      [
        [s * 0.158, 1.032, 0],
        [s * 0.253, 1.039, 0],
        [s * 0.335, 0.983, 0.025],
      ],
      0.016,
      0.077,
      SATIN,
    );
  }
  // The authentic left-chest badge samples the original GLB atlas.
  badge(0.119, 0.88, 0.159, 0.057, 0.34);
  ball(ink, 0, 0.815, -0.186, 0.267, 0.284, 0.134);
  ball(0x3460af, 0, 0.827, -0.224, 0.25, 0.255, 0.13, SATIN);
  ball(0x22468e, 0, 0.738, -0.307, 0.224, 0.135, 0.072);
  sweep(
    brass,
    [
      [-0.196, 0.754, -0.341],
      [-0.1, 0.777, -0.369],
      [0, 0.782, -0.372],
      [0.1, 0.777, -0.369],
      [0.196, 0.754, -0.341],
    ],
    0.009,
    0.009,
    GOLD,
  );
  ball(brass, 0.096, 0.751, -0.374, 0.014, 0.03, 0.006, GOLD);
  for (const s of [1, -1]) {
    const upper = s > 0 ? 5 : 8,
      lower = upper + 1,
      hand = upper + 2;
    setBone(upper);
    const armTint = (a, t) => color(skin).lerp(color(0xdd825b), smooth(t) * 0.9);
    ball(armTint, s * 0.313, 0.83, 0.0, 0.073, 0.129, 0.073, 0, 14, 9, s * 0.2);
    // Rounded sleeves meet the torso, with blue piping and a contrast cuff.
    const cap = (a, t, x, y) =>
      color(cream).lerp(color(0x9ba5d0), clamp(0.24 * cos(a + PI) + 0.22 - 0.25 * s * sin(a)));
    const sleeve = [
      [0.794, 0.068, 0.068, 0, s * 0.329],
      [0.794, 0.102, 0.101, 0, s * 0.329],
      [0.808, 0.106, 0.104, 0, s * 0.329],
      [0.835, 0.107, 0.105, 0, s * 0.329],
      [0.908, 0.109, 0.109, 0, s * 0.306],
      [0.964, 0.111, 0.111, 0, s * 0.269],
      [1.009, 0.097, 0.104, 0, s * 0.25],
      [1.044, 0.07, 0.08, 0, s * 0.231],
      [1.055, 0.019, 0.018, 0, s * 0.219],
    ];
    const angle = ([x, y, z]) => [x, y + (x - s * 0.329) * s * clamp((0.942 - y) / 0.11) * 0.31, z];
    lathe(cap, sleeve, 0, 22, angle);
    lathe(
      blue,
      [
        [0.805, 0.107, 0.107, 0, s * 0.329],
        [0.83, 0.108, 0.108, 0, s * 0.329],
      ],
      SATIN,
      22,
      angle,
    );
    sweep(
      blue,
      [
        [s * 0.214, 1.052, 0.035],
        [s * 0.282, 1.041, 0.037],
        [s * 0.348, 1.001, 0.034],
        [s * 0.401, 0.92, 0.049],
        [s * 0.423, 0.85, 0.045],
      ],
      0.013,
      0.021,
      SATIN,
    );
    ball(skin, s * 0.32, 0.764, 0, 0.069, 0.068, 0.068);
    setBone(lower);
    lathe(
      (a, t) => color(skin).lerp(color(0xf49a75), 0.34 * (1 - t)),
      [
        [0.588, 0.059, 0.06, 0.019, s * 0.338],
        [0.625, 0.066, 0.067, 0.016, s * 0.338],
        [0.707, 0.074, 0.073, 0.003, s * 0.326],
        [0.756, 0.069, 0.066, 0, s * 0.32],
        [0.786, 0.054, 0.058, 0, s * 0.32],
      ],
      0,
      16,
    );
    if (s > 0) {
      ball(ink, 0.336, 0.623, 0.012, 0.073, 0.038, 0.074);
      ball(brass, 0.369, 0.626, 0.079, 0.036, 0.032, 0.015, GOLD);
      ball(blue, 0.371, 0.627, 0.089, 0.024, 0.023, 0.011, SATIN);
    }
    setBone(hand);
    ball(skin, s * 0.339, 0.555, 0.024, 0.078, 0.09, 0.079, 0, 16, 10, -s * 0.12);
    ball(0xffbd93, s * 0.294, 0.563, 0.079, 0.041, 0.054, 0.038, 0, 12, 8, -s * 0.44);
    for (let j = 0; j < 3; j++) {
      ball(0xffbc94, s * (0.307 + j * 0.032), 0.512 + 0.006 * j, 0.063, 0.023, 0.034, 0.028, 0, 9, 6);
    }
    const thigh = s > 0 ? 11 : 14,
      foot = thigh + 2;
    setBone(thigh);
    const legX = s * 0.123;
    lathe(
      (a, t, x, y) =>
        color(0x374878).lerp(
          color(0x16203f),
          clamp(
            0.17 * abs(sin(a)) +
              0.74 * smooth(clamp((y - 0.355) / 0.184)) +
              0.28 * exp(-pow((y - 0.218) / 0.014, 2)),
          ),
        ),
      [
        [0.14, 0.082, 0.08, 0.013, legX],
        [0.177, 0.096, 0.099, 0.0, legX],
        [0.196, 0.106, 0.105, 0.001, legX],
        [0.215, 0.102, 0.102, 0.004, legX],
        [0.223, 0.097, 0.102, 0.005, legX],
        [0.24, 0.106, 0.11, 0.006, legX],
        [0.275, 0.104, 0.105, 0.006, legX],
        [0.32, 0.106, 0.11, 0.009, legX],
        [0.354, 0.106, 0.111, 0.009, legX],
        [0.396, 0.11, 0.117, 0.006, legX],
        [0.45, 0.114, 0.122, 0.002, s * 0.116],
        [0.492, 0.119, 0.13, 0.002, s * 0.112],
        [0.541, 0.115, 0.131, 0, s * 0.113],
        [0.602, 0.093, 0.096, 0.0, s * 0.107],
      ],
      0,
      18,
    );
    setBone(foot);
    const shoe = (rows) => rows.map(([y, w, d, z]) => [y, w, d, z, legX]);
    lathe(
      0xc7c9d6,
      shoe([
        [0.003, 0.0001, 0.0001, 0.061],
        [0.004, 0.082, 0.128, 0.061],
        [0.008, 0.114, 0.168, 0.068],
        [0.032, 0.123, 0.181, 0.069],
        [0.039, 0.117, 0.168, 0.068],
      ]),
      0,
      20,
    );
    lathe(
      cream,
      shoe([
        [0.032, 0.123, 0.181, 0.069],
        [0.05, 0.126, 0.182, 0.068],
        [0.074, 0.123, 0.176, 0.069],
        [0.108, 0.117, 0.162, 0.067],
        [0.132, 0.112, 0.139, 0.048],
        [0.169, 0.098, 0.102, 0.011],
        [0.173, 0.072, 0.079, 0.011],
      ]),
      0,
      22,
    );
    ball(blue, legX, 0.132, 0.112, 0.081, 0.039, 0.082);
    for (let j = 0; j < 2; j++)
      sweep(
        cream,
        [
          [legX - 0.066, 0.143 - j * 0.02, 0.14 + j * 0.033],
          [legX, 0.166 - j * 0.02, 0.15 + j * 0.033],
          [legX + 0.066, 0.143 - j * 0.02, 0.14 + j * 0.033],
        ],
        0.012,
        0.011,
        0,
        7,
        6,
      );
    sweep(
      blue,
      [
        [legX + s * 0.09, 0.137, 0.08],
        [legX + s * 0.118, 0.091, 0.029],
        [legX + s * 0.095, 0.094, -0.036],
      ],
      0.024,
      0.012,
      SATIN,
      8,
      6,
      [s, 0, 0],
    );
  }
}

export function dressTraveler(actor) {
  const female = actor.gender === 'female';
  const form = sculpture();
  fitRig(actor);
  face(form);
  hairdo(form, female);
  outfit(form);
  const { geometry, material } = actor.mesh;
  form.finish(geometry);
  actor.stats.triangles = geometry.index.count / 3;
  const inkLayer = expression(female),
    blink = { value: 0 };
  material.addEventListener('dispose', () => inkLayer.dispose());
  material.roughness = 0.73;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.portraitInk = { value: inkLayer };
    shader.uniforms.blink = blink;
    shader.vertexShader = `attribute float surface;
      varying vec4 bindPart;
      ${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      bindPart=vec4(position,surface);`,
    );
    shader.fragmentShader = `varying vec4 bindPart;
      uniform sampler2D portraitInk;
      uniform float blink;
      ${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float part=bindPart.w;
      bool face=abs(part-1.)<.25 && bindPart.z>.13;
      bool strand=abs(part-2.)<.25;
      bool gold=part>3.5;
      if(face){
        vec2 st=bindPart.xy+vec2(.5,-1.);
        float dy=st.y-.438;
        bool onEye=abs(dy)<.096 && abs(st.x-.5)>.061;
        if(onEye)st.y=.438+dy/max(.025,1.-blink);
        vec4 paint=texture2D(portraitInk,st);
        if(onEye && abs(st.y-.438)>.095)paint.a=0.;
        if(onEye && blink>.76){
          vec2 v=vec2((abs(st.x-.5)-.164)/.085,dy/.076);
          float arch=abs(v.y-.063+v.x*v.x*.33);
          paint=vec4(.036,.009,.014,(1.-smoothstep(.06,.22,arch))*(1.-smoothstep(.75,1.,abs(v.x))));
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,paint.rgb,paint.a);
      }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 N=normalize(normal);
      float edge=pow(1.-clamp(N.z,0.,1.),3.);
      float sideLight=clamp(dot(N,normalize(vec3(1.,.9,-.2))),0.,1.);
      if(face){
        float shade = smoothstep(1.53,1.73,bindPart.y)*.44;
        outgoingLight*=vec3(1.-shade*.48,1.-shade*.91,1.-shade);
      }
      if(strand){
        float sheen=pow(max(0.,dot(N,normalize(vec3(-.36,.64,.73)))),21.);
        outgoingLight+=vec3(.135,.095,.073)*sheen;
        outgoingLight+=vec3(.014,.009,.014)*smoothstep(1.62,1.97,bindPart.y);
      }
      if(abs(part-3.)<.25){
        outgoingLight+=vec3(.062,.075,.111)*pow(max(0.,dot(N,normalize(vec3(-.23,.52,.8)))),18.);
      }
      if(gold)outgoingLight+=vec3(.98,.46,.08)*pow(max(0.,dot(N,normalize(vec3(-.4,.3,.9)))),10.);
      outgoingLight+=vec3(.68,.38,.125)*edge*(.18+.82*sideLight);
      #include <opaque_fragment>`,
      );
  };
  return blink;
}

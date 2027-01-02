// Draw just the traveller into a transparent viewport shared by the map and picker.
import * as T from './adventure/vendor/three.js';
import { loadTraveler } from './adventure/travelers.js';
import { dressTraveler } from './traveler-portrait.js';

export async function createTraveler(canvas, gender, signal) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.18, 1.18, 1.18, -1.18, 0.1, 20);
  camera.position.set(0, 1.43, 6);
  camera.lookAt(0, 1.1, 0);
  const sun = new T.DirectionalLight(0xffe9d1, 2.34);
  sun.position.set(-3, 4, 4.5);
  const rim = new T.DirectionalLight(0xffce83, 2.59);
  rim.position.set(3, 3, -4);
  const fill = new T.DirectionalLight(0xfff4fb, 0.78);
  fill.position.set(3, 1, 3);
  scene.add(new T.HemisphereLight(0xfffaff, 0xe6ced6, 1.52), sun, rim, fill);
  let actor, lid;
  const release = () => {
    actor?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  try {
    actor = await loadTraveler(gender, signal);
    if (signal.aborted) {
      release();
      return;
    }
    lid = dressTraveler(actor);
  } catch (error) {
    release();
    throw error;
  }
  signal.addEventListener('abort', release, { once: true });
  scene.add(actor.root);
  const bones = actor.skeleton.bones;
  const saved = bones.map(() => new T.Quaternion());
  const q = new T.Quaternion(),
    e = new T.Euler();
  let yaw,
    travelBlend = 0,
    size = 0;
  function pose(i, pitch, turn, lean, weight) {
    bones[i].quaternion.slerp(q.setFromEuler(e.set(pitch, turn, lean)), weight);
  }
  function draw({ time, dt, heading, walking, gesture, phase, portal, still, pixels }) {
    if (pixels !== size) {
      size = pixels;
      renderer.setSize(size, size, false);
    }
    const jump = gesture === 'celebrate' ? Math.sin(Math.PI * phase) ** 2 : 0;
    const turning = Math.abs(heading - yaw) > 0.58;
    const mix = still || yaw == null ? 1 : 1 - Math.exp(-dt * 11);
    yaw = yaw == null ? heading : yaw + (heading - yaw) * mix;
    travelBlend += ((walking ? 1 : 0) - travelBlend) * mix;
    const idle = 1 - travelBlend;
    const breath = still ? 0 : Math.sin(time * 2.26);
    actor.root.rotation.y = yaw;
    actor.animate(time, dt, walking ? 2 : 0, false, turning && !walking ? 'turn' : null);
    lid.value = still ? 0 : Math.max(0, Math.min(1, 1.3 - Math.abs((time % 3.95) - 2.3) * 12));
    actor.root.position.y = jump * 0.115 + travelBlend * 0.023 * Math.abs(Math.sin(time * Math.PI * 2));
    bones[2].position.y = 0.199 + breath * 0.006;
    // Overlay a relaxed backpack pose on the authored walk. Restore the mixer state
    // afterwards so no manual rotation accumulates between frames or changing gestures.
    bones.forEach((bone, i) => saved[i].copy(bone.quaternion));
    pose(
      4,
      -0.029 + 0.02 * breath,
      still ? 0 : -0.052 * Math.sin(time * 1.1),
      0.071 + 0.023 * breath,
      idle * 0.86,
    );
    pose(5, -0.12, 0.037, 0.044 + 0.025 * breath, idle);
    pose(6, -0.23, -0.22, -0.11, idle);
    pose(8, -0.35, 0.025, 0.12, idle);
    pose(9, -1.83, -0.35, 0.22, idle);
    pose(11, -0.045, 0.12, 0.038, idle);
    pose(14, 0.065, -0.16, -0.05, idle);
    if (gesture && !walking && !portal) {
      const a = Math.min(1, phase * 4, (1 - phase) * 4);
      const ease = a * a * (3 - 2 * a);
      pose(8, -0.29, 0, -1.52, ease);
      pose(9, -0.22, 0, -0.74 + 0.42 * Math.sin(phase * 5 * Math.PI), ease);
      if (gesture === 'celebrate') {
        pose(5, -0.29, 0, 1.48, ease);
        pose(6, -0.2, 0, 0.5, ease);
      }
    }
    renderer.render(scene, camera);
    bones.forEach((bone, i) => bone.quaternion.copy(saved[i]));
  }
  draw.stats = actor.stats;
  return draw;
}

export async function preview(canvas, gender, signal) {
  const draw = await createTraveler(canvas, gender, signal);
  if (!draw) throw Error('WebGL2');
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let frame,
    last = performance.now(),
    rotation = -0.22,
    pointer = null;
  Object.assign(canvas.style, {
    width: 'min(100%,290px)',
    height: 'auto',
    aspectRatio: '1',
    margin: 'auto',
  });
  function render(now) {
    if (signal.aborted || document.hidden) return;
    if (!still.matches && frame && now - last < 1000 / 32) {
      frame = requestAnimationFrame(render);
      return;
    }
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    draw({
      time: now / 1000,
      dt,
      heading: rotation,
      walking: false,
      phase: 0,
      still: still.matches,
      pixels: Math.min(600, Math.max(280, Math.ceil(canvas.clientWidth * 1.7))),
    });
    if (!still.matches) frame = requestAnimationFrame(render);
  }
  function restart() {
    cancelAnimationFrame(frame);
    frame = 0;
    render(performance.now());
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      pointer = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (pointer === null) return;
      rotation += (e.clientX - pointer) * 0.014;
      pointer = e.clientX;
      if (still.matches) restart();
    },
    { signal },
  );
  canvas.addEventListener('lostpointercapture', () => (pointer = null), { signal });
  document.addEventListener('visibilitychange', restart, { signal });
  still.addEventListener('change', restart, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  restart();
  return draw;
}

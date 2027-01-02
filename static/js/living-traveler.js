// The map and the adventure share the same rig, clothing, texture and locomotion clips.
import * as T from './adventure/vendor/three.js';
import { loadTraveler } from './adventure/travelers.js';

// Clip the eye meshes behind virtual eyelids. No changes to the face or to skin weights.
function eyelids(actor) {
  const lid = { value: 0 };
  const material = actor.mesh.material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lid = lid;
    shader.vertexShader =
      'varying vec3 portrait;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n portrait = position;',
      );
    shader.fragmentShader =
      'varying vec3 portrait; uniform float lid;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 eye = vec2(abs(portrait.x)-0.108,portrait.y-1.565);
      if (lid>0.0 && abs(eye.x)<.06 && abs(eye.y)<.074 && portrait.z>.21
          && (vColor.g>.85 || vColor.r<.04)) {
        float opening = abs(eye.y+.014-3.0*eye.x*eye.x);
        if (opening > .006+.093*(1.0-lid)) discard;
        if (lid>.87) diffuseColor.rgb=vec3(.026,.018,.022);
      }`,
      );
  };
  return lid;
}

export async function createTraveler(canvas, gender, signal) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.15, 1.15, 2.25, -0.05, 0.1, 20);
  camera.position.z = 5;
  const sun = new T.DirectionalLight(0xffedcf, 2.45);
  sun.position.set(3, 4, 4);
  const rim = new T.DirectionalLight(0xffedaa, 2);
  rim.position.set(-1, 2, -3);
  scene.add(new T.HemisphereLight(0xf3fcff, 0xfee2b6, 2.35), sun, rim);
  let actor;
  const release = () => {
    actor?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  try {
    actor = await loadTraveler(gender, signal);
  } catch (error) {
    release();
    throw error;
  }
  if (signal.aborted) {
    release();
    return;
  }
  signal.addEventListener('abort', release, { once: true });
  scene.add(actor.root);
  const lid = eyelids(actor);
  let yaw = 0.2,
    size = 0;
  const bones = actor.skeleton.bones;
  const rest = [5, 6, 8, 9].map((i) => ({ bone: bones[i], saved: new T.Quaternion() }));
  const q = new T.Quaternion(),
    e = new T.Euler();
  function arm(i, roll, pitch, weight) {
    rest[i].bone.quaternion.slerp(q.setFromEuler(e.set(pitch, 0, roll)), weight);
  }
  return function draw({ time, dt, heading, walking, gesture, phase, portal, still, pixels }) {
    if (pixels !== size) {
      size = pixels;
      renderer.setSize(size, size, false);
    }
    const jump = gesture === 'celebrate' ? Math.sin(Math.PI * phase) ** 2 : 0;
    const turning = Math.abs(heading - yaw) > 0.58;
    yaw += (heading - yaw) * (still ? 1 : 1 - Math.exp(-dt * 10));
    actor.root.rotation.y = yaw;
    actor.animate(time, dt, walking ? 2 : 0, false, turning && !walking ? 'turn' : null);
    lid.value = still ? 0 : Math.max(0, Math.min(1, 1.45 - Math.abs((time % 3.65) - 2.4) * 14));
    actor.root.position.y =
      jump * 0.245 + (walking ? 0.029 * Math.abs(Math.sin(time * Math.PI * 2)) : 0);
    bones[2].position.y = 0.2 + (still ? 0 : Math.sin(time * 2.1) * 0.008);
    // Blend the greeting into the mixer pose, then restore it before the next clip sample.
    if (gesture && !walking && !portal) {
      for (const { bone, saved } of rest) saved.copy(bone.quaternion);
      const a = Math.min(1, phase * 4, (1 - phase) * 4);
      const ease = a * a * (3 - 2 * a);
      arm(2, -1.64, -0.2, ease);
      arm(3, -0.5 + 0.41 * Math.sin(phase * 5 * Math.PI), -0.24, ease);
      if (gesture === 'celebrate') {
        arm(0, 1.82, -0.22, ease);
        arm(1, 0.4, -0.2, ease);
      }
    }
    renderer.render(scene, camera);
    if (gesture && !walking && !portal) for (const { bone, saved } of rest) bone.quaternion.copy(saved);
  };
}

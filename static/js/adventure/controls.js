export function controller(root, map, cfg, signal, command, active) {
  const keys = new Set(),
    joy = root.querySelector('.joy'),
    knob = joy.firstChild;
  const player = { x: 0, z: 14, angle: -0.34, yaw: 0, pitch: 0.31, distance: 5.65, speed: 0, action: 0 };
  let trail = [];
  let axis = [0, 0],
    drag,
    joyId,
    run = false,
    prev;
  const on = (el, name, fn) => el.addEventListener(name, fn, { signal });
  function release() {
    trail = [];
    keys.clear();
    axis = [0, 0];
    joyId = drag = undefined;
    run = false;
    knob.style.transform = '';
  }
  function restore([x, z]) {
    [player.x, player.z] = map.clear(x, z) ? [x, z] : cfg.spawn;
    player.yaw = 0;
    player.angle = Math.PI;
  }
  on(window, 'keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'Escape') {
      command('esc');
      return;
    }
    if (!active()) return;
    if (e.code === 'KeyE') command('interact');
    else if (e.code === 'KeyJ') command('journal');
    else if (e.code === 'KeyB') command('bag');
    else keys.add(e.code);
  });
  on(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', release);
  function stick(e) {
    const b = joy.getBoundingClientRect(),
      x = (e.clientX - b.left - b.width / 2) / 36,
      y = (e.clientY - b.top - b.height / 2) / 36;
    const k = Math.max(1, Math.hypot(x, y));
    axis = [x / k, y / k];
    knob.style.transform = 'translate(' + axis[0] * 36 + 'px,' + axis[1] * 36 + 'px)';
  }
  on(joy, 'pointerdown', (e) => {
    joyId = e.pointerId;
    joy.setPointerCapture(joyId);
    stick(e);
  });
  on(joy, 'pointermove', (e) => {
    if (e.pointerId === joyId) stick(e);
  });
  on(joy, 'lostpointercapture', () => {
    joyId = null;
    axis = [0, 0];
    knob.style.transform = '';
  });
  const boost = root.querySelector('[data-cmd=run]');
  on(boost, 'pointerdown', (e) => {
    boost.setPointerCapture(e.pointerId);
    run = true;
  });
  on(boost, 'lostpointercapture', () => (run = false));
  const canvas = root.querySelector('.canvas');
  on(canvas, 'pointerdown', (e) => {
    if (!active()) return;
    drag = e.pointerId;
    prev = [e.clientX, e.clientY];
    canvas.setPointerCapture(drag);
  });
  on(canvas, 'lostpointercapture', () => (drag = null));
  on(canvas, 'pointermove', (e) => {
    if (!active() || drag !== e.pointerId) return;
    player.yaw -= (e.clientX - prev[0]) * 0.006;
    player.pitch = Math.max(0.06, Math.min(0.82, player.pitch + (e.clientY - prev[1]) * 0.004));
    prev = [e.clientX, e.clientY];
  });
  on(canvas, 'wheel', (e) => {
    if (active()) player.distance = Math.min(8, Math.max(3, player.distance + 0.004 * e.deltaY));
  });
  function tick(dt) {
    let a = axis[0] + keys.has('KeyD') - keys.has('KeyA'),
      b = axis[1] + keys.has('KeyS') - keys.has('KeyW');
    if (a || b) trail = [];
    if (trail.length) {
      const pt = trail[0],
        x = pt.x - player.x,
        z = pt.z - player.z,
        d = Math.hypot(x, z);
      if (d < 0.2) {
        trail.shift();
        return;
      }
      const delta = Math.atan2(-x, -z) - player.yaw;
      player.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 4));
      a = (x * Math.cos(player.yaw) - z * Math.sin(player.yaw)) / d;
      b = (z * Math.cos(player.yaw) + x * Math.sin(player.yaw)) / d;
    }
    const len = Math.hypot(a, b),
      r = player.yaw;
    const target =
      (run || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6.1 : 3.35) * Math.min(1, len);
    player.speed += (target - player.speed) * (1 - Math.exp(-dt * 17));
    player.action -= dt;
    if (len < 0.06) return;
    const x = (a * Math.cos(r) + b * Math.sin(r)) / len,
      z = (b * Math.cos(r) - a * Math.sin(r)) / len;
    const delta = Math.atan2(x, z) - player.angle;
    player.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 14));
    let distance = Math.min(trail.length ? 0.32 : 1, dt * player.speed);
    while (distance > 0) {
      const step = Math.min(distance, 0.12);
      const nx = player.x + x * step,
        nz = player.z + z * step;
      if (map.clear(nx, player.z)) player.x = nx;
      if (map.clear(player.x, nz)) player.z = nz;
      distance -= step;
    }
  }
  return {
    player,
    tick,
    restore,
    release,
    guide: (goal) => {
      trail = findTrail(map, player, goal);
      return trail.length;
    },
    get guiding() {
      return trail.length > 0;
    },
  };
}

export function minimap(canvas, c) {
  const ctx = canvas.getContext('2d');
  ctx.translate(130, 130);
  ctx.scale(4.45, 4.45);
  function dot(x, z, r, color) {
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  return (p, state, target) => {
    ctx.fillStyle = '#163e37';
    ctx.fillRect(-32, -32, 64, 64);
    dot(0, 0, 26, '#69834f');
    dot(-16, 0, 11, '#365f42');
    dot(-8, -15, 10, '#416b48');
    ctx.fillStyle = '#288b90';
    ctx.fillRect(20, -32, 14, 64);
    ctx.strokeStyle = '#e3bc76';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 15);
    ctx.lineTo(0, -14);
    ctx.moveTo(-18, -5);
    ctx.lineTo(0, 1);
    ctx.lineTo(20, -3);
    ctx.stroke();
    ctx.fillStyle = '#9e602c';
    for (const [x, z] of [
      [-8, 4],
      [8, 5],
      [10, -10],
      [-10, -9],
      [-12, 14],
    ])
      ctx.fillRect(x - 2, z - 2, 4, 4);
    for (const o of [c.npc, ...Object.values(c.places), ...c.items]) {
      const [x, z] = o.at;
      dot(x, z, 1.94, '#15352f');
      dot(x, z, 1.46, o === c.npc ? '#fff9dc' : state.found.includes(o.id) ? '#477361' : '#75f8dd');
      if (o === target) {
        ctx.strokeStyle = '#ffe594';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(x, z, 3.05, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(-p.yaw);
    ctx.fillStyle = '#ffbc4b';
    ctx.strokeStyle = '#302715';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, -3.25);
    ctx.lineTo(2, 2);
    ctx.lineTo(0, 1.25);
    ctx.lineTo(-2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
}

// Optional guided walk. Search the same collision grid used by manual walking.
export function findTrail(map, p, goal) {
  const seen = new Set(),
    q = [{ x: p.x, z: p.z }];
  for (let j = 0; j < q.length && j < 5000; j++) {
    const node = q[j],
      { x, z } = node;
    if (Math.hypot(x - goal[0], z - goal[1]) < 2.33) {
      let k = node;
      const result = [];
      while (k.prev) {
        result.unshift(k);
        k = k.prev;
      }
      return result;
    }
    for (const [dx, dz] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ]) {
      const a = x + dx,
        b = z + dz,
        key = Math.round(a) + ',' + Math.round(b);
      if (!seen.has(key) && map.clear(a, b, 0.5) && map.clear(x + dx * 0.5, z + dz * 0.5, 0.5)) {
        seen.add(key);
        q.push({ x: a, z: b, prev: node });
      }
    }
  }
  return [];
}

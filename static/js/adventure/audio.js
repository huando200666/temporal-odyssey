// Short, procedural effects only. The host retains control over its existing music.
export function sound() {
  let ctx,
    master,
    wind,
    waves,
    volume = 0.46,
    lastFoot = 0,
    lastBird = 0;
  function start() {
    if (ctx) {
      ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    master.gain.value = volume;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate),
      d = buf.getChannelData(0);
    for (let n = 0; n < d.length; n++) d[n] = Math.random() * 2 - 1;
    function noise(hz, vol) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain();
      source.buffer = buf;
      source.loop = true;
      filter.type = 'lowpass';
      filter.frequency.value = hz;
      gain.gain.value = vol;
      source.connect(filter).connect(gain).connect(master);
      source.start();
      return gain.gain;
    }
    wind = noise(430, 0.19);
    waves = noise(2100, 0);
  }
  function chirp(from, to, len, vol) {
    if (!ctx) return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + len);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + len);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(now + len + 0.01);
  }
  function tick(t, p) {
    if (!ctx) return;
    waves.value = Math.max(0, p.x - 11) * (0.021 + 0.009 * Math.sin(t * 1.72));
    wind.value = 0.12 + 0.065 * Math.sin(t * 0.7);
    if (p.speed > 0.8 && t - lastFoot > 1.37 / p.speed) {
      chirp(126, 43, 0.135, 0.22);
      lastFoot = t;
    }
    if (t > lastBird + 6) {
      chirp(2050, 3650, 0.36, 0.056);
      lastBird = t;
    }
  }
  return {
    start,
    tick,
    mute: (b) => {
      if (ctx) master.gain.value = b ? 0 : volume;
    },
    level: (v) => {
      volume = v;
      if (ctx) master.gain.value = v;
    },
    get volume() {
      return volume;
    },
    fx: (name) =>
      chirp(
        ...{
          open: [350, 680, 0.28, 0.12],
          found: [820, 2110, 0.55, 0.125],
          win: [490, 1750, 1.2, 0.19],
        }[name],
      ),
    dispose: () => ctx?.close(),
  };
}

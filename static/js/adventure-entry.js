/* Bridge to the existing classic SPA. No WebGL import until the mode is chosen. */
(() => {
  const base = new URL('./adventure/', document.currentScript.src);
  let current;
  const supports = (id) => window.TEMPORAL_ADVENTURE && ['laclong'].includes(id);
  function close() {
    if (!current) return;
    current.abort.abort();
    current.host.remove();
    document.body.classList.remove('play-adventure');
    current = null;
  }
  async function enter(id, routed = false) {
    if (!supports(id) || current) return;
    const path = '/adventure/' + id;
    if (!routed) history.pushState({}, '', window.TEMPORAL_STATIC_HOST ? '#' + path : path);
    if (!document.body.classList.contains('logged-in')) {
      window._pendingRoute = () => enter(id, true);
      document.querySelector('#s-auth').classList.add('active');
      return;
    }
    window._pendingRoute = null;
    window.JourneyMap?.closeDetail();
    const host = document.createElement('div'),
      abort = new AbortController();
    current = { host, abort };
    host.id = 'adventure-root';
    const root = host.attachShadow({ mode: 'open' });
    document.body.append(host);
    document.body.classList.add('play-adventure');
    root.innerHTML =
      '<section style="width:min(360px,90%);text-align:center"><p>Đang mở cổng thời gian…</p><progress aria-label="Đang tải cảnh" value="1" max="4" style="width:100%;accent-color:#e6bd6d"></progress><p><button style="padding:11px 20px">Về bản đồ</button></p></section>';
    const legacy = () => openEv(id),
      exit = () => go('map', EVS[id].cat);
    root.querySelector('button').onclick = exit;
    const bar = root.querySelector('progress');
    function fallback(message) {
      root.innerHTML =
        '<section style="max-width:420px;padding:28px;line-height:1.6;text-align:center"><h2>Huyền thoại Rồng Tiên</h2><p></p><button style="padding:14px">Học qua video</button> <button style="padding:14px">Về bản đồ</button></section>';
      root.querySelector('p').textContent = message;
      const [watch, back] = root.querySelectorAll('button');
      watch.onclick = legacy;
      back.onclick = exit;
    }
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return fallback('Thiết bị chưa hỗ trợ WebGL 2. Bạn vẫn có thể học qua video.');
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      bar.value = 2;
      const [engine, cfg] = await Promise.all([
        import(new URL('engine.js?v=timeline-2', base)),
        fetch(new URL(id + '.json', base)).then((r) => r.json()),
      ]);
      if (abort.signal.aborted) return;
      bar.value = 3;
      await engine.mount({
        root,
        base,
        cfg,
        event: EVS[id],
        signal: abort.signal,
        legacy,
        exit,
        next: () => (EVS[cfg.next] && !EVS[cfg.next].locked && freeLeft > 0 ? openEv(cfg.next) : exit()),
      });
    } catch (error) {
      if (!abort.signal.aborted) {
        console.error(error);
        abort.abort();
        fallback(error.message || 'Không thể khởi động chế độ 3D.');
      }
    }
  }
  window.AdventureEntry = { close, enter, supports };
})();

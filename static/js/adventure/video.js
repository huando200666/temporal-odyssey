import { source } from './notebook.js';
// Each legal first viewing is a contiguous union [0, frontier]. TimeRanges never
// contains media skipped via currentTime. Check both played time and elapsed time.
export function movie(panel, c, ev, save, close, notice, signal) {
  const s = save.state,
    wasDone = s.viewed;
  panel.innerHTML = `<article class="film"><header><div><small>TRUYỀN THUYẾT · PHIM TÁI HIỆN</small><h2>${ev.title}</h2></div><button class="round" data-back aria-label="Đóng phim">×</button></header>
 <video playsinline controls preload="metadata" controlslist="nodownload" disablepictureinpicture></video>
 <div class="film-source">${source(c, 'KT09')}</div><div class="track"><i></i></div><footer><span role="status"></span><button data-retry hidden>Thử lại</button></footer></article>`;
  panel.querySelector('details').ontoggle = (e) => {
    if (e.target.open) video.pause();
  };
  const video = panel.querySelector('video'),
    status = panel.querySelector('span'),
    bar = panel.querySelector('i'),
    retry = panel.querySelector('[data-retry]');
  let frontier = s.watched,
    last = performance.now(),
    sent = frontier,
    dead = false,
    ready = wasDone,
    correcting = false,
    starting = false;
  const stop = () => {
    if (dead) return;
    dead = true;
    window.removeEventListener('offline', lost);
    signal.removeEventListener('abort', clean);
    video.pause();
    video.removeAttribute('src');
    video.load();
    document.body.classList.remove('adventure-film');
    window.dispatchEvent(new Event('adventure-audio'));
  };
  document.body.classList.add('adventure-film');
  window.dispatchEvent(new Event('adventure-audio'));
  function display(msg) {
    bar.style.width = Math.min(100, (100 * frontier) / c.video.duration) + '%';
    status.textContent =
      msg ||
      (wasDone
        ? 'Xem lại tự do'
        : Math.floor((frontier * 100) / c.video.duration) + '% đã xem · Có thể tua lại phần đã xem');
  }
  function fail(msg) {
    if (dead) return;
    video.pause();
    retry.hidden = false;
    display(msg);
  }
  function leave(ok = false) {
    if (dead) return;
    if (!wasDone && ready && !ok && frontier > sent) flush(false);
    stop();
    close(ok);
  }
  function flush(ended) {
    const watched = frontier;
    sent = watched;
    return save.send('pulse', { watched, ended }).catch((e) => {
      fail('Chưa lưu được. Hãy thử lại từ mốc đã lưu.');
      notice(e.message);
    });
  }
  function restore() {
    if (!Number.isFinite(video.duration) || dead) return;
    if (Math.abs(video.duration - c.video.duration) > 1) {
      fail('Thời lượng phim đã thay đổi. Cần kiểm tra lại nguồn video.');
      return;
    }
    if (!wasDone && frontier > 0)
      video.currentTime = Math.max(0, Math.min(frontier, video.duration - 0.8) - 0.24);
    display();
    video.play().catch(() => display('Nhấn nút phát để tiếp tục.'));
  }
  function sample() {
    if (dead || wasDone || !ready || video.seeking || correcting || retry.hidden === false) return;
    const now = performance.now(),
      allowed = (now - last) / 1000 + 0.35;
    last = now;
    let end = frontier;
    for (let i = 0; i < video.played.length; i++) {
      if (video.played.start(i) <= end + 0.055) end = Math.max(end, video.played.end(i));
    }
    if (end > frontier && end <= frontier + allowed) {
      frontier = Math.min(end, c.video.duration);
      display();
      if (frontier - sent >= c.video.heartbeat && !video.ended) flush(false);
    }
  }
  video.onloadedmetadata = restore;
  video.onseeking = () => {
    if (wasDone || dead || correcting) return;
    if (video.currentTime > frontier + 0.055) {
      correcting = true;
      video.currentTime = Math.max(0, frontier - 0.15);
      display('Bạn chỉ có thể tua lại đoạn đã xem.');
    }
  };
  video.onseeked = () => {
    correcting = false;
    last = performance.now();
  };
  video.onratechange = () => {
    if (!wasDone && video.playbackRate !== 1) video.playbackRate = 1;
  };
  video.onplaying = () => {
    last = performance.now();
    display();
  };
  video.ontimeupdate = sample;
  video.onpause = () => {
    if (!dead && ready && !wasDone && !video.ended && frontier > sent) flush(false);
  };
  video.onwaiting = () => display('Đang tải tiếp…');
  video.onstalled = () => {
    if (video.readyState < 3) fail('Kết nối bị gián đoạn. Tiến độ đã lưu được giữ lại.');
  };
  video.onerror = () => fail('Không tải được phim. Kiểm tra kết nối rồi thử lại.');
  video.onended = async () => {
    if (dead) return;
    if (wasDone) return leave();
    sample();
    if (frontier < c.video.duration - c.video.tolerance)
      return fail('Còn đoạn chưa xem. Hãy tiếp tục từ mốc đã lưu.');
    await flush(true);
    if (s.viewed) leave(true);
    else fail('Chưa xác nhận được tiến độ xem.');
  };
  const lost = () => fail('Đang mất mạng. Kết nối lại để tiếp tục.');
  window.addEventListener('offline', lost);
  const clean = () => {
    window.removeEventListener('offline', lost);
    stop();
  };
  signal.addEventListener('abort', clean, { once: true });
  async function load() {
    if (starting || dead) return;
    starting = true;
    retry.hidden = true;
    display('Đang chuẩn bị phim…');
    try {
      if (!wasDone) await save.send('play');
      if (dead) return;
      ready = true;
      sent = frontier = s.watched;
      video.src = ev[c.video.field];
      video.load();
    } catch (e) {
      fail(e.message);
    } finally {
      starting = false;
    }
  }
  retry.onclick = load;
  panel.querySelector('[data-back]').onclick = () => leave();
  load();
  return () => {
    leave();
    clean();
  };
}

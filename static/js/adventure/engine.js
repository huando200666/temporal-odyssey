import { world } from './world.js';
import { controller, minimap } from './controls.js';
import { progress, analytics } from './progress.js';
import { movie } from './video.js';
import { sound } from './audio.js';
import { layout, selection, settings, cards, dialog, btn, icon } from './ui.js';
export async function mount({ root, base, cfg: c, event: ev, signal, exit, legacy, next }) {
  const query = (s) => root.querySelector(s);
  const [css, save] = await Promise.all([
    fetch(new URL('style.css', base)).then((r) => r.text()),
    progress(c, signal),
  ]);
  if (signal.aborted) return;
  root.innerHTML =
    '<style>' +
    css.replaceAll('../../assets/', new URL('../../assets/', base).href) +
    '</style>' +
    layout(c);
  const state = save.state,
    metrics = analytics(c.id),
    audio = sound();
  const panel = query('.panel'),
    hud = query('.hud'),
    pin = query('.pin'),
    action = query('.action');
  let quality = Number(
    localStorage.getItem('temporal.graphics') ?? (matchMedia('(pointer:coarse)').matches ? 0 : 2),
  );
  if (![0, 1, 2].includes(quality)) quality = 1;
  const map = world(query('.canvas'), c, quality),
    radar = minimap(query('.radar canvas'), c);
  let hour = Number(localStorage.getItem('temporal.lighting'));
  if (![0, 1, 2].includes(hour)) hour = 0;
  map.setLight(hour);
  let mode = 'select',
    busy = false,
    t = 0,
    opening = 0,
    raf,
    prev = 0,
    lastUpdate = 0,
    elapsed = 0,
    lastSave = 0,
    noticeTimer,
    flashTimer,
    videoClose;
  const touch = matchMedia('(pointer:coarse)').matches;
  let predicted = false;
  let avatar = state.avatar || 'male',
    target = c.npc,
    near = null,
    look = 0;
  const ctrl = controller(root, map, c, signal, command, () => !mode);
  const player = ctrl.player;
  function pos() {
    return [player.x, player.z].map((v) => Math.round(v * 1000) / 1000);
  }
  function notice(msg) {
    const node = query('.notice');
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (node.hidden = true), 3100);
  }
  function flare() {
    const node = query('.flare');
    node.hidden = false;
    node.getAnimations().forEach((a) => a.play());
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (node.hidden = true), 760);
  }
  function screen(name, html = '') {
    mode = name;
    ctrl.release();
    player.speed = 0;
    hud.hidden = !!mode;
    panel.hidden = !mode || name === 'intro';
    panel.dataset.mode = name;
    panel.innerHTML = html;
    if (name === 'select' || name === 'pause') {
      query('.detail select').onchange = (e) => {
        quality = +e.target.value;
        map.resize(quality);
        localStorage.setItem('temporal.graphics', quality);
        if (name === 'pause') map.draw(t, 0, state, player, null, false);
      };
      const buttons = panel.querySelectorAll('[data-hour]');
      buttons.forEach(
        (button) =>
          (button.onclick = () => {
            hour = +button.dataset.hour;
            map.setLight(hour);
            localStorage.setItem('temporal.lighting', hour);
            buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
            if (name === 'pause') map.draw(t, 0, state, player, null, false);
          }),
      );
    }
    query('.intro').hidden = name !== 'intro';
    audio.mute(name === 'video' || name === 'pause' || document.hidden);
    if (!mode) updateHUD();
  }
  function select() {
    if (mode === 'select' && query('.select')) {
      for (const el of root.querySelectorAll('.pick button')) {
        const selected = el.dataset.cmd === avatar;
        el.setAttribute('aria-pressed', String(selected));
        el.querySelector('b').textContent = selected ? '✓' : '';
      }
      return;
    }
    screen('select', selection(c, save, avatar, quality, hour));
  }
  function resume() {
    screen('');
  }
  function checkpoint() {
    if (!state.avatar || mode === 'select' || mode === 'video') return;
    save.send('save', { pos: pos() }).catch(() => notice('Chưa lưu được vị trí. Hãy kiểm tra kết nối.'));
  }
  function dist(o) {
    return Math.hypot(o.at[0] - player.x, o.at[1] - player.z);
  }
  function updateHUD() {
    const missing = c.items.filter((i) => !state.found.includes(i.id));
    const available = [c.npc, ...(state.viewed ? c.items : [])].sort((a, b) => dist(a) - dist(b));
    near = dist(available[0]) <= c.reach ? available[0] : null;
    target = state.viewed && missing.length ? missing.sort((a, b) => dist(a) - dist(b))[0] : c.npc;
    if (state.completed) target = c.npc;
    if (near !== target && state.viewed && !state.completed) near = null;
    const n = state.found.length;
    query('aside strong').textContent =
      state.task === 3 ? target.name + ' · ' + n + '/' + c.items.length : c.tasks[state.task];
    query('aside span').textContent = near
      ? near.name + (touch ? '' : ' · Nhấn E')
      : ctrl.guiding
        ? 'Đang dẫn đường · ' + Math.ceil(dist(target)) + ' m'
        : target.name + ' · ' + Math.ceil(dist(target)) + ' m';
    query('aside i').style.width =
      (100 * (state.task + (state.task === 3 ? n / c.items.length : 0))) / (c.tasks.length - 1) + '%';
    const label = near
      ? near === c.npc
        ? 'Trò chuyện'
        : state.found.includes(near.id)
          ? 'Đọc lại'
          : 'Thu thập'
      : ctrl.guiding
        ? 'Dừng lại'
        : 'Dẫn đường';
    if (action.dataset.label !== label) {
      action.dataset.label = label;
      action.innerHTML = icon(near ? 'star' : 'compass') + label;
    }
    radar(player, state, target);
    const xy = map.project(target.at);
    pin.hidden = !xy || xy[1] < 8 || xy[1] > 96 || (innerWidth < 620 && xy[1] < 30);
    if (!pin.hidden) {
      pin.style.left = xy[0] + '%';
      pin.style.top = xy[1] + '%';
      const text = target.name + ' · ' + Math.ceil(dist(target)) + ' m';
      if (pin.dataset.label !== text) {
        pin.dataset.label = text;
        pin.innerHTML = '<span>' + text + '</span><i></i>';
      }
    }
  }
  const back = () => btn('resume', 'Trở lại', 'primary');
  const replay = () => btn('watch', state.viewed ? 'Xem lại phim' : 'Tiếp tục xem');
  function talk() {
    if (state.completed) return result();
    if (state.task === 4) return quiz();
    const message = !state.accepted
      ? c.npc.line
      : !state.viewed
        ? 'Câu chuyện vẫn đang chờ con. Hãy xem tiếp từ đoạn đã lưu.'
        : 'Tìm biểu tượng trăm trứng ở phía bắc, ghé biển phía đông và lên núi phía tây. Khi đủ ba mảnh, hãy quay lại đây.';
    screen(
      'talk',
      dialog(
        c.npc.name,
        '<p>' + message + '</p>',
        btn(
          'watch',
          !state.accepted ? 'Hãy kể cho tôi nghe' : state.viewed ? 'Xem lại phim' : 'Tiếp tục xem',
          'primary',
        ) +
          btn('resume', !state.accepted ? 'Tôi muốn khám phá trước' : 'Trở lại làng') +
          (!state.accepted && !predicted ? btn('predict', 'Đoán trước khi xem', 'quiet') : ''),
        '<i class="portrait"></i>NGƯỜI DẪN ĐƯỜNG · HƯ CẤU',
      ),
    );
  }
  function watch() {
    screen('video');
    videoClose = movie(
      panel,
      c,
      ev,
      save,
      (ok) => {
        videoClose = null;
        audio.mute(false);
        if (ok) {
          metrics('watched');
          audio.fx('open');
          flare();
          screen(
            'info',
            dialog(
              'Ba mảnh ký ức',
              '<p>Tìm bọc trăm trứng, bờ biển và núi rừng. Mỗi nơi lưu một phần câu chuyện. Đây là vật phẩm hư cấu trong trò chơi.</p>',
              back(),
              'ĐÃ XEM TRỌN PHIM',
            ),
          );
        } else {
          resume();
          if (!state.viewed) notice('Đến gặp người giữ ký ức để xem tiếp.');
        }
      },
      notice,
      signal,
    );
  }
  function quiz() {
    const options = ev[c.quiz.answers].map((o, i) => ({
      i,
      text: o.text.replace(/^\S+\s+/, '').replaceAll('"', ''),
    }));
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    screen(
      'quiz',
      dialog(
        'Lời hẹn núi biển',
        '<p>' +
          ev[c.quiz.field] +
          '</p><div class="choices">' +
          options
            .map(({ i, text }, j) =>
              btn('answer-' + i, '<b>' + String.fromCharCode(65 + j) + '</b>' + text),
            )
            .join('') +
          '</div>',
        replay() + btn('resume', 'Suy nghĩ thêm'),
        'THỬ THÁCH · CHỌN THEO TRUYỀN THUYẾT',
      ),
    );
  }
  function result() {
    screen(
      'result',
      dialog(
        c.title,
        `<p>${ev[c.quiz.answers][c.quiz.correct].outcome}</p>
  <div class="row"><b>Phim 100% · ${state.found.length}/${c.items.length} ký ức</b><b>Đúng sau ${state.attempts} lần</b></div>
  <div class="row"><b>${state.earned ? 'Phần thưởng · +' + state.earned + ' XP' : 'Đã ghi nhận trước đó · +0 XP'}</b><b>Bộ sưu tập</b></div>${cards(c, state)}`,
        btn('next', 'Sự tích bánh chưng bánh dày', 'primary') +
          btn('resume', 'Khám phá tiếp') +
          btn('exit', 'Bản đồ'),
        '★　★　★　 ·　ĐÃ HOÀN THÀNH',
      ),
    );
  }
  function journal() {
    screen(
      'journal',
      dialog(
        'Nhật ký nhiệm vụ',
        `<p>${c.tasks[state.task]} · Phim ${Math.floor((state.watched / c.video.duration) * 100)}%</p>
    ${c.items.map((o) => (state.found.includes(o.id) ? `<details><summary>✓　${o.name}</summary><p>${o.text}</p></details>` : `<div class="row">◇　${o.zone} · Chưa thu thập</div>`)).join('')}
    <p style="margin-top:16px;font-size:13px">Đây là truyền thuyết dân gian. Bối cảnh được tái dựng, người dẫn đường và các mảnh ký ức là hư cấu.</p>`,
        back() + (state.accepted ? replay() : '') + (state.completed ? btn('result', 'Kết quả') : ''),
      ),
    );
  }
  function pause() {
    checkpoint();
    screen(
      'pause',
      dialog(
        'Tạm dừng',
        `<p>WASD hoặc cần điều khiển để đi. Giữ Shift để chạy. Kéo để xoay, nhấn E để tương tác hoặc đi theo chỉ dẫn.</p>
   ${settings(quality, hour)}
   <label class="row">Âm thanh môi trường<input type="range" min="0" max="100" value="${audio.volume * 100}"></label>
   <div class="row">Nhạc nền${btn('music', document.querySelector('#music-toggle')?.getAttribute('aria-pressed') === 'true' ? 'Đang bật' : 'Đang tắt')}</div>`,
        back() + btn('legacy', 'Học qua video') + btn('exit', 'Về bản đồ'),
        save.guest ? 'HỒ SƠ KHÁCH · LƯU TRÊN MÁY' : 'TÀI KHOẢN · ĐỒNG BỘ MÁY CHỦ',
      ),
    );
    query('input').oninput = (e) => {
      audio.level(+e.target.value / 100);
      audio.mute(true);
    };
  }
  async function command(cmd) {
    if (busy || signal.aborted) return;
    busy = true;
    try {
      if (cmd === 'esc') {
        if (mode === 'video') return videoClose?.();
        if (mode === 'select') return exit();
        if (mode === 'intro') {
          opening = 0;
          return resume();
        }
        return mode ? resume() : pause();
      }
      if (cmd === 'exit') return exit();
      if (cmd === 'legacy') return legacy();
      if (cmd === 'next') return next();
      if (cmd === 'resume') return resume();
      if (cmd === 'male' || cmd === 'female') {
        avatar = cmd;
        return select();
      }
      if (cmd === 'import')
        return screen(
          'import',
          dialog(
            'Mang theo nhân vật khách?',
            '<p>Chỉ sao chép nhân vật và vị trí vào hồ sơ mới. Tiến độ xem phim, vật phẩm và XP của khách vẫn được giữ riêng. Tài khoản cần hoàn thành nhiệm vụ để nhận thưởng.</p>',
            btn('copy', 'Đồng ý', 'primary') + btn('select', 'Hủy'),
          ),
        );
      if (cmd === 'select') return select();
      if (cmd === 'begin' || cmd === 'copy') {
        audio.start();
        if (cmd === 'copy') avatar = save.importable.avatar;
        const first = !state.avatar;
        await save.send('start', { avatar, pos: cmd === 'copy' ? save.importable.pos : state.pos });
        ctrl.restore(state.pos);
        audio.fx('open');
        metrics(first ? 'started' : 'resumed');
        if (first && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          opening = 2.5;
          screen('intro');
          flare();
        } else if (state.completed) result();
        else resume();
        return;
      }
      if (cmd === 'pause') return pause();
      if (cmd === 'music') {
        document.getElementById('music-toggle')?.click();
        return pause();
      }
      if (cmd === 'journal') return journal();
      if (cmd === 'result') return result();
      if (cmd === 'bag')
        return screen(
          'bag',
          dialog(
            'Túi vật phẩm',
            `<p>Ký ức đã tìm thấy · ${state.found.length}/${c.items.length}</p>${cards(c, state)}`,
            back() + btn('journal', 'Nhật ký'),
          ),
        );
      if (cmd === 'camera') {
        player.distance = [4.2, 7.3, 5.65][look++ % 3];
        player.pitch = 0.31;
        return;
      }
      if (cmd === 'interact') {
        if (mode) return;
        updateHUD();
        if (!near) {
          if (ctrl.guiding) return ctrl.release();
          if (!ctrl.guide(target.at)) notice('Di chuyển ra đường mòn rồi thử lại.');
          return;
        }
        player.action = 0.9;
        if (near === c.npc) return talk();
        const item = near;
        if (!state.found.includes(item.id)) {
          await save.send('collect', { item: item.id, pos: pos() });
          flare();
          audio.fx('found');
          metrics(item.id);
        }
        return screen(
          'item',
          dialog(
            item.name,
            '<p>' + item.text + '</p>',
            back() + btn('journal', 'Nhật ký'),
            'KÝ ỨC HƯ CẤU · ' + state.found.length + '/' + c.items.length,
          ),
        );
      }
      if (cmd === 'predict') {
        screen(
          'predict',
          dialog(
            'Trước khi xem',
            '<p>' +
              ev[c.quiz.field] +
              '</p><div class="choices">' +
              ev[c.quiz.answers]
                .map((o, i) => btn('predict-' + i, o.text.replace(/^\S+\s+/, '').replaceAll('"', '')))
                .join('') +
              '</div>',
            btn('resume', 'Về làng'),
            'DỰ ĐOÁN TỰ NGUYỆN · KHÔNG TÍNH ĐIỂM',
          ),
        );
        return;
      }
      if (cmd.startsWith('predict-')) {
        predicted = true;
        metrics(Number(cmd.slice(8)) === c.quiz.correct ? 'beforeCorrect' : 'beforeIncorrect');
        talk();
        notice('Hãy xem phim để kiểm tra dự đoán của bạn.');
        return;
      }
      if (cmd === 'watch') {
        if (!state.accepted) {
          await save.send('accept', { pos: pos() });
          metrics('accepted');
        }
        return watch();
      }
      if (cmd === 'quiz') return quiz();
      if (cmd.startsWith('answer-')) {
        await save.send('answer', { choice: Number(cmd.split('-')[1]), pos: pos() });
        metrics(state.completed ? 'correct' : 'incorrect');
        if (state.attempts === 1) metrics(state.completed ? 'afterCorrect' : 'afterIncorrect');
        if (state.completed) {
          audio.fx('win');
          flare();
          metrics('finished');
          return result();
        }
        screen(
          'retry',
          dialog(
            'Hãy nhớ lại lời hẹn',
            '<p>Trong truyền thuyết, cha thuộc nòi Rồng, mẹ thuộc dòng Tiên. Hãy nhớ hai miền mỗi người đưa các con đến.</p>',
            btn('quiz', 'Thử lại', 'primary') + replay() + btn('journal', 'Đọc ký ức'),
            'CHƯA ĐÚNG · THỬ LẠI MIỄN PHÍ',
          ),
        );
      }
    } catch (e) {
      notice(e.message);
    } finally {
      busy = false;
    }
  }
  root.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest('button[data-cmd]');
      if (btn) command(btn.dataset.cmd);
    },
    { signal },
  );
  const resize = () => {
    map.resize(quality);
    prev = 0;
  };
  window.addEventListener('resize', resize, { signal });
  function background() {
    if (document.hidden) {
      checkpoint();
      if (!mode) pause();
      if (mode === 'video') query('video')?.pause();
    }
    audio.mute(document.hidden || mode === 'video' || mode === 'pause');
    prev = 0;
  }
  document.addEventListener('visibilitychange', background, { signal });
  window.addEventListener('pagehide', checkpoint, { signal });
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf);
      checkpoint();
      metrics('left_' + state.task);
      metrics('seconds', Math.round(elapsed));
      audio.dispose();
      map.dispose();
      clearTimeout(noticeTimer);
      clearTimeout(flashTimer);
    },
    { once: true },
  );
  function loop(now) {
    if (signal.aborted) return;
    raf = requestAnimationFrame(loop);
    const delta = prev ? (now - prev) / 1000 : 0;
    prev = now;
    if (document.hidden || mode === 'video' || mode === 'pause') return;
    const dt = Math.min(0.12, delta);
    t += dt;
    if (mode === 'intro') {
      opening = Math.max(0, opening - delta);
      if (!opening) {
        resume();
        notice(
          touch ? 'Dùng cần trái để đi, vuốt để xoay' : 'Tìm người giữ ký ức · Nhấn E để dẫn đường',
        );
      }
    }
    if (!mode) {
      elapsed += delta;
      for (let k = Math.min(0.45, delta); k > 0; k -= 0.045) ctrl.tick(Math.min(k, 0.045));
      audio.tick(t, player);
      if (t - lastSave > 5) {
        lastSave = t;
        if (pos().some((x, i) => x !== state.pos[i])) checkpoint();
      }
    }
    const intro =
      mode === 'select' || mode === 'import'
        ? 0
        : opening
          ? Math.max(0.001, 1 - (opening / 2.5) ** 2)
          : null;
    map.draw(t, dt, intro === 0 ? { ...state, avatar } : state, player, intro, mode === 'talk');
    if (!mode && t - lastUpdate > 0.06) {
      updateHUD();
      lastUpdate = t;
    }
  }
  metrics('opened');
  select();
  loop(performance.now());
}

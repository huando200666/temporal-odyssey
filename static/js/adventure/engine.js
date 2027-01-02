import { chapterStep, destination } from './study.js';
import { notebook, lesson, source, card, report, filmNote, promptFilm, nextReview } from './notebook.js';
import { world } from './world.js?v=timeline-2';
import { controller, minimap } from './controls.js';
import { progress, analytics } from './progress.js';
import { movie } from './video.js';
import { sound } from './audio.js';
import { layout, selection, settings, dialog, btn, icon } from './ui.js?v=timeline-2';
import { loadTraveler } from './travelers.js';
export async function mount({ root, base, cfg: c, event: ev, signal, exit, legacy, next }) {
  const query = (s) => root.querySelector(s);
  const [css, save, bytes] = await Promise.all([
    fetch(new URL('style.css?v=timeline-2', base)).then((r) => r.text()),
    progress(c, signal),
    fetch(new URL('sanctuary.glb', base), { signal }).then((r) => {
      if (!r.ok) throw Error('Không tải được mô hình.');
      return r.arrayBuffer();
    }),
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
  query('.canvas').addEventListener(
    'webglcontextlost',
    (e) => {
      if (signal.aborted) return;
      e.preventDefault();
      checkpoint();
      screen(
        'lost',
        dialog(
          'Tạm mất kết nối đồ họa',
          '<p>Hãy mở lại cảnh từ mốc đã lưu hoặc tiếp tục với video.</p>',
          btn('restore', 'Mở lại cảnh', 'primary') +
            btn('legacy', 'Học qua video') +
            btn('exit', 'Về bản đồ'),
        ),
      );
    },
    { signal },
  );
  const panel = query('.panel'),
    hud = query('.hud'),
    pin = query('.pin'),
    action = query('.action');
  let quality = Number(
    localStorage.getItem('temporal.graphics') ?? (matchMedia('(pointer:coarse)').matches ? 0 : 2),
  );
  if (![0, 1, 2].includes(quality)) quality = 1;
  const loaded = await Promise.allSettled(['male','female'].map(gender=>loadTraveler(gender,signal)));
  if(loaded.some(r=>r.status==='rejected')){
    loaded.forEach(r=>{if(r.status==='fulfilled')r.value.dispose();});
    throw loaded.find(r=>r.status==='rejected').reason;
  }
  const travelers = {male:loaded[0].value,female:loaded[1].value};
  if(signal.aborted){Object.values(travelers).forEach(t=>t.dispose());return;}
  const map = world(query('.canvas'), c, quality, bytes, travelers),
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
  const notes = notebook(c, state, screen, query);
  const step = () => chapterStep(c, state);
  const syncLabel = save.device
    ? 'Lưu trên máy · XP chương chưa đồng bộ'
    : save.guest
      ? 'Khách · Lưu trên máy'
      : 'Tài khoản · Đồng bộ';
  let lastMode;
  let avatar = state.avatar || window.TemporalAvatar?.read()?.gender || 'male',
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
    panel.scrollTop = 0;
    if (name === 'select' && save.device)
      query('.selection-copy').insertAdjacentHTML(
        'beforeend',
        '<div class="storage">Chương 01 lưu trên máy này. XP chương chưa đồng bộ với tài khoản.</div>',
      );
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
    const current = step();
    target = destination(c, current.at);
    near = dist(target) <= c.reach ? target : null;
    query('aside strong').textContent = current.name;
    query('aside span').textContent = near
      ? (target.who || target.name) + (touch ? '' : ' · E')
      : (ctrl.guiding ? 'Đang dẫn đường' : target.zone || target.name) +
        ' · ' +
        Math.ceil(dist(target)) +
        ' m';
    const index = c.plan.findIndex((x) => x.id === current.id);
    const count = current.key ? current.keys.indexOf(current.key) / current.keys.length : 0;
    query('aside i').style.width =
      (state.completed
        ? 100
        : current.id === 'welcome'
          ? 1
          : (100 * ((index < 0 ? c.plan.length : index) + 1 + count)) / (c.plan.length + 2)) + '%';
    query('.level-xp').textContent =
      (save.device ? 'Máy · ' + state.earned : Number(window.xp || 0)) + ' XP';
    const label = near
      ? current.id === 'welcome'
        ? 'Trò chuyện'
        : current.id === 'film'
          ? 'Xem phim'
          : current.id === 'done'
            ? 'Kết quả'
            : 'Tương tác'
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
      const text = (target.who || target.name) + ' · ' + Math.ceil(dist(target)) + ' m';
      if (pin.dataset.label !== text) {
        pin.dataset.label = text;
        pin.innerHTML = '<span>' + text + '</span><i></i>';
      }
    }
  }
  const back = () => btn('resume', 'Trở lại', 'primary');
  const replay = () => btn('watch', state.viewed ? 'Xem lại phim' : 'Tiếp tục xem');
  function talk() {
    screen(
      'talk',
      dialog(
        c.npc.name,
        '<p>' + c.npc.line + '</p><p>Chọn cách bắt đầu. Sổ tay luôn có sẵn ở biểu tượng cuốn sách.</p>',
        btn('beginStudy', 'Tôi muốn khám phá câu chuyện', 'primary') +
          btn('readFirst', 'Tôi muốn tìm hiểu sử liệu trước') +
          btn('resume', 'Trở về làng', 'quiet'),
        '<i class="portrait"></i>NGƯỜI DẪN ĐƯỜNG · HƯ CẤU',
      ),
    );
  }
  function present() {
    const p = step();
    if (p.id === 'welcome') return talk();
    if (p.id === 'done') return result();
    if (p.id === 'final') return quiz();
    if (p.id === 'film') return briefing();
    const place = destination(c, p.at);
    const who = place.who || place.name;
    const note =
      p.id === 'family' ? card(c, 'KT01') + card(c, 'KT02') : p.id === 'comment' ? card(c, 'KT11') : '';
    screen(
      'lesson',
      dialog(
        p.name,
        '<p>' + p.note + '</p>' + note,
        btn('practice', 'Bắt đầu', 'primary') + btn('resume', 'Quay lại'),
        who + ' · Lời dẫn hư cấu',
      ),
    );
  }
  function briefing() {
    screen(
      'brief',
      dialog(
        'Ký ức Rồng Tiên',
        promptFilm(c),
        btn('watch', state.watched ? 'Tiếp tục xem' : 'Phát phim', 'primary') + back(),
        'PHIM GỐC · 03 PHÚT 09 GIÂY',
      ),
    );
  }
  function studyQuestion(day) {
    const p = step();
    if (day) {
      const review = c.reviews.find((x) => x.day === day);
      const key = nextReview(c, state, day);
      if (!key || Date.now() < state.study.finishedAt + 86400000 * day) return notes.page(8);
      return screen('practice', lesson(c, state, { ...review, name: 'Ôn tập ngày ' + day }, key));
    }
    if (!p.key) return present();
    screen('practice', lesson(c, state, p));
  }
  async function choose(key, choice) {
    const p = step(),
      q = c.questions[key],
      review = c.reviews.find((o) => o.keys.includes(key));
    if (!q || (!review && key !== p.key)) return;
    const n = state.found.length;
    await save.send('study', { key, choice, pos: pos() });
    const correct = q.correct === choice,
      after = step(),
      earned = state.found.length > n;
    const repeat = !correct && p.id !== 'pre';
    const move = after.at !== p.at;
    if (earned) {
      audio.fx('found');
      flare();
      metrics(p.id);
    }
    const next = review
      ? 'review:' + review.day
      : move
        ? 'resume'
        : p.id === after.id
          ? 'practice'
          : 'present';
    const label = repeat
      ? 'Thử lại'
      : review
        ? 'Tiếp tục ôn'
        : move
          ? 'Đến ' + (destination(c, after.at).zone || destination(c, after.at).name)
          : 'Tiếp tục';
    const msg = earned
      ? 'Đã nhận mảnh ' + state.found.length + ' · ' + destination(c, p.id).name
      : correct
        ? 'Chính xác'
        : 'Cùng đọc lại nguồn';
    screen(
      'feedback',
      dialog(
        msg,
        '<p class="solution">' +
          q.choices[q.correct] +
          '</p>' +
          (q.hint ? '<p>' + q.hint + '</p>' : '') +
          card(c, q.source) +
          (earned && p.id === 'eggs' ? card(c, 'KIN') : '') +
          (earned ? '<small>Vật phẩm biểu tượng · Hư cấu gameplay</small>' : ''),
        btn(next, label, 'primary') + (next === 'resume' ? '' : btn('resume', 'Về làng', 'quiet')),
        correct ? '✓　Đã ghi nhận' : '◇　Đã lưu lựa chọn đầu tiên',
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
              'Từ phim đến trang sách',
              filmNote(c),
              btn('resume', 'Tìm bọc trăm trứng', 'primary'),
              'ĐÃ XEM TRỌN PHIM',
            ),
          );
        } else {
          resume();
          if (!state.viewed) notice('Tiếp tục phim từ sổ tay hoặc nhà lưu giữ sử liệu.');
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
    if (!state.completed) return resume();
    screen(
      'result',
      dialog(
        'Hành trình nguồn cội',
        '<p>Đã mở 3 ký ức, 4 thẻ nhân vật và huy hiệu Nhà du hành nguồn cội.</p>' +
          report(c, state) +
          '<p>Phần thưởng chương · +' +
          state.earned +
          ' XP · ' +
          syncLabel +
          '</p>' +
          '<details><summary>Vì sao lời hẹn có hai cách kể?</summary>' +
          filmNote(c) +
          '</details>' +
          card(c, 'KT12'),
        btn('bag', 'Bộ sưu tập') +
          btn('page:8', 'Lịch ôn tập') +
          btn('page:7', 'Xem câu sai') +
          btn('watch', 'Xem lại phim') +
          btn('next', 'Màn kế tiếp') +
          btn('exit', 'Bản đồ', 'primary') +
          btn('resume', 'Khám phá tiếp', 'quiet'),
        '✓　HOÀN THÀNH · ĐIỂM HỌC TẬP / 100',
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
        syncLabel,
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
      if (cmd === 'restore') return location.reload();
      if (mode === 'lost' && cmd === 'esc') return exit();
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
      if (cmd === 'journal') return notes.home();
      if (cmd === 'result') return result();
      if (cmd === 'bag') return notes.bag();
      if (cmd.startsWith('page:')) return notes.page(+cmd.split(':')[1]);
      if (cmd.startsWith('review:')) return studyQuestion(+cmd.split(':')[1]);
      if (cmd === 'beginStudy' || cmd === 'readFirst') {
        if (!state.accepted) await save.send('accept', { pos: pos() });
        if (cmd === 'readFirst') return notes.page(4);
        return present();
      }
      if (cmd === 'present') return present();
      if (cmd === 'practice') return studyQuestion();
      if (cmd.startsWith('pick:')) {
        const [, key, choice] = cmd.split(':');
        return await choose(key, +choice);
      }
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
        return present();
      }
      if (cmd === 'watch' && (state.viewed || step().id === 'film')) return watch();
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
            card(c, 'KT09') + card(c, 'KT08'),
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
    lastMode = null;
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
    if (document.hidden || mode === 'lost' || mode === 'video' || mode === 'pause') return;
    // Keep the GPU idle behind reading, feedback and assessment panels.
    if (mode && !['select', 'intro', 'talk', 'import'].includes(mode) && lastMode === mode) return;
    lastMode = mode;
    const dt = Math.min(0.12, delta);
    t += dt;
    if (mode === 'intro') {
      opening = Math.max(0, opening - delta);
      if (!opening) {
        resume();
        notice(
          touch
            ? 'Kéo cần trái để đi · Vuốt để xoay · Chạm sách để xem hướng dẫn'
            : 'WASD di chuyển · E dẫn đường · J sổ tay · Vòng vàng chỉ mục tiêu',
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

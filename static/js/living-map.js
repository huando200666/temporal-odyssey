// Chapter view only. Catalog, progression and entry authorization belong to HistoryTimeline.
(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const svgNS = 'http://www.w3.org/2000/svg';
  const paths = {
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    up: 'M5 15l7-7 7 7',
    close: 'M5 5l14 14M19 5 5 19',
    check: 'M4 12l5 5L20 6',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 018 0v3M12 14v3',
    hour: 'M6 3h12M6 21h12M7 3v4l10 10v4M17 3v4L7 17v4',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    tune: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M11 6a2 2 0 11-4 0 2 2 0 014 0M17 12a2 2 0 11-4 0 2 2 0 014 0M12 18a2 2 0 11-4 0 2 2 0 014 0',
    filter: 'M3 4h18l-7 8v7l-4 2v-9z',
    calendar: 'M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M8 15h2M14 15h2',
    compass: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M17 7l-3 7-7 3 3-7zM11 11l2 2',
    clock: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 7v5l3 2',
    play: 'M7 4l12 8-12 8z',
    video: 'M2 6h13v12H2zM15 10l7-4v12l-7-4',
    star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
    arrow: 'M3 12h17m-7-7 7 7-7 7',
    info: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M12 11v6m0-10v.3',
    pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1114 0M15 10a3 3 0 11-6 0 3 3 0 016 0',
  };
  const icon = (name) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="${['star', 'play'].includes(name) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
  const stateIcon = {
    available: 'play',
    current: 'compass',
    developing: 'hour',
    locked: 'lock',
    done: 'check',
  };
  const pad = (n) => String(n).padStart(2, '0');
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const ease = (x) => x * x * (3 - 2 * x);
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  function drum() {
    return `<svg viewBox="-102 -102 204 204" aria-hidden="true" class="lm-drum" fill="none" stroke="currentColor">
      ${[31, 35, 38, 51, 53, 78, 81, 94, 98].map((r) => `<circle r="${r}"/>`).join('')}
      ${repeat(14, (i) => `<path transform="rotate(${(i * 360) / 14})" fill="currentColor" d="M-3-12 0-29 3-12Z"/>`)}
      <circle r="13" fill="currentColor"/>
      ${repeat(28, (i) => `<path transform="rotate(${(i * 360) / 28})" d="M-5-39 0-49 5-39M-1-41h2"/>`)}
      ${repeat(10, (i) => `<path transform="rotate(${i * 36})" fill="currentColor" stroke="none" d="M-19-59-8-66-16-70-4-69 3-75 2-67 9-65 13-71 12-65 21-61 10-62 6-60-5-63Z"/>`)}
      ${repeat(40, (i) => `<g transform="rotate(${i * 9})"><circle cy="-88" r="3.6"/><path d="M-6-92v8"/></g>`)}
    </svg>`;
  }
  const disc = drum();
  const memory = new Map();
  function mount({
    root,
    chapter,
    header,
    list,
    group,
    filter,
    selected,
    data,
    image,
    esc,
    status,
    progress,
    getXP,
    onFilter,
    onSelect,
  }) {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const listen = (el, event, handler, options = {}) =>
      el?.addEventListener(event, handler, { ...options, signal });
    const $ = (s) => root.querySelector(s);
    const phone = matchMedia('(max-width: 850px)');
    const prefers = matchMedia('(prefers-reduced-motion: reduce)');
    const pref = (key, def) => {
      try {
        return (localStorage.getItem('living.' + key) ?? String(def)) === 'true';
      } catch {
        return def;
      }
    };
    let still = pref('still', prefers.matches),
      lite = pref('lite', !!navigator.connection?.saveData);
    let index = list.findIndex((e) => e.id === selected);
    const myth = list.some((e) => ['Huyền sử', 'Truyền thuyết'].includes(e.contentType));
    const legend = myth
      ? 'Đường sáng chỉ thứ tự khám phá, không xác định niên đại.'
      : 'Chọn một điểm dừng để khám phá.';
    const chapterLabel = chapter.number ? 'Chương ' + pad(chapter.number) : 'Ngoài dòng niên đại';
    const filterOptions = {
      all: 'Tất cả hoạt động',
      myth: 'Kể chuyện',
      battle: 'Quiz tốc độ',
      dynasty: 'Dòng thời gian',
    };
    root.innerHTML =
      header +
      `
      <main class="lm-shell">
       <section class="lm-field" aria-label="Bản đồ hành trình">
        <div class="lm-view" aria-hidden="true"><canvas class="lm-nature"></canvas></div>
        <div class="lm-scroll" tabindex="0" aria-label="Các điểm dừng">
          <div id="chapter-grid" role="tabpanel" aria-labelledby="tab-${group}">
            <svg class="lm-road" aria-hidden="true"><defs>
              <filter id="lm-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
              <path id="lm-path"/>
            </defs>
            <use href="#lm-path" stroke="#9c5313" stroke-width="10" opacity=".52"/>
            <use href="#lm-path" stroke="#ffb10a" stroke-width="13" filter="url(#lm-glow)"/>
            <use href="#lm-path" stroke="#ffdb4f" stroke-width="7"/>
            <use href="#lm-path" stroke="#fffcd2" stroke-width="3"/>
            <use href="#lm-path" class="lm-dashes" stroke="white" stroke-width="5" stroke-dasharray="1 30"/>
            </svg>
            ${list
              .map(
                (
                  ev,
                ) => `<button class="history-event" data-id="${ev.id}" data-action="event" aria-controls="lm-panel">
              <span class="lm-orb">${image(ev)}</span>
              <span class="event-state"></span>
              <span class="lm-name"><strong>${esc(ev.title)}</strong><small>${esc(ev.dateLabel)}</small></span></button>`,
              )
              .join('')}
            <div class="lm-halo" aria-hidden="true">${repeat(10, (i) => `<i style="--i:${i}"></i>`)}</div>
            <div class="lm-gate" aria-hidden="true">${disc}<b></b></div>
            <div class="lm-actor" aria-hidden="true"></div>
          </div>
          ${list.length ? '' : `<div class="history-empty"><h2>Những trang sử đang được chuẩn bị</h2><p>${filter !== 'all' ? 'Em thử đổi bộ lọc để xem các hoạt động khác.' : esc(chapter.description)}</p><button class="history-primary" data-action="period" data-id="founding">Về Thời dựng nước</button></div>`}
        </div>
        <div class="lm-heading">
          <div class="lm-chapter"><div class="lm-kicker">${chapterLabel}</div>
          <h1>${esc(chapter.title)}</h1><span class="lm-date">${icon('calendar')}${esc(chapter.dateLabel)}</span></div>
          <div class="lm-progress"></div>
        </div>
        <div class="lm-controls">
         <nav role="tablist" aria-label="Nhóm sự kiện">${chapter.groups.map(([id, title]) => `<button role="tab" id="tab-${id}" aria-controls="chapter-grid" aria-selected="${id === group}" data-action="group" data-id="${id}">${esc(title)}</button>`).join('')}</nav>
         <label class="lm-filter">${icon('filter')}<select aria-label="Lọc loại hoạt động">${Object.entries(
           filterOptions,
         )
           .map(
             ([key, title]) =>
               `<option value="${key}" ${key === filter ? 'selected' : ''}>${title}</option>`,
           )
           .join('')}</select></label>
        </div>
        ${list.length ? `<div class="lm-legend">${icon('info')}${legend}</div>` : ''}
       </section>
       <button class="lm-curtain" aria-label="Đóng thông tin" data-map="close" tabindex="-1"></button>
       <aside class="event-detail-region" id="lm-panel" aria-label="Thông tin điểm dừng"></aside>
       <div class="lm-flare" aria-hidden="true"></div>
       <div class="lm-sr" role="status"></div>
      </main>`;
    $('.history-back').innerHTML = icon('left');
    $('.history-account').insertAdjacentHTML(
      'beforeend',
      `<button data-action="journal" class="lm-tool" title="Sổ tay của em" aria-label="Sổ tay của em">${icon('book')}</button><button class="lm-tool" aria-label="Cài đặt bản đồ" title="Cài đặt bản đồ" data-map="settings" aria-expanded="false">${icon('tune')}</button>`,
    );
    $('.history-header').insertAdjacentHTML(
      'beforeend',
      `<div class="lm-settings" hidden>
      <strong>Cài đặt bản đồ</strong><label><input type="checkbox" name="still" ${still ? 'checked' : ''}>Giảm chuyển động</label>
      <label><input type="checkbox" name="lite" ${lite ? 'checked' : ''}>Đồ họa nhẹ</label></div>`,
    );
    const viewport = $('.lm-scroll'),
      world = $('#chapter-grid'),
      path = $('#lm-path'),
      actor = $('.lm-actor'),
      panel = $('#lm-panel');
    const nodes = Array.from(world.querySelectorAll('.history-event'));
    const settings = $('.lm-settings'),
      settingToggle = $('[data-map=settings]');
    function toggleSettings(show) {
      settings.hidden = !show;
      settingToggle.setAttribute('aria-expanded', String(show));
    }
    function stats() {
      const { done, total } = progress();
      $('.history-xp').innerHTML = icon('star') + getXP() + ' XP';
      $('.lm-progress').innerHTML = `<span>${icon('compass')} Tiến độ <b>${done} / ${total}</b></span>
      <progress aria-label="Hoạt động hoàn thành" value="${done}" max="${total || 1}"></progress>`;
    }
    function mark() {
      nodes.forEach((node, i) => {
        const [state, label] = status(list[i]);
        const badge = node.querySelector('.event-state');
        badge.className = 'event-state ' + state;
        badge.title = label;
        badge.innerHTML = icon(stateIcon[state]) + `<span class="lm-sr">${label}</span>`;
        node.classList.toggle('selected', i === index);
        node.setAttribute('aria-pressed', String(i === index));
        node.dataset.state = state;
      });
    }
    function detail() {
      const ev = list[index];
      if (!ev) {
        panel.innerHTML = `<div class="lm-empty">${disc}<h2>${esc(chapter.title)}</h2>${esc(chapter.note || chapter.description)}</div>`;
        return;
      }
      const [state, label] = status(ev),
        playable = ev.status === 'available';
      const isMyth = ['Huyền sử', 'Truyền thuyết'].includes(ev.contentType);
      panel.innerHTML = `<article class="history-detail">
        <button class="lm-mini" data-map="open" aria-label="Mở thông tin ${esc(ev.title)}">${image(ev)}<span>${esc(ev.title)}<small>${esc(ev.contentType)} · ${esc(ev.dateLabel)}</small></span>${icon('up')}</button>
        <div class="lm-content">
          <div class="lm-hero">${image(ev)}${disc}
           <span class="lm-type">${icon(isMyth ? 'book' : 'pin')} ${esc(ev.contentType)}</span>
           <button data-map="close" class="lm-x" aria-label="Đóng thông tin">${icon('close')}</button>
          </div>
          <div class="lm-copy">
           <div class="lm-steps">
            <button data-map="prev" aria-label="Điểm trước" ${index === 0 ? 'disabled' : ''}>${icon('left')}</button>
            <span>Điểm dừng ${pad(index + 1)} / ${pad(list.length)}</span>
            <button data-map="next" aria-label="Điểm sau" ${index === list.length - 1 ? 'disabled' : ''}>${icon('right')}</button>
           </div>
           <h2>${esc(ev.title)}</h2>
           <div class="lm-meta"><span>${icon('calendar')} ${esc(ev.dateLabel)}</span><span>${icon(stateIcon[state])} ${label}</span></div>
           <div class="lm-rule"><i></i></div>
           <p>${esc(ev.description)}</p>
           <h3>${icon('compass')} Mục tiêu khám phá</h3>
           <ul>${ev.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
           <div class="lm-duration">${icon('clock')} ${esc(ev.durationLabel)}</div>
           ${ev.overlapNote ? `<p>${esc(ev.overlapNote)}</p>` : ''}
           <details><summary>Nguồn và cách đọc</summary><p>${esc(chapter.note || chapter.description)}</p>
           ${ev.sourceRefs
             .map((k) => {
               const r = data.sources[k];
               return `<p><strong>${esc(r.title)}</strong><br>${esc(r.note)} ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">Mở nguồn ↗</a>` : ''}</p>`;
             })
             .join('')}</details>
          </div>
        </div>
        <div class="lm-actions">
         <button class="lm-start" data-action="start" ${playable ? '' : 'disabled'}>${icon(playable ? 'compass' : stateIcon[state])} ${playable ? (state === 'done' ? 'Chơi lại hành trình' : 'Tiếp tục hành trình') : label} ${playable ? icon('arrow') : ''}</button>
         ${ev.id === 'laclong' ? `<button class="lm-video" data-action="video">${icon('video')} Video & cách chơi cũ</button>` : ''}
        </div></article>`;
      $('.lm-sr[role=status]').textContent = ev.title + ', ' + ev.dateLabel + ', ' + label;
    }
    let sheetTimer;
    function sheet(open, focus = false) {
      clearTimeout(sheetTimer);
      root.classList.toggle('lm-open', open && phone.matches);
      if (focus && phone.matches) (open ? $('.lm-x') : nodes[index])?.focus({ preventScroll: true });
    }
    function select(id, keyboard = false) {
      const i = list.findIndex((ev) => ev.id === id);
      if (i < 0 || portal) return;
      const prev = document.activeElement?.dataset.map;
      if (i !== index) {
        index = i;
        onSelect(id);
        mark();
        detail();
        if (prev === 'next' || prev === 'prev') {
          const control = $('[data-map=' + prev + ']');
          (control.disabled ? $('.lm-steps button:enabled') : control)?.focus({ preventScroll: true });
        }
      }
      if (phone.matches && !keyboard && !still && !root.classList.contains('lm-open')) {
        clearTimeout(sheetTimer);
        sheetTimer = setTimeout(
          () => {
            if (active && !portal) sheet(true);
          },
          Math.abs(distances[i] - distance) > 1 ? 820 : 230,
        );
      } else sheet(true, keyboard);
      moveTo(i);
      schedule();
    }

    // Each stop owns a distance along one continuous Bézier route, including row turns.
    const nature = $('.lm-nature');
    let points = [],
      distances = [],
      distance = 0,
      side = 0,
      walk,
      gesture,
      portal,
      diameter = 96;
    let frame = 0,
      time = 0,
      last = 0,
      lastWater = -1,
      lastActor = -1,
      active = false;
    let model, modelJob, gender, drawNature;
    function layout() {
      const width = viewport.clientWidth,
        h = viewport.clientHeight;
      if (!width || !h) return;
      const controls = $('.lm-controls'),
        heading = $('.lm-heading');
      const short = phone.matches && innerHeight <= 530;
      const inline = short && width >= 640 && chapter.title.length < 28;
      controls.style.top = inline
        ? '8px'
        : heading.offsetTop + heading.offsetHeight + (short ? 4 : 14) + 'px';
      root.classList.toggle('lm-inline', inline);
      if (!list.length) return;
      const mobile = phone.matches,
        n = list.length;
      const top = controls.offsetTop + controls.offsetHeight;
      root.style.setProperty('--ceiling', top + 'px');
      root.style.setProperty('--label-width', Math.floor(width * (mobile ? 0.575 : 0.302)) + 'px');
      const cols = mobile ? 1 : Math.min(3, n);
      const compact = mobile && n === 3 && h - top >= 560 && h - top < 685;
      diameter = mobile
        ? short || compact
          ? 68
          : 80
        : clamp(Math.min(width * 0.116, h * 0.151), 76, 124);
      root.style.setProperty('--orb', diameter + 'px');
      const rows = Math.ceil(n / cols);
      const rowStep = mobile
        ? short
          ? 194
          : compact
            ? (h - top - 253) / 2
            : 222
        : clamp((h - top - 64) / 2, Math.max(238, diameter * 2.42), 350);
      const single = rows === 1;
      const room = Math.max(324, h - top - 32);
      const start = mobile
        ? top + diameter * 1.18
        : single
          ? top + Math.max(diameter * 1.19, room * 0.31)
          : top + diameter * 1.21;
      const height =
        single && !mobile
          ? top + room + 32
          : Math.max(h, start + (rows - 1) * rowStep + (mobile ? 205 : 263));
      world.style.height = height + 'px';
      points = [];
      distances = [];
      let d = '';
      for (let row = 0, i = 0; row < rows; row++) {
        const count = cols === 3 && n - i === 4 ? 2 : Math.min(cols, n - i);
        for (let j = 0; j < count; j++, i++) {
          const slot = row % 2 ? count - 1 - j : j;
          const frac = mobile
            ? n === 1
              ? 0.5
              : i % 2
                ? 0.655
                : 0.345
            : count === 1
              ? 0.5
              : count === 2
                ? [0.275, 0.725][slot]
                : [0.173, 0.5, 0.822][slot];
          const x = width * frac;
          const y =
            start +
            row * rowStep +
            (mobile
              ? 0
              : single && count === 3
                ? [room * 0.236, 0, room * 0.172][slot]
                : single
                  ? room * 0.115
                  : slot % 2
                    ? 40
                    : 0);
          const p = { x, y };
          const a = points.at(-1);
          if (!a) d = `M${x} ${y}`;
          else if (mobile || !j) {
            const bend = mobile ? width * 0.24 : width * 0.13;
            const sign = a.x > width / 2 ? 1 : -1;
            d += ` C${a.x + bend * sign} ${a.y + rowStep * 0.55} ${x + (mobile ? -1 : 1) * bend * sign} ${y - rowStep * 0.55} ${x} ${y}`;
          } else {
            const dx = x - a.x;
            const dy = (slot % 2 === row % 2 ? -0.34 : 0.36) * rowStep;
            d += ` C${a.x + dx * 0.54} ${a.y + dy} ${x - dx * 0.53} ${y - dy} ${x} ${y}`;
          }
          path.setAttribute('d', d);
          points.push(p);
          distances.push(i ? path.getTotalLength() : 0);
          nodes[i].style.left = x + 'px';
          nodes[i].style.top = y + 'px';
        }
      }
      $('.lm-road').setAttribute('viewBox', `0 0 ${width} ${height}`);
      moveTo(index, true);
    }
    function focusPoint(point, instant = false, zoom = false) {
      const { x, y } = point,
        h = viewport.clientHeight,
        w = viewport.clientWidth;
      const top = $('.lm-controls').offsetTop + $('.lm-controls').offsetHeight;
      const center = Math.max(top + diameter * 1.17, (h + top - (phone.matches ? 74 : 68)) * 0.5);
      const centered = y - (zoom ? h * 0.5 : center);
      const offset = clamp(centered, 0, Math.max(0, world.offsetHeight - h));
      viewport.scrollTo({ top: offset, behavior: instant || still ? 'instant' : 'smooth' });
      const place = `${x}px ${y}px`;
      world.style.transformOrigin = place;
      world.style.setProperty('--focus', zoom && !still ? '1.22' : '1');
      $('.lm-view').style.transformOrigin = `${x}px ${y - offset}px`;
      $('.lm-view').style.transform = still
        ? 'none'
        : `scale(${zoom ? 1.16 : 1.045}) translate(${(0.5 - x / w) * 2.8}%, ${(0.5 - (y - offset) / h) * 2.6}%)`;
      for (const el of [$('.lm-halo'), $('.lm-gate')]) {
        el.style.left = x + 'px';
        el.style.top = y + 'px';
      }
    }
    function moveTo(i, instant = false) {
      const p = points[i];
      if (!p) return;
      const target = distances[i],
        offset = (p.x > viewport.clientWidth * 0.63 ? -1 : 1) * diameter * 1.025;
      focusPoint(p, instant);
      if (!instant || gesture?.name !== 'celebrate') gesture = null;
      if (instant || still || Math.abs(target - distance) < 1) {
        walk = null;
        distance = target;
        side = offset;
        if (!instant && !still) greet();
      } else {
        walk = {
          start: time,
          from: distance,
          to: target,
          side,
          offset,
          duration: clamp(Math.abs(target - distance) / 305, 0.82, 2.65),
        };
      }
      paint(0, true);
    }
    function greet(celebrate = false) {
      gesture = {
        name: celebrate ? 'celebrate' : 'wave',
        start: time,
        duration: celebrate ? 1.55 : 1.15,
      };
    }
    function paint(dt, force = false) {
      const p = points[index];
      if (!p) return;
      if (drawNature && !still && !lite && (time - lastWater > 0.05 || force)) {
        drawNature(time);
        lastWater = time;
      }
      if (!force && time - lastActor < (walk || gesture || portal ? 0.029 : 0.059)) return;
      const interval = Math.min(0.085, time - lastActor);
      lastActor = time;
      let heading = -Math.sign(side) * 0.26,
        travel = 0;
      if (walk) {
        const f = clamp((time - walk.start) / walk.duration, 0, 1);
        const dir = Math.sign(walk.to - walk.from);
        distance = walk.from + (walk.to - walk.from) * ease(f);
        // Join the route without turning back when the traveler stands on the departure side.
        const f0 = ease(f);
        side = walk.side * (1 - f0) ** 3 + walk.offset * f0 ** 3;
        const now = path.getPointAtLength(distance),
          next = path.getPointAtLength(distance + dir * 3);
        heading = clamp(Math.atan2(next.x - now.x, next.y - now.y), -1.65, 1.65);
        if (f === 1) {
          walk = null;
          greet();
        }
      }
      if (portal) {
        travel = ease(clamp((time - portal.start - 0.12) / 0.93, 0, 1));
        heading = -Math.sign(side) * 2.36;
      }
      const pos = walk ? path.getPointAtLength(distance) : p;
      const phase = gesture ? clamp((time - gesture.start) / gesture.duration, 0, 1) : 0;
      if (phase === 1) gesture = null;
      const px = pos.x + side * (1 - travel),
        py = pos.y + diameter * ((phone.matches ? 0.588 : 0.395) - travel * 0.21);
      actor.style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-97%) scale(${1 - travel * 0.68})`;
      actor.style.opacity = String(1 - ease(clamp(travel * 2 - 1, 0, 1)));
      model?.({
        time,
        dt: dt ? interval : 0,
        heading,
        walking: !!walk || !!portal,
        gesture: gesture?.name,
        phase,
        portal: travel,
        still,
        pixels: Math.round(diameter * 1.63 * clamp(devicePixelRatio, 1.4, 1.9)),
      });
    }
    function loop(now) {
      frame = 0;
      if (!active) return;
      const dt = last ? Math.min((now - last) / 1000, portal ? 2 : 0.12) : 0;
      last = now;
      time += dt;
      if (portal && time - portal.start >= 1.48) {
        finish();
        return;
      }
      paint(dt);
      schedule();
    }
    function schedule() {
      if (!frame && active && !still && list.length && (!lite || walk || portal))
        frame = requestAnimationFrame(loop);
    }
    function unload() {
      modelJob?.abort();
      modelJob = model = null;
      actor.querySelector('canvas')?.remove();
      actor.classList.remove('ready');
    }
    async function load() {
      const choice = window.TemporalAvatar?.read()?.gender === 'female' ? 'female' : 'male';
      if (choice !== gender) {
        unload();
        gender = choice;
        root.classList.toggle('lm-female', gender === 'female');
        if (!list.length) return;
        actor.innerHTML = `<img alt="" src="${new URL('../assets/images/journey/' + gender + '.webp?v=3.1', base)}">`;
      }
      if (!list.length || lite || modelJob || !active) return;
      const job = (modelJob = new AbortController()),
        canvas = document.createElement('canvas');
      try {
        const { createTraveler } = await import(new URL('living-traveler.js?v=3.1', base));
        if (job.signal.aborted) return;
        const draw = await createTraveler(canvas, choice, job.signal);
        if (!draw || job.signal.aborted) return;
        model = draw;
        actor.append(canvas);
        canvas.addEventListener(
          'webglcontextlost',
          () => {
            if (!job.signal.aborted) unload();
          },
          { signal: job.signal },
        );
        paint(0, true);
        actor.classList.add('ready');
      } catch (error) {
        if (!job.signal.aborted) console.warn('Dùng hình người du hành dự phòng.', error);
      }
    }
    function cancel() {
      if (!portal) return;
      portal = null;
      root.classList.remove('lm-enter');
      if (points[index]) moveTo(index, true);
    }
    function finish() {
      const callback = portal?.callback;
      cancel();
      if (active && root.classList.contains('active') && !signal.aborted) callback?.();
      schedule();
    }
    function enter(callback) {
      if (portal || !active || !points[index]) return;
      sheet(false);
      toggleSettings(false);
      moveTo(index, true);
      portal = { start: time, callback };
      last = performance.now();
      if (still) {
        finish();
        return;
      }
      root.classList.add('lm-enter');
      focusPoint(points[index], false, true);
      schedule();
    }
    function refresh() {
      stats();
      mark();
      const profile = window.temporalGuest?.isActive() ? 'guest' : getCurrentUsername();
      let completed = false;
      for (const ev of list) {
        const key = JSON.stringify([profile, ev.id]),
          state = status(ev)[0];
        if (
          ev.id === list[index]?.id &&
          state === 'done' &&
          memory.has(key) &&
          memory.get(key) !== 'done'
        )
          completed = true;
        memory.set(key, state);
      }
      if (!portal) detail();
      if (completed && !still) {
        greet(true);
        schedule();
      }
    }
    function visible() {
      const playing = document.body.classList.contains('play-adventure');
      const next =
        root.classList.contains('active') &&
        !document.hidden &&
        !playing &&
        !document.querySelector('#traveler-dialog[open]') &&
        !Array.from(document.querySelectorAll('video')).some(
          (v) => !v.paused && !v.ended && v.getClientRects().length,
        );
      if (next === active) return;
      active = next;
      root.classList.toggle('lm-paused', !active);
      cancelAnimationFrame(frame);
      last = frame = 0;
      if (active) {
        load();
        schedule();
      } else if (playing || !root.classList.contains('active')) {
        cancel();
        unload();
      }
    }
    function quality() {
      root.classList.toggle('lm-still', still);
      root.classList.toggle('lm-lite', lite);
      if (portal) cancel();
      if (lite) unload();
      if (still || lite) {
        nature.width = 1;
        drawNature = null;
      } else if (!drawNature && list.length) drawNature = landscape(nature);
      if (active) load();
      layout();
      schedule();
    }
    listen(settings, 'change', (e) => {
      if (e.target.name === 'still') still = e.target.checked;
      else lite = e.target.checked;
      try {
        localStorage.setItem('living.' + e.target.name, String(e.target.checked));
      } catch {}
      quality();
    });
    listen(prefers, 'change', (e) => {
      still = e.matches;
      settings.querySelector('[name=still]').checked = still;
      quality();
    });
    listen($('.lm-filter select'), 'change', (e) => onFilter(e.target.value));
    listen(root, 'click', (e) => {
      if (portal) return;
      const key = e.target.closest('[data-map]')?.dataset.map;
      if (key === 'settings') toggleSettings(settings.hidden);
      else if (!settings.contains(e.target)) toggleSettings(false);
      if (key === 'close') sheet(false, true);
      if (key === 'open') sheet(true, true);
      if (key === 'prev' || key === 'next') select(list[index + (key === 'next' ? 1 : -1)]?.id);
    });
    listen(document, 'keydown', (e) => {
      if (!active || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape') {
        clearTimeout(sheetTimer);
        if (portal) cancel();
        else if (!settings.hidden) {
          toggleSettings(false);
          settingToggle.focus();
        } else if (root.classList.contains('lm-open')) sheet(false, true);
        return;
      }
      if (portal) {
        if (e.key === 'Tab') e.preventDefault();
        return;
      }
      if (e.key === 'Tab' && root.classList.contains('lm-open')) {
        const focusable = [...panel.querySelectorAll('button:enabled,summary,a')].filter(
          (el) => el.getClientRects().length,
        );
        const edge = e.shiftKey ? focusable[0] : focusable.at(-1);
        if (document.activeElement === edge || !panel.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
        }
      }
      const dir = ['ArrowLeft', 'ArrowUp'].includes(e.key)
        ? -1
        : ['ArrowRight', 'ArrowDown'].includes(e.key)
          ? 1
          : 0;
      const tab = e.target.closest('[role=tab]');
      if (dir && tab) {
        e.preventDefault();
        (dir > 0 ? tab.nextElementSibling : tab.previousElementSibling)?.click();
        return;
      }
      if (!e.target.closest('.history-event') && e.target !== viewport) return;
      const i = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : dir ? index + dir : -1;
      if (!list[i]) return;
      e.preventDefault();
      nodes[i].focus({ preventScroll: true });
      select(list[i].id, true);
    });
    let touchY;
    listen(
      panel,
      'touchstart',
      (e) => {
        touchY = e.target.closest('.lm-hero') ? e.touches[0].clientY : null;
      },
      { passive: true },
    );
    listen(
      panel,
      'touchend',
      (e) => {
        if (touchY != null && e.changedTouches[0].clientY - touchY > 50) sheet(false, true);
      },
      { passive: true },
    );
    listen(phone, 'change', () => {
      sheet(false);
      layout();
    });
    const resize = new ResizeObserver(() => {
      if (!portal) layout();
    });
    resize.observe(viewport);
    resize.observe($('.lm-heading'));
    const visibility = new MutationObserver(visible);
    for (const el of [root, document.body, document.getElementById('traveler-dialog')]) {
      if (el) visibility.observe(el, { attributes: true, attributeFilter: ['class', 'open'] });
    }
    listen(document, 'visibilitychange', visible);
    for (const name of ['play', 'pause', 'ended']) listen(document, name, visible, { capture: true });
    listen(document.getElementById('traveler-dialog'), 'close', () => {
      visible();
      load();
    });
    root.classList.remove('lm-enter', 'lm-open', 'lm-paused');
    root.classList.toggle('lm-blank', !list.length);
    refresh();
    quality();
    visible();
    return {
      select(id) {
        select(
          id,
          document.activeElement === nodes.find((n) => n.dataset.id === id) &&
            document.activeElement.matches(':focus-visible'),
        );
        schedule();
      },
      refresh,
      enter,
      get busy() {
        return !!portal;
      },
      destroy() {
        clearTimeout(sheetTimer);
        lifetime.abort();
        visibility.disconnect();
        resize.disconnect();
        cancelAnimationFrame(frame);
        active = false;
        unload();
        root.classList.remove('lm-enter', 'lm-open');
        root.replaceChildren();
      },
    };
  }

  // Coordinates in the 1536 × 1024 valley. Apply the same cover crop as the
  // landscape, keeping the independent waterfall, plants and river registered.
  function landscape(canvas) {
    const ctx = canvas.getContext('2d');
    const { sin, cos, PI } = Math;
    const cloud = document.createElement('canvas');
    cloud.width = 196;
    cloud.height = 80;
    const sky = cloud.getContext('2d');
    for (const [x, y, r] of [
      [48, 48, 31],
      [88, 38, 40],
      [122, 46, 32],
      [154, 51, 23],
    ]) {
      const grad = sky.createRadialGradient(x, y, r * 0.2, x, y, r);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(1, '#ffffff00');
      sky.fillStyle = grad;
      sky.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const stroke = (color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    function leaf(x, y, dx, dy, w, c) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.7 + w, y + dy * 0.3, x + dx, y + dy);
      ctx.quadraticCurveTo(x + dx * 0.55 - w, y + dy * 0.25, x, y);
      ctx.fillStyle = c;
      ctx.fill();
    }
    return (t) => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      const ratio = Math.min(1.28, 1024 / Math.max(w, h));
      const cw = Math.round(w * ratio),
        ch = Math.round(h * ratio);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      ctx.resetTransform();
      ctx.clearRect(0, 0, cw, ch);
      const k = Math.max(cw / 1536, ch / 1024);
      ctx.setTransform(k, 0, 0, k, (cw - 1536 * k) * 0.84, (ch - 1024 * k) * 0.43);
      ctx.globalAlpha = 0.47;
      for (let i = 0; i < 4; i++)
        ctx.drawImage(cloud, ((t * (5 + i) + 480 * i) % 2060) - 510, 12 + (i % 3) * 21, 400, 103);
      ctx.globalAlpha = 0.26;
      ctx.drawImage(cloud, 510 + 115 * sin(t * 0.12), 175, 645, 80);
      ctx.drawImage(cloud, 60 + 110 * sin(t * 0.18), 249, 622, 61);
      ctx.globalAlpha = 1;
      for (let i = 0; i < 6; i++) {
        const x = ((t * 31 + 745) % 1890) - 165 - i * 27,
          y = 140 + 11 * sin(t * 0.8 - i * 0.3) + Math.abs(i - 2) * 9,
          wing = sin(t * 5 - i) * 6;
        ctx.beginPath();
        ctx.moveTo(x - 9, y + wing);
        ctx.quadraticCurveTo(x - 3, y - 4, x, y);
        ctx.quadraticCurveTo(x + 3, y - 4, x + 9, y + wing);
        stroke('#24454cb5', 2);
      }
      for (let i = 0; i < 28; i++) {
        const f = (t * (0.71 + (i % 4) * 0.11) + i * 0.179) % 1;
        const x = 1390 + ((i * 37) % 65) - f * 23 + 3 * sin(i + t * 3),
          y = 141 + f * 230;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 16 + (i % 5) * 5);
        stroke(`rgba(244,255,255,${sin(f * PI) * 0.68})`, 1 + (i % 3));
      }
      for (let i = 0; i < 8; i++) {
        ctx.globalAlpha = 0.32;
        ctx.drawImage(cloud, 1280 + 13 * i + 8 * sin(t * 2 + i), 352 + 10 * cos(t * 2.7 + i), 132, 59);
      }
      ctx.globalAlpha = 1;
      for (const [cx, cy] of [
        [1386, 451],
        [1420, 537],
        [1304, 608],
        [1204, 709],
        [1467, 766],
        [804, 952],
        [728, 903],
      ]) {
        for (let i = 0; i < 9; i++) {
          const x = cx + 65 * sin(i * 52 + cx) + 10 * cos(t + i),
            y = cy + sin(i * 19.7) * 24 + 3 * cos(t * 0.8 + i);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 9, y + sin(t * 3 + i) * 4, x + 24, y);
          stroke(`rgba(222,255,252,${0.36 + 0.32 * sin(t * 3 + i)})`, 1.6);
        }
      }
      for (const [x, y] of [
        [233, 515],
        [393, 595],
        [505, 601],
        [332, 548],
        [292, 824],
      ]) {
        for (let i = 0; i < 35; i++) {
          const sway = sin(t * 1.85 + x * 0.12 + i * 0.23) * 5;
          leaf(
            x + i * 2,
            y + sin(i * 37) * 7,
            sway + 4,
            -12 - (i % 8),
            2,
            i % 3 ? '#ffdf51bd' : '#75a22ccb',
          );
        }
      }
      for (const [x, y, d] of [
        [3, 724, 1],
        [13, 753, 1],
        [1487, 855, -1],
        [42, 0, 1],
        [140, 4, 1],
      ]) {
        for (let i = 0; i < 7; i++) {
          const w = sin(t * 1.34 + x + i * 0.24) * 9;
          leaf(
            x + d * i * 16,
            y + i * 3,
            d * (114 - i * 11 + w),
            40 + i * 11 - w,
            14,
            ['#789f17', '#9bb820', '#5d911b', '#aacd38'][i % 4],
          );
        }
      }
    };
  }
  window.LivingMap = { mount };
})();

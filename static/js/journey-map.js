/* Presentation only: event data, rewards, XP and access rules live in app.js. */
(function () {
  'use strict';
  const STEP = 190;
  const ART_IDS = [
    'laclong','autien','sontinhts','andvuong','m_trongthu','m_chunong',
    'm_hungvuong','m_giongphu','m_cholua','m_maiden','m_trungquoc','m_phongtho',
    'm_coloa','m_nothanbao','m_mychau','m_tuongda','m_rua','m_than',
    'm_ongdong','m_bachu','m_phucuc','m_tiensau','m_dragonking','m_jade',
    'm_tamcam','m_thachsamh','m_camrong','m_trongsong','m_honvong','m_cheoleo',
    'mythlock1','mythlock2','mythlock3'
  ];
  const STATUS = { done: 'Đã hoàn thành', current: 'Đang chơi', open: 'Có thể chơi', locked: 'Chưa mở khóa' };
  const svgPaths = {
    map: '<path d="m4 7 7-3 10 3 7-3v22l-7 3-10-3-7 3Z"/><path d="M11 4v22M21 7v22m-6-17 3 4-4 5m10-9 2 3"/>',
    book: '<path d="M16 7C12 4 7 4 3 6v22c5-2 9-2 13 1 4-3 8-3 13-1V6c-4-2-9-2-13 1Zm0 0v22M7 10l5 1m-5 4 5 1m-5 4 5 1m8-10 5-1m-5 6 5-1m-5 6 5-1"/>',
    craft: '<path d="m8 3 5 5-4 4-5-5ZM11 10l10 10m-3 2 5-5 6 6-6 6ZM3 21h12l3 4H6Zm4 4v4m6-4v4M21 3l8 8-4 4-8-8Z"/>',
    lock: '<rect x="8" y="14" width="16" height="14" rx="3"/><path d="M11 14V9a5 5 0 0 1 10 0v5m-5 6v3"/>',
    check: '<path d="m7 16 6 6L26 9"/>',
    star: '<path d="m16 3 4 8 9 1-7 7 2 10-8-5-8 5 2-10-7-7 9-1Z"/>',
    coin: '<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="8"/><path d="M13 13h6v6h-6Z"/>'
  };
  function icon(name) {
    return '<svg class="heritage-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (svgPaths[name] || svgPaths.star) + '</svg>';
  }
  function art(eid, extra) {
    const index = ART_IDS.indexOf(eid);
    return '<span class="legend-art ' + (extra || '') + '" aria-hidden="true" style="--art-x:' + (index % 6) * 20 + '%;--art-y:' + Math.floor(index / 6) * 20 + '%"></span>';
  }
  function events() {
    return CATS.myth.eras.flatMap(era => era.events.map(eid => ({ eid, era: era.label, data: EVS[eid] })));
  }
  // Do not infer completion from the category play count: replays can increment it.
  function progressState(list, profile) {
    const history = Array.isArray(profile.journal) ? profile.journal : [];
    const progress = Object.assign({}, profile.event_progress || {});
    history.slice().reverse().forEach(entry => {
      const eid = entry.eventId || entry.event_id;
      if (!eid) return;
      const old = progress[eid] || {};
      const newer = !old.time || (entry.time && String(entry.time) >= String(old.time));
      progress[eid] = {
        completed: old.completed === true || entry.type === 'complete',
        lastType: newer ? entry.type : old.lastType,
        time: newer ? entry.time : old.time
      };
    });
    const unfinished = list.filter(ev => !ev.data.locked && !progress[ev.eid]?.completed);
    const started = unfinished.filter(ev => progress[ev.eid] && ['open','story','battle','timeline','video','quiz'].includes(progress[ev.eid].lastType));
    started.sort((a,b) => String(progress[b.eid].time || '').localeCompare(String(progress[a.eid].time || '')));
    const current = started[0]?.eid || unfinished[0]?.eid || null;
    const states = {};
    list.forEach(ev => {
      states[ev.eid] = ev.data.locked ? 'locked' : progress[ev.eid]?.completed ? 'done' : ev.eid === current ? 'current' : 'open';
    });
    return { states, current, completed: list.filter(ev => states[ev.eid] === 'done').length };
  }
  let currentId = null;
  let selectedId = null;
  let drag = null;
  let suppressClickUntil = 0;
  let resizeTimer;
  const root = document.getElementById('s-map');
  const viewport = document.getElementById('path-viewport');
  const canvas = document.getElementById('path-canvas');
  const wrap = document.getElementById('path-map-wrap');
  const dialog = document.getElementById('legend-detail');
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let motionSetting = '';
  try { motionSetting = localStorage.getItem('temporal_map_motion') || ''; } catch (_) {}
  function lightEffects() {
    return motionQuery.matches || motionSetting === 'light' || (!motionSetting && ((navigator.deviceMemory && navigator.deviceMemory <= 4) || navigator.connection?.saveData));
  }
  function syncMotion() {
    root.classList.toggle('reduced-effects', !!lightEffects());
    const button = document.getElementById('legend-motion');
    button.textContent = lightEffects() ? 'Hiệu ứng: nhẹ' : 'Hiệu ứng: đầy đủ';
    button.setAttribute('aria-pressed', String(!!lightEffects()));
  }
  function behavior() { return lightEffects() ? 'auto' : 'smooth'; }
  function updateArrows() {
    const max = viewport.scrollWidth - viewport.clientWidth;
    const left = viewport.scrollLeft;
    ['parr-l','path-prev'].forEach(id => { document.getElementById(id).disabled = left <= 2; });
    ['parr-r','path-next'].forEach(id => { document.getElementById(id).disabled = left >= max - 2; });
  }
  function scroll(dir) {
    viewport.scrollBy({ left: dir * Math.max(STEP, viewport.clientWidth * .7), behavior: behavior() });
  }
  function focusEvent(eid, smooth) {
    const node = document.getElementById('legend-' + eid);
    if (!node) return;
    const compact = innerHeight < 540 && innerWidth > innerHeight;
    const nodeTop = parseFloat(node.style.top) - (compact ? 50 : 60);
    const top = compact ? Math.max(0, nodeTop + node.offsetHeight - viewport.clientHeight + 8) : 0;
    viewport.scrollTo({ left: Math.max(0, parseFloat(node.style.left) - viewport.clientWidth / 2), top, behavior: smooth ? behavior() : 'auto' });
  }
  function render(options) {
    const list = events();
    const snapshot = progressState(list, getUserProfile(getCurrentUsername()));
    currentId = snapshot.current || list.filter(ev => snapshot.states[ev.eid] === 'done').at(-1)?.eid || list[0].eid;
    const oldScroll = viewport.scrollLeft;
    const compact = innerHeight < 540 && innerWidth > innerHeight;
    const height = Math.max(compact ? 280 : 360, wrap.clientHeight);
    const width = STEP * (list.length - 1) + 240;
    const wave = [.82,.65,.4,.15,.46,.25,.18,.04,.35,.62,.78,.55];
    const points = list.map((_, i) => ({ x: 120 + i * STEP, y: (compact ? 100 : 116) + wave[i % wave.length] * Math.max(compact ? 25 : 60, height - 320) }));
    let d = 'M' + points[0].x + ' ' + points[0].y;
    points.slice(1).forEach((point, i) => {
      const prev = points[i];
      const mid = (prev.x + point.x) / 2;
      d += ` C${mid} ${prev.y},${mid} ${point.y},${point.x} ${point.y}`;
    });
    canvas.style.setProperty('width', width + 'px', 'important');
    canvas.style.setProperty('height', height + 'px', 'important');
    canvas.style.transform = 'none';
    canvas.setAttribute('data-keep-art', 'true');
    canvas.innerHTML = `<svg class="legend-path" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><path class="legend-path-shadow" d="${d}"/><path class="legend-path-gold" d="${d}"/><path class="legend-path-light" d="${d}"/></svg>` + list.map((ev, i) => {
      const state = snapshot.states[ev.eid];
      const p = points[i];
      const statusIcon = state === 'done' ? icon('check') : state === 'locked' ? icon('lock') : state === 'current' ? '<span aria-hidden="true">◆</span>' : '';
      const era = i === 0 || ev.era !== list[i - 1].era ? `<span class="legend-era">${escapeHtml(ev.era)}</span>` : '';
      return `<button type="button" id="legend-${ev.eid}" class="legend-node is-${state}" data-event="${ev.eid}" data-state="${state}" style="left:${p.x}px;top:${p.y}px" aria-label="${i + 1}. ${escapeHtml(ev.data.title)} — ${STATUS[state]}" ${state === 'current' ? 'aria-current="step"' : ''} aria-disabled="${state === 'locked'}">${era}<span class="legend-medallion">${art(ev.eid)}<span class="legend-number">${i + 1}</span>${statusIcon ? `<span class="legend-status">${statusIcon}</span>` : ''}</span><span class="legend-label">${escapeHtml(ev.data.title)}</span><span class="legend-year">${escapeHtml(ev.data.yr)}</span></button>`;
    }).join('');
    document.getElementById('legend-progress').textContent = snapshot.completed + ' / ' + list.length + ' màn hoàn thành';
    document.getElementById('path-counter').textContent = list.length + ' câu chuyện · Kéo hoặc vuốt để khám phá';
    document.getElementById('path-nav').style.display = 'flex';
    document.getElementById('path-prev').style.display = 'none';
    document.getElementById('path-next').style.display = 'none';
    syncMotion();
    requestAnimationFrame(() => {
      if (options?.preserveScroll) viewport.scrollLeft = oldScroll;
      else focusEvent(currentId, false);
      updateArrows();
    });
  }
  function closeDetail() {
    if (dialog.open) dialog.close();
    selectedId = null;
  }
  function showDetail(eid) {
    const ev = EVS[eid];
    if (!ev || ev.cat !== 'myth') return;
    if (ev.locked) {
      toast('Sự kiện này chưa mở khóa.');
      return;
    }
    const state = progressState(events(), getUserProfile(getCurrentUsername())).states[eid];
    selectedId = eid;
    dialog.querySelector('.legend-detail-art').innerHTML = art(eid);
    document.getElementById('legend-detail-status').textContent = STATUS[state];
    document.getElementById('legend-detail-title').textContent = ev.title;
    document.getElementById('legend-detail-year').textContent = ev.yr;
    document.getElementById('legend-detail-story').textContent = ev.story || '';
    const explore = document.getElementById('legend-explore');
    explore.hidden = !window.AdventureEntry?.supports(eid);
    explore.onclick = () => { closeDetail(); AdventureEntry.enter(eid); };
    document.getElementById('legend-start').textContent = !explore.hidden ?
      (state === 'done' ? 'Chơi lại · Học qua video' : 'Học qua video') :
      (state === 'done' ? 'Chơi lại câu chuyện' : 'Bắt đầu câu chuyện');
    document.getElementById('legend-detail-note').textContent = freeLeft === 99 ? 'Lượt chơi không giới hạn' : 'Lượt chơi hiện có: ' + getDisplayFreeLeft(freeLeft);
    focusEvent(eid, true);
    if (!dialog.open) dialog.showModal();
  }
  canvas.addEventListener('click', event => {
    if (curCat !== 'myth' || Date.now() < suppressClickUntil) return;
    const node = event.target.closest('[data-event]');
    if (node) showDetail(node.dataset.event);
  });
  viewport.addEventListener('scroll', () => { if (curCat === 'myth') updateArrows(); }, { passive: true });
  viewport.addEventListener('keydown', event => {
    if (curCat !== 'myth' || event.target !== viewport) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); scroll(event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); viewport.scrollTo({ left: event.key === 'Home' ? 0 : viewport.scrollWidth, behavior: behavior() });
    }
  });
  viewport.addEventListener('pointerdown', event => {
    if (curCat !== 'myth' || event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, left: viewport.scrollLeft, moved: false };
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const delta = event.clientX - drag.x;
    if (!drag.moved && Math.abs(delta) > 7) {
      drag.moved = true;
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add('is-dragging');
    }
    if (drag.moved) {
      event.preventDefault();
      viewport.scrollLeft = drag.left - delta;
    }
  });
  function endDrag() {
    if (!drag) return;
    if (drag.moved) suppressClickUntil = Date.now() + 250;
    if (viewport.hasPointerCapture(drag.id)) viewport.releasePointerCapture(drag.id);
    viewport.classList.remove('is-dragging');
    drag = null;
  }
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener('lostpointercapture', () => { drag = null; viewport.classList.remove('is-dragging'); });
  window.addEventListener('pointerup', endDrag);
  document.getElementById('legend-close').addEventListener('click', closeDetail);
  dialog.addEventListener('click', event => { if (event.target === dialog && (event.clientX < dialog.getBoundingClientRect().left || event.clientX > dialog.getBoundingClientRect().right || event.clientY < dialog.getBoundingClientRect().top || event.clientY > dialog.getBoundingClientRect().bottom)) closeDetail(); });
  document.getElementById('legend-start').addEventListener('click', () => {
    const eid = selectedId;
    if (!eid || EVS[eid]?.locked) return;
    closeDetail();
    if (freeLeft <= 0 && freeLeft !== 99) { go('pay', ''); return; }
    openEv(eid);
  });
  document.getElementById('legend-center').addEventListener('click', () => focusEvent(currentId, true));
  document.getElementById('legend-motion').addEventListener('click', () => {
    motionSetting = lightEffects() ? 'full' : 'light';
    try { localStorage.setItem('temporal_map_motion', motionSetting); } catch (_) {}
    syncMotion();
  });
  motionQuery.addEventListener('change', syncMotion);
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (root.classList.contains('active') && curCat === 'myth') render(); }, 150);
  });
  window.addEventListener('journey-progress-updated', () => {
    if (root.classList.contains('active') && curCat === 'myth') render({ preserveScroll: true });
  });
  // Distinct navigation icons; excluded from the legacy logo substitution pass.
  document.querySelectorAll('#s-map .bni-ic').forEach((el, i) => { el.innerHTML = icon(['map','book','craft'][i]); });
  document.querySelector('#s-map .stat-row').setAttribute('data-keep-art', 'true');
  document.querySelectorAll('#s-map .chip').forEach((el, i) => { el.insertAdjacentHTML('afterbegin', icon(i ? 'coin' : 'star')); });
  window.JourneyMap = { render, scroll, updateArrows, progressState, icon, closeDetail };
})();

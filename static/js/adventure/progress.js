import { prepareStudy, chapterStep, recordStudy } from './study.js';
// The guest ledger lives in the existing profile, including the single reward marker.
export async function progress(c, signal) {
  const guest = window.temporalGuest?.isActive(),
    device =
      !guest &&
      window.TEMPORAL_STATIC_HOST &&
      !window.TEMPORAL_API_BASE &&
      !window.TEMPORAL_SHEETS_CHAPTER,
    localMode = guest || device,
    guestKey = 'temporal.adv.' + c.id,
    key = device ? guestKey + '.user.' + encodeURIComponent(window.getCurrentUsername()) : guestKey;
  const local = () => JSON.parse(localStorage.getItem(key) || 'null');
  const initial = () => ({
    id: c.id,
    sid: crypto.randomUUID?.() || String(Date.now()),
    avatar: null,
    task: 0,
    pos: c.spawn,
    accepted: false,
    viewed: false,
    watched: 0,
    ranges: [],
    found: [],
    attempts: 0,
    completed: false,
    earned: 0,
    cards: [],
  });
  const state = (localMode && local()) || initial();
  prepareStudy(state);
  const candidate = !guest && JSON.parse(localStorage.getItem(guestKey) || 'null');
  let pending = Promise.resolve();
  const profile = () => window.getUserProfile(window.getCurrentUsername());
  const token = sessionStorage.getItem('to_token') || localStorage.getItem('token');
  async function run(cmd) {
    if (!localMode) {
      const payload = { ...cmd, sid: state.sid };
      let result;
      if (window.temporalGasAdventure) result = await window.temporalGasAdventure(c.id, payload);
      else {
        const r = await fetch('/api/adventure/' + c.id, {
          method: 'POST',
          body: JSON.stringify(payload),
          keepalive: true,
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        });
        if (r.status === 401) throw Error('Phiên đã hết hạn. Hãy đăng nhập lại.');
        if (!(r.headers.get('content-type') || '').includes('json'))
          throw Error('Máy chủ chưa hỗ trợ lưu nhập vai. Bạn có thể chơi bằng hồ sơ khách.');
        result = await r.json();
        if (!r.ok)
          throw Error(
            typeof result.detail === 'string'
              ? result.detail
              : 'Chưa lưu được tiến độ. Vui lòng thử lại.',
          );
      }
      if (!result.state) throw Error('Cần cập nhật máy chủ để dùng chế độ nhập vai.');
      Object.assign(state, result.state);
      if (!signal.aborted && state.completed) {
        window.xp = result.xp;
        window.syncHud();
        const pr = profile();
        pr.event_progress ||= {};
        pr.event_progress[c.id] = {
          completed: true,
          lastType: 'complete',
          time: new Date().toISOString(),
        };
        if (result.awarded) window.checkAuth();
      }
      return;
    }
    if (guest && !window.temporalGuest.isActive()) throw Error('Hồ sơ đã thay đổi. Hãy tải lại.');
    if (cmd.pos) state.pos = cmd.pos;
    switch (cmd.action) {
      case 'start':
        state.avatar = cmd.avatar;
        state.task = Math.max(state.task, 1);
        break;
      case 'accept':
        state.accepted = true;
        state.task = Math.max(state.task, 2);
        break;
      case 'study':
        recordStudy(c, state, cmd, Date.now());
        break;
      case 'play':
        if (!state.viewed && chapterStep(c, state).id !== 'film')
          throw Error('Hãy hoàn thành gia phả trước.');
        break;
      case 'pulse':
        if (!state.accepted || state.viewed || chapterStep(c, state).id !== 'film') break;
        state.watched = Math.max(state.watched, cmd.watched);
        state.ranges = [[0, state.watched]];
        if (cmd.ended && state.watched >= c.video.duration - c.video.tolerance) {
          state.viewed = true;
          state.task = 3;
        }
        break;
      case 'answer':
        if (
          chapterStep(c, state).id !== 'final' ||
          !state.viewed ||
          state.found.length !== c.items.length ||
          Math.hypot(state.pos[0] - c.places.temple.at[0], state.pos[1] - c.places.temple.at[1]) >
            c.reach + 0.02
        )
          throw Error('Hãy hoàn thành các thử thách tại đền.');
        state.attempts++;
        if (cmd.choice === c.quiz.correct) {
          const pr = device ? {} : profile();
          const prior =
            state.legacy?.completed ||
            pr.event_progress?.[c.id]?.completed ||
            pr.journal?.some((j) => j.eventId === c.id && j.type === 'story' && j.xpDelta > 0);
          const award = prior ? 0 : c.xp;
          // recordPlay persists separately in the old handler. Stage it here so log() saves all at once.
          if (!device && award) pr.played[c.category] = (pr.played[c.category] || 0) + 1;
          if (!device)
            window.awardXp(award, {
              type: 'complete',
              title: c.title,
              details: 'Nhập vai · Khôi phục ký ức',
              category: c.category,
              eventId: c.id,
            });
          state.study.finishedAt = Date.now();
          Object.assign(state, {
            completed: true,
            earned: award,
            task: 5,
            cards: c.cards.map((k) => k.name),
          });
        }
    }
    localStorage.setItem(key, JSON.stringify(state));
  }
  function send(action, params = {}) {
    const job = pending.then(() => run({ action, ...params }));
    pending = job.catch(() => {});
    return job;
  }
  await send('load');
  return {
    state,
    send,
    guest,
    device,
    importable: !state.avatar && candidate?.avatar ? candidate : null,
  };
}
// Only aggregate counters and the last game step are kept on this device.
export function analytics(id) {
  const k = 'temporal.measures.' + id;
  return (label, amount = 1) => {
    try {
      const d = JSON.parse(localStorage.getItem(k) || '{}');
      d[label] = (d[label] || 0) + amount;
      localStorage.setItem(k, JSON.stringify(d));
    } catch {}
  };
}

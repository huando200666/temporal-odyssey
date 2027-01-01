// The guest ledger lives in the existing profile, including the single reward marker.
export async function progress(c, signal) {
  const guest = window.temporalGuest?.isActive(),
    key = 'temporal.adv.' + c.id;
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
  const state = (guest && local()) || initial();
  const candidate = !guest && local();
  let pending = Promise.resolve();
  const profile = () => window.getUserProfile(window.getCurrentUsername());
  const token = sessionStorage.getItem('to_token') || localStorage.getItem('token');
  async function run(cmd) {
    if (!guest) {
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
    if (!window.temporalGuest.isActive()) throw Error('Hồ sơ đã thay đổi. Hãy tải lại.');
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
      case 'pulse':
        if (!state.accepted || state.viewed) break;
        state.watched = Math.max(state.watched, cmd.watched);
        state.ranges = [[0, state.watched]];
        if (cmd.ended && state.watched >= c.video.duration - c.video.tolerance) {
          state.viewed = true;
          state.task = 3;
        }
        break;
      case 'collect':
        if (!state.viewed || !c.items.some((i) => i.id === cmd.item))
          throw Error('Hãy xem hết phim trước khi thu thập.');
        if (!state.found.includes(cmd.item)) state.found.push(cmd.item);
        if (state.found.length === c.items.length) state.task = Math.max(state.task, 4);
        break;
      case 'answer':
        if (state.completed || !state.viewed || state.found.length !== c.items.length) break;
        state.attempts++;
        if (cmd.choice === c.quiz.correct) {
          const pr = profile();
          const prior =
            pr.event_progress?.[c.id]?.completed ||
            pr.journal.some((j) => j.eventId === c.id && j.type === 'story' && j.xpDelta > 0);
          const award = prior ? 0 : c.xp;
          // recordPlay persists separately in the old handler. Stage it here so log() saves all at once.
          if (award) pr.played[c.category] = (pr.played[c.category] || 0) + 1;
          window.awardXp(award, {
            type: 'complete',
            title: c.title,
            details: 'Nhập vai · Khôi phục ký ức',
            category: c.category,
            eventId: c.id,
          });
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
  return { state, send, guest, importable: !state.avatar && candidate?.avatar ? candidate : null };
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

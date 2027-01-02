// Pure state transitions. This module is also embedded in the Sheets adapter.
export function prepareStudy(s) {
  if (!s.study) {
    if (s.completed || s.found.length) {
      s.legacy = {
        completed: s.completed,
        found: s.found.slice(),
        cards: s.cards.slice(),
        earned: s.earned,
      };
      s.completed = false;
      s.found = [];
      s.cards = [];
      s.earned = 0;
      s.attempts = 0;
    }
    s.study = { answers: {}, finishedAt: 0, version: 2 };
  }
  return s.study;
}
export function destination(c, id) {
  return [c.npc, ...c.items, ...Object.values(c.places)].find((o) => o.id === id);
}
export function chapterStep(c, s) {
  if (s.completed) return { id: 'done', at: 'temple', name: 'Hành trình đã hoàn thành', keys: [] };
  if (!s.accepted) return { id: 'welcome', at: c.npc.id, name: 'Gặp Người giữ ký ức', keys: [] };
  const answers = s.study.answers;
  for (const step of c.plan) {
    if (step.kind === 'movie' && !s.viewed) return step;
    const key = step.keys.find(
      (k) => !answers[k] || (step.id !== 'pre' && answers[k].last !== c.questions[k].correct),
    );
    if (key) return { ...step, key };
  }
  return { id: 'final', at: 'temple', name: 'Lời hẹn núi biển', keys: [] };
}
export function recordStudy(c, s, cmd, now) {
  const step = chapterStep(c, s);
  const q = c.questions[cmd.key],
    review = c.reviews.find((r) => r.keys.includes(cmd.key));
  const target = destination(c, step.at);
  if (!q || !Number.isInteger(cmd.choice) || cmd.choice < 0 || cmd.choice >= q.choices.length)
    throw Error('Lựa chọn không hợp lệ.');
  if (review) {
    if (!s.completed || now < s.study.finishedAt + 86400000 * review.day)
      throw Error('Chưa tới mốc ôn tập.');
  } else if (
    cmd.key !== step.key ||
    Math.hypot(s.pos[0] - target.at[0], s.pos[1] - target.at[1]) > c.reach + 0.02
  )
    throw Error('Hãy đến đúng điểm nhiệm vụ.');
  const log = s.study.answers;
  const item = log[q.id] || (log[q.id] = { first: cmd.choice, count: 0 });
  item.last = cmd.choice;
  item.count++;
  if (
    !review &&
    chapterStep(c, s).id !== step.id &&
    c.items.some((x) => x.id === step.id) &&
    !s.found.includes(step.id)
  ) {
    s.found.push(step.id);
    if (s.found.length === c.items.length) s.task = 4;
  }
}
export function assessment(c, s) {
  const log = s.study.answers;
  function points(id, attempt) {
    return c.plan
      .find((x) => x.id === id)
      .keys.reduce((total, k) => {
        const q = c.questions[k];
        return total + (log[k]?.[attempt] === q.correct ? c.groups[q.group][1] : 0);
      }, 0);
  }
  const missed = Object.keys(log).filter((k) => log[k].first !== c.questions[k].correct);
  return {
    before: points('pre', 'first'),
    after: points('post', 'first'),
    practice: points('post', 'last'),
    missed,
  };
}
export function inventory(c, s) {
  return [
    ...c.items.filter((o) => s.found.includes(o.id)).map((x) => ({ ...x, name: 'Mảnh · ' + x.name })),
    ...(s.completed ? [...c.cards, { name: 'Huy hiệu Nhà du hành nguồn cội', source: 'GAME' }] : []),
  ];
}

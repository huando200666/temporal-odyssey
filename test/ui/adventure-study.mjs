import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chapterStep,
  prepareStudy,
  assessment,
  recordStudy,
  inventory,
  destination,
} from '../../static/js/adventure/study.js';
import { nextReview } from '../../static/js/adventure/notebook.js';
const c = JSON.parse(readFileSync(new URL('../../static/js/adventure/laclong.json', import.meta.url)));
const s = { found: [], cards: [], pos: c.spawn, accepted: true };
prepareStudy(s);
const at = 1730000000000;
const answer = (key, wrong = false, when = at) => {
  const q = c.questions[key];
  recordStudy(c, s, { key, choice: wrong ? (q.correct + 1) % q.choices.length : q.correct }, when);
};
assert.throws(() => answer('a3'));
assert.throws(() => answer('p0'));
for (const p of c.plan) {
  s.pos = destination(c, p.at).at;
  assert.equal(chapterStep(c, s).id, p.id);
  if (p.kind === 'movie') {
    assert.throws(() => answer('e1'));
    s.viewed = true;
  }
  for (const key of p.keys) {
    assert.equal(chapterStep(c, s).key, key);
    const wrong = key === 'p0' || key === 'a3';
    answer(key, wrong);
    if (wrong && p.id !== 'pre') {
      assert.equal(chapterStep(c, s).key, key);
      answer(key);
    }
  }
}
assert.equal(chapterStep(c, s).id, 'final');
assert.deepEqual(assessment(c, s), { before: 75, after: 75, practice: 100, missed: ['p0', 'a3'] });
assert.equal(inventory(c, s).length, 3);
s.completed = true;
s.study.finishedAt = at;
assert.equal(inventory(c, s).length, 8);
for (const r of c.reviews) {
  const when = at + r.day * 86400000;
  assert.throws(() => answer(r.keys[0], false, when - 1));
  const priority = c.questions[r.keys.at(-1)].source;
  const old = Object.keys(s.study.answers).find((k) => c.questions[k].source === priority);
  if (old) {
    const copy = structuredClone(s);
    copy.study.answers = { [old]: { first: -1 } };
    assert.equal(nextReview(c, copy, r.day), r.keys.at(-1));
  }
  for (let i = 0; i < r.keys.length; i++) answer(nextReview(c, s, r.day), false, when);
  assert.equal(nextReview(c, s, r.day), undefined);
}
const legacy = { completed: true, earned: 25, cards: ['a'], found: ['eggs'] };
prepareStudy(legacy);
assert.equal(legacy.completed, false);
assert.equal(legacy.legacy.earned, 25);
console.log('PASS route, scoring, retry, review dates, missed topics, collection and legacy snapshot');

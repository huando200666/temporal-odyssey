// In-memory Sheets service double. No network calls or account credentials.
const vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const ctx = { Utilities: { getUuid: () => 'one' }, SpreadsheetApp: { flush() {} }, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('gas/Code.gs', 'utf8'), ctx);
const user = ['pilot', '', '', 120, 5, false, '{}', '', '', ''],
  headers = [],
  journal = [];
const users = {
  getRange(row, col, rows, width) {
    const data = row === 1 ? headers : user;
    return {
      getValue: () => data[col - 1],
      setValue: (v) => (data[col - 1] = v),
      getValues: () => [data.slice(col - 1, col - 1 + width)],
      setValues: (v) => data.splice(col - 1, width, ...v[0]),
    };
  },
};
const ss = { getSheetByName: () => users };
ctx.findUserRow_ = () => ({ rowIndex: 2, user: { xp: user[3], played: JSON.parse(user[6]) } });
ctx.appendJournal_ = (_, name, e) => journal.push(e);
ctx.getEventProgress_ = () => ({});
ctx.getUserJournal_ = () => journal;
const config = ctx.ADVENTURE_LEVELS_.laclong;
assert.equal(JSON.stringify(config), JSON.stringify(require('../../static/js/adventure/laclong.json')));
function run(action, more = {}) {
  return ctx.handleAdventure_(ss, 'pilot', {
    stage: 'laclong',
    command: { action, sid: 'one', ...more },
  }).data;
}
let now = 100000;
ctx.Date = class extends Date {
  static now() {
    return now;
  }
};
run('load');
run('start', { avatar: 'female' });
run('accept', { pos: [0, 3] });
run('play');
assert.throws(() => run('pulse', { watched: 189, ended: true }));
assert.throws(() => run('collect', { pos: [0, -12], item: 'eggs' }));
for (let i = 4; i < 189; i += 4) {
  now += 4000;
  run('pulse', { watched: i });
}
now += 1300;
run('pulse', { watched: 189.219, ended: true });
for (const t of config.items) run('collect', { pos: t.at, item: t.id });
assert.equal(run('answer', { pos: [0, 3], choice: 1 }).awarded, 0);
assert.equal(run('answer', { choice: 0 }).awarded, 25);
assert.equal(run('answer', { choice: 0 }).awarded, 0);
assert.equal(journal.length, 1);
assert.equal(user[3], 145);
assert.equal(user[4], 5);
console.log('PASS GAS transitions and retry with Sheets fixture');

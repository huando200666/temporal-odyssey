// Update the read-only level table used by Apps Script before deploying Code.gs.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const levels = {};
for (const id of ['laclong']) {
  const c = require(path.join(root, 'static/js/adventure', id + '.json'));
  levels[id] = c;
}
const file = path.join(root, 'gas/Code.gs');
const src = fs.readFileSync(file, 'utf8').split('// GENERATED ADVENTURE LEVELS')[0].trimEnd();
fs.writeFileSync(
  file,
  src +
    '\n\n// GENERATED ADVENTURE LEVELS\nvar ADVENTURE_LEVELS_ = ' +
    JSON.stringify(levels, null, 2) +
    ';\n' +
    fs.readFileSync(path.join(root, 'static/js/adventure/study.js'), 'utf8').replace(/^export /gm, ''),
);

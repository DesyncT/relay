const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { snapName, prune } = require('./snapshot');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snap-')), tag = 'p.autopilot-', t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
const times = [t0 + 100, t0 + 107, t0 + 900, t0 + 1007, t0 + 1100, t0 + 2005]; // same-second and 7-vs-100 ms cases
for (const t of times) fs.mkdirSync(path.join(dir, snapName(tag, t)));
fs.mkdirSync(path.join(dir, 'other'));
prune(dir, tag, 5);
const left = fs.readdirSync(dir).filter((n) => n.startsWith(tag)).sort();
assert.deepEqual(left, times.slice(1).map((t) => snapName(tag, t)).sort(), 'oldest removed, newest five kept');
assert.ok(fs.existsSync(path.join(dir, 'other')));
console.log('test-snapshot ok');

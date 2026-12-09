// Route/ask fixtures against the readers: node demo-ui/test-route-fixtures.js
// fixtures/route-answers.json: 15 real answers + made-up ones (tolerant = what Flow.markers must return). ask-answers.json: [ask-user] cases for turn.js isAsk (checked when it exists).
const assert = require('assert'), Flow = require('./flow.js'), cases = require('./fixtures/route-answers.json'), asks = require('./fixtures/ask-answers.json');
const flows = [{ id: 'abc123', from: 'a', to: 'b' }, { id: 'def456', from: 'a', to: 'c' }, { id: 'rv1', from: 'a', to: 'd', condition: 'Reviewer' }];
assert.strictEqual(cases.filter((c) => c.kind === 'real').length, 15, '15 real answers');
assert(cases.filter((c) => c.kind === 'synthetic').length >= 20, 'made-up cases');
const pend = [];
for (const c of cases) {
  const got = [...new Set(Flow.markers(c.text, false, flows))];
  if (c.kind === 'real') { for (const id of c.strict) assert(got.includes(id), c.name + ': tolerant reader keeps every route the strict one found'); continue; }
  if (c.pending) { if (JSON.stringify(got) !== JSON.stringify(c.tolerant)) { pend.push(c.name); continue; } }
  assert.deepStrictEqual(got, [...new Set(c.tolerant)], c.name + (c.note ? ' (' + c.note + ')' : ''));
}
let askNote = 'isAsk not present yet';
try { const { isAsk } = require('../turn'); if (typeof isAsk === 'function') { for (const a of asks) assert.strictEqual(!!isAsk(a.text).ask, a.ask, 'ask: ' + a.name); askNote = 'isAsk checked'; } } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
console.log('test-route-fixtures ok' + (pend.length ? ', PENDING in flow.js: ' + pend.join(',') : '') + ' (' + askNote + ')');

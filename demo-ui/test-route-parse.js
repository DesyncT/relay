// Tolerant @route reading, arrow labels, stable ids, boss directives: node demo-ui/test-route-parse.js
const assert = require('assert'), Flow = require('./flow.js');
const fl = [{ id: 'x1', from: 'a', to: 'b', condition: 'The review passed' }, { id: 'x2', from: 'a', to: 'c', condition: 'It failed' }];
const m = (t, f = fl) => Flow.markers(t, false, f);
assert.deepStrictEqual(m('done\n@route x1'), ['x1']);
for (const t of ['@route: x1', '@route=x1', '**@route** `x1`', '> @route "x1".', '  @route   x1  ', '- @route x1']) assert.deepStrictEqual(m(t), ['x1'], t);
assert.deepStrictEqual(m('@route x1, x2'), ['x1', 'x2']);
assert.deepStrictEqual(m('@route The review passed'), ['x1'], 'condition text as label');
assert.deepStrictEqual(m('@route it FAILED.'), ['x2'], 'label is case-insensitive');
assert.deepStrictEqual(m('@route none'), ['none']);
assert.deepStrictEqual(m('```\n@route x1\n```'), [], 'fenced is ignored');
assert.deepStrictEqual(m('@route-for a x1'), [], '@route-for is not a route');
assert.deepStrictEqual(m('@route'), [], 'empty marker is no decision');
assert.strictEqual(Flow.clean('hi\n@route: x1\nbye'), 'hi\nbye');
assert(Flow.decided('@route: The review passed', fl, 'a') && Flow.decided('@route none', fl, 'a') && !Flow.decided('@route nope', fl, 'a') && !Flow.decided('all good', fl, 'a'));
// onDone routes on a label exactly like on an id
const st = { fwd: {}, pend: {} }, out = Flow.onDone(st, fl, 'a', 1, 'ok\n@route The review passed', () => 'A', () => false, 'g');
assert.deepStrictEqual(out.map(o => o.to), ['b']);
assert.strictEqual(Flow.stableId('a', 'b'), Flow.stableId('a', 'b')); assert.notStrictEqual(Flow.stableId('a', 'b'), Flow.stableId('b', 'a'));
assert.deepStrictEqual(Flow.directives('ok\n@route-for chat9 x2\n```\n@route-for no x1\n```\n**@answer-for chat9** use blue', 'route-for'), [{ sid: 'chat9', value: 'x2' }]);
assert.deepStrictEqual(Flow.directives('@answer-for chat9: use blue', 'answer-for'), [{ sid: 'chat9', value: 'use blue' }]);
console.log('route parse ok');
// readRoute contract
{ const A = [{ id: 'x1', from: 'a', to: 'b', condition: 'passed', toName: 'Reviewer' }, { id: 'x2', from: 'a', to: 'c', toName: 'Dev' }];
  assert.deepStrictEqual(Flow.readRoute('ok\n@route x1', A), { ids: ['x1'], via: 'id', raw: '@route x1' });
  assert.strictEqual(Flow.readRoute('@route Reviewer', A).via, 'name'); assert.deepStrictEqual(Flow.readRoute('@route Dev', A).ids, ['x2']);
  assert.strictEqual(Flow.readRoute('@route `none`.', A).via, 'none'); assert.strictEqual(Flow.readRoute('all done', A).via, 'missing');
  assert.strictEqual(Flow.readRoute('```\n@route x1\n```', A).via, 'missing'); assert.strictEqual(Flow.readRoute('@route bogus', A).via, 'missing'); assert.strictEqual(Flow.readRoute('cut off mid-sen', A).via, 'missing'); console.log('readRoute ok'); }

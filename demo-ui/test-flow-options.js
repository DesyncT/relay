// node demo-ui/test-flow-options.js : off / max / wait / delay / hold / resetCounts (no provider calls)
const assert = require('assert'), Flow = require('./flow.js');
const name = id => id.toUpperCase(), sink = id => id.startsWith('o:'), fresh = () => ({ fwd: {}, pend: {} });
let n = 0; const go = (st, fl, src, text = 'x') => Flow.onDone(st, fl, src, ++n, text, name, sink);

// off: delivers nothing, and is not waited for by a join
let st = fresh(), fl = [{ id: 1, from: 'a', to: 'b', off: true }];
assert.deepStrictEqual(go(st, fl, 'a'), []);
fl = [{ id: 1, from: 'a', to: 'c' }, { id: 2, from: 'b', to: 'c', off: true }];
assert.strictEqual(go(fresh(), fl, 'a').length, 1, 'off source is not awaited');

// max: fires N times, then is capped and listed in .capped
st = fresh(); fl = [{ id: 7, from: 'a', to: 'b', max: 2 }];
assert.strictEqual(go(st, fl, 'a').length, 1); assert.strictEqual(go(st, fl, 'a').length, 1);
let r = go(st, fl, 'a'); assert.deepStrictEqual([...r], []); assert.deepStrictEqual(r.capped, [7]); assert.strictEqual(st.count[7], 2);
assert.deepStrictEqual(go(st, [{ id: 8, from: 'a', to: 'b' }], 'a').capped, [], 'capped is always present');
assert.strictEqual(go(fresh(), [{ id: 1, from: 'a', to: 'b', max: 500 }], 'a').length, 1, 'max above 100 clamps, still fires');

// old arrows: exact old shape, no delay key, no count growth issues
st = fresh(); fl = [{ id: 1, from: 'a', to: 'b' }];
assert.deepStrictEqual(go(st, fl, 'a', 'hi'), [{ to: 'b', text: 'Input from A:\nhi', src: 'a' }]);
for (let i = 0; i < 30; i++) assert.strictEqual(go(st, fl, 'a').length, 1, 'no cap without max');

// wait: 'each' runs once per source instead of joining
fl = [{ id: 1, from: 'a', to: 'c', wait: 'each' }, { id: 2, from: 'b', to: 'c', wait: 'each' }]; st = fresh();
assert.strictEqual(go(st, fl, 'a', 'one')[0].text, 'Input from A:\none'); assert.strictEqual(go(st, fl, 'b', 'two')[0].text, 'Input from B:\ntwo');
assert.deepStrictEqual(st.pend, {});

// delay: passed along, clamped
assert.strictEqual(go(fresh(), [{ id: 1, from: 'a', to: 'b', delay: 30 }], 'a')[0].delay, 30);
assert.strictEqual(go(fresh(), [{ id: 1, from: 'a', to: 'b', delay: 99999 }], 'a')[0].delay, 3600);
assert.ok(!('delay' in go(fresh(), [{ id: 1, from: 'a', to: 'b', delay: 0 }], 'a')[0]));

// hold / release keep order
st = fresh(); fl = [{ id: 1, from: 'a', to: 'b' }, { id: 2, from: 'a', to: 'c' }];
Flow.hold(st, 'P');
const gp = (st, fl, src, t, pid) => Flow.onDone(st, fl, src, ++n, t, name, sink, '', pid);
assert.deepStrictEqual([...gp(st, fl, 'a', 'p1', 'P')], []); assert.deepStrictEqual([...gp(st, fl, 'a', 'p2', 'P')], []);
assert.strictEqual(gp(st, fl, 'a', 'q', 'Q').length, 2, 'other project keeps running');
r = Flow.release(st, 'P'); assert.deepStrictEqual(r.map(m => m.to + ':' + m.text.slice(-2)), ['b:p1', 'c:p1', 'b:p2', 'c:p2']);
assert.deepStrictEqual(Flow.release(st, 'P'), []); assert.strictEqual(go(st, fl, 'a').length, 2, 'delivers normally after release');

// resetCounts clears caps
st = fresh(); fl = [{ id: 7, from: 'a', to: 'b', max: 1 }]; go(st, fl, 'a'); assert.deepStrictEqual(go(st, fl, 'a').capped, [7]);
Flow.resetCounts(st); assert.strictEqual(go(st, fl, 'a').length, 1);

// review gate still applies with off / max / wait set
const gate = (extra = {}) => [
  { id: 'd', from: 'dev', to: 'r1', gate: { factory: 'f', stage: 'dev' }, ...extra },
  { id: 'p1', from: 'r1', to: 'r2', condition: 'ok', gate: { factory: 'f', stage: 'first-pass' }, ...extra },
  { id: 'f1', from: 'r1', to: 'dev', condition: 'bad', gate: { factory: 'f', stage: 'first-fail' }, ...extra },
  { id: 'p2', from: 'r2', to: 'o:1', condition: 'ok', gate: { factory: 'f', stage: 'second-pass' }, ...extra },
];
for (const extra of [{}, { max: 5 }, { wait: 'each' }]) {
  st = fresh(); fl = gate(extra);
  assert.strictEqual(go(st, fl, 'dev').length, 1);
  assert.strictEqual(go(st, fl, 'r1', '@route p1').length, 1);
  assert.strictEqual(go(st, fl, 'r2', '@route p2').length, 1);
}
st = fresh(); fl = gate({ off: true }); assert.deepStrictEqual([...go(st, fl, 'dev')], []);
assert.deepStrictEqual([...go(st, fl, 'r1', '@route p1')], [], 'off gate arrows deliver nothing and do not skip review');
console.log('flow options ok');

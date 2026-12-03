// node demo-ui/test-flow.js : forwarding logic in isolation (no provider calls)
const assert = require('assert'), Flow = require('./flow.js');
const name = (id) => id.toUpperCase(), sink = (id) => id.startsWith('o:'), fresh = () => ({ fwd: {}, pend: {} });
// single arrow: prefixed, forwarded once
let st = fresh(), fl = [{ id: 1, from: 'a', to: 'b' }];
assert.deepStrictEqual(Flow.onDone(st, fl, 'a', 10, 'hi', name, sink), [{ to: 'b', text: 'Input from A:\nhi', src: 'a' }]);
assert.deepStrictEqual(Flow.onDone(st, fl, 'a', 10, 'hi', name, sink), [], 'same turn is not forwarded twice');
assert.strictEqual(Flow.onDone(st, fl, 'a', 11, 'again', name, sink).length, 1, 'a new turn is forwarded');
// no arrows from src
assert.deepStrictEqual(Flow.onDone(fresh(), fl, 'z', 1, 'x', name, sink), []);
// wait for all: send once, combined, only when every source is done
st = fresh(); fl = [{ id: 1, from: 'a', to: 'c' }, { id: 2, from: 'b', to: 'c' }];
assert.deepStrictEqual(Flow.onDone(st, fl, 'a', 1, 'one', name, sink), []);
assert.deepStrictEqual(Flow.onDone(st, fl, 'a', 1, 'one', name, sink), [], 'dup while waiting');
const r = Flow.onDone(st, fl, 'b', 2, 'two', name, sink);
assert.deepStrictEqual(r, [{ to: 'c', text: 'Input from A:\none\n\nInput from B:\ntwo', src: 'b' }]);
assert.deepStrictEqual(st.pend, {}, 'pending cleared after send');
assert.deepStrictEqual(Flow.onDone(st, fl, 'b', 3, 'two2', name, sink), [], 'next round waits again');
// sinks take every answer immediately, raw, even with several sources
st = fresh(); fl = [{ id: 1, from: 'a', to: 'o:1' }, { id: 2, from: 'b', to: 'o:1' }, { id: 3, from: 'a', to: 'c' }];
assert.deepStrictEqual(Flow.onDone(st, fl, 'a', 5, 'ans', name, sink), [{ to: 'o:1', text: 'ans', sink: true, src: 'a' }, { to: 'c', text: 'Input from A:\nans', src: 'a' }]);
// cycles and roots
fl = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }];
assert(Flow.cycles(fl, 'c', 'a') && Flow.cycles(fl, 'a', 'a') && !Flow.cycles(fl, 'a', 'c'));
assert.deepStrictEqual(Flow.roots(fl, ['a', 'b', 'c', 'd']), ['a', 'd']);
fl = [{ from: 'a', to: 'b' }, { from: 'c', to: 'b' }, { from: 'x', to: 'y' }];
assert.deepStrictEqual(Flow.components(fl).map((n) => n.sort()), [['a', 'b', 'c'], ['x', 'y']]);
// Natural-language conditions are evaluated by the source agent via explicit route markers.
fl = [{ id: 'pass', from: 'review', to: 'next', condition: 'Review passed', prompt: 'Ship the reviewed result.' }, { id: 'fail', from: 'review', to: 'fix', condition: 'Review failed', prompt: 'Fix every reported issue.' }];
assert.match(Flow.instructions(fl, 'review'), /Review passed/);
assert.match(Flow.instructions(fl, 'review'), /@route pass/);
assert.strictEqual(Flow.instructions(fl, 'other'), '');
assert.deepStrictEqual(Flow.onDone(fresh(), fl, 'review', 1, 'Looks good\n@route pass', name, sink), [{ to: 'next', text: 'Ship the reviewed result.\n\nInput from REVIEW:\nLooks good', src: 'review' }]);
assert.deepStrictEqual(Flow.onDone(fresh(), fl, 'review', 2, 'Needs changes\n@route fail', name, sink).map(x => x.to), ['fix']);
assert.deepStrictEqual(Flow.onDone(fresh(), fl, 'review', 3, 'Review passed', name, sink), [], 'no guessed routing without an explicit decision');
assert.deepStrictEqual(Flow.onDone(fresh(), fl, 'review', 4, 'Quoted example: @route pass', name, sink), [], 'inline examples cannot route');
assert.strictEqual(Flow.clean('Answer\n@route pass\n@route none'), 'Answer');
fl = [{ id: 'a', from: 'a', to: 'merge', condition: 'A wins' }, { id: 'b', from: 'b', to: 'merge', condition: 'B wins' }];
assert.strictEqual(Flow.onDone(fresh(), fl, 'a', 1, 'one\n@route a', name, sink).length, 1, 'conditional branches do not wait for an unselected branch');
console.log('flow logic ok');
// one-line visual fences must not swallow later route markers
assert.deepStrictEqual(Flow.markers('```steps [{"title":"a"}]```\n@route x1\n```\n@route no\n```'), ['x1']);

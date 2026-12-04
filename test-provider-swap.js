const assert = require('assert'), { swapFor, DEFAULT } = require('./provider-swap');
assert.equal(swapFor('claude-opus-5-5'), 'gpt-6.1-sol'); assert.equal(swapFor('claude-sonnet-5-5'), 'gpt-6-luna'); assert.equal(swapFor('claude-haiku-5-5'), 'gpt-6-astra');
for (const [a, b] of Object.entries(DEFAULT)) assert.equal(DEFAULT[b], a, 'round trip ' + a);
assert.equal(swapFor('unknown'), null); assert.equal(swapFor('claude-opus-5-5', { 'claude-opus-5-5': 'x' }), 'x', 'settings override');
console.log('test-provider-swap ok');
const A = require('./demo-ui/autoswitch.js'); assert.match(A.tip({ standIn: 'codex' }), /Codex is standing in/); assert.match(A.tip({ autoSwitch: true }), /switches to the other/);
const calls = []; const b = A.make('s1', { info: {}, call: async (...a) => calls.push(a), el: () => ({ setAttribute(k, v) { this[k] = v; } }) }); b.onclick().then(() => { assert.deepEqual(calls[0], ['sessions:update', 's1', { autoSwitch: true }]); console.log('autoswitch ok'); });

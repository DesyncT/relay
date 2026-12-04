const assert = require('assert'), m = require('./memory.js');
assert.deepEqual(m.bubbleRows({ bubbles: [{ id: 'a', name: 'Brand', items: [1, 2] }, { id: 'b' }] }), [{ id: 'a', name: 'Brand', count: 2 }, { id: 'b', name: 'Untitled', count: 0 }]);
assert.deepEqual(m.bubbleRows(null), []);
assert.equal(m.dropText({ name: 'Brand' }), '[vault: Brand] ');
// mount with a tiny fake DOM: refresh on vault:changed
const el = (t, c, txt) => ({ t, c, textContent: txt || '', kids: [], append(...k) { this.kids.push(...k); }, set textContent(v) { if (v === '') this.kids = []; this._t = v; }, get textContent() { return this._t; } });
let calls = 0, cb, vault = { bubbles: [] };
const host = el('div'); m.mount(host, { el, getVault: async () => (calls++, vault), openVault() {}, getJob: () => 'job', editJob() {}, fill() {}, on: (e, f) => { assert.equal(e, 'vault:changed'); cb = f; } });
(async () => { await new Promise((r) => setTimeout(r)); vault = { bubbles: [{ id: 'a', name: 'X' }] }; await cb(); assert.equal(calls, 2); console.log('check-memory ok'); })();

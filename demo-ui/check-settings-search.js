// Plain-Node check of the settings finder (fake DOM-free parts + a minimal DOM for go()). Run: node check-settings-search.js
const assert = require('assert'), S = require('./settings-search.js');
const top = (q) => S.find(q)[0]?.sel;
assert.strictEqual(top('mode'), '#set-defaultMode'); assert.strictEqual(top('turns'), '#set-maxTurns'); assert.strictEqual(top('effort'), '#set-defaultEffort'); assert.strictEqual(top('subagent effort'), '#spawn-effort');
assert.strictEqual(top('rules'), '#rule-shared'); assert.strictEqual(top('theme'), '[data-theme]'); assert.strictEqual(top('agent'), '#set-lead');
assert.deepStrictEqual(S.find('zzzz'), []); assert.deepStrictEqual(S.find('  '), []);
assert(S.find('dark')[0].sec === 'appearance', 'synonym match');
assert(!S.INDEX.some((e) => /Unsaved|prompt body/i.test(e.help)), 'no rule bodies indexed');
console.log('ok settings search: mode/turns/effort/rules/theme resolve, synonyms match, no-match is empty');

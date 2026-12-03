// node demo-ui/test-spawn.js : parser/strip/dedupe-key checks (extracts the helpers from app.js)
const src = require('fs').readFileSync(__dirname + '/app.js', 'utf8'), assert = require('assert');
const pick = (n) => src.split('\n').find((l) => l.startsWith('const ' + n + ' ='));
const { parseSpawns, stripSpawns, spawnKey } = new Function([pick('parseSpawns'), pick('stripSpawns'), pick('spawnKey'), 'return {parseSpawns,stripSpawns,spawnKey}'].join('\n'))();
const t = 'Sure.\n@spawn hello: say hello to the user\r\n@spawn b: do: a thing\nnot @spawn x: y\n@spawn : empty';
const r = parseSpawns(t);
assert.deepStrictEqual(r.map((x) => [x[0], x[1]]), [['hello', 'say hello to the user'], ['b', 'do: a thing']]);
assert.strictEqual(stripSpawns(t), 'Sure.\nnot @spawn x: y\n@spawn : empty');
assert.strictEqual(spawnKey('s', { at: 5 }, r[0][2]), 's:5:@spawn hello: say hello to the user');
console.log('spawn parser ok');

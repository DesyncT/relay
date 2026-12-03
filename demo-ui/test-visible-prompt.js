const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync(__dirname + '/app.js', 'utf8');
const line = src.split('\n').find(l => l.startsWith('const visibleUserText ='));
assert.ok(line, 'User messages need a display-only prompt filter');
const visibleUserText = new Function(line + '\nreturn visibleUserText;')();
const user = 'Make a factory with one developer and one reviewer.\nKeep this second line.';
const management = '\n\nRelay chat/factory management (current project only):\nUse one standalone line in your FINAL answer, outside code fences: @manage {}\nCurrent inventory: {}';
const arrows = '\n\nRelay arrow conditions (evaluate after completing this task):\n- Generated routing rules';
for (const suffix of [management, arrows, management + arrows, arrows + management]) {
  const raw = user + suffix;
  assert.equal(visibleUserText(raw), user);
  assert.equal(visibleUserText(raw.replace(/\n/g, '\r\n')), user.replace(/\n/g, '\r\n'));
  assert.ok(raw.endsWith(suffix), 'Stored prompt stays untouched');
}
assert.equal(visibleUserText(user), user);
assert.equal(visibleUserText('Explain @manage and Relay chat/factory management.'), 'Explain @manage and Relay chat/factory management.');
const heading = user + '\n\nRelay chat/factory management (current project only):\nMy own instructions';
assert.equal(visibleUserText(heading), heading, 'A heading alone is user content');
assert.equal(visibleUserText(null), '');
console.log('PASS visible user prompt: generated suffixes hidden; multiline input and ordinary text preserved');

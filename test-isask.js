// isAsk: the ask-user marker counts only at the end of the last line, outside code. node test-isask.js
const assert = require('assert'), { isAsk, parseTurn } = require('./turn.js');
const yes = (t, q) => { const r = isAsk(t); assert(r.ask, 'should ask: ' + JSON.stringify(t)); if (q) assert.deepStrictEqual(r.questions, q); };
const no = (t) => assert(!isAsk(t).ask, 'should not ask: ' + JSON.stringify(t));
yes('Which one?\n[ask-user]'); yes('Which one? [ask-user]'); yes('Pick.\n\n[ask-user: A | B :: later | C]\n\n', ['A', 'B', 'C']); yes('x\n[ask-user!: Yes | No]', ['Yes', 'No']); assert(isAsk('x\n[ask-user!: Yes]').important); yes('Done?\n[ask-user].');
no('Use `[ask-user]` to ask.'); no('The tag [ask-user] is for questions.\nHere is the result.'); no('```\n[ask-user]\n```'); no('```\ncode\n[ask-user]'); no('~~~\n[ask-user]\n~~~\nall done'); no('Text with [ask-user] in the middle\nand a final line.'); no(''); no(null);
no('result\n@route e1');
// parseTurn: a marker that does not count is left in the text and the turn routes normally
const mid = parseTurn('Here is how it works: [ask-user] opens a question.\nDone @codex', 'claude'); assert.strictEqual(mid.askUser, false); assert(/\[ask-user\]/.test(mid.text), 'mention kept as written');
const ticks = parseTurn('Reply with `[ask-user: A | B]` when stuck.', 'claude'); assert.strictEqual(ticks.askUser, false); assert(ticks.text.includes('`[ask-user: A | B]`'));
const real = parseTurn('Which database?\n[ask-user: Postgres | SQLite]', 'claude'); assert(real.askUser && real.options.join() === 'Postgres,SQLite' && !/ask-user/.test(real.text));
console.log('isAsk ok');

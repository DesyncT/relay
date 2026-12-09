// Autonomy wording and prompt order: chats never ask the user, and the route rule is last. node test-autonomy-prompts.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const A = require('./demo-ui/autonomy.js'), { easyCodePrompt } = require('./easycode-design.js'), { prepareContext } = require('./prompt-context.js');
const BAD = /ask ONE short|stop and ask instead|At most 3 questions|\[ask-user: Option A|@input \{/;
for (const [name, t] of [['EasyCode prompt', easyCodePrompt('S')], ['input block', A.inputBlock()]]) {
  assert(!BAD.test(t), name + ' still tells the agent to ask the user');
  assert(/Do not ask the user questions/.test(t), name + ' says not to ask'); assert(/BLOCKED:/.test(t) && /boss/.test(t), name + ' sends blocked questions to the boss'); assert(/sign-in or credentials/.test(t), name + ' keeps the credentials exception');
}
assert(/^\n\nRelay input requests \(missing user data\):/.test(A.inputBlock()), 'header kept so prompt-context still parses the block');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-aut-')), route = 'Relay arrow conditions (evaluate after completing this task):\n- "passed": if true, append exactly "@route e1" on its own line at the end of your FINAL answer.\nEmit all matching routes; if none match, append "@route none".';
const ctx = A.inputBlock() + '\n\nRelay chat status (live when this message was sent):\n- b: idle\n\n' + route;
const r = prepareContext({ dataDir: dir, session: { id: 's1', projectId: 'p1', title: 'T', messages: [{ from: 'user', text: 'go', relayContext: ctx }] }, inventory: {}, guide: 'G' });
assert(r.prompt.trimEnd().endsWith('Emit all matching routes; if none match, append "@route none".'), 'the route rule is the last thing in the prompt');
const step = fs.readFileSync(r.stepPath, 'utf8'); assert(step.trimEnd().endsWith('append "@route none".') && step.indexOf('Saved memory') < step.indexOf('Routes (last rule'), 'step.md ends with the routes');
assert(!/arrow conditions/.test(step.slice(0, step.indexOf('Saved memory'))), 'routes are not duplicated earlier in step.md');
const none = prepareContext({ dataDir: dir, session: { id: 's2', projectId: 'p1', title: 'T', messages: [{ from: 'user', text: 'go', relayContext: A.inputBlock() }] }, inventory: {}, guide: 'G' });
assert(!/Routes \(last rule/.test(fs.readFileSync(none.stepPath, 'utf8')), 'no route block when there are no arrows');
console.log('autonomy prompts ok');

// Pure template logic. node demo-ui/test-factory-templates.js
const assert = require('assert'), F = require('./factory.js');
const keys = (c) => c.chats.map((x) => x.title);
for (const [tpl] of F.TEMPLATES) for (const n of [1, 2, 3]) {
  const rs = F.roles(tpl, n, 'ship it'), c = F.build(tpl, rs), ids = new Set([...c.chats, ...c.cards].map((x) => x.id));
  assert.strictEqual(ids.size, c.chats.length + c.cards.length, tpl + ' unique ids');
  assert(c.flows.every((f) => ids.has(f.from) && ids.has(f.to) && f.from !== f.to), tpl + ' flows resolve');
  assert(c.flows.every((f) => f.gate.factory && f.gate.stage), tpl + ' gated');
  assert(c.chats.every((x) => x.bio.includes('ship it') && x.lead && x.chatEffort), tpl + ' job, agent, effort, brief');
  assert.strictEqual(c.chats.filter((x) => /^(developer|builder)/.test(x.title)).length, n, tpl + ' dev count ' + n);
  const rects = [...c.chats, ...c.cards].map((x) => x.r); // no overlaps
  rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => assert(!(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), tpl + ' no overlap')));
}
const full = F.build('full', F.roles('full', 1)); assert.strictEqual(full.boss, 'f-boss'); assert.strictEqual(full.cards.length, 1);
assert(!F.build('dev2rev', F.roles('dev2rev', 2)).boss, 'no boss');
// review loop: both reviewers' failures return to the developer, only the second pass reaches the output
const t = (c) => c.flows.map((f) => f.gate.stage + ':' + f.from + '>' + f.to).sort().join();
assert(t(full).includes('first-fail:f-r1>f-dev1') && t(full).includes('second-fail:f-r2>f-dev1') && t(full).includes('second-pass:f-r2>f-out'));
assert.strictEqual(F.clampN(9), 3); assert.strictEqual(F.clampN(0), 1);
const rc = F.roleClip({ title: 'x', job: 'j' }); assert.strictEqual(rc.chats[0].bio, 'j'); assert.strictEqual(rc.flows.length, 0);
assert.strictEqual(F.fromClip('n', 'nope'), null); assert.strictEqual(F.fromClip('n', JSON.stringify({ relayFlow: 1, chats: [], cards: [] })), null);
assert.strictEqual(F.fromClip('n', JSON.stringify(full)).clip.chats.length, full.chats.length);
assert(F.roles('pbr', 1).find((r) => r.key === 'plan').job.includes('Research first'), 'planner starts with the research-first rule');
console.log('factory templates ok');

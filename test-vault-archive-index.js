const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const vault = require('./vault');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-vault-index-'));
const handlers = {};
vault.register({handle: (name, fn) => {handlers[name] = fn;}}, {
  dir, getSession: id => ({id, projectId: 'project', messages: [{from: 'user', text: 'History '+id}]})
});
const invoke = (name, ...args) => handlers[name](null, 'project', ...args);
try {
  // An unrelated large bubble must not push the archive index out of the prompt.
  const old = invoke('vault:bubble:create', 'Earlier material');
  invoke('vault:notes:set', old.id, 'Earlier notes '.repeat(100));
  const archives = Array.from({length: 40}, (_, i) => invoke('vault:archive', {name: 'Factory '+i, chats: ['chat-'+i]}).path);
  const summary = vault.summary('project');
  const indexPath = path.join(dir, 'project', 'vault.json');
  assert(summary.includes(indexPath), 'prompt must contain the complete stable archive index path');
  assert(summary.length <= 2000, 'prompt respects its character limit');
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const indexed = index.bubbles.flatMap(b => b.items).map(i => i.path);
  for (const archive of archives) assert(indexed.includes(archive), 'index must include every archive');
  assert.strictEqual(JSON.parse(fs.readFileSync(archives.at(-1), 'utf8')).chats[0].messages[0].text, 'History chat-39');
  const extra = invoke('vault:archive', {name: 'Latest', chats: ['latest']}).path;
  assert(vault.summary('project').includes(indexPath), 'index path stays stable as archives grow');
  assert(JSON.parse(fs.readFileSync(indexPath, 'utf8')).bubbles.flatMap(b => b.items).some(i => i.path === extra));
  // The index also reflects removal and is readable after the module is reloaded.
  const bubble = invoke('vault:get').bubbles.find(b => b.name === 'Factory history');
  invoke('vault:remove', bubble.id, bubble.items[0].id);
  delete require.cache[require.resolve('./vault')];
  const reloaded = require('./vault');
  reloaded.register({handle() {}}, {dir});
  assert(reloaded.summary('project').includes(indexPath));
  assert(!JSON.parse(fs.readFileSync(indexPath, 'utf8')).bubbles.flatMap(b => b.items).some(i => i.path === archives[0]));
  console.log('PASS stable archive index within prompt limit, 41 archives, newest transcript, removal and reload');
} finally {
  assert.strictEqual(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
  fs.rmSync(dir, {recursive: true, force: true});
}

// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9518, artifacts = path.join(root,'.relay','artifacts');
const fixtureStore = require('../sessions').createSessions({dataDir:data});
const fixtureProject = fixtureStore.addProject(project, 'Preview regression');
const fixtureSession = fixtureStore.createSession(fixtureProject.id, 'Historical activity');
fixtureStore.appendMessage(fixtureSession.id,{from:'codex',text:'Recorded activity',activity:[{kind:'create',file:'check-arrows.js',abs:path.join(__dirname,'check-arrows.js')}],at:1});
fixtureStore.setActive(fixtureSession.id);
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  require('./test-flow');
  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'Test renderer started'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  const actual = path.join(__dirname, 'check-arrows.js');
  const hash = require('crypto').createHash('sha256').update(fs.readFileSync(actual)).digest('hex');
  await until('typeof tree!=="undefined" && tree.sessions.length===1');
  await ev('openSession(tree.sessions[0].id)');
  await until('panes.size===1');
  await until("[...arts.values()].some(a=>[...a.values()].some(f=>f.path.endsWith('check-arrows.js')))");
  await ev("window.fileArt=[...arts.values()].flatMap(a=>[...a.values()]).find(f=>f.path.endsWith('check-arrows.js'));addCard(mg,fileArt)");
  await until("[...cards.values()].some(c=>c.a.path===fileArt.path&&c.root.querySelector('pre'))");
  assert(await ev("[...cards.values()].find(c=>c.a.path===fileArt.path).root.textContent.includes('Focused canvas arrow')"));
  assert.strictEqual(await ev('cards.size'), 1, 'history and artifact scanning must create the same card');
  assert.strictEqual((await ev("call('art:read',tree.sessions[0].id,'check-arrows.js')")).text, fs.readFileSync(actual,'utf8'), 'legacy filename-only cards resolve the recorded path');
  assert.strictEqual(require('crypto').createHash('sha256').update(fs.readFileSync(actual)).digest('hex'),hash);
  fs.mkdirSync(artifacts,{recursive:true});
  fs.writeFileSync(path.join(artifacts,'artifact-path-preview.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
  console.log('PASS: historical activity resolves real outside-project check-arrows.js in renderer card; original hash unchanged');

})().then(() => finish(0), e => { console.error(e.message); finish(1); });
function finish(code) {
  ws?.close(); const kill = spawn('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
  kill.on('exit', async () => {
    await sleep(1000); // Windows releases Chromium profile locks shortly after taskkill exits.
    for (const dir of [data, project]) {
      assert.strictEqual(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()), 'Cleanup stays in the test temp directory');
      await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
    process.exit(code);
  });
}


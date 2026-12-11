// Sidebar sections, favorites, five-row first view, and pinned Settings row. No AI calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-sidebar-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-sidebar-project-'));
const port = 9588, app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`], { stdio: 'ignore', windowsHide: true, env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  let target; for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'isolated app opens'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  await ev("(()=>{const g=mg;for(let i=0;i<8;i++)store.groups.push({id:'side-test-'+i,projectId:g.projectId,name:'Side test '+i,sessionIds:[],cards:[],flows:[],layout:{},auto:false});renderSide()})()");
  assert.equal(await ev("[...document.querySelectorAll('#nav [data-side-item]')].filter(x=>!x.hidden).length"), 5, 'five rows appear initially');
  assert(await ev("!!document.querySelector('#nav .side-more')"), 'Show more appears when rows are hidden');
  await ev("document.querySelector('#nav .side-more').click()");
  assert(await ev("document.querySelectorAll('#nav [data-side-item]:not([hidden])').length>5"), 'Show more reveals the remaining rows');
  assert.equal(await ev("!!document.querySelector('#nav [data-section=favorites]')"), false, 'Favorites is absent until a group is pinned');
  await ev("(()=>{const h=document.querySelector('#nav [data-section=projects]');h.click()})()");
  assert.equal(await ev("document.querySelector('#nav [data-section=projects]').getAttribute('aria-expanded')"), 'false', 'Projects section folds');
  await ev("document.querySelector('#nav [data-section=projects]').click()");
  assert.equal(await ev("document.querySelector('#nav [data-section=projects]').getAttribute('aria-expanded')"), 'true', 'Projects section reopens');
  await ev("document.querySelector('#nav [data-side-group=side-test-0] [aria-label=\"Pin to Favorites\"]').click()");
  assert(await ev("!!document.querySelector('#nav [data-section=favorites]')"), 'Favorites appears after pinning');
  assert(await ev("!!document.querySelector('#nav [data-section=favorites]').parentElement.querySelector('[data-side-group=side-test-0]')"), 'pinned group appears in Favorites');
  const bounds = await ev("(()=>{const s=document.querySelector('#side').getBoundingClientRect(),r=document.querySelector('#settingsrow').getBoundingClientRect();return{s:s.bottom,b:r.bottom}})()");
  assert(bounds.b >= bounds.s - 12, 'Settings stays pinned at the bottom of the sidebar');
  console.log('check-sidebar ok');
})().then(() => finish(0), e => { console.error(e); finish(1); });
function finish(code) { ws?.close(); const kill = spawn('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); kill.on('exit', async () => { await sleep(1000); for (const dir of [data, project]) { assert.strictEqual(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()), 'Cleanup stays in the test temp directory'); await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } process.exit(code); }); }

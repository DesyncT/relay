// Delete and remove wording: each destructive action says what is lost; permanent deletes get the .perm look. node demo-ui/check-delete-wording.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-dw-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-dw-project-'));
const port = 9572, shot = process.env.RELAY_DW_SHOT || path.join(data, 'dw.png');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 15000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'app page'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable');
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  const menuTexts = "[...document.querySelectorAll('#menu button')].map(b=>b.textContent)", click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`), clickText = (sel, t) => ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.trim()===${JSON.stringify(t)}).click()`);
  // chat: Delete chat... is permanent, says so, and Cancel keeps it
  await click('.pane .ico.sm[aria-label="Chat actions"]'); assert((await ev(menuTexts)).includes('Delete chat…'), 'menu says Delete chat…');
  await clickText('#menu button', 'Delete chat…'); await until("!!document.querySelector('.confirm.perm')");
  const t1 = await ev("document.querySelector('.confirm.perm span').textContent"); assert(/Permanently delete/.test(t1) && /cannot be restored/.test(t1) && /Remove from canvas/.test(t1), t1);
  assert.deepStrictEqual(await ev("[...document.querySelectorAll('.confirm.perm button')].map(b=>b.textContent)"), ['Cancel', 'Delete chat']); await clickText('.confirm.perm button', 'Cancel'); assert.strictEqual(await ev('panes.size'), 1, 'cancel keeps the chat');
  // project: removing it deletes its chats and says how many; files on disk are untouched
  await click('.row.proj .ico.sm[aria-label="Project actions"]'); assert((await ev(menuTexts)).includes('Remove project from Relay…'));
  await clickText('#menu button', 'Remove project from Relay…'); await until("!!document.querySelector('.confirm.perm')");
  const t2 = await ev("document.querySelector('.confirm.perm span').textContent"); assert(/1 chat/.test(t2) && /permanently deleted/.test(t2) && /files on disk are not touched/.test(t2), t2);
  assert.strictEqual(await ev("getComputedStyle(document.querySelector('.confirm.perm .btn.danger')).fontWeight>=600"), true, 'permanent delete button is visually distinct');
  await clickText('.confirm.perm button', 'Cancel');
  console.log('ok delete wording: chat and project deletes name what is lost and look different');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });

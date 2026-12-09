// Every switch in Settings and the rail has an accessible name and an On/Off word. Isolated data, no AI calls: node demo-ui/check-switch-names.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-sw-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-sw-project-'));
const port = 9579, shot = process.env.RELAY_SW_SHOT || path.join(data, 'sw.png');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 15000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
const key = (k, code) => cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0), modifiers: 2 }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: 2 }));
const plain = (k, code, text, modifiers = 0) => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, text, modifiers }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers }));
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'app page'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await until("!!window.RelayExt&&!!document.querySelector('#emptyb')");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  const audit = `(()=>{const out=[];for(const sw of document.querySelectorAll('[role=switch]')){const name=(sw.getAttribute('aria-label')||[...(sw.labels||[])].map(l=>l.textContent).join(' ')||(sw.getAttribute('aria-labelledby')||'').split(' ').map(i=>document.getElementById(i)?.textContent||'').join(' ')).trim();const st=sw.nextElementSibling?.classList.contains('swstate')?sw.nextElementSibling.textContent:sw.querySelector('.swstate')?.textContent;out.push({id:sw.id||sw.className,name,st,inSettings:!!sw.closest('#settingsview')})}return out})()`;
  const ids = await ev("SECS.map(s=>s[0])"); let total = 0; const bad = [];
  for (const id of ids) {
    await ev("openSettings(" + JSON.stringify(id) + ")"); await sleep(700);
    for (const s of await ev(audit)) { total++; if (!s.name) bad.push(id + ':' + s.id + ' unnamed'); else if (s.inSettings && !/^(On|Off)$/.test(s.st || '')) bad.push(id + ':' + s.name + ' no On/Off word'); }
  }
  // every text field, select and textarea in Settings has a visible or programmatic name
  const fieldAudit = `(()=>[...document.querySelectorAll('#settingsview input:not([type=hidden]):not([type=checkbox]),#settingsview textarea,#settingsview select')].filter(f=>!(f.getAttribute('aria-label')||f.getAttribute('aria-labelledby')||(f.labels&&f.labels.length))).map(f=>f.id||f.className||f.tagName))()`;
  for (const id of ids) { await ev('openSettings(' + JSON.stringify(id) + ')'); await sleep(500); for (const f of await ev(fieldAudit)) bad.push(id + ': unlabelled field ' + f); }
  const rail = await ev("(()=>{const s=document.querySelector('#rail .railsw');return s&&{name:s.getAttribute('aria-label')||s.textContent,on:s.getAttribute('aria-checked')}})()");
  if (!rail || !rail.name) bad.push('rail Artifacts switch unnamed');
  await ev("openSettings('canvas')"); await sleep(500);
  assert.match(await ev("document.querySelector('#pref-errorHandler-help').textContent"), /Relay still re-asks/, 'F31: error handler text names the built-in recovery');
  assert.ok(total >= 5, 'found the switches: ' + total);
  assert.deepStrictEqual(bad, [], 'switch problems');
  console.log('check-switch-names ok (' + total + ' switches)'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });

// Chat formatting check (lists + file chips): node demo-ui/check-chat-format.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-cf-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-cf-project-'));
const port = 9573, shot = process.env.RELAY_CF_SHOT || path.join(data, 'cf.png');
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
  const NL = String.fromCharCode(10), BS = String.fromCharCode(92), TICK = String.fromCharCode(96);
  const T1 = ['1. one', '', 'paragraph between', '', TICK.repeat(3) + 'js', 'file x.js', TICK.repeat(3), '', '2. two', '3. three'].join(NL);
  const WIN = ['C:', 'proj', 'src', 'a.js'].join(BS);
  const T2 = 'Edited ' + WIN + ' and src/b.ts:12 plus ' + TICK + 'lib/c.md' + TICK + ', see https://x.com/a.js v1.2.3 and ' + TICK + 'npm run build' + TICK + '.';
  const r = await ev(`(()=>{
    const run=(t,chips)=>{mdSid=chips?'s1':null;const d=document.createElement('div');try{md(d,t)}finally{mdSid=null}return d;};
    const out={}, a=run(${JSON.stringify(T1)},true), b=run(${JSON.stringify(T2)},true);
    out.starts=[...a.querySelectorAll('ol')].map(o=>o.start);
    out.codeChips=a.querySelectorAll('.cb .pchip').length;
    out.chips=[...b.querySelectorAll('.pchip > code')].map(c=>c.textContent);
    out.btns=[...b.querySelector('.pchip').querySelectorAll('button')].map(x=>x.textContent);
    out.noChipOff=run('see src/b.ts',false).querySelectorAll('.pchip').length;
    out.links=b.querySelectorAll('a').length;
    return out;})()`);
  assert.deepStrictEqual(r.starts, [1, 2], 'second list continues at 2');
  assert.strictEqual(r.codeChips, 0, 'code blocks untouched');
  assert.deepStrictEqual(r.chips, [WIN, 'src/b.ts:12', 'lib/c.md'], 'paths become chips; versions, urls and commands do not');
  assert.deepStrictEqual(r.btns, ['Open', 'Show in folder', 'Copy']);
  assert.strictEqual(r.noChipOff, 0, 'text outside agent messages unchanged');
  assert.strictEqual(r.links, 1, 'url stays a link');
  // F11: code and table cells keep words whole, tables keep a minimum width
  const css = await ev(`(()=>{const m=md=>md;const d=document.createElement('div');d.className='tx';document.body.append(d);const t=document.createElement('table');t.innerHTML='<tbody><tr><td>cell</td></tr></tbody>';d.append(t);const p=document.createElement('pre');p.className='code';const w=document.createElement('div');w.className='cb';w.append(p);d.append(w);const td=getComputedStyle(t.querySelector('td')),pr=getComputedStyle(p);const r={tdBreak:td.wordBreak,tdMin:td.minWidth,preBreak:pr.wordBreak,preWs:pr.whiteSpace};d.remove();return r})()`);
  assert.deepStrictEqual([css.tdBreak, css.preBreak, css.preWs], ['normal', 'normal', 'pre'], 'no mid-word breaks in cells or code'); assert.notStrictEqual(css.tdMin, '0px', 'cells have a minimum width');
  console.log('check-chat-format ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });

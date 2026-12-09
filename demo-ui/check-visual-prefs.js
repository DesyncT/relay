// Visual options check: node demo-ui/check-visual-prefs.js
// Loads visual-prefs.js/.css into a real Relay window (so it works before index.html carries the tags), then checks defaults are untouched,
// every option changes the right thing, Reset restores it, choices survive a reload, and the controls fit at 1280x800 and 390x844.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-vp-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-vp-p-')), port = 9900 + Math.floor(Math.random() * 400);
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms)), JS = JSON.stringify(fs.readFileSync(__dirname + '/visual-prefs.js', 'utf8')), CSS = JSON.stringify(fs.readFileSync(__dirname + '/visual-prefs.css', 'utf8'));
let ws, seq = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expr, what) { for (let i = 0; i < 80; i++) { if (await ev(expr).catch(() => false)) return; await sleep(100); } throw new Error('Timed out: ' + what); }
const inject = () => ev(`(()=>{if(!window.RelayVisual){const s=document.createElement('style');s.id='vpcss';s.textContent=${CSS};document.head.append(s);(0,eval)(${JS})}RelayVisual.apply();let b=document.querySelector('#vpbox');if(!b){b=document.createElement('div');b.id='vpbox';b.className='stbox';b.style.cssText='position:fixed;left:0;top:0;width:100%;max-width:720px;padding:16px;z-index:9999;background:var(--bg);overflow:auto;max-height:100vh';document.body.append(b);RelayVisual.mountControls(b)}return true})()`);
const snap = () => ev(`(()=>{const f=document.querySelector('#links .flow:not(.tmp)'),c=getComputedStyle(f),l=document.querySelector('.log'),k=getComputedStyle(document.querySelector('#canvas'));return JSON.stringify({stroke:c.stroke,w:c.strokeWidth,dash:c.strokeDasharray,gap:l&&getComputedStyle(l).gap,bg:k.backgroundImage,attrs:[...document.documentElement.attributes].filter(a=>/^data-vp/.test(a.name)).length})})()`);
const pick = (opt, val) => ev(`document.querySelector('#vpbox [data-vp=${opt}] [data-value="${val}"]').click()`);
const reset = (opt) => ev(`document.querySelector('#vpbox [data-vp=${opt}]').closest('.stsetting').querySelector('.streset').click()`);
(async () => {
  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'renderer started'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden", 'empty state');
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1', 'first chat'); await ev("document.querySelector('#rail [data-act=chat]').click()"); await until('panes.size===2', 'second chat');
  await ev("window.ids=[...panes.keys()];addFlow(mg,ids[0],ids[1]);drawLinks()"); await until("document.querySelector('#links .flow:not(.tmp)')", 'an arrow');
  await ev("localStorage.removeItem('relay.visual')"); await inject();
  const base = JSON.parse(await snap()); assert.strictEqual(base.attrs, 0, 'defaults set no data-vp attributes'); assert.strictEqual(await ev("localStorage.getItem('relay.visual')"), null, 'opening/applying saves nothing');
  const flow = async (prop) => { await sleep(260); return ev(`getComputedStyle(document.querySelector('#links .flow:not(.tmp)')).${prop}`); };
  await pick('arrow', 'accent'); assert.notStrictEqual(await flow('stroke'), base.stroke, 'arrow colour changes'); await reset('arrow'); assert.strictEqual(await flow('stroke'), base.stroke, 'arrow colour resets');
  await pick('line', 'dashed'); assert.notStrictEqual(await flow('strokeDasharray'), base.dash, 'dashed'); await reset('line');
  await pick('width', 'thick'); assert.notStrictEqual(await flow('strokeWidth'), base.w, 'thick'); const thick = await flow('strokeWidth'); await pick('width', 'thin'); assert.notStrictEqual(await flow('strokeWidth'), thick, 'thin differs from thick'); await reset('width');
  for (const v of ['dots', 'grid']) { await pick('bg', v); assert.notStrictEqual(await ev("getComputedStyle(document.querySelector('#canvas')).backgroundImage"), base.bg, v); } await reset('bg');
  await pick('density', 'compact'); assert.strictEqual(await ev("document.documentElement.dataset.vpDensity"), 'compact'); await reset('density');
  assert.deepStrictEqual(JSON.parse(await snap()), base, 'after Reset on every option the app looks exactly like the default');
  assert.strictEqual(await ev("localStorage.getItem('relay.visual')"), null, 'resetting everything stores nothing');
  await ev("document.querySelector('#links .flow:not(.tmp)').classList.add('link-off')"); assert.strictEqual(await flow('opacity'), '0.35', 'link-off is faded'); assert.notStrictEqual(await flow('strokeDasharray'), 'none', 'link-off is dashed');
  await ev("(()=>{const f=document.querySelector('#links .flow:not(.tmp)');f.classList.remove('link-off');f.classList.add('link-capped')})()"); await sleep(500); const capped = await flow('stroke'); // stroke has a colour transition
  await pick('arrow', 'ok'); await sleep(500); assert.strictEqual(await flow('stroke'), capped, 'a capped arrow keeps the warning colour even with a custom arrow colour'); await reset('arrow');
  await ev("document.querySelector('#links .flow:not(.tmp)').classList.remove('link-capped')");
  await pick('arrow', 'accent'); await pick('bg', 'grid'); await pick('density', 'compact');
  await cdp('Page.reload'); await until("!!document.querySelector('#links')", 'reload'); await sleep(300); await inject();
  assert.deepStrictEqual(await ev("RelayVisual.prefs()"), { density: 'compact', arrow: 'accent', line: 'solid', width: 'normal', bg: 'grid' }, 'choices survive a reload');
  assert.strictEqual(await ev("document.documentElement.dataset.vpBg"), 'grid'); assert.strictEqual(await ev("document.querySelector('#vpbox [data-vp=arrow] [data-value=accent]').getAttribute('aria-pressed')"), 'true', 'controls show the saved choice');
  for (const [w, h] of [[1280, 800], [390, 844]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(250);
    for (const light of [false, true]) {
      await ev(`document.documentElement.classList.toggle('light',${light})`);
      const bad = await ev(`(()=>{const b=document.querySelector('#vpbox'),o=[];if(b.scrollWidth>b.clientWidth+1)o.push('controls overflow');const els=[...b.querySelectorAll('.stname,.seg2 button,.swatch,.streset,.sthelp')].filter(e=>e.offsetWidth);for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const p=els[i].getBoundingClientRect(),q=els[j].getBoundingClientRect();if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>2&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>2)o.push('overlap '+els[i].className+'/'+els[j].className)}return o})()`);
      assert.deepStrictEqual(bad, [], `${w}x${h} ${light ? 'light' : 'dark'}: ${bad.join('; ')}`);
    }
    console.log(`ok ${w}x${h}: controls fit in dark and light themes`);
  }
  await ev("document.documentElement.classList.remove('light');document.querySelector('#vpbox [data-vp=arrow] [data-value=ok]').focus()");
  for (let i = 0; i < 2; i++) for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  assert(await ev("(()=>{const a=document.activeElement;return a&&a.closest('#vpbox')&&parseFloat(getComputedStyle(a).outlineWidth)>0&&getComputedStyle(a).outlineStyle!=='none'})()"), 'keyboard focus is visible on the controls');
  console.log('ok defaults untouched, every option applies and resets, survives reload, link-off/capped styles, focus visible');
})().then(() => { app.kill(); process.exit(0); }).catch(e => { console.error('FAIL', e.message); app.kill(); process.exit(1); });

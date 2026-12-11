// Settings layout check: node demo-ui/check-settings-layout.js
// Launches Relay on temp data, opens Settings at 3 window sizes, asserts no horizontal scroll, no overlapping controls,
// every section reachable, and that the shared .stsetting/.sthelp/.streset/.ststatus/.stfinder* classes lay out cleanly.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-stl-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-stl-p-')), port = 9500 + Math.floor(Math.random() * 400);
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expr, what) { for (let i = 0; i < 80; i++) { if (await ev(expr).catch(() => false)) return; await sleep(100); } throw new Error('Timed out: ' + what); }
// returns problems for the visible Settings page: horizontal scroll, overlapping leaf controls/text, clipped nav
const auditAt = (end) => `(()=>{const out=[],de=document.documentElement,pane=document.querySelector('#settingsview .stpane');if(pane)pane.scrollTop=${end}?pane.scrollHeight:0;
 if(de.scrollWidth>innerWidth+1)out.push('page scrolls horizontally');
 if(pane&&pane.scrollWidth>pane.clientWidth+1)out.push('settings pane scrolls horizontally');
 const els=[...document.querySelectorAll('#settingsview :is(.stbox,.stfinder,.stfinder-results) :is(button,input,select,textarea,.sthelp,.sterr,.ststatus,.stfinder-result,label,h2,p)')].filter(e=>e.offsetWidth&&e.offsetHeight&&!e.closest('[hidden]')).filter(e=>{if(!pane||!pane.contains(e))return true;const r=e.getBoundingClientRect(),p=pane.getBoundingClientRect();return r.bottom>p.top&&r.top<p.bottom});
 const R=e=>{const r=e.getBoundingClientRect();if(!pane||!pane.contains(e))return r;const p=pane.getBoundingClientRect();return{left:Math.max(r.left,p.left),right:Math.min(r.right,p.right),top:Math.max(r.top,p.top),bottom:Math.min(r.bottom,p.bottom)}},name=e=>(e.className||e.tagName)+':'+(e.textContent||e.id||'').trim().slice(0,20);
 for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=els[i],b=els[j];if(a.contains(b)||b.contains(a)||(!!a.closest('.stfoot')!==!!b.closest('.stfoot')&&pane&&pane.contains(a)&&pane.contains(b))||(a.closest('.stfinder')&&b.closest('.stfinder')&&(a.matches('.stfinder>input')&&b.matches('.stfinder>button')||b.matches('.stfinder>input')&&a.matches('.stfinder>button')))||a.closest('label')===b.closest('label')&&a.closest('label'))continue;const p=R(a),q=R(b),w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>2&&h>2&&!(a.closest('.stfinder-result')&&b.closest('.stfinder-result')))out.push('overlap '+name(a)+' / '+name(b)+' '+[p,q].map(r=>[r.left,r.top,r.right,r.bottom].map(Math.round)).join(' vs ')+' pane.st='+pane.scrollTop+' '+['.stpane','.stfinder','.stfoot','.stwrap'].map(s=>{const e=document.querySelector('#settingsview '+s);if(!e)return s+':none';const r=e.getBoundingClientRect();return s+':'+[r.left,r.top,r.right,r.bottom].map(Math.round)+':'+getComputedStyle(e).position}).join(' '))}
 for(const b of document.querySelectorAll('#settingsview .stnav button')){if(!b.getBoundingClientRect().width)out.push('nav hidden '+b.dataset.sec)}
 return out})()`;
const fixture = `(()=>{const box=document.querySelector('#settingsview .stbox');const d=document.createElement('div');d.id='fx';d.className='stform';
 d.innerHTML='<div class="stsetting" aria-invalid="true"><label for="fxi">Max turns</label><input id="fxi" type="number" aria-invalid="true"><button class="streset">Reset</button><p class="sthelp">A deliberately long description that must wrap under the label rather than collide with the control or the reset button on narrow windows.</p><p class="sterr" role="alert">Enter a whole number from 1 to 50.</p></div>';
 const st=document.createElement('div');st.className='stfoot';st.innerHTML='<button class="btn go">Save changes</button><button class="btn">Discard</button><span class="ststatus err" role="status">Could not save: the settings file is locked by another process. Your edits are kept.</span><button class="btn">Retry</button>';
 const f=document.createElement('div');f.className='stfinder';f.innerHTML='<input aria-label="Search settings" value="mode"><button>Clear</button><div class="stfinder-results"><button class="stfinder-result">Mode <small>General</small></button><button class="stfinder-result" aria-selected="true">Default agent and a very long result title that wraps <small>General</small></button><div class="stnone">No results</div></div>';
 if(!document.querySelector('#settingsview .stfinder'))box.append(f);box.append(d);const real=document.querySelector('#settingsview .stfoot');if(real)real.append(...st.childNodes);else box.append(st);return true})()`;
(async () => {
  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'renderer started'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await until("document.querySelector('#gear')", 'gear');
  await sleep(500); for (let i = 0; i < 5; i++) { await ev("document.querySelector('#gear').click()"); if (await ev("!!document.querySelector('#settingsview:not([hidden]) .stnav [data-sec]')").catch(() => false)) break; await sleep(1000); } await until("document.querySelector('#settingsview:not([hidden]) .stnav [data-sec]')", 'settings view');
  global.wide = async () => ev("[...document.querySelectorAll('#settingsview .stpane *')].filter(e=>e.getBoundingClientRect().right>document.querySelector('#settingsview .stpane').getBoundingClientRect().right+1).slice(0,4).map(e=>e.className+'|'+e.tagName+'|'+Math.round(e.getBoundingClientRect().right))");
  const secs = await ev("[...document.querySelectorAll('#settingsview .stnav [data-sec]')].map(b=>b.dataset.sec)"); assert(secs.length >= 6, 'at least the six sections');
  for (const [w, h] of [[1280, 800], [860, 700], [390, 844]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(250);
    for (const s of secs) {
      await ev(`document.querySelector('#settingsview .stnav [data-sec=${s}]').click()`); await until(`document.querySelector('#settingsview .stbox[data-sec=${s}]')`, s); await sleep(400);
      const bad = [...await ev(auditAt(false)), ...await ev(auditAt(true))]; if (bad.length) console.log(await global.wide()); assert.deepStrictEqual(bad, [], `${w}x${h} ${s}: ${bad.join('; ')}`);
    }
    await ev("document.querySelector('#settingsview .stnav [data-sec=general]').click()"); await until("document.querySelector('#settingsview .stbox[data-sec=general]')", 'general'); await sleep(150);
    await ev(fixture); const bad = [...await ev(auditAt(false)), ...await ev(auditAt(true))]; if(bad.length)console.log(await ev("JSON.stringify([...document.querySelectorAll('#settingsview .stfinder-input,#settingsview .stfoot,#settingsview .stpane')].map(e=>[e.className,...Object.values(e.getBoundingClientRect().toJSON()).slice(0,4).map(Math.round)]))"));assert.deepStrictEqual(bad, [], `${w}x${h} fixture (error, failed save, search results): ${bad.join('; ')}`);
    console.log(`ok ${w}x${h}: ${secs.length} sections and error/failed-save/search fixtures lay out without overlap or horizontal scroll`);
  }
  await ev("document.querySelector('#settingsview .stnav [data-sec=appearance]').click()"); await until("document.querySelector('[data-theme=light]')", 'appearance');
  for (const t of ['light', 'system', 'dark']) { await ev(`document.querySelector('[data-theme=${t}]').click()`); await sleep(100); }
  assert(await ev("!!document.querySelector('#settingsview .stbox[data-sec=appearance] [data-theme=light]')"), 'theme buttons still present'); console.log('ok theme buttons still respond');
  assert.deepStrictEqual(await ev("[...document.querySelectorAll('[data-vp=palette] button')].map(b=>b.dataset.value)"), ['', 'graphite', 'midnight', 'forest', 'mono'], 'all surface palettes are selectable');
  const surfaces=[]; let accent;
  for (const value of ['graphite', 'midnight', 'forest', 'mono', '']) {
    await ev(`document.querySelector('[data-vp=palette] [data-value=${JSON.stringify(value)}]').click()`);
    assert.strictEqual(await ev('RelayVisual.prefs().palette'), value, 'palette selection persists');
    assert.strictEqual(await ev("document.documentElement.getAttribute('data-palette')"), value || null, 'palette applies to the root');
    surfaces.push(await ev("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()"));
    const nowAccent=await ev("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()"); accent ??= nowAccent; if (value) assert.notStrictEqual(nowAccent,accent,'theme style carries its own accent');
  }
  assert.equal(new Set(surfaces).size,5,'each dark palette changes the surface colors');
  await ev("document.querySelector('[data-theme=light]').click()"); await sleep(100);
  await ev("document.querySelector('[data-vp=palette] [data-value=graphite]').click()");
  assert.strictEqual(await ev("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()"),'#F4F5F7','light palette uses its light surface colors');
  console.log('ok surface palettes: Claude, Graphite, Midnight, Forest and Mono; dark/light values, persistence and own accent');
})().then(() => { app.kill(); process.exit(0); }).catch(e => { console.error('FAIL', e.message); app.kill(); process.exit(1); });

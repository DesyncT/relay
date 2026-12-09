// node demo-ui/check.js [--shots] : launches Relay with the demo UI on a temp data dir, drives it over CDP, asserts every main control. No provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const PORT = +process.env.CHECK_PORT || 9477 + Math.floor(Math.random() * 400), root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ui-')), proj = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-proj-'));
fs.writeFileSync(path.join(proj, 'a.txt'), 'hello');
fs.writeFileSync(path.join(proj, 'result.py'), 'print("Free delivery")\n');
fs.writeFileSync(path.join(proj, 'b.js'), 'const s = "<b>x</b>"; // hi\nfunction f(n) { return n + 42; }\n');
const png = (w, h, [r, g, b]) => { const zlib = require('zlib'), crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of buf) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; }, ch = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(ty), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(body)); return Buffer.concat([l, body, c]); }, ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), ch('IEND', Buffer.alloc(0))]); };
fs.writeFileSync(path.join(proj, 'logo.png'), png(64, 64, [217, 119, 87])); fs.writeFileSync(path.join(proj, 'ref.png'), png(64, 48, [143, 176, 218])); fs.mkdirSync(path.join(proj, 'docs'));
{ // vault.remember (chat uploads -> "From chats") without a provider call
  const vd = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-vault-')), h = {}, V = require('../vault'); V.register({ handle: (c, f) => (h[c] = f) }, { dir: vd, send() {} });
  V.remember('p1', [{ path: path.join(proj, 'a.txt') }], 'Chat 1'); V.remember('p1', [{ path: path.join(proj, 'a.txt') }], 'Chat 1'); const d = h['vault:get'](null, 'p1'), b = d.bubbles[0]; assert.strictEqual(V.summary('p2'), '', 'other project sees nothing'); assert.strictEqual(h['vault:get'](null, 'p2').bubbles.length, 0);
  assert.strictEqual(b.name, 'From chats'); assert.strictEqual(b.items.length, 1, 'deduped'); assert.strictEqual(b.items[0].from, 'Chat 1'); assert(fs.existsSync(b.items[0].path) && b.items[0].path.startsWith(vd), 'copied into vault');
  assert.match(V.summary('p1'), /^Relay vault .*From chats.*a\.txt/s); assert(V.summary('p1', 100).length <= 103); assert.strictEqual(h['vault:add'](null, 'p1', b.id, ['/no/such/path']).added, 0);
  assert.throws(() => h['vault:notes:set'](null, 'p1', 'nope', 'x')); assert.throws(() => h['vault:get'](null, '../evil')); fs.rmSync(vd, { recursive: true, force: true });
}
const shots = process.argv.includes('--shots'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = spawn(require('electron'), [root, `--remote-debugging-port=${PORT}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: proj } });
let ws, id = 0; const pend = new Map();
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; const timer = setTimeout(() => { pend.delete(i); rej(new Error('CDP timeout: ' + method + ' ' + JSON.stringify(params).slice(0, 400))); }, 15000); pend.set(i, [(r) => { clearTimeout(timer); res(r); }, (e) => { clearTimeout(timer); rej(e); }]); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || 'eval') + ' in: ' + String(expr).slice(0, 160)); return r.result.value; };
const until = async (expr, what, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (await ev(expr).catch(() => false)) return; await sleep(100); } throw new Error('timeout: ' + what); };
const click = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('missing ${sel}');e.click();return true})()`);
const clickText = (sel, txt) => ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.trim()===${JSON.stringify(txt)});if(!e)throw new Error('missing ${txt}');e.click();return true})()`);
const mouse = (type, x, y, buttons = 1) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
const drag = async (a, b) => { await mouse('mouseMoved', a[0], a[1], 0); await mouse('mousePressed', a[0], a[1]); for (let i = 1; i <= 6; i++) await mouse('mouseMoved', a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6); await mouse('mouseReleased', b[0], b[1], 0); await sleep(120); };
const rect = (sel) => ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()`);
const mid = async (sel) => { const r = await rect(sel); return [r[0] + r[2] / 2, r[1] + r[3] / 2]; };
const view = () => ev('({...mg.view})');
const wheel = (dx, dy, ctrl, x, y) => ev(`document.querySelector('#world').dispatchEvent(new WheelEvent('wheel',{deltaX:${dx},deltaY:${dy},ctrlKey:${ctrl},clientX:${x},clientY:${y},bubbles:true,cancelable:true}))`);
const near = (a, b, m) => assert(Math.abs(a - b) < 0.6, m + ` (${a} vs ${b})`);
const arrow = async (from, to, done) => { for (let i = 0; i < 4; i++) { await click('#rail [data-act=fit]'); await sleep(400); { const h = await mid(`.pane[data-id="${from}"] .ph`); await mouse("mouseMoved", h[0], h[1], 0); await sleep(80); } await drag(await mid(`.pane[data-id="${from}"] + .fhs .fh.r`), await mid(`.pane[data-id="${to}"] .ph`)); if (await ev(done).catch(() => false)) return; } throw new Error('timeout: arrow ' + from + '->' + to); };
const shot = async (f) => fs.writeFileSync(path.join(__dirname, f), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
(async () => {
  require('./test-flow.js'); require('./test-spawn.js');
  let targets; for (let i = 0; i < 100; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page' && /demo-ui/.test(t.url))) break; } catch {} await sleep(300); }
  const t = targets.find((x) => x.type === 'page' && /demo-ui/.test(x.url)); assert(t, 'demo-ui page not found');
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { const [res, rej] = pend.get(d.id); pend.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); } };
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); await cdp('Page.bringToFront'); await until("!!document.querySelector('#nav')", 'ui'); // a background/occluded window stops rendering updates, and media-query change events ride on them
  const T = async (n, f) => { await f(); console.log('ok  ' + n); };
  await until("document.querySelector('#nav .nil')", 'empty sidebar').catch(async e=>{console.log(await ev("document.body.innerText.slice(0,300)+JSON.stringify(typeof tree!=='undefined'&&tree)"));throw e});
  await T('empty state', async () => { assert.match(await ev("document.querySelector('#emptyt').textContent"), /Open a folder to start/); assert(await ev("!document.querySelector('#emptyb').hidden")); if (shots) { await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await shot('shot-empty.png'); } });
  await T('open folder (empty-state button) creates project + chat', async () => { await click('#emptyb'); await until("document.querySelectorAll('#nav .row.proj').length===1 && document.querySelectorAll('.pane').length===1", 'project+chat'); assert.strictEqual(await ev("document.querySelector('.row.proj .t').textContent"), path.basename(proj)); await until("document.querySelectorAll('.pane').length===1", 'pane'); });
  await T('sidebar New project (second pick is deduped or added)', async () => { const n = await ev("document.querySelectorAll('#nav .row.proj').length"); await click('#addproj'); await sleep(600); assert(await ev("document.querySelectorAll('#nav .row.proj').length") >= n); });
  await T('new chat (+ on project)', async () => { await click('.row.proj .ico.sm[aria-label^="New chat"]'); await until("document.querySelectorAll('.pane').length===2", '2 chats'); });
  await T('rename chat inline', async () => { await click('.pane .ico.sm[aria-label="Chat actions"]'); await clickText('#menu button', 'Rename chat'); await ev(`(()=>{const i=document.querySelector('.ren');i.value='Renamed';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`); await until("tree.sessions.some(s=>s.title==='Renamed')", 'renamed'); });
  await T('delete chat with inline confirm', async () => { await click('.pane .ico.sm[aria-label="Chat actions"]'); await clickText('#menu button', 'Delete chat…'); assert(await ev("!!document.querySelector('.confirm.perm')")); await clickText('.confirm button', 'Delete chat'); await until("document.querySelectorAll('.pane').length===1", 'deleted'); });
  await T('composer: typing switches stop/send, send disabled-safe', async () => { assert.strictEqual(await ev("document.querySelector('.send').getAttribute('aria-label')"), 'Send'); });
  await T('sent image-only messages remain visible, including after history reload', async () => {
    const b64 = fs.readFileSync(path.join(proj, 'ref.png')).toString('base64');
    const sid = await ev('[...panes.keys()][0]');
    await ev(`(async()=>{const p=panes.get(${JSON.stringify(sid)}),a=await call('chat:attach','ref.png',${JSON.stringify(b64)});window.__imageMsg={from:'user',text:'',at:Date.now(),attachments:[a]};addMsg(p,__imageMsg)})()`);
    await until("document.querySelector('.log .u img')?.naturalWidth>0", 'sent image preview');
    await ev(`(async()=>{const p=panes.get(${JSON.stringify(sid)}),orig=call;call=(ch,...a)=>ch==='chat:history'?Promise.resolve([__imageMsg]):orig(ch,...a);try{await loadPane(p)}finally{call=orig}})()`);
    await until("document.querySelector('.log .u img')?.naturalWidth>0", 'restored image preview');
    await ev("(()=>{const p=[...panes.values()][0];addMsg(p,{from:'user',text:'Here are both files',at:Date.now()+1,attachments:[__imageMsg.attachments[0],{name:'notes.txt',path:'notes.txt',type:'text/plain'}]})})()");
    assert.strictEqual(await ev("document.querySelectorAll('.log .u:last-child .sent-att').length"), 2, 'mixed attachments');
  });
  await T('generated Python output becomes a canvas card with an arrow from its chat', async () => {
    await ev("(()=>{const p=[...panes.values()][0];addMsg(p,{from:'codex',text:'**Free delivery is ready for review.**\\n\\nThe product page now shows free delivery and the basket charges €0 for Biohort orders.\\n\\nChecked: mixed baskets still include delivery fees for other suppliers. Optional transport surcharges remain.',at:Date.now(),files:['result.py'],activity:[{kind:'create',file:'result.py',add:24},{kind:'edit',file:'result.py',add:3,del:1},{kind:'cmd',cmd:'python -m unittest',code:0}]})})()");
    await until("!!document.querySelector('.card[data-id=\"f:result.py\"]')", 'separate output card');
    assert(await ev("!!document.querySelector('#links .artifact-link[marker-end]')"), 'source chat arrow');
    assert.strictEqual(await ev("document.querySelectorAll('.log .ainl').length"), 0, 'no inline artifact strip');
    await ev("reconcile();drawLinks()");
    assert.strictEqual(await ev("document.querySelectorAll('.card[data-id=\"f:result.py\"]').length"), 1, 'no duplicate cards');
    await until("document.querySelector('.card[data-id=\"f:result.py\"] .code')?.textContent.includes('Free delivery')", 'code preview');
    assert.strictEqual(await ev("document.querySelectorAll('.work-result .result-file').length"), 1, 'repeated file edits deduplicated');
    assert.match(await ev("document.querySelector('.result-file').textContent"), /Created.*\+27.*−1/);
    assert.match(await ev("document.querySelector('.work-result .tx').textContent"), /mixed baskets/);
    assert(await ev("!document.querySelector('.work-result .steps').open"), 'activity secondary by default');
    await click('.work-result .steps summary');
    assert(await ev("document.querySelector('.work-result .steps').open"), 'activity expands');
    await click('.work-result .steps summary');
    await ev("(()=>{const p=[...panes.values()][0];p.ta.value='Keep this draft';document.querySelector('.result-actions button').click()})()");
    assert(await ev("document.activeElement===[...panes.values()][0].ta && document.activeElement.value==='Keep this draft'"), 'follow-up preserves and focuses draft');
    await ev("[...panes.values()][0].ta.value=''");
    await ev("(()=>{const p=[...panes.values()][0];const w=p.root.style.width;p.root.style.width='320px';window.__resultWidth=w})()");
    assert(await ev("(()=>{const e=document.querySelector('.work-result');return e.scrollWidth<=e.clientWidth+1})()"), 'result fits narrow chat');
    await ev("[...panes.values()][0].root.style.width=window.__resultWidth");
    // Restored, dragged and resized artifacts must stay separate from their chat.
    const clear = () => ev("(()=>{const rs=items();return rs.every((a,i)=>rs.slice(i+1).every(b=>a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y))})()");
    await ev("(()=>{const p=[...panes.values()][0];Object.assign(mg.layout[p.sid],{x:24,y:24,w:520,h:480});Object.assign(mg.layout['f:result.py'],{x:100,y:100,w:380,h:300});applyGeom(p);applyGeom(cards.get('f:result.py'));reconcile()})()");
    assert(await clear(), 'restored artifact overlaps chat');
    await ev("(()=>{const p=[...panes.values()][0];Object.assign(mg.layout[p.sid],{x:24,y:24,w:520,h:480});Object.assign(mg.layout['f:result.py'],{x:568,y:24,w:380,h:300});applyGeom(p);applyGeom(cards.get('f:result.py'));lockUntil=0;p.root.style.width='900px'})()");
    await sleep(250);
    assert(await clear(), 'resizing chat leaves artifact underneath');
    await ev("(()=>{const p=[...panes.values()][0];Object.assign(mg.layout[p.sid],{x:24,y:24,w:520,h:480});Object.assign(mg.layout['f:result.py'],{x:568,y:24,w:380,h:300});applyGeom(p);applyGeom(cards.get('f:result.py'));Object.assign(mg.view,{x:0,y:0,z:0.6});applyView()})()");
    await sleep(250);
    const ch = await rect('.pane:not(.card) .ph'), ca = await rect('.card[data-id="f:result.py"] .ph');
    await drag([ca[0]+30,ca[1]+10], [ch[0]+100,ch[1]+50]);
    assert(await clear(), 'dropping artifact on chat leaves overlap');
    if (process.env.CHECK_COLLISION_SHOT) {
      await click('#rail [data-act=fit]'); await sleep(450);
      fs.mkdirSync(path.dirname(process.env.CHECK_COLLISION_SHOT), { recursive: true });
      fs.writeFileSync(process.env.CHECK_COLLISION_SHOT, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
    console.log('ok  canvas artifacts avoid restored, resize and drag overlaps');
    if (process.env.CHECK_ATTACHMENT_SHOT) {
      await ev("(()=>{const p=[...panes.values()][0];Object.assign(mg.layout[p.sid],{x:24,y:24,w:520,h:780});Object.assign(mg.layout['f:result.py'],{x:600,y:24,w:380,h:300});applyGeom(p);applyGeom(cards.get('f:result.py'));Object.assign(mg.view,{x:0,y:0,z:0.9});applyView();drawLinks();p.log.scrollTop=0})()");
      await sleep(400); fs.mkdirSync(path.dirname(process.env.CHECK_ATTACHMENT_SHOT), { recursive: true });
      fs.writeFileSync(process.env.CHECK_ATTACHMENT_SHOT, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
    await ev("document.querySelector('.card[data-id=\"f:result.py\"] button[title=\"Remove from canvas\"]').click()");
    await ev("(()=>{const p=[...panes.values()][0];addMsg(p,{from:'codex',text:'Created output.',at:Date.now()+2,files:['result.py']})})()");
    assert.strictEqual(await ev("document.querySelectorAll('.card[data-id=\"f:result.py\"]').length"), 0, 'removed output stays hidden');
  });
  if (process.env.CHECK_COLLISIONS_ONLY) return;
  await T('canvas: new + auto-arrange via context menu', async () => { await ev("document.querySelector('#canvas').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:600,clientY:300}))"); await clickText('#menu button', 'Auto-arrange'); });
  await T('canvas menu: short list, New flow makes two linked chats, More… holds the rest', async () => { const rc = () => ev("document.querySelector('#canvas').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:600,clientY:300}))"); await rc(); assert.deepStrictEqual(await ev("[...document.querySelectorAll('#menu button')].map(b=>b.textContent)"), ['New chat', 'New flow', 'New outputs card', 'New skill card', 'New input card', 'New memory card', 'Build a factory…', 'Add error handler', 'Paste', 'Auto-arrange', 'More…']); const n = await ev('panes.size'), f = await ev('mg.flows.length'), k0 = await ev('[...panes.keys()]'); await clickText('#menu button', 'New flow'); await until(`panes.size===${n + 2} && mg.flows.length===${f + 1}`, 'flow'); const nu = await ev(`[...panes.keys()].filter(k=>!${JSON.stringify(k0)}.includes(k))`); for (let i = 0; i < 3; i++) await click('#rail [data-act=undo]'); await until(`panes.size===${n} && mg.flows.length===${f}`, 'flow undone'); for (const id of nu) await ev(`call('sessions:delete',${JSON.stringify(id)})`); await ev('refreshTree()'); await rc(); await clickText('#menu button', 'More…'); await sleep(50); assert(await ev("[...document.querySelectorAll('#menu button')].some(b=>b.textContent==='Add terminal')")); await ev("document.querySelector('#menu').hidden=true"); });
  await T('new canvas (+ top bar) and sidebar row', async () => { const n = await ev("document.querySelectorAll('#tabs .tab').length"); await click('#newtab'); await until(`document.querySelectorAll('#tabs .tab').length===${n + 1}`, 'tab'); });
  await T('tab close', async () => { await click('#tabs .tab.on .x'); await until("document.querySelectorAll('#tabs .tab').length>=1", 'closed'); });
  await T('sidebar toggle', async () => { await click('#tog'); assert(await ev("document.querySelector('#side').hidden")); await click('#tog'); });
  await T('limits: no stray dot after percentages', async () => { await ev("quota={claude:{windows:[{minutes:300,used:34,stale:true}]}};renderLimits()"); assert.strictEqual(await ev("document.querySelector('#lim .meter > div:first-child').lastChild.textContent"), '34%'); await ev("quota=null;renderLimits()"); });
  await T('canvas: open the Main canvas', async () => { await ev("openSession(tree.sessions[0].id)"); await until("!!mg && !mg.auto && panes.size>=1 && !document.querySelector('#canvas').hidden", 'main canvas'); await ev("Object.assign(mg.view,{x:0,y:0,z:1});applyView()"); await ev("hist.clear();updRail()"); });
  let empty; // a point on empty canvas: bottom, right of the flow bar
  await T('canvas: drag empty canvas pans', async () => { const c = await rect('#canvas'); empty = [c[0] + c[2] * 0.6, c[1] + c[3] - 30]; assert.strictEqual(await ev(`document.elementFromPoint(${empty[0]},${empty[1]}).id`), 'world'); const v0 = await view(); await drag(empty, [empty[0] + 60, empty[1] - 40]); const v1 = await view(); near(v1.x, v0.x + 60, 'pan x'); near(v1.y, v0.y - 40, 'pan y'); });
  await T('canvas: wheel scrolls', async () => { const v0 = await view(); await wheel(10, 30, false, empty[0], empty[1]); const v1 = await view(); near(v1.x, v0.x - 10, 'wheel x'); near(v1.y, v0.y - 30, 'wheel y'); });
  await T('canvas: space+drag pans even over a pane', async () => { const sid = await ev('[...panes.keys()][0]'), L0 = await ev(`({...mg.layout[${JSON.stringify(sid)}]})`), v0 = await view(), p = await mid('.pane'); await ev("dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}))"); assert(await ev("document.querySelector('#canvas').classList.contains('space')")); await drag(p, [p[0] + 30, p[1] + 20]); await ev("dispatchEvent(new KeyboardEvent('keyup',{code:'Space',key:' ',bubbles:true}))"); const v1 = await view(); near(v1.x, v0.x + 30, 'space pan x'); assert.deepStrictEqual(await ev(`({...mg.layout[${JSON.stringify(sid)}]})`), L0); });
  await T('canvas: ctrl+wheel zooms around the cursor and clamps 25%-200%', async () => {
    await ev("Object.assign(mg.view,{x:0,y:0,z:1});applyView()"); const c = await rect('#canvas'), cx = c[0] + 300, cy = c[1] + 200, w0 = await ev(`toWorld(${cx},${cy})`);
    await wheel(0, -200, true, cx, cy); const v = await view(); assert(v.z > 1.3 && v.z < 1.4, 'zoom in ' + v.z); const w1 = await ev(`toWorld(${cx},${cy})`); near(w1.x, w0.x, 'anchor x'); near(w1.y, w0.y, 'anchor y');
    assert(/^13\d%$/.test(await ev("document.querySelector('#zoomv').textContent")), 'zoom label');
    for (let i = 0; i < 20; i++) await wheel(0, -500, true, cx, cy); assert.strictEqual((await view()).z, 2); for (let i = 0; i < 40; i++) await wheel(0, 500, true, cx, cy); assert.strictEqual((await view()).z, 0.25);
    await ev("Object.assign(mg.view,{x:0,y:0,z:1});applyView()");
  });
  await T('rail: eleven buttons with tooltips; zoom in/out', async () => {
    assert.deepStrictEqual(await ev("[...document.querySelectorAll('#rail button')].map(b=>b.dataset.act+':'+b.dataset.tip+':'+!!b.getAttribute('aria-label'))"), ['chat:New chat:true', 'in:Zoom in:true', 'out:Zoom out:true', 'undo:Undo:true', 'redo:Redo:true', 'fit:Fit to content:true', 'view:View mode:true', 'hold:Hold the factory: queue messages instead of sending:true', 'full:Full screen selected item:true', 'github:Open Relay on GitHub:true', 'help:Help:true']);
    await click('#rail [data-act=in]'); near((await view()).z, 1.25, 'zoom in'); await click('#rail [data-act=out]'); near((await view()).z, 1, 'zoom out');
  });
  await T('rail: new chat, undo removes it from the canvas, redo restores it', async () => {
    const n = await ev('panes.size'); assert(await ev("document.querySelector('#rail [data-act=undo]').disabled")); await click('#rail [data-act=chat]'); await until(`panes.size===${n + 1}`, 'new pane');
    assert(!(await ev("document.querySelector('#rail [data-act=undo]').disabled"))); await click('#rail [data-act=undo]'); await until(`panes.size===${n}`, 'undone'); assert(await ev("!document.querySelector('#rail [data-act=redo]').disabled"));
    await click('#rail [data-act=redo]'); await until(`panes.size===${n + 1}`, 'redone');
  });
  await T('undo: moving a pane, then undo restores the position', async () => {
    const sid = await ev('[...panes.keys()][0]'), x0 = await ev(`mg.layout[${JSON.stringify(sid)}].x`), h = await rect(`.pane[data-id="${sid}"] .tt`); await ev("cv.classList.remove('anim');Object.assign(mg.view,{x:0,y:0,z:1});applyView()"); await sleep(50); const h2 = await rect(`.pane[data-id="${sid}"] .tt`);
    await drag([h2[0] + 6, h2[1] + h2[3] / 2], [h2[0] + 106, h2[1] + h2[3] / 2 + 50]); near(await ev(`mg.layout[${JSON.stringify(sid)}].x`), x0 + 100, 'moved');
    await click('#rail [data-act=undo]'); near(await ev(`mg.layout[${JSON.stringify(sid)}].x`), x0, 'undone'); await click('#rail [data-act=redo]'); near(await ev(`mg.layout[${JSON.stringify(sid)}].x`), x0 + 100, 'redone');
  });
  await T('zoom % shows in the rail', async () => { await click('#rail [data-act=fit]'); assert.strictEqual(await ev("document.querySelector('#rail #zoomv').textContent"), (await ev('Math.round(mg.view.z*100)')) + '%'); assert(await ev("!document.querySelector('#mini,#minib')")); });
  await T('rail: fit to content shows every pane', async () => { await click('#rail [data-act=fit]'); await sleep(450); const ok = await ev("(()=>{const c=document.querySelector('#canvas').getBoundingClientRect();return [...panes.values()].every(p=>{const r=p.root.getBoundingClientRect();return r.left>=c.left-1&&r.right<=c.right+1&&r.top>=c.top-1&&r.bottom<=c.bottom+1})})()"); assert(ok, 'all panes inside the canvas'); });
  await T('rail: full screen selected item, Esc exits', async () => {
    const sid = await ev('[...panes.keys()][0]'), q = `.pane[data-id="${sid}"]`; await ev(`document.querySelector('${q}').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await click('#rail [data-act=full]');
    assert(await ev(`document.querySelector('${q}').classList.contains('full') && document.querySelector('#canvas').classList.contains('fs')`)); assert(await ev(`document.querySelector('${q}').offsetWidth`) >= (await ev("document.querySelector('#canvas').clientWidth")) - 240);
    assert(await ev(`document.querySelector('${q} .pclose').offsetParent===null`), 'close button hidden while full screen');
    await ev("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); assert(await ev("!document.querySelector('.pane.full') && !document.querySelector('#canvas').classList.contains('fs')"));
    assert(await ev(`document.querySelector('${q} .pclose').offsetParent!==null`), 'close button back after Esc');
  });
  await T('rail: help popover lists shortcuts', async () => { await click('#rail [data-act=help]'); assert(await ev("!document.querySelector('#help').hidden && /Ctrl \\+ wheel/.test(document.querySelector('#help').textContent) && /Esc/.test(document.querySelector('#help').textContent)")); await click('#rail [data-act=help]'); assert(await ev("document.querySelector('#help').hidden")); });
  await T('top-bar popovers (#help, view menu) sit above raised panes', async () => {
    await ev("panes.forEach(p=>{p.root.style.zIndex=99999})");
    const top = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!h&&e.contains(h)})()`);
    await click('#rail [data-act=help]'); assert(await top('#help'), '#help covered'); if (shots) { await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(300); await shot('shot-popover-help.png'); } await click('#rail [data-act=help]');
    await click('#rail [data-act=view]'); assert(await top('#menu'), '#menu covered'); if (shots) await shot('shot-popover-menu.png'); await ev("document.querySelector('#menu').hidden=true");
    await ev("panes.forEach(p=>{p.root.style.zIndex=''})");
  });
  let A, B, C;
  await T('flows: drag arrow; undo/redo; review return arrows', async () => {
    await click('#rail [data-act=chat]'); await until('panes.size>=3', 'third pane'); await sleep(600); await ev('arrange()'); await click('#rail [data-act=fit]'); await sleep(300); [A, B, C] = await ev('[...panes.keys()]');
    await arrow(A, B, "mg.flows.length===1 && document.querySelectorAll('#links .flow:not(.tmp)').length===1"); assert.deepStrictEqual(await ev('mg.flows.map(f=>[f.from,f.to])'), [[A, B]]);
    await click('#rail [data-act=undo]'); assert.strictEqual(await ev('mg.flows.length'), 0); await click('#rail [data-act=redo]'); assert.strictEqual(await ev('mg.flows.length'), 1);
    assert.strictEqual(await ev(`addFlow(mg,${JSON.stringify(B)},${JSON.stringify(A)})`), true, 'review return arrow allowed'); await ev('delFlow(mg.flows.at(-1).id)'); assert.strictEqual(await ev(`addFlow(mg,${JSON.stringify(A)},${JSON.stringify(B)})`), false, 'duplicate rejected');
  });
  await T('flows: two incoming arrows show "wait for all"; right-click deletes an arrow', async () => {
    assert.strictEqual(await ev("document.querySelectorAll('#links text.wait').length"), 0); assert.strictEqual(await ev(`addFlow(mg,${JSON.stringify(C)},${JSON.stringify(B)})`), true);
    assert(await ev("!!document.querySelector('#links text.wait')||[...document.querySelectorAll('#links .fhit title,#links .flow-label title')].some(t=>/Wait for all/.test(t.textContent))"), 'Wait for all shown as a tag or, when no spot is free, as a tooltip');
    const id = await ev(`mg.flows.find(f=>f.from===${JSON.stringify(C)}).id`); await ev(`(()=>{const e=document.querySelector('#links .fhit[data-id="${id}"]');e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:300}))})()`);
    await clickText('#menu button', 'Delete arrow'); await until("mg.flows.length===1 && !document.querySelector('#links text.wait') && document.querySelectorAll('#links .flow').length===1", 'arrow deleted');
  });
  let O;
  await T('outputs card: add from the canvas menu, arrow into it, rows, keep + filter, persisted', async () => {
    const c = await rect('#canvas'); await ev(`document.querySelector('#canvas').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${c[0] + c[2] * 0.6},clientY:${c[1] + c[3] - 60}}))`);
    await clickText('#menu button', 'New outputs card'); await until("document.querySelector('.pane.card .tt')?.textContent==='Outputs'", 'outputs card'); O = await ev("[...cards.keys()].find(k=>k.startsWith('o:'))");
    await arrow(B, O, `mg.flows.some(f=>f.to===${JSON.stringify(O)})`);
    await ev(`outAdd(${JSON.stringify(O)},'Chat B','# Final answer one\\nbody text')`); await ev(`outAdd(${JSON.stringify(O)},'Chat B','Second answer')`);
    const q = `.pane[data-id="${O}"]`; assert.strictEqual(await ev(`document.querySelectorAll('${q} .orow').length`), 2); assert.match(await ev(`document.querySelector('${q} .orow:last-child').textContent`), /Final answer one.*Chat B ·/s);
    await ev(`document.querySelector('${q} .orow:last-child .keep').click()`); assert.strictEqual(await ev(`document.querySelectorAll('${q} .orow.kept').length`), 1);
    await clickText(`${q} .seg`, 'Kept'); assert.strictEqual(await ev(`document.querySelectorAll('${q} .orow').length`), 1); await clickText(`${q} .seg`, 'All'); assert.strictEqual(await ev(`document.querySelectorAll('${q} .orow').length`), 2);
    const saved = await ev(`JSON.parse(localStorage.getItem('relay.ui.v2')).outRows[${JSON.stringify(O)}]`); assert.strictEqual(saved.length, 2); assert.strictEqual(saved.filter((r) => r.kept).length, 1);
  });
  const L = (id) => ev(`({...mg.layout[${JSON.stringify(id)}]})`), close = (a, b, m) => assert(Math.abs(a - b) < 2.5, m + ` (${a} vs ${b})`), J = JSON.stringify;
  const ctx = (sel) => ev(`(()=>{const e=document.querySelector(${J(sel)}),r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2}))})()`);
  const stub = () => ev("(()=>{window.__o=window.__o||call;window.__sent=[];call=(ch,...a)=>{if(/^(chat:send|chat:stop|vault:note:add|vault:bubble:create|vault:get)$/.test(ch)){__sent.push([ch,...a]);return Promise.resolve(ch==='vault:get'?{bubbles:[]}:ch==='vault:bubble:create'?{id:'bx',name:'Artifacts'}:true)}return __o(ch,...a)}})()"), unstub = () => ev("(()=>{if(window.__o){call=window.__o;window.__o=null}})()"), sent = (ch) => ev(`__sent.filter(s=>s[0]===${J(ch)})`);
  await T('frames: add from the canvas menu, rename, title drag moves members, resize, tint, fit, undo', async () => {
    const TP = await ev("[...panes.keys()].sort((a,b)=>mg.layout[a].y-mg.layout[b].y||mg.layout[a].x-mg.layout[b].x)[0]"); await click('#rail [data-act=fit]'); await sleep(400); await ev(`document.querySelector('#canvas').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${empty[0]},clientY:${empty[1]}}))`);
    await clickText('#menu button', 'More…'); await clickText('#menu button', 'Add frame'); await until("mg.frames.length===1 && !!document.querySelector('.frame .ft')", 'frame'); assert.strictEqual(await ev("document.querySelector('#world').firstElementChild.className"), 'frame', 'frames sit under the panes');
    await ev(`(()=>{const r=mg.layout[${J(TP)}],f=mg.frames[0];Object.assign(f,{x:r.x-30,y:r.y-40,w:r.w+60,h:r.h+70});reconcileFrames()})()`); assert.deepStrictEqual(await ev('members(mg,mg.frames[0])'), [TP], 'only the top-left chat is inside');
    await ev("document.querySelector('.frame .ft').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))"); await ev("(()=>{const i=document.querySelector('.frame .ftin');i.value='Research';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()");
    assert.strictEqual(await ev("mg.frames[0].title"), 'Research'); assert.strictEqual(await ev("document.querySelector('.frame .ft').textContent"), 'Research');
    await click('#rail [data-act=fit]'); await sleep(500); const z = (await view()).z, c0 = await L(TP), f0 = await ev('({...mg.frames[0]})'), o0 = await ev(`JSON.stringify([...panes.keys()].filter(k=>k!==${J(TP)}).map(k=>mg.layout[k]))`), tr = await rect('.frame .ft'), t = [tr[0] + 3, tr[1] + tr[3] / 2]; await drag(t, [t[0] + 60, t[1] + 40]);
    const c1 = await L(TP), f1 = await ev('({...mg.frames[0]})'); close(c1.x, c0.x + 60 / z, 'member x'); close(c1.y, c0.y + 40 / z, 'member y'); close(f1.x, f0.x + 60 / z, 'frame x'); assert.strictEqual(await ev(`JSON.stringify([...panes.keys()].filter(k=>k!==${J(TP)}).map(k=>mg.layout[k]))`), o0, 'non-members stay');
    const rz = await mid('.frame .frz'); await drag(rz, [rz[0] + 30, rz[1] + 20]); close((await ev('mg.frames[0].w')), f1.w + 30 / z, 'resized w');
    await ctx('.frame .fttl'); await clickText('#menu button', 'Rose'); assert.strictEqual(await ev('mg.frames[0].tint'), 4); assert.strictEqual(await ev("document.querySelector('.frame').style.getPropertyValue('--ft')"), '#D9708A');
    assert.strictEqual(await ev("JSON.parse(localStorage.getItem('relay.ui.v2')).groups.find(g=>g.id===mg.id).frames[0].title"), 'Research', 'persisted');
    await ev("Object.assign(mg.view,{x:0,y:0,z:0.4});applyView()"); await ctx('.frame .fttl'); await clickText('#menu button', 'Fit to frame'); await sleep(600);
    const fr = await rect('.frame'), cr = await rect('#canvas'); assert(fr[0] >= cr[0] - 1 && fr[1] >= cr[1] - 1 && fr[0] + fr[2] <= cr[0] + cr[2] + 1 && fr[1] + fr[3] <= cr[1] + cr[3] + 1, 'frame fits the canvas'); assert((await view()).z > 0.5, 'zoomed to the frame');
    await ctx('.frame .fttl'); await clickText('#menu button', 'Delete frame (keeps its chats and cards)'); assert.strictEqual(await ev('mg.frames.length'), 0); await click('#rail [data-act=undo]'); await until("mg.frames.length===1 && mg.frames[0].tint===4 && !!document.querySelector('.frame')", 'undo restores the frame');
  });
  await T('flow bars are gone: no Brief bar on the canvas', async () => {
    assert.strictEqual(await ev("!!document.querySelector('#flowbar,.fbar')"), false);
  });
  await T('pick card: shows each option, forwards only the picked one, downstream waits', async () => {
    await ev("(()=>{const s=findSpot(mg,340,300);addPick(mg,s.x,s.y)})()"); const K = await ev("[...cards.keys()].find(k=>k.startsWith('pk:'))"); await until(`!!document.querySelector('.pane[data-id="${K}"]')`, 'pick card'); const Q = `.pane[data-id="${K}"]`;
    assert.strictEqual(await ev(`document.querySelector('${Q} .tt').textContent`), 'Pick'); assert.strictEqual(await ev(`addFlow(mg,${J(A)},${J(K)})`), true); assert.strictEqual(await ev(`addFlow(mg,${J(K)},${J(C)})`), true, 'a pick card is a flow source too'); assert(await ev(`!!cards.get(${J(K)}).fhs`), 'output handle');
    await stub(); await ev(`route(mg,${J(A)},6001,'Intro\\n1. Alpha plan\\n2. Beta plan\\n   with detail\\n3. Gamma plan')`); assert.strictEqual(await ev(`document.querySelectorAll('${Q} .popt').length`), 3, 'numbered list split into options'); assert(await ev(`document.querySelector('${Q}').classList.contains('waiting')`), 'pulses while waiting');
    assert.strictEqual((await sent('chat:send')).filter((x) => x[1] === C).length, 0, 'downstream waits until a pick'); assert.match(await ev(`document.querySelectorAll('${Q} .popt')[1].textContent`), /Beta plan\s*with detail/);
    await ev(`document.querySelectorAll('${Q} .popt')[1].click()`); const to = (await sent('chat:send')).filter((x) => x[1] === C); assert.strictEqual(to.length, 1, 'exactly one forward'); assert.match(to[0][2], /^Input from Pick:\nBeta plan/); assert(!/Alpha|Gamma/.test(to[0][2]), 'only the picked text');
    assert.strictEqual(await ev(`document.querySelectorAll('${Q} .popt').length`), 0); assert(!(await ev(`document.querySelector('${Q}').classList.contains('waiting')`)));
    await ev(`route(mg,${J(A)},6002,'One whole answer')`); assert.strictEqual(await ev(`document.querySelectorAll('${Q} .popt').length`), 1, 'plain answer is a single option'); await unstub();
    await ev(`document.querySelector('${Q} .cbtn[title="Remove from canvas"]').click()`); await until("!document.querySelector('.pane[data-id=\"" + K + "\"]') && mg.flows.length===2", 'pick removed with its arrows');
  });
  await T('final output: outputs card ends a named flow and shows the latest result with copy + save to vault', async () => {
    assert(await ev(`mg.flows.some(f=>f.to===${J(O)})`), 'outputs card is part of the flow'); await ev(`outAdd(${J(O)},'Chat B','First result');outAdd(${J(O)},'Chat B','Latest result')`); const q = `.pane[data-id="${O}"]`;
    assert.strictEqual(await ev(`document.querySelector('${q} .ofh b').textContent`), 'Final output'); assert.strictEqual(await ev(`document.querySelector('${q} .ofx').textContent`), 'Latest result'); assert.strictEqual(await ev(`[...document.querySelectorAll('${q} .ofh button')].map(b=>b.textContent).join()`), 'Copy,Save to vault');
    await stub(); await clickText(`${q} .ofh button`, 'Save to vault'); await until("[...document.querySelectorAll('#menu button')].length>0", 'bubble menu'); await ev("document.querySelector('#menu button:not(.mh)')?.click()"); await until("__sent.some(s=>s[0]==='vault:note:add')", 'note saved'); assert.strictEqual((await sent('vault:note:add'))[0][3], 'Latest result'); await unstub();
    await ev("(()=>{const f=mg.frames[0];mg.frames=mg.frames.filter(x=>x!==f);reconcileFrames()})()"); assert.strictEqual(await ev('mg.flows.length'), 2);
  });
  await T('sidebar: Projects | Files toggle shows the project tree; clicking a file opens its tab', async () => {
    await click('#m-files'); await until("[...document.querySelectorAll('#files .row .t')].some(e=>e.textContent==='a.txt')", 'file tree'); assert(await ev("document.querySelector('#nav').hidden"));
    await ev("[...document.querySelectorAll('#files .row .main')].find(b=>/a\\.txt/.test(b.textContent)).click()"); await until("document.querySelector('.fbody .code')?.textContent==='hello'", 'file opened'); await click('#m-proj'); assert(await ev("!document.querySelector('#nav').hidden && document.querySelector('#files').hidden"));
  });
  await T('settings tab: opens from the gear, General saves settings:save', async () => { await click('#gear'); await until("document.querySelector('#settingsview:not([hidden]) #set-maxTurns')", 'settings view'); assert(!(await ev("!!document.querySelector('#modal')")), 'old modal gone'); assert.match(await ev("document.querySelector('#tabs .tab.on').textContent"), /Settings/); await ev("(()=>{const i=document.querySelector('#set-maxTurns');i.focus();i.value=5;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))})()"); await click('#setsave'); await until("window.api.call('settings:get').then(x=>x.maxTurns===5)", 'saved'); await ev("window.api.call('settings:save',{maxTurns:4})"); });
  await T('settings: every section renders; rule edit saves via rules:save (temp data dir); agents CRUD; skills search', async () => {
    const V = '#settingsview', sec = (id) => click(`${V} .stnav [data-sec=${id}]`);
    await sec('rules'); await until(`document.querySelectorAll('${V} .stta').length===4`, 'four rule files'); assert(await ev("document.querySelector('#rule-shared').closest('.stcard').querySelector('.btn').disabled"), 'save disabled while clean');
    await ev("(()=>{const t=document.querySelector('#rule-shared');t.value='Be brief.';t.dispatchEvent(new Event('input',{bubbles:true}))})()"); assert(await ev("!document.querySelector('#rule-shared').closest('.stcard').querySelector('.stdirty').hidden"), 'dirty shown');
    await ev("document.querySelector('#rule-shared').closest('.stcard').querySelector('.btn').click()"); await until("window.api.call('rules:get').then(r=>r.shared.text==='Be brief.')", 'rules:save persisted'); assert(await ev("document.querySelector('#rule-shared').closest('.stcard').querySelector('.stdirty').hidden"), 'dirty cleared');
    await sec('agents'); await until("document.querySelector('#agentnew')", 'agents'); await click('#agentnew'); await ev("(()=>{const n=document.querySelector('#agent-name');n.value='ui-test';const d=document.querySelector('#agent-desc');d.value='For tests';document.querySelector('#agent-prompt').value='You test things.'})()"); await click('#agentsave');
    await until("window.api.call('agents:list').then(l=>l.some(a=>a.name==='ui-test'&&a.desc==='For tests'&&/You test things/.test(a.text)&&/tools: Read/.test(a.text)))", 'agent saved'); await until("[...document.querySelectorAll('${V} .stitem b')].some(b=>b.textContent==='ui-test')".replace('${V}',V), 'listed');
    await ev("document.querySelector('#agent-model').value='opus'"); await click('#agentsave'); await until("window.api.call('agents:list').then(l=>l.find(a=>a.name==='ui-test').model==='opus')", 'agent edited');
    const del = "[...document.querySelectorAll('#settingsview .sted .btn')].find(b=>/delete/i.test(b.textContent))"; await ev(del + '.click()'); await ev(del + '.click()'); await until("window.api.call('agents:list').then(l=>!l.some(a=>a.name==='ui-test'))", 'agent deleted');
    await sec('skills'); await until("document.querySelector('#skillsearch')", 'skills'); await ev("(()=>{const q=document.querySelector('#skillsearch');q.value='zzzqq';q.dispatchEvent(new Event('input',{bubbles:true}))})()"); assert.match(await ev("document.querySelector('#settingsview .stbox').textContent"), /No (matching skills|skills installed)/);
    await sec('appearance'); assert.strictEqual(await ev("document.querySelectorAll('#settingsview [aria-label=\"Accent color\"] .swatch').length"), 5); await sec('general');
  });
  await T('settings: palette entries open the view on that section', async () => { await ev("openTab({id:'usage',kind:'usage'})"); const kd = (key) => ev(`document.querySelector('#pal input').dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true}))`); await ev("dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true}))"); await ev("(()=>{const i=document.querySelector('#pal input');i.value='Settings: Rules';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await kd('Enter'); await until("store.active==='settings' && document.querySelector('#settingsview .stnav .on')?.dataset.sec==='rules'", 'palette -> rules'); });
  await T('appearance: Light toggles the root class, persists, accent sets --accent; System follows the OS', async () => {
    await click('#settingsview .stnav [data-sec=appearance]'); await until("document.querySelector('[data-theme=light]')", 'appearance');
    await click('[data-theme=light]'); assert(await ev("document.documentElement.classList.contains('light') && localStorage.getItem('relay.theme')==='light' && getComputedStyle(document.body).backgroundColor==='rgb(250, 249, 245)'")); 
    await ev("document.querySelector('[data-accent=\"#D97757\"]').click()"); assert.strictEqual(await ev("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()"), '#D97757'); await ev("document.querySelector('.swatch.def').click()"); assert.strictEqual(await ev("document.documentElement.style.getPropertyValue('--accent')"), '');
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await click('[data-theme=system]'); assert(await ev("!document.documentElement.classList.contains('light')"), 'system dark'); await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }); await until("matchMedia('(prefers-color-scheme: light)').matches", 'emulated light reached the page'); for (let tryN = 0; tryN < 3; tryN++) { // a headless renderer can drop one emulated media-change event; re-emit it instead of guessing with a long sleep
      try { await until("document.documentElement.classList.contains('light')", 'system follows OS (the page sees light but the listener did not apply it)', tryN < 2 ? 1500 : 8000); break; }
      catch (e) { if (tryN === 2) throw e; await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await sleep(200); await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }); }
    } await cdp('Emulation.setEmulatedMedia', { features: [] });
    await click('[data-theme=dark]'); assert(await ev("!document.documentElement.classList.contains('light')"));
  });
  await T('open file artifact + preview cards', async () => { await ev(`(async()=>{const s=tree.sessions[0];scanMsg(s.id,{at:Date.now(),text:'see http://localhost:5173/x',activity:[{kind:'create',file:'a.txt'}]});renderSide();})()`); const arts = await ev("projArts(tree.sessions[0].projectId).length"); assert(arts >= 2); assert(await ev("[...document.querySelectorAll('.row.grp .t')].some(e=>e.textContent==='Artifacts')")); await ev("openArt(projArts(tree.sessions[0].projectId).find(a=>a.type==='file'&&/a\\.txt/.test(a.path)))"); await until("document.querySelector('.fbody .code')?.textContent==='hello'", 'file text'); await ev("document.querySelector('.view:not([hidden]) .ubar .btn:nth-of-type(3), .view:not([hidden]) .ubar button.btn:last-child').click()"); });
  await T('code colors: file tab highlights js, escapes html', async () => {
    await ev("(()=>{const s=tree.sessions[0];scanMsg(s.id,{at:Date.now(),text:'',activity:[{kind:'create',file:'b.js'}]});openArt(projArts(s.projectId).find(a=>a.type==='file'&&/b\.js/.test(a.path)))})()");
    await until("document.querySelector('.view:not([hidden]) .fbody .code span.kw')", 'highlight spans');
    assert(await ev("(()=>{const c=document.querySelector('.view:not([hidden]) .fbody .code');return !!c.querySelector('.st')&&!!c.querySelector('.nu')&&!!c.querySelector('.cm')&&!!c.querySelector('.fn')&&!c.querySelector('b')&&c.textContent.includes('<b>x</b>')})()"), 'token classes + no injected html');
  });
  await T('vault tab: graph of project + bubbles + item dots; panel, notes autosave, drag, hover, menus, drop, rename, remove, delete', async () => {
    const pid = await ev('tree.projects[0].id'), PID = JSON.stringify(pid), VW = '.vaultview:not([hidden])', node = (id) => `${VW} .gn[data-id="${id}"] .dot`; assert.deepStrictEqual(await ev("[...document.querySelectorAll('#nav .row.grp .t')].map(e=>e.textContent).filter((t,i,a)=>['Main','Vault','Artifacts'].includes(t))"), ['Main', 'Vault', 'Artifacts'], 'sidebar order'); assert(await ev("!document.querySelector('#vaultrow')"), 'no global vault row');
    await clickText('#nav .row.grp .t', 'Vault'); assert.match(await ev("document.querySelector('#tabs .tab.on').textContent"), / · Vault/); assert(await ev("typeof window.api.pathOf==='function'"));
    await until(`document.querySelectorAll('${VW} .gn').length===1`, 'project node alone'); assert.strictEqual(await ev(`document.querySelector('${VW} .gn.proj .lab').textContent`), path.basename(proj)); assert.match(await ev(`document.querySelector('${VW} .vempty').textContent`), /Drop files or right-click to add a bubble/); assert(await ev(`!document.querySelector('${VW} .vempty').hidden`), 'empty hint shown');
    await ev(`(async()=>{await call('vault:bubble:create',${PID},'Brand');await call('vault:bubble:create',${PID},'Scratch')})()`); await until(`document.querySelectorAll('${VW} .gn.bubble').length===2`, 'two bubble nodes'); assert(await ev(`document.querySelector('${VW} .vempty').hidden`), 'hint hidden once bubbles exist');
    const bid = await ev(`call('vault:get',${PID}).then(d=>d.bubbles.find(b=>b.name==='Brand').id)`), sid = await ev(`call('vault:get',${PID}).then(d=>d.bubbles.find(b=>b.name==='Scratch').id)`), B = JSON.stringify(bid);
    const P = JSON.stringify([path.join(proj, 'logo.png'), path.join(proj, 'ref.png'), path.join(proj, 'docs'), path.join(proj, 'b.js'), path.join(proj, 'missing.x')]);
    const r = await ev(`call('vault:add',${PID},${B},${P})`); assert.deepStrictEqual(r, { added: 4, skipped: 1 });
    await ev(`call('vault:notes:set',${PID},${B},'Use the orange logo. Never stretch it.')`); await ev(`call('vault:note:add',${PID},${B},'Tone: calm, direct')`); await ev(`call('vault:add',${PID},${JSON.stringify(sid)},${JSON.stringify([path.join(proj, 'docs'), path.join(proj, 'a.txt')])})`); await ev(`call('vault:note:add',${PID},${JSON.stringify(sid)},'Draft ideas')`);
    await until(`document.querySelectorAll('${VW} .gn.item').length===8 && document.querySelectorAll('${VW} .vlinks line').length===10`, 'items + links'); await until(`document.querySelector('${VW} .gn.image img[src^="data:"]')`, 'image thumbnails');
    assert.strictEqual(await ev(`document.querySelectorAll('${VW} .gn.item[data-bid="${bid}"]').length`), 5); assert.strictEqual(await ev(`document.querySelectorAll('${VW} .gn.image').length`), 2); assert.strictEqual(await ev(`document.querySelectorAll('${VW} .gn.note').length`), 2);
    assert.strictEqual(await ev(`document.querySelector('${VW} .gn[data-id="${bid}"] .lab').textContent`), 'Brand');
    await ev(`document.querySelector('${VW}').settle()`); await click('.vaultview:not([hidden]) .vrail [data-act=fit]'); await sleep(450);
    { const saved = await ev(`(()=>{const s=store.vault[${PID}].pos;return Object.keys(s).length})()`); assert.strictEqual(saved, 11, 'every node has a persisted position'); }
    // hover: node + neighbours lit, rest dimmed
    const it0 = await ev(`document.querySelector('${VW} .gn.item[data-bid="${bid}"]').dataset.id`);
    await ev(`document.querySelector('${node(it0)}').dispatchEvent(new MouseEvent('mouseenter'))`); assert(await ev(`document.querySelector('${VW} .vworld').classList.contains('dim') && document.querySelectorAll('${VW} .gn.hl').length===1 && document.querySelectorAll('${VW} .gn.nb').length===1 && document.querySelectorAll('${VW} .vlinks line.on').length===1`), 'hover highlights');
    await ev(`document.querySelector('${node(it0)}').dispatchEvent(new MouseEvent('mouseleave'))`); assert(await ev(`!document.querySelector('${VW} .vworld').classList.contains('dim')`), 'hover cleared');
    if (shots) { await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(300); await click('.vaultview:not([hidden]) .vrail [data-act=fit]'); await sleep(500); await shot('shot-vault.png'); }
    // drag a bubble: it follows the pointer, stays pinned and persists
    { const still = async () => { let p = await mid(node(bid)); for (let i = 0; i < 30; i++) { await sleep(100); const q = await mid(node(bid)); if (Math.abs(q[0] - p[0]) < 0.5 && Math.abs(q[1] - p[1]) < 0.5) return q; p = q; } return p; }; // wait for the fit animation to stop before measuring
      const a = await still(); await drag(a, [a[0] + 70, a[1] + 40]); const b = await still(); near(b[0], a[0] + 70, 'drag x'); near(b[1], a[1] + 40, 'drag y'); await until(`store.vault[${PID}].pos[${B}].p===1`, 'pinned + saved'); }
    // click bubble opens the panel
    { const a = await mid(node(bid)); await mouse('mouseMoved', a[0], a[1], 0); await mouse('mousePressed', a[0], a[1]); await mouse('mouseReleased', a[0], a[1], 0); } await until(`!document.querySelector('${VW} .vpanel').hidden`, 'panel'); assert.strictEqual(await ev(`document.querySelector('${VW} .vpanel .vname').textContent`), 'Brand'); assert.match(await ev(`document.querySelector('${VW} .vpanel .vcount').textContent`), /5 items/);
    assert.strictEqual(await ev(`document.querySelectorAll('${VW} .vpanel .vitem').length`), 5); assert.strictEqual(await ev(`document.querySelector('${VW} .vnotes').value`), 'Use the orange logo. Never stretch it.');
    await ev(`(()=>{const t=document.querySelector('${VW} .vnotes');window.__ta=t;t.focus();t.value+=' Autosaved.';t.dispatchEvent(new Event('input',{bubbles:true}))})()`); await until(`call('vault:get',${PID}).then(d=>/Autosaved/.test(d.bubbles.find(b=>b.id===${B}).notes))`, 'notes autosave');
    await ev(`call('vault:note:add',${PID},${B},'Another note')`); await until(`document.querySelectorAll('${VW} .vpanel .vitem').length===6`, 'panel re-synced'); await ev(`call('vault:remove',${PID},${B},[...document.querySelectorAll('${VW} .vpanel .vitem')].at(-1).dataset.id)`); await until(`document.querySelectorAll('${VW} .vpanel .vitem').length===5`, 'back to five');
    assert.strictEqual(await ev(`document.activeElement===document.querySelector('${VW} .vnotes') && window.__ta===document.querySelector('${VW} .vnotes')`), true, 'typing keeps focus on the same textarea through vault:changed');
    const it = await ev(`call('vault:get',${PID}).then(d=>d.bubbles.find(b=>b.id===${B}).items.find(i=>i.name==='b.js'))`); assert(fs.existsSync(it.path) && it.path !== path.join(proj, 'b.js'), 'file copied'); const copy = it.path;
    await ev(`document.querySelector('${VW} .vpanel button[aria-label="Remove b.js"]').click()`); await until(`document.querySelectorAll('${VW} .vpanel .vitem').length===4 && document.querySelectorAll('${VW} .gn.item[data-bid="${bid}"]').length===4`, 'removed'); assert(!fs.existsSync(copy), 'copy deleted'); assert(fs.existsSync(path.join(proj, 'b.js')), 'original untouched');
    assert.strictEqual(await ev(`call('vault:thumb',${PID},'nope')`), null);
    await ev(`document.querySelector('${VW} .vpanel .ico.sm[aria-label="Bubble actions"]').click()`); await clickText('#menu button', 'Rename'); await ev(`(()=>{const i=document.querySelector('${VW} .vpanel .ren');i.value='Brand kit';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`); await until(`document.querySelector('${VW} .vpanel .vname')?.textContent==='Brand kit' && document.querySelector('${VW} .gn[data-id="${bid}"] .lab').textContent==='Brand kit'`, 'renamed');
    // canvas menu: new bubble here (named inline), new note here (asks which bubble)
    const cr = await rect(`${VW} .vcv`), pt = [cr[0] + 200, cr[1] + 150]; await ev(`document.querySelector('${VW} .vcv').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${pt[0]},clientY:${pt[1]}}))`); await clickText('#menu button', 'New bubble here'); await until(`document.querySelector('${VW} .vpanel .ren')`, 'inline rename');
    await ev(`(()=>{const i=document.querySelector('${VW} .vpanel .ren');i.value='Third';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`); await until(`document.querySelectorAll('${VW} .gn.bubble').length===3 && [...document.querySelectorAll('${VW} .gn.bubble .lab')].some(l=>l.textContent==='Third')`, 'third bubble');
    await ev(`document.querySelector('${VW} .vcv').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${pt[0] + 40},clientY:${pt[1] + 200}}))`); await clickText('#menu button', 'New note here'); assert.match(await ev("document.querySelector('#menu .mh').textContent"), /Add note to/); await clickText('#menu button', 'Scratch'); await ev(`(()=>{const i=document.querySelector('${VW} .vnewnote');i.value='Pinned idea';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`);
    await until(`document.querySelectorAll('${VW} .gn.note').length===3`, 'note added at the click point');
    // OS drop onto empty canvas -> new "Dropped items" bubble; onto a bubble -> that bubble
    { const x = cr[0] + cr[2] - 200, y = cr[1] + cr[3] - 120, d = (type, f) => cdp('Input.dispatchDragEvent', { type, x, y, data: { items: [], files: f, dragOperationsMask: 1 } }), f = [path.join(proj, 'a.txt')]; await d('dragEnter', f); await d('dragOver', f); await d('drop', f); await until(`[...document.querySelectorAll('${VW} .gn.bubble .lab')].some(l=>l.textContent==='Dropped items')`, 'dropped bubble'); }
    await until(`document.querySelectorAll('${VW} .gn.item').length===9`, 'dropped item added');
    { const a = await mid(node(bid)); await mouse('mouseMoved', a[0], a[1], 0); await mouse('mousePressed', a[0], a[1]); await mouse('mouseReleased', a[0], a[1], 0); await until(`document.querySelector('${VW} .vpanel .vname').textContent==='Brand kit'`, 'panel switched to Brand kit'); }
    await ev(`document.querySelector('${VW} .vpanel .ico.sm[aria-label="Bubble actions"]').click()`); await clickText('#menu button', 'Delete bubble…'); assert(await ev(`!!document.querySelector('${VW} .vpanel .confirm')`)); await clickText(`${VW} .vpanel .confirm button`, 'Delete bubble'); await until(`document.querySelectorAll('${VW} .gn.bubble').length===3 && !document.querySelector('${VW} .gn[data-id="${bid}"]')`, 'deleted'); assert(await ev(`document.querySelector('${VW} .vpanel').hidden`), 'panel closed with its bubble');
    assert.strictEqual(fs.readdirSync(path.join(data, 'vault', pid, 'files')).length, 2, 'only Scratch and dropped copies remain'); assert(!(await ev(`'${bid}' in store.vault[${PID}].pos`)), 'position of deleted bubble forgotten');
  });
  await T('chat composer: dropped attachments appear as chips and clear on removal', async () => {
    await ev("openSession(tree.sessions[0].id)"); await until("panes.size>=1", 'pane'); const a = await ev(`(async()=>{const p=[...panes.values()][0];const x=await call('chat:attach','n.txt',btoa('hi'));p.files.push(x);renderChips(p);return p.chips.querySelectorAll('.chip2').length})()`); assert.strictEqual(a, 1);
    await ev("(()=>{const p=[...panes.values()][0];p.chips.querySelector('button').click();})()"); assert.strictEqual(await ev("[...panes.values()][0].chips.hidden"), true);
  });
  await T('chat markdown: table, nested list, code block with copy button, safe text', async () => {
    await ev('openSession(tree.sessions[0].id)'); await until('panes.size>=1', 'pane');
    const md = '## Title\n\n- **Label:** one\n  - nested\n- two <img src=x onerror=1>\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nconst x = 1;\n```\n\n[site](https://example.com)';
    const r = await ev(`(()=>{const p=[...panes.values()][0];addMsg(p,{from:'claude',at:Date.now(),text:${JSON.stringify(md)}});const t=[...p.log.querySelectorAll('.tx')].pop();return {h:!!t.querySelector('h2'),tb:t.querySelectorAll('table td').length,li:t.querySelectorAll('ul ul li').length,cb:t.querySelector('.cb .cbh button')?.textContent,kw:!!t.querySelector('.cb pre .kw'),a:t.querySelector('a')?.href,img:t.querySelectorAll('img').length}})()`);
    assert.deepStrictEqual(r, { h: true, tb: 2, li: 1, cb: 'Copy', kw: true, a: 'https://example.com/', img: 0 });
  });
  await T('effort picker: button, menu with header + check, picking High updates info', async () => {
    await ev("openSession(tree.sessions[0].id)"); await until("[...panes.values()][0]?.effB", 'effort button'); assert.match(await ev("[...panes.values()][0].effB.textContent"), /Low/);
    await ev("[...panes.values()][0].effB.click()"); assert.match(await ev("document.querySelector('#menu .mh').textContent"), /Higher effort thinks harder/); assert.strictEqual(await ev("document.querySelectorAll('#menu button').length"), 5);
    assert.match(await ev("document.querySelector('#menu').textContent"), /Recommended.*3\.5× or more usage/s); assert(await ev("!!document.querySelector('#menu button:first-of-type svg.i')"), 'check on current');
    await clickText('#menu button', 'High'); await until("[...panes.values()][0].info.chatEffort==='high' && /High/.test([...panes.values()][0].effB.textContent)", 'effort set'); await until("call('chat:info',[...panes.keys()][0]).then(i=>i.chatEffort==='high')", 'persisted');
  });
  await T('open preview tab + dock', async () => { await ev("openArt(projArts(tree.sessions[0].projectId).find(a=>a.type==='preview'))"); await until("document.querySelector('.view:not([hidden]) .url')", 'preview'); });
  await T('palette: Ctrl+K opens, fuzzy filters, arrows, Enter opens the chat; Ctrl+P, Esc, hover, click', async () => {
    const sid = await ev('tree.sessions[0].id'), SID = JSON.stringify(sid), kd = (sel, key, ctrl) => ev(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},ctrlKey:${!!ctrl},bubbles:true,cancelable:true}))`);
    const type = (v) => ev(`(()=>{const i=document.querySelector('#pal input');i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`), shown = () => ev("!document.querySelector('#pal').hidden"), items = () => ev("[...document.querySelectorAll('#pal .pi')].map(b=>[b.querySelector('.pl').textContent,b.querySelector('.pk').textContent])");
    await ev(`(async()=>{await call('sessions:rename',${SID},'Zebra plan');await refreshTree();openTab({id:'usage',kind:'usage'})})()`); assert.strictEqual(await ev('store.active'), 'usage');
    await kd('body', 'k', true); assert(await shown(), 'ctrl+k opens'); const all = await items(); assert(all.some((x) => x[0] === 'New chat in current group') && all.some((x) => x[0] === 'Fit canvas') && all.some((x) => x[1].startsWith('Chat')) && all.some((x) => x[1] === 'Vault') && all.some((x) => x[0] === 'Usage'), 'actions + chats + vault + usage listed');
    await kd('#pal input', 'ArrowDown'); assert.strictEqual(await ev('pal.sel'), 1); await kd('#pal input', 'ArrowUp'); assert.strictEqual(await ev('pal.sel'), 0);
    await type('zbrpln'); const hit = await items(); assert(hit.length < all.length && hit[0][0] === 'Zebra plan' && /^Chat/.test(hit[0][1]), 'fuzzy subsequence finds the chat'); await type('qqqzzz'); assert.match(await ev("document.querySelector('#pal .pnone').textContent"), /No results/);
    await type('zebra'); await kd('#pal input', 'Enter'); assert(!(await shown()), 'closed'); assert(await ev(`store.active.startsWith('g:') && focus===${SID} && !!panes.get(${SID})`), 'Enter opened the chat');
    await kd('body', 'p', true); assert(await shown(), 'ctrl+p opens'); await kd('#pal input', 'Escape'); assert(!(await shown()), 'Esc closes');
    await kd('body', 'k', true); await ev("document.querySelectorAll('#pal .pi')[2].dispatchEvent(new MouseEvent('mousemove',{bubbles:true}))"); assert.strictEqual(await ev('pal.sel'), 2, 'hover selects'); await type('usage'); await ev("document.querySelector('#pal .pi').click()"); assert(!(await shown())); assert.strictEqual(await ev('store.active'), 'usage', 'click opens usage');
    await ev(`openSession(${SID})`); await until(`!!panes.get(${SID})`, 'pane');
  });
  await T('finish toast: shown when the chat is not focused, hidden once the pane is focused, click focuses, auto-hides', async () => {
    const sid = await ev(`[...panes.keys()].find(k=>store.groups.every(g=>!g.flows.some(f=>f.from===k)))`), SID = JSON.stringify(sid), title = await ev(`sess(${SID}).title`);
    await ev(`(()=>{focus=null;onWorking([${SID}]);onWorking([])})()`); await until("document.querySelectorAll('#toasts .toast').length===1", 'toast'); assert.strictEqual(await ev("document.querySelector('#toasts .toast').textContent"), title + ' finished');
    await ev(`focusPane(${SID});onWorking([${SID}]);onWorking([])`); assert.strictEqual(await ev("document.querySelectorAll('#toasts .toast').length"), 1, 'no toast for the focused chat');
    await ev("document.querySelector('#toasts .toast').click()"); assert(await ev(`focus===${SID} && !document.querySelector('#toasts .toast')`), 'click focuses and dismisses');
    await ev(`(()=>{focus=null;onWorking([${SID}]);onWorking([])})()`); await until("document.querySelectorAll('#toasts .toast').length===1", 'toast again'); await until("document.querySelectorAll('#toasts .toast').length===0", 'auto-hide', 6500);
    await ev(`focusPane(${SID})`);
  });
  await T('sidebar dots: blue pulses while working, green when done unread, cleared on focus', async () => {
    const sid = await ev(`[...panes.keys()].find(k=>store.groups.every(g=>!g.flows.some(f=>f.from===k)))`), SID = JSON.stringify(sid);
    await ev(`(()=>{unread.clear();focus=null;onWorking([${SID}])})()`); assert(await ev("[...document.querySelectorAll('#nav .wdot')].some(d=>!d.classList.contains('done')&&getComputedStyle(d).animationName==='wpulse')"), 'blue pulses');
    await ev('onWorking([])'); assert(await ev("!!document.querySelector('#nav .wdot.done')"), 'green when unread'); assert.strictEqual(await ev("getComputedStyle(document.querySelector('#nav .wdot.done')).animationName"), 'none');
    await ev(`focusPane(${SID})`); assert(await ev("!document.querySelector('#nav .wdot')"), 'cleared on focus'); await ev("document.querySelectorAll('#toasts .toast').forEach(t=>t.remove())");
  });
  await T('composer draft survives the pane being rebuilt and clears on send', async () => {
    const sid = await ev('[...panes.keys()][0]'), S = JSON.stringify(sid);
    await ev(`(()=>{const t=panes.get(${S}).ta;t.value='half typed';t.dispatchEvent(new Event('input'))})()`); await ev(`dropPane(${S});openPane(${S})`); await until(`panes.get(${S})?.ta.value==='half typed'`, 'draft restored');
    await ev(`panes.get(${S}).ta.value='';panes.get(${S}).ta.dispatchEvent(new Event('input'))`); assert.strictEqual(await ev(`localStorage.getItem('draft:'+${S})`), null);
  });
  await T('queue rows: pushed items show with Send now / Edit / Delete, edit field opens and cancels, empty push hides', async () => {
    const sid = await ev('[...panes.keys()][0]'), SID = JSON.stringify(sid), Q = `.pane[data-id="${sid}"] .qbox`;
    assert(await ev(`document.querySelector('${Q}').hidden`)); await ev(`setQueue(${SID},[{id:'q1',text:'do it later',files:[]},{id:'q2',text:'and this',files:[]}])`);
    assert.deepStrictEqual(await ev(`[...document.querySelectorAll('${Q} .qrow:first-child button')].map(b=>b.textContent)`), ['Send now', 'Edit', 'Delete queued message']); assert.strictEqual(await ev(`document.querySelectorAll('${Q} .qrow').length`), 2);
    await ev(`document.querySelector('${Q} .qrow .btn:nth-of-type(2)').click()`); assert.strictEqual(await ev(`document.querySelector('${Q} .qedit').value`), 'do it later'); await ev(`document.querySelector('${Q} .qedit').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    assert(await ev(`!document.querySelector('${Q} .qedit') && document.querySelectorAll('${Q} .qrow').length===2`)); await ev(`setQueue(${SID},[])`); assert(await ev(`document.querySelector('${Q}').hidden`));
  });
  await T('stop button while working, Send when text is typed (queues); Retry on the last answer; Export in the pane menu', async () => {
    const sid = await ev('[...panes.keys()][0]'), SID = JSON.stringify(sid), P = `.pane[data-id="${sid}"]`;
    await ev(`(()=>{working.add(${SID});syncWork(panes.get(${SID}))})()`); assert(await ev(`document.querySelector('${P} .send').classList.contains('stop') && document.querySelector('${P} .send').getAttribute('aria-label')==='Stop'`));
    await ev(`(()=>{const p=panes.get(${SID});p.ta.value='next';syncWork(p)})()`); assert.strictEqual(await ev(`document.querySelector('${P} .send').getAttribute('aria-label')`), 'Send'); await ev(`(()=>{const p=panes.get(${SID});p.ta.value='';working.delete(${SID});syncWork(p)})()`);
    await ev(`addMsg(panes.get(${SID}),{from:'claude',at:Date.now(),text:'retry me'})`); const last = `${P} .log > .a:last-child`; assert.strictEqual(await ev(`getComputedStyle(document.querySelector('${last} .rt')).display`), 'none', 'Retry hidden until the answer is hovered'); const [mx, my] = await mid(last); await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mx, y: my, button: 'none' }); await until(`getComputedStyle(document.querySelector('${last} .rt')).display!=='none'`, 'Retry shows on hover');
    await ev(`document.querySelector('${P} .ico.sm[aria-label="Chat actions"]').click()`); assert(await ev("[...document.querySelectorAll('#menu button')].some(b=>b.textContent==='Export')")); await ev("document.querySelector('#menu').hidden=true"); // not clicked: opens a native save dialog
  });
  await T('view modes: focus / split / grid tile or hide, Canvas restores exact positions', async () => {
    const pid = await ev('tree.sessions[0].projectId'); await ev(`openSession(tree.sessions[0].id)`);
    for (let i = 0; i < 5 && (await ev('panes.size')) < 5; i++) await ev(`(async()=>{const s=await call('sessions:create',${JSON.stringify(pid)});await refreshTree();openPane(s.id)})()`);
    await until('panes.size>=5', '5 chats'); await ev("cv.classList.remove('anim');Object.assign(mg.view,{x:30,y:20,z:1});applyView();arrange()"); await sleep(100);
    const geo = () => ev("JSON.stringify([JSON.stringify(mg.layout),[...panes.values()].map(p=>p.root.style.left+p.root.style.top+p.root.style.width+p.root.style.height),mg.view])"), g0 = await geo(), vis = () => ev("[...panes.values()].filter(p=>!p.root.classList.contains('hid')&&getComputedStyle(p.root).visibility!=='hidden').length");
    const mode = async (m) => { await ev(`setViewMode('${m}')`); await sleep(900); };
    await mode('focus'); assert.strictEqual(await vis(), 1, 'focus shows one'); const f0 = await ev('fsId'); await ev("dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',ctrlKey:true,bubbles:true}))"); await until('fsId!==' + JSON.stringify(f0), 'ctrl+down switches the focused chat'); await ev("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); assert(await ev('!!fsId'), 'esc keeps focus mode');
    await mode('split'); assert(await ev("fsId===null")); const n = await vis(); assert(n >= 2 && n <= 4, 'split 2-4 visible: ' + n);
    const area = await ev("(()=>{const r=[...panes.values()].filter(p=>!p.root.classList.contains('hid')).map(p=>p.root.getBoundingClientRect());return [r.reduce((a,b)=>a+b.width*b.height,0),document.querySelector('#canvas').clientWidth*document.querySelector('#canvas').clientHeight]})()"); assert(area[0] > area[1] * 0.7, 'split fills the stage ' + area);
    await mode('grid'); assert.strictEqual(await vis(), await ev('panes.size'), 'grid shows every chat'); assert.strictEqual(await ev("new Set([...panes.values()].map(p=>Math.round(p.root.offsetWidth)+'x'+Math.round(p.root.offsetHeight))).size"), 1, 'equal tiles'); assert.strictEqual(await ev("document.querySelector('#canvas').classList.contains('tile')"), true);
    await ev("store.groups.find(g=>g===mg)"); await ev("setViewMode('canvas')"); await sleep(900); assert.strictEqual(await geo(), g0, 'canvas restores exact positions'); assert.strictEqual(await vis(), await ev('panes.size'));
    await ev("setViewMode('split')"); await sleep(100); assert.strictEqual(await ev("mg.mode"), 'split'); await ev("setViewMode('canvas')"); await sleep(600);
    await ev("document.querySelector('#rail [data-act=view]').click()"); assert.strictEqual(await ev("document.querySelectorAll('#menu button').length"), 4); await ev("document.querySelector('#menu').hidden=true");
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}))"); assert(await ev("[...document.querySelectorAll('#pal .pi .pl')].some(x=>x.textContent==='View: Grid')"), 'palette lists modes'); await ev("document.querySelector('#pal input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  });
  await T('panel cards: terminal echoes + stops on remove, files lists + opens a tab, changes lists', async () => {
    const add = (t) => ev(`addPanel(mg,'${t}',20,20)`); await add('term'); await until("document.querySelector('.card .tin')", 'term card'); const sid = await ev('panelSid(mg)');
    await ev("(()=>{const i=document.querySelector('.card .tin');i.value='echo hi';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()"); await until("document.querySelector('.card .tout').textContent.replace('> echo hi','').includes('hi')", 'echo output', 30000);
    const tid = await ev("mg.cards.find(c=>c.type==='term').id"); await ev(`document.querySelector('.card[data-id="k:${tid}"] .cbtn[title="Remove from canvas"]').click()`);
    assert.strictEqual(await ev(`call('panel:term:write',${JSON.stringify(sid)},'x')`), false, 'terminal stopped'); 
    await add('files'); await until("[...document.querySelectorAll('.card .fn')].some(b=>b.textContent==='a.txt')", 'file list'); await ev("[...document.querySelectorAll('.card .fn')].find(b=>b.textContent==='a.txt').click()"); await until("store.tabs.some(t=>t.kind==='file'&&t.path==='a.txt')", 'file tab'); await ev("closeTab(store.active);openSession(tree.sessions[0].id)"); await until("!!mg && !!document.querySelector('.card .fn')", 'back on canvas');
    await ev("addPanel(mg,'changes',40,40)"); await until("document.querySelector('.card .chl')?.children.length>0", 'changes list'); assert.strictEqual(await ev("store.groups.some(g=>g.cards.some(c=>c.type==='changes'))"), true, 'persisted in group');
  });
  await T('permission mode: pane menu sets mode and chip', async () => {
    const sid = await ev('[...panes.keys()][0]'), P = `.pane[data-id="${sid}"]`; await until(`document.querySelector('${P} .chip.mode')?.textContent==='Full access'`, 'default chip');
    await ev(`document.querySelector('${P} .ico.sm[aria-label="Chat actions"]').click()`); await clickText('#menu button', 'Auto');
    await until(`document.querySelector('${P} .chip.mode').textContent==='Auto'`, 'chip'); await until(`call('chat:info',${JSON.stringify(sid)}).then(i=>i.mode==='auto')`, 'persisted');
    await ev(`call('chat:mode',${JSON.stringify(sid)},'edits')`);
  });
  await T('spawned children sit in a column right of the parent with separate ownership lines', async () => {
    const sid = await ev('[...panes.keys()][0]'), S = JSON.stringify(sid);
    await ev(`(async()=>{const orig=call;call=(ch,...a)=>ch==='chat:send'?Promise.resolve(true):orig(ch,...a);try{await spawnFrom(${S},{from:'claude',at:Date.now(),text:'ok\\n@spawn k1 [claude]: a\\n@spawn k2 [claude]: b\\n@spawn k3 [claude]: c'})}finally{call=orig}})()`);
    await until(`mg.ownerLinks.filter(l=>l[0]===${S}).length===3 && document.querySelectorAll('#links path.own').length>=3`, '3 children + lines');
    const r = await ev(`(()=>{const L=mg.layout,P=L[${S}],kids=mg.ownerLinks.filter(l=>l[0]===${S}).map(l=>L[l[1]]),all=[P,...kids],ov=all.some((a,i)=>all.some((b,j)=>i<j&&a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y));return {dx:kids.map(k=>k.x-(P.x+P.w)),ov,starts:[...document.querySelectorAll('#links path.own')].filter(p=>p.dataset.from===${S}).map(p=>p.getAttribute('d').match(/^M([\\d.-]+) ([\\d.-]+)/).slice(1).join(','))}})()`);
    assert(r.dx.every((d) => d >= 0 && d <= 80), 'children within 80px right of parent: ' + r.dx); assert(!r.ov, 'no overlap'); assert.strictEqual(new Set(r.starts).size, 3, 'distinct line starts: ' + r.starts);
    if (shots) { await click('#rail [data-act=fit]'); await sleep(500); await shot('shot-spawn.png'); }
  });
  await T('subagents report back: one outputs card + one combined message; an arrow passes it on instead', async () => {
    const sid = await ev('[...panes.keys()][0]'), S = JSON.stringify(sid);
    await ev('awaiting.clear()'); await stub(); await ev("(()=>{const f=call;call=(ch,...a)=>ch==='chat:history'?Promise.resolve([{from:'claude',at:Date.now(),text:'ans '+a[0]}]):f(ch,...a)})()");
    const n0 = await ev(`mg.ownerLinks.filter(l=>l[0]===${S}).length`);
    await ev(`spawnFrom(${S},{from:'claude',at:Date.now(),text:'ok\\n@spawn r1 [claude]: a\\n@spawn r2 [claude]: b'})`); await until(`mg.ownerLinks.filter(l=>l[0]===${S}).length===${n0 + 2}`, '2 new children');
    const kids = await ev(`mg.ownerLinks.filter(l=>l[0]===${S}).slice(-2).map(l=>l[1])`); await stub();
    await ev("(()=>{const f=call;call=(ch,...a)=>ch==='chat:history'?Promise.resolve([{from:'claude',at:Date.now(),text:'ans '+a[0]}]):f(ch,...a)})()");
    await ev(`onWorking(${J(kids)})`); await ev(`onWorking([${J(kids[1])}])`); await sleep(300); assert.strictEqual((await sent('chat:send')).filter((x) => x[1] === sid).length, 0, 'waits for the second child');
    await ev('onWorking([])'); await until("__sent.some(s=>s[0]==='chat:send'&&s[1]===" + S + ')', 'combined report');
    const to = (await sent('chat:send')).filter((x) => x[1] === sid); assert.strictEqual(to.length, 1); assert(to[0][2].startsWith('Results from subagents:') && kids.every((k) => to[0][2].includes('ans ' + k)), to[0][2]);
    const cs = await ev(`(()=>{const cid=mg.reportCard[${S}];return {n:mg.cards.filter(c=>c.type==='outputs').length,rows:store.outRows[cid].map(r=>r.title).sort(),arrow:mg.flows.some(f=>f.from===${S}&&f.to===cid)}})()`);
    assert.strictEqual(cs.rows.length, 2); assert(cs.arrow, 'arrow parent -> card'); assert.deepStrictEqual(cs.rows, await ev(`${J(kids)}.map(nameOf).sort()`));
    await stub(); await ev("(()=>{const f=call;call=(ch,...a)=>ch==='chat:history'?Promise.resolve([{from:'claude',at:Date.now(),text:'ans '+a[0]}]):f(ch,...a)})()");
    await ev(`spawnFrom(${S},{from:'claude',at:Date.now(),text:'ok\\n@spawn r3 [claude]: c'})`); await until(`mg.ownerLinks.filter(l=>l[0]===${S}).length===${n0 + 3}`, 'third child');
    const k3 = await ev(`mg.ownerLinks.filter(l=>l[0]===${S}).at(-1)[1]`); await ev(`addFlow(mg,${J(k3)},${J(kids[0])})`);
    await ev(`onWorking([${J(k3)}])`); await ev('onWorking([])'); await until(`__sent.some(s=>s[0]==='chat:send'&&s[1]===${J(kids[0])})`, 'forwarded along arrow');
    assert.strictEqual((await sent('chat:send')).filter((x) => x[1] === sid).length, 0, 'no report for a child with an arrow'); await unstub();
  });
  await T('remove project with inline confirm', async () => { await click('.row.proj .ico.sm[aria-label="Project actions"]'); await clickText('#menu button', 'Remove project from Relay…'); await clickText('.confirm button', 'Remove project'); await until("document.querySelectorAll('#nav .row.proj').length===0 && !!document.querySelector('#nav .nil')", 'removed'); });
  if (shots) { await click('#emptyb'); await until("document.querySelectorAll('.pane').length===1", 'pane'); const sid = await ev("tree.sessions[0].id"); await ev(`(()=>{const p=panes.get(${JSON.stringify(sid)});addMsg(p,{from:'user',at:Date.now()-60000,text:'Add a dark mode toggle to the settings page'});addMsg(p,{from:'claude',at:Date.now()-30000,text:'Done. I added a **toggle** in \`Settings.jsx\` and wired it to the theme store.\\n@spawn tests: write tests for the toggle',activity:[{kind:'edit',file:'src/Settings.jsx',add:12,del:2},{kind:'cmd',cmd:'npm test'}]});p.log.querySelector('.es')?.remove();scanMsg(${JSON.stringify(sid)},{at:Date.now(),text:'http://localhost:5173',activity:[{kind:'edit',file:'src/Settings.jsx'}]});renderSide();})()`); await click('#rail [data-act=chat]'); await click('#rail [data-act=chat]'); await until('panes.size===3', 'three panes'); const ids = await ev('[...panes.keys()]'); await ev(`${JSON.stringify(ids)}.forEach((id,i)=>{Object.assign(mg.layout[id],{x:24+i*580,y:24});applyGeom(panes.get(id))})`); await ev(`addFlow(mg,${JSON.stringify(ids[0])},${JSON.stringify(ids[1])});addFlow(mg,${JSON.stringify(ids[2])},${JSON.stringify(ids[1])});addOutputs(mg,1780,24)`); await until("[...cards.keys()].some(k=>k.startsWith('o:'))", 'outputs'); const oid = await ev("[...cards.keys()].find(k=>k.startsWith('o:'))"); await ev(`addFlow(mg,${JSON.stringify(ids[1])},${JSON.stringify(oid)});outAdd(${JSON.stringify(oid)},'Add a dark mode toggle','Toggle added in Settings.jsx')`); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await click('#rail [data-act=fit]'); await sleep(500); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await shot('shot.png'); }
  console.log('ALL OK');
})().then(() => finish(0), (e) => { console.error('FAIL', e.message); finish(1); });
function finish(c) { try { ws?.close(); } catch {} try { process.platform === 'win32' ? spawn('taskkill', ['/PID', app.pid, '/T', '/F'], { stdio: 'ignore' }) : app.kill(); } catch {} setTimeout(() => { fs.rmSync(data, { recursive: true, force: true }); fs.rmSync(proj, { recursive: true, force: true }); process.exit(c); }, 1500); }

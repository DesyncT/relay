// Settings > Phone: start/stop the phone server, QR + pairing link, status, paired devices with Unlink. Live via the 'mobile:state' event.
(function (root) {
  const ago = (t, now = Date.now()) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
  const statusLine = (st) => !st ? 'Loading...' : st.running ? `On: phones on this network can open it${st.devices?.length ? ` (${st.devices.length} paired)` : ''}` : 'Off';
  const clean = (e) => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  function qrSvg(text) { // DOM nodes only, no innerHTML
    const q = root.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), bg = document.createElementNS(ns, 'rect'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'QR code to pair your phone'); s.style.cssText = 'width:176px;height:176px;border-radius:8px;background:#fff';
    let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    bg.setAttribute('x', -2); bg.setAttribute('y', -2); bg.setAttribute('width', n + 4); bg.setAttribute('height', n + 4); bg.setAttribute('fill', '#fff'); p.setAttribute('d', d); p.setAttribute('fill', '#000'); s.append(bg, p); return s;
  }
  // deps: { call, el, stHead, on(event, fn) }
  function mount(box, d) {
    const { call, el } = d; let st = null, pair = null, err = '', timer = 0;
    const out = el('div', 'phone'); box.append(d.stHead('Phone', 'Chat from your phone on the same Wi-Fi. The phone can chat with your agents but cannot change settings or reach your files.'), out);
    const btn = (label, fn, cls = 'btn sm') => { const b = el('button', cls, label); b.type = 'button'; b.onclick = fn; return b; };
    const run = async (ch, ...a) => { err = ''; try { const r = await call(ch, ...a); st = r; if (r?.pair) pair = r.pair; } catch (e) { err = clean(e); } draw(); };
    function draw() {
      clearInterval(timer); out.replaceChildren();
      out.append(el('p', 'phone-status', 'Status: ' + statusLine(st)));
      if (st) {
        const acts = el('div', 'acts');
        if (!st.running) acts.append(btn(st.approved ? 'Start phone access' : 'Allow and start phone access', () => run('mobile:start'), 'btn sm primary'));
        else { acts.append(btn(pair ? 'New QR code' : 'Show QR code', () => run('mobile:pair')), btn('Stop phone access', () => { pair = null; run('mobile:stop'); })); }
        out.append(acts);
        if (st.running && pair) {
          const left = el('p', 'hint'), url = el('p', 'hint'), row = el('div', 'phone-pair'), side = el('div'); row.style.cssText = 'display:flex;gap:16px;align-items:center;margin:12px 0';
          url.textContent = 'Pairing link: ' + pair.url; url.style.wordBreak = 'break-all';
          const tick = () => { if (!out.isConnected && timer) return clearInterval(timer); const s = Math.max(0, Math.round((pair.expires - Date.now()) / 1000)); left.textContent = s ? `Scan with your phone's camera, then tap Allow here. Works once; expires in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.` : 'This QR code expired. Press New QR code.'; };
          tick(); timer = setInterval(tick, 1000); side.append(left, url, btn('Copy link', () => navigator.clipboard?.writeText(pair.url))); row.append(qrSvg(pair.url), side); out.append(row);
        }
        out.append(el('h3', '', 'Paired phones'));
        if (!st.devices?.length) out.append(el('p', 'hint', 'No phones are paired yet.'));
        for (const dv of st.devices || []) {
          const li = el('div', 'phone-dev'); li.style.cssText = 'display:flex;gap:10px;align-items:center;padding:6px 0';
          const nm = el('span', '', dv.name), sub = el('small', '', dv.online ? ' Connected now' : ' Last seen ' + ago(dv.last)); sub.style.color = 'var(--muted)'; nm.append(sub); nm.style.flex = '1';
          const un = btn('Unlink', () => run('mobile:revoke', dv.id), 'btn sm danger'); un.setAttribute('aria-label', 'Unlink ' + dv.name); un.title = 'Unlink this phone. It must be paired again to reconnect. Chats are not deleted.';
          li.append(nm, un); out.append(li);
        }
      }
      if (err) { const e = el('p', 'hint', err); e.setAttribute('role', 'alert'); e.style.color = 'var(--negative)'; out.append(e); }
    }
    d.on?.('mobile:state', (s) => { st = s; draw(); }); call('mobile:state').then((s) => { st = s; draw(); }).catch((e) => { err = clean(e); draw(); }); draw();
    return () => clearInterval(timer);
  }
  const api = { mount, ago, statusLine };
  if (typeof module !== 'undefined') module.exports = api; else root.RelayPhone = api;
})(typeof window !== 'undefined' ? window : globalThis);

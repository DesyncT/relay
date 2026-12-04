// Auto-switch toggle for a pane's model bar (via RelayExt.paneBar, once developer1's hook exists). Saved with sessions:update.
(function (root) {
  const NAME = { claude: 'Claude', codex: 'Codex' };
  const tip = (info) => info?.standIn ? `Auto-switch is on: ${NAME[info.standIn] || info.standIn} is standing in` : info?.autoSwitch ? 'Auto-switch on: switches to the other provider when this one hits its cap' : 'Auto-switch off';
  // ctx: { info, call(ch,...a), el(tag,cls,text) } -> the switch element; ctx.info is kept in sync
  function make(sid, ctx) {
    const b = ctx.el('button', 'autoswitch', 'Auto-switch');
    b.setAttribute('role', 'switch'); b.type = 'button';
    const paint = () => { b.setAttribute('aria-checked', String(!!ctx.info?.autoSwitch)); b.title = tip(ctx.info); };
    b.onclick = async () => { const v = !ctx.info?.autoSwitch; ctx.info = { ...ctx.info, autoSwitch: v }; paint(); await ctx.call('sessions:update', sid, { autoSwitch: v }); };
    paint(); b.repaint = paint; return b;
  }
  const api = { tip, make };
  if (typeof module !== 'undefined') module.exports = api; else root.RelayAutoSwitch = api;
  if (typeof document !== 'undefined') addEventListener('DOMContentLoaded', () => {
    const X = window.RelayExt; if (!X?.paneBar) return;
    X.paneBar((p, bar) => bar.append(make(p.sid, { get info() { return p.info; }, set info(v) { p.info = v; }, call: X.call, el: (t, c, x) => Object.assign(document.createElement(t), { className: c, textContent: x }) })));
  });
})(typeof window !== 'undefined' ? window : globalThis);

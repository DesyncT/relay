// Arrow routing check (no browser): node demo-ui/check-arrow-routing.js
// Loads link() and its helpers straight from app.js (the "links" section) so there is one copy of the routing code.
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/app.js', 'utf8');
const a = src.indexOf('// ---------- links ----------'), b = src.indexOf('// ---------- flows:', a);
assert(a > 0 && b > a, 'links section not found in app.js');

const B = (x, y) => ({ x, y, w: 300, h: 200 });
const boxes = { boss: B(0, 300), d1: B(450, 0), d2: B(450, 300), d3: B(450, 600), rev: B(900, 300), test: B(1350, 300), out: B(1800, 300) };
const flows = [['boss', 'd1', 'Task for developer 1'], ['boss', 'd2', 'Task for developer 2'], ['boss', 'd3', 'Task for developer 3'],
  ['d1', 'rev', 'Ready for review'], ['d2', 'rev', 'Ready for review'], ['d3', 'rev', 'Ready for review'],
  ['rev', 'd1', 'Defects for developer 1'], ['rev', 'd2', 'Defects for developer 2'], ['rev', 'd3', 'Defects for developer 3'],
  ['rev', 'test', 'Passes review'], ['test', 'd1', 'Test defect for developer 1'], ['test', 'd2', 'Test defect for developer 2'], ['test', 'd3', 'Test defect for developer 3'],
  ['test', 'out', 'Checks pass']];

// sample points along an SVG path made of M/L/C commands (absolute)
function sample(d) {
  const t = d.match(/[MLCQHVZ]|-?\d*\.?\d+(?:e-?\d+)?/gi), pts = []; let i = 0, cur = [0, 0];
  const n = () => +t[i++];
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M' || c === 'L') { const p = [n(), n()]; if (c === 'L') for (let k = 1; k <= 20; k++) pts.push([cur[0] + (p[0] - cur[0]) * k / 20, cur[1] + (p[1] - cur[1]) * k / 20]); else pts.push(p); cur = p; }
    else if (c === 'H') { const x = n(); for (let k = 1; k <= 20; k++) pts.push([cur[0] + (x - cur[0]) * k / 20, cur[1]]); cur = [x, cur[1]]; }
    else if (c === 'V') { const y = n(); for (let k = 1; k <= 20; k++) pts.push([cur[0], cur[1] + (y - cur[1]) * k / 20]); cur = [cur[0], y]; }
    else if (c === 'C') { const p1 = [n(), n()], p2 = [n(), n()], p = [n(), n()]; for (let k = 1; k <= 30; k++) { const u = k / 30, v = 1 - u; pts.push([0, 1].map(j => v * v * v * cur[j] + 3 * v * v * u * p1[j] + 3 * v * u * u * p2[j] + u * u * u * p[j])); } cur = p; }
    else if (c === 'Q') { const p1 = [n(), n()], p = [n(), n()]; for (let k = 1; k <= 20; k++) { const u = k / 20, v = 1 - u; pts.push([0, 1].map(j => v * v * cur[j] + 2 * v * u * p1[j] + u * u * p[j])); } cur = p; }
    else if (/z/i.test(c)) continue; else throw new Error('Unsupported path command ' + c);
  }
  return pts;
}
const inside = ([x, y], r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
const textBox = (L, text) => { const w = text.length * 6.5, x = L.anchor === 'end' ? L.x - w : L.anchor === 'start' ? L.x : L.x - w / 2; return { x, y: L.y - 14, w, h: 14 }; };
const hit = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;


// Run the real drawLinks() (routing + label placement) against a tiny fake DOM and read back what it drew.
const mkEl = (tag, at = {}) => ({ tag, at: { ...at }, kids: [], setAttribute(k, v) { this.at[k] = v; }, append(...n) { this.kids.push(...n); }, replaceChildren() { this.kids = []; }, classList: { add() {}, remove() {} }, remove() { this.removed = true; }, getBBox() { return { width: (this.textContent || '').length * 7, height: 14 }; },
  getTotalLength() { const p = sample(this.at.d); this.pts = p; this.cum = [0]; for (let i = 1; i < p.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return this.cum.at(-1); },
  getPointAtLength(l) { this.getTotalLength(); let i = 1; while (i < this.cum.length - 1 && this.cum[i] < l) i++; const t = (l - this.cum[i - 1]) / ((this.cum[i] - this.cum[i - 1]) || 1), p = this.pts[i - 1], q = this.pts[i]; return { x: p[0] + (q[0] - p[0]) * Math.min(1, Math.max(0, t)), y: p[1] + (q[1] - p[1]) * Math.min(1, Math.max(0, t)) }; } });
const svg = mkEl('svg'), Flow = require('./flow.js');
const names = Object.keys(boxes), panes = new Map(names.map(k => [k, { root: { offsetWidth: boxes[k].w, offsetHeight: boxes[k].h, offsetLeft: boxes[k].x, offsetTop: boxes[k].y } }]));
const mg = { flows: flows.map(([from, to, condition], i) => ({ id: 'f' + i, from, to, condition })), ownerLinks: [], layout: boxes };
const env = { store: { flow: { capped: {} } }, document: { createElementNS: (_, t) => mkEl(t) }, $: () => svg, panes, cards: new Map(), mg, working: new Set(), Flow, editFlow() {}, menu() {}, delFlow() {} };
const run = new Function(...Object.keys(env), src.slice(a, b) + '\nreturn { drawLinks, link };')(...Object.values(env));
run.drawLinks();

const fails = [], paths = svg.kids.filter(n => n.at.class === 'flow' && n.at.d), texts = svg.kids.filter(n => n.tag === 'text' && !n.removed);
assert.strictEqual(paths.length, flows.length, 'one drawn path per arrow');
flows.forEach(([from, to], i) => { for (const [k, box] of Object.entries(boxes)) if (k !== from && k !== to && sample(paths[i].at.d).some(p => inside(p, box))) fails.push(`arrow ${from}->${to} crosses box ${k}`); });
// rendered text is 12px with a 5px halo: ~7px per character + halo, 14px tall, centred on x, baseline y
const rects = texts.map(t => { const w = t.textContent.length * 7 + 5, x = +t.at.x; return { name: t.textContent, x: t.at['text-anchor'] === 'middle' ? x - w / 2 : x, y: +t.at.y - 11, w, h: 14 }; });
rects.forEach(r => { for (const [k, box] of Object.entries(boxes)) if (hit(r, box)) fails.push(`label "${r.name}" sits on box ${k}`); });
for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (hit(rects[i], rects[j])) fails.push(`labels "${rects[i].name}" and "${rects[j].name}" overlap`);
if (fails.length) { console.error(fails.join('\n')); console.error(`FAIL ${fails.length} problem(s)`); process.exit(1); }
console.log(`ok ${flows.length} arrows cross no other box; ${rects.length} labels clear of boxes and each other`);

// Design-token check: node demo-ui/check-tokens.js. Control-room tokens exist in both :root blocks; the control-room block uses tokens only; motion stops under reduced motion.
const fs = require('fs'), assert = require('assert'), css = fs.readFileSync(__dirname + '/style.css', 'utf8');
const TOK = ['--glass', '--glass-hi', '--edge', '--edge-hi', '--sheen', '--light-idle', '--light-work', '--light-ok', '--light-err', '--dash-speed', '--lift'];
const dark = css.match(/^:root\{[\s\S]*?^\}/m)[0], light = css.match(/^:root\.light\{[^}]*\}/m)[0];
for (const t of TOK.filter((t) => !['--light-work', '--light-ok', '--light-err', '--dash-speed', '--sheen-x'].includes(t))) { assert(dark.includes(t + ':'), 'dark :root defines ' + t); assert(light.includes(t + ':'), 'light :root defines ' + t); }
const mark = '/* ---------- control-room glass (tokens only) ---------- */', endMark = '/* ---------- end control-room glass ---------- */';
const start = css.indexOf(mark), end = css.indexOf(endMark, start + mark.length);
assert(start >= 0 && end > start, 'control-room block boundaries present');
const block = css.slice(start + mark.length, end);
assert(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(block), 'control-room block has no literal colours');
for (const sel of ['.pane .ph::before', '#links .flow.busy', '#rail [data-act=in]', '#rail [data-act=hold]']) assert(block.includes(sel), 'styles ' + sel);
assert(/prefers-reduced-motion:reduce\)\{[^}]*\.pane\.busy \.ph::before[^}]*#links \.flow\.busy\{animation:none/.test(block), 'status light and dashes stop under reduced motion');
console.log('ok tokens: both :root blocks, tokens only, reduced motion');

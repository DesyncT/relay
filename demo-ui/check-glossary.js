// Glossary: one word per concept in anything the user can read. Static scan, no Electron: node demo-ui/check-glossary.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const BAN = [[/conveyor/i, 'Arrow (not conveyor)'], [/sub-agent|sub agent/i, 'Subagent (one word)']];
const files = ['app.js', 'factory.js', 'errors.js', 'sounds.js', 'phone-settings.js', 'watchdog.js', 'autonomy.js', 'index.html'];
const bad = [], LIT = /(['"`])((?:\\.|(?!\1).){3,}?)\1/g;
for (const f of files) {
  fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*\/\//.test(line)) return;
    for (const m of line.matchAll(LIT)) { const lit = m[2]; if (!/\s/.test(lit)) continue; for (const [re, use] of BAN) if (re.test(lit)) bad.push(f + ':' + (i + 1) + ' "' + lit.slice(0, 60) + '" -> use ' + use); }
  });
}
assert.deepStrictEqual(bad, [], 'glossary: ' + bad.join(' | '));
assert.ok(/'Boss'/.test(fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8')), 'Boss badge text exists');
console.log('check-glossary ok');

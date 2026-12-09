// Runs every demo-ui test and check one at a time (Electron checks must not overlap), then prints a summary.
// node run-all-checks.js [--only <substring>] [--skip-slow]   Exit code 0 only when everything passes. Excluded from the packaged app.
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const dir = path.join(__dirname, 'demo-ui'), args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const SLOW = /check-perf|check-live|check-shots/; // need a signed-in Claude Code, take minutes, or write screenshots
const list = fs.readdirSync(dir)
  .filter((f) => /^(test|check)-.*\.js$/.test(f) && (!only || f.includes(only)) && !(args.includes('--skip-slow') && SLOW.test(f)))
  .sort((a, b) => (a.startsWith('test-') ? 0 : 1) - (b.startsWith('test-') ? 0 : 1) || a.localeCompare(b));
// Only Electron processes started from THIS folder are stopped, never another checkout's.
const killStray = () => spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='electron.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(__dirname)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`], { stdio: 'ignore' });
const results = [];
for (const f of list) {
  const t = Date.now(), r = spawnSync(process.execPath, [path.join(dir, f)], { cwd: __dirname, encoding: 'utf8', timeout: 240000 });
  const ok = r.status === 0;
  const why = ok ? '' : r.error ? 'timeout' : ((r.stderr || r.stdout || '').split('\n').filter((l) => /Error|FAIL|assert/i.test(l))[0] || 'exit ' + r.status).trim().slice(0, 140);
  results.push({ f, ok, ms: Date.now() - t, why });
  console.log((ok ? 'PASS ' : 'FAIL ') + f + (ok ? '' : '  ' + why));
  killStray();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} passed` + (bad.length ? '; failing: ' + bad.map((r) => r.f).join(', ') : ''));
fs.writeFileSync(path.join(os.tmpdir(), 'relay-run-all-checks.json'), JSON.stringify(results, null, 1));
process.exit(bad.length ? 1 : 0);

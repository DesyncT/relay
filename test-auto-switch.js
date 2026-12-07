const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { isLimitError, parseReset } = require('./limits');
const { cleanErrorMessage, formatFailureInfo } = require('./turn');
const reset = 'resets 3:30pm (Europe/Amsterdam)';
assert.equal(isLimitError(reset), true, 'Claude reset-only error must trigger failover');
assert.equal(isLimitError(cleanErrorMessage(reset, 'claude')), true);
assert.equal(formatFailureInfo(reset, 'claude').action, 'switch');
assert.equal(formatFailureInfo(JSON.stringify({ type: 'result', is_error: true, result: reset }), 'claude').action, 'switch');
for (const text of ['resets 3pm', 'resets at 15:30 (Europe/Amsterdam)', 'Resets 11:59 AM (UTC)']) assert(isLimitError(text), text);
for (const text of ['reset the theme', 'resets 3 files', 'network connection reset', 'the timer resets at 15:30']) assert.equal(isLimitError(text), false, text);
const source = fs.readFileSync(require.resolve('./main'), 'utf8');
const providers = source.slice(source.indexOf('const FILL ='), source.indexOf('const procs ='));
const run = source.slice(source.indexOf('async function seatRun('), source.indexOf('// Forced skills/plugins', source.indexOf('async function seatRun(')));
async function scenario(autoSwitch = true, pinned = false) {
    const calls = [], notices = [], down = {};
    const session = { nativeCodeVersion: 1, cli: {}, chatModels: {}, autoSwitch };
    const context = {
        Date, Error, Set, require, settings: { autoSwitch }, down, isLimitError,
        RT: () => ({}), supercodeOn: () => false,
        isDown: p => p === 'antigravity' || (down[p] || 0) > Date.now(),
        markDown: (p, error) => { down[p] = parseReset(error); },
        hhmm: () => '15:30', post: (...args) => notices.push(args),
        routeFor: p => ({ extra: [], meta: { model: p === 'codex' ? 'gpt-test' : 'claude-test' } }),
        argsFor: () => [], resolved: (p, phase, routes) => routes[p][phase],
        swapFor: () => 'gpt-test', models: { resolve: () => null }, sessOf: () => session,
        store: { updateSession: (_, patch) => Object.assign(session, patch) },
        ctxFor: () => ({}), swapNoted: new Set(),
        PROV: {
            claude: async () => { calls.push('claude'); throw new Error(reset); },
            codex: async () => { calls.push('codex'); return { text: 'continued with Codex' }; }
        }
    };
    vm.createContext(context);
    vm.runInContext(providers + run, context);
    let result, error;
    try { result = await context.seatRun('test', 'claude', 'coding', () => 'continue', null, pinned ? { routeOverride: { provider: 'claude', model: 'claude-test' } } : {}); }
    catch (e) { error = e; }
    return { calls, notices, result, error, down };
}
(async () => {
    const switched = await scenario();
    assert.deepEqual(switched.calls, ['claude', 'codex']);
    assert.equal(switched.result.prov, 'codex');
    assert.equal(switched.notices.length, 1);
    assert.match(switched.notices[0][2], /Switched to Codex/);
    assert(switched.down.claude > Date.now());
    const disabled = await scenario(false);
    assert.deepEqual(disabled.calls, ['claude']);
    assert(disabled.error);
    const pinned = await scenario(true, true);
    assert.deepEqual(pinned.calls, ['claude']);
    assert(pinned.error);
    console.log('Auto-switch regression checks passed: reset notices, Claude-to-Codex retry, disabled and pinned routes');
})().catch(error => { console.error(error); process.exitCode = 1; });

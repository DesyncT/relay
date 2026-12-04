// Stand-in for the claude/codex CLIs (no real AI). usage: node fake-cli.js claude|codex ...args. Logs {who,args} lines to $FAKE_LOG.
const who = process.argv[2], fs = require('fs');
if (process.env.FAKE_LOG && !process.argv.includes('--version')) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ who, args: process.argv.slice(3) }) + '\n');
if (process.argv.includes('--version')) { console.log(who === 'claude' ? '2.0.0 (Claude Code)' : 'codex-cli 1.0.0'); process.exit(0); }
process.stdin.resume(); process.stdin.on('data', () => {});
process.stdin.on('end', () => {
  const out = (o) => console.log(JSON.stringify(o));
  if (who === 'claude') { out({ type: 'result', is_error: true, result: "You've hit your usage limit. Try again in 2 hours." }); process.exit(1); }
  out({ type: 'thread.started', thread_id: 't1' }); out({ type: 'item.completed', item: { type: 'agent_message', text: 'ok from codex' } }); out({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });
});

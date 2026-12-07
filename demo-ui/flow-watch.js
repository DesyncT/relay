// A final output is a receipt, not the absence of activity. Pure state logic also runs in Node tests.
const FlowWatch = (() => {
  function members(flows, output) {
    const ids = new Set([output]); let changed = true;
    while (changed) { changed = false; for (const f of flows.filter(f => !f.off)) if (ids.has(f.from) || ids.has(f.to)) for (const id of [f.from, f.to]) if (!ids.has(id)) { ids.add(id); changed = true; } }
    return [...ids];
  }
  function status({ run, busy = [], waiting = [], failures = [], queued = false, paused = false, settling = false }) {
    if (busy.length) return { state: 'running', label: 'Working', detail: 'Current activity: ' + busy.join(', ') };
    if (failures.length) return { state: 'failed', label: 'Needs attention', detail: failures.join('\n') };
    if (waiting.length) return { state: 'waiting', label: 'Needs your input', detail: waiting.join(', ') };
    if (paused) return { state: 'paused', label: 'Paused', detail: 'Resume the flow before it can finish.' };
    if (queued || settling) return { state: 'running', label: 'Handing off', detail: 'Waiting for queued work and handoffs to settle.' };
    if (run?.candidate) return { state: 'completed', label: 'Finished', detail: 'Final result received; all connected work is idle.' };
    if (run?.startedAt) return { state: 'awaiting', label: 'Waiting for final delivery', detail: 'No chat is working, but no final result has reached this output. This flow is not marked finished.' };
    return { state: 'idle', label: 'Not started', detail: 'Start the flow from its main chat. Its final answer will appear here.' };
  }
  // A serializable view contract: UI updates depend only on evidence, never timer ticks.
  function snapshot(input) {
    const view = status(input), run = input.run || {};
    return {
      state: view.state, label: view.label, detail: view.detail,
      startedAt: run.startedAt || 0, completedAt: run.completedAt || 0,
      candidateAt: run.candidate?.at || 0,
      candidateText: run.candidate?.text || '',
      candidateSource: run.candidate?.src || '',
      currentActivity: String(input.currentActivity || view.detail),
      chats: [...(input.chats || [])],
      agents: (input.agents || []).map(agent => ({
        id: String(agent.id), name: String(agent.name || agent.id),
        state: String(agent.state || 'idle'), activity: String(agent.activity || '')
      })),
      busy: [...(input.busy || [])], waiting: [...(input.waiting || [])],
      failures: [...(input.failures || [])], queued: !!input.queued,
      paused: !!input.paused, settling: !!input.settling
    };
  }
  function summary(text) {
    const lines = String(text || '').replace(/^@(?:route|manage|input|spawn) .+$/gm, '').split(/\r?\n/);
    const index = lines.findIndex(line => /^#{1,6}\s+summary\b|^summary\s*:/i.test(line));
    const body = index >= 0 ? [lines[index].replace(/^#{1,6}\s+summary\b|^summary\s*:/i, '').trim(), ...lines.slice(index + 1)].join('\n').split(/\n#{1,6}\s/)[0].trim() : lines.map(l => l.replace(/^#+\s*/, '')).filter(l => l.trim() && !/^```/.test(l)).slice(0, 3).join('\n');
    return body.slice(0, 800) || 'Open the full result below.';
  }
  function combine(receipts) {
    if (receipts.length === 1) return receipts[0];
    const latest = receipts.at(-1);
    return { ...latest, src: receipts.map(r => r.src).join(', '), text: '## Summary\n' + receipts.map(r => r.src + ': ' + summary(r.text)).join('\n') + '\n\n## Full results\n\n' + receipts.map(r => '### ' + r.src + '\n\n' + r.text).join('\n\n') };
  }
  const instructions = '\n\nFinal delivery: if you route this answer to an Outputs card, give the complete project result, not just a review verdict or handoff. Include a short Summary, the full Result or deliverable location, Verification with checks actually run, and Remaining limitations. Distinguish tested behavior from untested claims. Do not mark unfinished work complete or route a question to Outputs.';
  return { members, status, snapshot, summary, combine, instructions };
})();
if (typeof module !== 'undefined') module.exports = FlowWatch;

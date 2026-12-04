// Autopilot snapshot naming + pruning. Names sort by time: 14-digit stamp + zero-padded ms.
const fs = require('fs'), path = require('path');
const snapName = (tag, now = Date.now()) => tag + new Date(now).toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + String(now % 1000).padStart(3, '0');
function prune(dir, tag, keep = 5) {
  for (const n of fs.readdirSync(dir).filter((x) => x.startsWith(tag)).sort().reverse().slice(keep)) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
}
module.exports = { snapName, prune };

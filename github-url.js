// Pure helper: which GitHub repository link does Relay open? Only https://github.com/<owner>/<repo> is ever accepted.
function clean(v) {
  if (typeof v !== 'string') return null; let s = v.trim(); if (!s) return null;
  const short = /^github:([\w.-]+\/[\w.-]+)$/i.exec(s); if (short) s = 'https://github.com/' + short[1];
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'github.com' || u.username || u.password || u.port) return null;
  const parts = u.pathname.split('/').filter(Boolean); if (parts.length < 2 || !parts.every((p) => /^[\w.-]+$/.test(p))) return null;
  return `https://github.com/${parts[0]}/${parts[1].replace(/\.git$/, '')}`;
}
// settings.githubUrl first, then package.json homepage, then repository (string or {url}); null when none is valid
function resolveRepoUrl(settings, pkg) {
  const repo = pkg?.repository;
  return clean(settings?.githubUrl) || clean(pkg?.homepage) || clean(typeof repo === 'string' ? repo : repo?.url?.replace(/^git\+/, '')) || null;
}
module.exports = { resolveRepoUrl, clean };

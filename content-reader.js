const fs = require('fs'), path = require('path');
// Full content for the dedicated viewer. Never return silently shortened text.
function readContent(p) {
  const st = fs.statSync(p), ext = path.extname(p).slice(1).toLowerCase();
  const meta = { path: p, name: path.basename(p), ext, size: st.size };
  if (st.isDirectory()) return { ...meta, kind: 'other', reason: 'This item is a folder. Open it to browse its contents.' };
  if (st.size > 100e6) return { ...meta, kind: 'other', reason: 'This file is too large to preview. Open it in its default app.' };
  const b = fs.readFileSync(p);
  if (/^(png|jpe?g|gif|webp|svg|bmp|ico)$/.test(ext)) return { ...meta, kind: 'image', b64: b.toString('base64') };
  if (/^(pdf|docx?|xlsx?|pptx?|zip|gz|7z|rar|exe|dll|mp[34]|wav|ogg|woff2?|ttf)$/.test(ext) || b.subarray(0, 8192).includes(0)) return { ...meta, kind: 'other', reason: 'Preview is unavailable for this file type. Open it in its default app.' };
  return { ...meta, kind: 'text', text: b.toString('utf8') };
}
module.exports = readContent;

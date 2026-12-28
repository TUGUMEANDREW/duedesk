/* Old Office files that still travel by mail: Excel 97 (.xls) and saved Outlook messages (.msg). */
import CFB from 'cfb';

const utf16 = (b) => new TextDecoder('utf-16le').decode(b), latin = (b) => new TextDecoder('windows-1252').decode(b);
const DATES = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

/* the text records of a sheet run over several "continue" records, and the letter width can change at each border */
function strings(parts) {
  const out = []; let p = 0, i = 8, b = parts[0]; const total = b ? b.readUInt32LE(4) : 0;
  const more = () => { while (b && i >= b.length) { p++; b = parts[p]; i = 0; } return !!b; };
  const skip = (n) => { while (n > 0 && more()) { const k = Math.min(n, b.length - i); i += k; n -= k; } };
  while (out.length < total && more()) {
    if (i + 3 > b.length) break; let n = b.readUInt16LE(i), f = b[i + 2], runs = 0, ext = 0; i += 3; if (f & 8) { runs = b.readUInt16LE(i); i += 2; } if (f & 4) { ext = b.readUInt32LE(i); i += 4; }
    let s = '', wide = f & 1; while (n > 0) { if (i >= b.length) { p++; b = parts[p]; if (!b) break; wide = b[0] & 1; i = 1; } const k = Math.min(n, Math.floor((b.length - i) / (wide ? 2 : 1))); if (!k) { i = b.length; continue; } s += wide ? utf16(b.subarray(i, i + 2 * k)) : Buffer.from(b.subarray(i, i + k)).toString('latin1'); i += wide ? 2 * k : k; n -= k; }
    out.push(s); skip(runs * 4 + ext);
  }
  return out;
}
const rk = (v) => { let n; if (v & 2) n = v >> 2; else { const b = Buffer.alloc(8); b.writeInt32LE(v & ~3, 4); n = b.readDoubleLE(0); } return v & 1 ? n / 100 : n; };

export function xls(buf) {
  const c = CFB.read(buf, { type: 'buffer' }), e = CFB.find(c, '/Workbook') || CFB.find(c, '/Book'); if (!e) throw new Error('there is no sheet in it'); const b = Buffer.from(e.content);
  const sheets = [], xf = [], fmt = {}; let sst = [], cur = null, d1904 = false, last = null, base = 0;
  const day = (n) => { const d = new Date(Math.round((n + (d1904 ? 1462 : 0) - 25569) * 864e5)); if (!isFinite(d)) return String(n); const s = d.toISOString(); return n % 1 ? (n < 1 ? s.slice(11, 16) : s.slice(0, 16).replace('T', ' ')) : s.slice(0, 10); };
  const isDate = (x) => { const id = xf[x]; return DATES.has(id) || /[dmyh]/i.test(String(fmt[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')) && !/general/i.test(fmt[id] || ''); };
  const put = (r, col, v) => { if (!cur) return; (cur.rows[r] = cur.rows[r] || [])[col] = String(v).replace(/\s*\n\s*/g, ' '); }, num = (r, col, x, v) => put(r, col, isDate(x) ? day(v) : Number(v.toPrecision(15)));
  const short = (d, at, len2) => { const n = len2 ? d.readUInt16LE(at) : d[at], o = at + (len2 ? 2 : 1), w = d[o] & 1; return w ? utf16(d.subarray(o + 1, o + 1 + 2 * n)) : d.subarray(o + 1, o + 1 + n).toString('latin1'); };
  for (let i = 0; i + 4 <= b.length;) {
    const t = b.readUInt16LE(i), n = b.readUInt16LE(i + 2), d = b.subarray(i + 4, i + 4 + n), at = i; i += 4 + n;
    if (t === 0x809) { if (d.readUInt16LE(0) !== 0x600) throw new Error('it is from Excel 95 or older'); cur = sheets.find((s) => s.at === at) || null; base = at; continue; }
    if (t === 0x2f) throw new Error('it is locked with a password');
    if (t === 0x22) d1904 = d.readUInt16LE(0) === 1; else if (t === 0x85) sheets.push({ at: d.readUInt32LE(0), hidden: d[4] & 3, kind: d[5], name: short(d, 6, false), rows: [] });
    else if (t === 0xfc) { const parts = [d]; while (i + 4 <= b.length && b.readUInt16LE(i) === 0x3c) { const k = b.readUInt16LE(i + 2); parts.push(b.subarray(i + 4, i + 4 + k)); i += 4 + k; } sst = strings(parts); }
    else if (t === 0x41e) fmt[d.readUInt16LE(0)] = short(d, 2, true); else if (t === 0xe0) xf.push(d.readUInt16LE(2));
    else if (!cur) continue; else if (t === 0xfd) put(d.readUInt16LE(0), d.readUInt16LE(2), sst[d.readUInt32LE(6)] || ''); else if (t === 0x204) put(d.readUInt16LE(0), d.readUInt16LE(2), short(d, 6, true));
    else if (t === 0x203) num(d.readUInt16LE(0), d.readUInt16LE(2), d.readUInt16LE(4), d.readDoubleLE(6)); else if (t === 0x27e) num(d.readUInt16LE(0), d.readUInt16LE(2), d.readUInt16LE(4), rk(d.readInt32LE(6)));
    else if (t === 0xbd) { const r = d.readUInt16LE(0), c0 = d.readUInt16LE(2); for (let k = 0; 4 + 6 * k + 6 <= d.length - 2; k++) num(r, c0 + k, d.readUInt16LE(4 + 6 * k), rk(d.readInt32LE(6 + 6 * k))); }
    else if (t === 0x205 && !d[7]) put(d.readUInt16LE(0), d.readUInt16LE(2), d[6] ? 'TRUE' : 'FALSE');
    else if (t === 6) { const r = d.readUInt16LE(0), col = d.readUInt16LE(2); if (d.readUInt16LE(12) === 0xffff) { if (d[6] === 0) last = [r, col]; else if (d[6] === 1) put(r, col, d[8] ? 'TRUE' : 'FALSE'); } else num(r, col, d.readUInt16LE(4), d.readDoubleLE(6)); }
    else if (t === 0x207 && last) { put(last[0], last[1], short(d, 0, true)); last = null; }
  }
  return sheets.filter((s) => s.kind === 0).map((s) => 'Sheet "' + s.name + '"' + (s.hidden ? ' (hidden)' : '') + '\n' + (s.rows.filter(Boolean).map((r) => Array.from(r, (v) => v || '').join('\t').replace(/\t+$/, '')).filter(Boolean).join('\n') || '(empty)')).join('\n\n');
}

/* a mail saved from Outlook: the same shape as postal-mime gives for an .eml */
export function msg(buf) {
  const c = CFB.read(buf, { type: 'buffer' }), root = c.FullPaths[0], all = c.FullPaths.map((p, i) => ({ p: p.slice(root.length), b: c.FileIndex[i].content }));
  const read = (dir, tag) => { const w = all.find((x) => x.p === dir + '__substg1.0_' + tag + '001F'), n = all.find((x) => x.p === dir + '__substg1.0_' + tag + '001E'); return w && w.b ? utf16(Buffer.from(w.b)).replace(/\0+$/, '') : n && n.b ? latin(Buffer.from(n.b)).replace(/\0+$/, '') : ''; };
  const html = all.find((x) => x.p === '__substg1.0_10130102'), dirs = [...new Set(all.map((x) => (/^(__attach_version1\.0_#[0-9A-F]+\/)/i.exec(x.p) || [])[1]).filter(Boolean))], when = (/^Date:\s*(.+)$/mi.exec(read('', '007D')) || ['', ''])[1];
  return { from: { name: read('', '0C1A'), address: read('', '5D01') || read('', '0C1F') }, to: [{ name: read('', '0E04'), address: '' }], date: when, subject: read('', '0037'), text: read('', '1000'), html: html && html.b ? latin(Buffer.from(html.b)) : read('', '1013'), attachments: dirs.map((d) => { const x = all.find((q) => q.p === d + '__substg1.0_37010102'); return { filename: read(d, '3707') || read(d, '3704') || 'file', mimeType: read(d, '370E'), content: x && x.b ? Buffer.from(x.b) : Buffer.alloc(0) }; }) };
}

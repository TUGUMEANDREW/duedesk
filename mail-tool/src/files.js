/* What is inside an attachment, as text or as pictures Claude can look at. Nothing is ever run or opened by another program. */
import { inflateRawSync } from 'node:zlib';
import { unzipSync, strFromU8 } from 'fflate';
import { getDocumentProxy, extractImages } from 'unpdf';
import jpeg from 'jpeg-js';
import PostalMime from 'postal-mime';
import WordExtractor from 'word-extractor';
import { xls, msg } from './old.js';
import { htmlToText, tidy } from './text.js';

const ext = (name) => (/\.([a-z0-9]{1,5})$/i.exec(String(name || '').trim()) || ['', ''])[1].toLowerCase();
const ent = (s) => s.replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const decode = (b) => { if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); } };
const LIMIT = 80 * 1024 * 1024;
/* only the parts that are asked for, and never a small file that unpacks into a huge one */
const unzip = (b, want) => { let sum = 0; return unzipSync(b, { filter: (f) => { if (!want(f.name)) return false; sum += f.originalSize || 0; if (sum > LIMIT) throw new Error('it unpacks to more than 80 MB'); return true; } }); };

function word(b) {
  const z = unzip(b, (n) => /^word\/(document|header\d*|footer\d*|footnotes|comments)\.xml$/.test(n)), read = (n) => (z[n] ? ent(strFromU8(z[n]).replace(/<w:tab\b[^>]*\/>/g, '\t').replace(/<w:(br|cr)\b[^>]*\/>/g, '\n').replace(/<\/w:p>\s*<\/w:tc>/g, '\t').replace(/<\/w:tr>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<w:(delText|instrText)\b[^>]*>[\s\S]*?<\/w:\1>/g, '').replace(/<[^>]+>/g, '')) : '');
  const out = [Object.keys(z).filter((n) => /header/.test(n)).map(read).join('\n'), read('word/document.xml'), read('word/footnotes.xml'), Object.keys(z).filter((n) => /footer/.test(n)).map(read).join('\n')]; const c = read('word/comments.xml'); if (c.trim()) out.push('Comments:\n' + c); return out.map((x) => x.trim()).filter(Boolean).join('\n\n');
}
function slides(b) {
  const z = unzip(b, (n) => /^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(n)), num = (n) => Number((/(\d+)\.xml$/.exec(n) || [0, 0])[1]), read = (n) => ent(strFromU8(z[n]).replace(/<a:br\b[^>]*\/>/g, '\n').replace(/<\/a:tc>/g, '\t').replace(/<\/a:p>/g, '\n').replace(/<[^>]+>/g, '')).replace(/\n{2,}/g, '\n').trim();
  return Object.keys(z).filter((n) => /\/slides\//.test(n)).sort((x, y) => num(x) - num(y)).map((n) => 'Slide ' + num(n) + '\n' + read(n)).join('\n\n');
}
/* a day number in a sheet is a date only when the cell's style says so */
const DATEFMT = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
function sheet(b) {
  const z = unzip(b, (n) => /^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/.test(n)), txt = (n) => (z[n] ? strFromU8(z[n]) : ''), attr = (s, a) => ent((new RegExp('\\s' + a + '="([^"]*)"').exec(s) || ['', ''])[1]);
  const strings = (txt('xl/sharedStrings.xml').match(/<si\b[^>]*>[\s\S]*?<\/si>|<si\/>/g) || []).map((s) => ent((s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('')));
  const st = txt('xl/styles.xml'), custom = {}; for (const f of st.match(/<numFmt\b[^>]*>/g) || []) custom[attr(f, 'numFmtId')] = /[dmyh]/i.test(attr(f, 'formatCode').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')); const xfs = ((/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(st) || ['', ''])[1].match(/<xf\b[^>]*>/g) || []).map((x) => { const id = attr(x, 'numFmtId'); return DATEFMT.has(Number(id)) || !!custom[id]; });
  const rels = {}; for (const r of txt('xl/_rels/workbook.xml.rels').match(/<Relationship\b[^>]*>/g) || []) rels[attr(r, 'Id')] = attr(r, 'Target').replace(/^\/?(xl\/)?/, 'xl/'); const d1904 = /date1904="(1|true)"/.test(txt('xl/workbook.xml'));
  const day = (n) => { const d = new Date(Math.round((n + (d1904 ? 1462 : 0) - 25569) * 864e5)); if (!isFinite(d)) return String(n); const s = d.toISOString(); return n % 1 ? (n < 1 ? s.slice(11, 16) : s.slice(0, 16).replace('T', ' ')) : s.slice(0, 10); };
  const col = (r) => { let n = 0; for (const c of r.replace(/\d+/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; }, out = [];
  for (const s of txt('xl/workbook.xml').match(/<sheet\b[^>]*>/g) || []) { const x = txt(rels[attr(s, 'r:id')] || ''); if (!x) continue; const lines = [];
    for (const row of x.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || []) { const cells = []; for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) { const head = c.slice(0, c.indexOf('>') + 1), t = attr(head, 't'), v = (/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(c) || ['', ''])[1]; let val = t === 's' ? strings[Number(v)] || '' : t === 'inlineStr' ? ent((c.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map((q) => q.replace(/<[^>]+>/g, '')).join('')) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : ent(v); if (val && (!t || t === 'n') && xfs[Number(attr(head, 's'))] && isFinite(Number(val))) val = day(Number(val)); const at = attr(head, 'r'); cells[at ? Math.min(col(at), 400) : cells.length] = String(val).replace(/\s*\n\s*/g, ' '); }
      const line = Array.from(cells, (v) => v || '').join('\t').replace(/\t+$/, ''); if (line) lines.push(line); }
    out.push('Sheet "' + attr(s, 'name') + '"' + (/state="(hidden|veryHidden)"/.test(s) ? ' (hidden)' : '') + '\n' + (lines.join('\n') || '(empty)')); }
  return out.join('\n\n');
}

/* an answer to Claude may hold 1 MB in all, and pictures travel a third larger than they are */
const ROOM = 600000;
/* raw picture points to a JPEG no wider or higher than "max" */
function toJpeg(p, max) {
  const ch = p.channels || Math.round(p.data.length / (p.width * p.height)), k = Math.max(1, Math.max(p.width, p.height) / max), w = Math.max(1, Math.floor(p.width / k)), hh = Math.max(1, Math.floor(p.height / k)), out = Buffer.alloc(w * hh * 4), step = Math.max(1, Math.round(k));
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const sx = Math.floor(x * k), sy = Math.floor(y * k), sum = [0, 0, 0]; let n = 0; for (let dy = 0; dy < step && sy + dy < p.height; dy++) for (let dx = 0; dx < step && sx + dx < p.width; dx++) { const i = ((sy + dy) * p.width + sx + dx) * ch; for (let c = 0; c < 3; c++) sum[c] += p.data[ch < 3 ? i : i + c]; n++; } const o = (y * w + x) * 4; for (let c = 0; c < 3; c++) out[o + c] = sum[c] / n; out[o + 3] = 255; }
  const j = jpeg.encode({ data: out, width: w, height: hh }, 70).data; return j.length > ROOM && max > 700 ? toJpeg(p, Math.round(max * 0.75)) : j;
}
/* the points of a PNG screenshot, so that a large one can be made smaller */
function png(b) {
  let i = 8, w = 0, h = 0, bits = 0, kind = 0, lace = 0, pal = null; const z = []; while (i + 8 <= b.length) { const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8), d = b.subarray(i + 8, i + 8 + n); i += 12 + n; if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bits = d[8]; kind = d[9]; lace = d[12]; } else if (t === 'PLTE') pal = d; else if (t === 'IDAT') z.push(d); else if (t === 'IEND') break; }
  if (lace || bits < 8 || w * h > 60e6 || !w) return null; const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind], px = ch * bits / 8, row = w * px; if (!(h * (row + 1) < 260e6)) return null; /* no more is unpacked than the picture can hold: a small file may unpack into gigabytes */ let raw; try { raw = inflateRawSync(Buffer.concat(z).subarray(2), { maxOutputLength: h * (row + 1) + 65536, finishFlush: 2 }); } catch (e) { throw new Error('the picture is damaged'); } const out = Buffer.alloc(w * h * 3, 255); let prev = Buffer.alloc(row), at = 0;
  for (let y = 0; y < h; y++) { const f = raw[at++], cur = Buffer.from(raw.subarray(at, at + row)); at += row;
    for (let x = 0; x < row; x++) { const a = x >= px ? cur[x - px] : 0, u = prev[x], c = x >= px ? prev[x - px] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = (a + u) >> 1; else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); v = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } cur[x] = (cur[x] + v) & 255; }
    for (let x = 0; x < w; x++) { const s = x * px, o = (y * w + x) * 3, k = bits / 8; let r, g, l, al = 255; if (kind === 3) { const q = cur[s] * 3; r = pal[q]; g = pal[q + 1]; l = pal[q + 2]; } else if (ch < 3) { r = g = l = cur[s]; if (ch === 2) al = cur[s + k]; } else { r = cur[s]; g = cur[s + k]; l = cur[s + 2 * k]; if (ch === 4) al = cur[s + 3 * k]; } const m = al / 255; out[o] = r * m + 255 * (1 - m); out[o + 1] = g * m + 255 * (1 - m); out[o + 2] = l * m + 255 * (1 - m); }
    prev = cur; }
  return { data: out, width: w, height: h, channels: 3 };
}
function picture(b, mime) {
  if (b.length <= ROOM) return { images: [{ mime, data: Buffer.from(b) }] }; let p = null; if (b[0] === 0xff && b[1] === 0xd8) { const d = jpeg.decode(b, { useTArray: true, maxMemoryUsageInMB: 900, maxResolutionInMP: 120 }); p = { data: d.data, width: d.width, height: d.height, channels: 4 }; } else if (b[0] === 0x89 && b[1] === 0x50) p = png(Buffer.from(b));
  return p ? { images: [{ mime: 'image/jpeg', data: toJpeg(p, 1568) }] } : { why: 'the picture is too large to show here' };
}
const PAGES = 300; /* as many pages in one answer */
async function pdf(b, page) {
  let doc; try { doc = await getDocumentProxy(new Uint8Array(b), { verbosity: 0 }); } catch (e) { return { why: /password/i.test(String(e && (e.name + e.message))) ? 'the PDF is locked with a password' : 'the PDF is damaged' }; }
  try {
    const n = doc.numPages, from = Math.max(1, Number(page) || 1), last = Math.min(n, from + PAGES - 1), texts = []; let bare = 0; if (from > n) return { why: 'the PDF has only ' + n + ' page' + (n === 1 ? '' : 's') };
    for (let i = from; i <= last; i++) { const pg = await doc.getPage(i), items = (await pg.getTextContent()).items; let s = '', y = null; for (const it of items) { if (typeof it.str !== 'string') continue; const ny = it.transform ? it.transform[5] : y; if (y !== null && Math.abs(ny - y) > 2 && !s.endsWith('\n')) s += '\n'; s += it.str + (it.hasEOL ? '\n' : ''); y = ny; } s = tidy(s); if (s.replace(/\s/g, '').length < 25) bare++; texts.push('Page ' + i + '\n' + s); }
    const text = texts.join('\n\n'), m = texts.length, part = from > 1 || last < n ? { shown: [from, last] } : {}; if (bare <= m / 2 && !page) return { text, pages: n, ...part };
    /* a scan: the page is a picture. Show it, so it can be read */
    const images = []; let room = ROOM, i = from;
    for (; i <= n && room > 0; i++) { let L = []; try { L = await extractImages(doc, i); } catch (e) { L = []; } const big = L.filter((p) => p.width * p.height > 90000).sort((p, q) => q.width * q.height - p.width * p.height)[0]; if (big) { const d = toJpeg(big, 1500); if (images.length && d.length > room) break; room -= d.length; images.push({ mime: 'image/jpeg', data: d, page: i }); } if (i - from >= 9) { i++; break; } }
    if (!images.length) return bare < m ? { text, pages: n, ...part } : { why: 'the PDF holds no text and no picture that can be shown' };
    return { text: bare < m ? text : '', pages: n, ...(bare < m ? part : {}), images, next: i <= n ? i : null };
  } finally { try { await doc.destroy(); } catch (e) { /* done with it */ } }
}

const PIC = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
const rtf = (s) => tidy(s.replace(/\{\\\*[^{}]*\}|\{\\(fonttbl|colortbl|stylesheet|info)[\s\S]*?\}\}/g, '').replace(/\\'([0-9a-f]{2})/gi, (m, x) => new TextDecoder('windows-1252').decode(Uint8Array.of(parseInt(x, 16)))).replace(/\\(par|line)\b ?/g, '\n').replace(/\\tab\b ?/g, '\t').replace(/\\[a-z]+-?\d* ?|[{}]/gi, ''));
/* many programs give a web page or an RTF file the name .doc or .xls */
const other = (b) => { const s = decode(b), top = s.slice(0, 3000); return /^\s*\{\\rtf/.test(top) ? rtf(s) : /^\s*</.test(top) && /<(html|head|body|table|div|p)\b/i.test(top) ? htmlToText(s) : ''; };
const TEXT = /^(txt|csv|tsv|md|log|json|xml|ics|vcf|yml|yaml|ini|sql)$/;
/* "inner.zip/letter.txt" is the file letter.txt in the file inner.zip, which is one of these */
const within = (names, want) => { const hit = names.find((n) => n === want) || names.find((n) => want.startsWith(n + '/')); return hit === undefined ? null : { hit, rest: want.slice(hit.length + 1) }; };
const inner = async (name, type, b, rest, o) => { const r = await readFile(name, type, b, { page: o.page, inside: rest }); return r.inside ? Object.assign(r, { inside: r.inside.map((x) => name + '/' + x) }) : r; };
/* a mail inside a mail */
async function letter(m, o) {
  const A = (m.attachments || []).map((a, i) => Object.assign({}, a, { filename: a.filename || 'part-' + (i + 1) }));
  if (o.inside) { const w = within(A.map((q) => q.filename), o.inside), a = w && A.find((q) => q.filename === w.hit); return a ? await inner(a.filename, a.mimeType, Buffer.from(a.content), w.rest, o) : { why: 'there is no "' + o.inside + '" inside' }; }
  const who = (p) => (p ? [p.name, p.address ? '<' + p.address + '>' : ''].filter(Boolean).join(' ') : '');
  return { text: tidy('From: ' + who(m.from) + '\nTo: ' + (m.to || []).map(who).join(', ') + '\nDate: ' + (m.date || '') + '\nSubject: ' + (m.subject || '') + '\n\n' + (String(m.text || '').trim() || htmlToText(m.html))), inside: A.map((a) => a.filename) };
}
/* { text } or { images } or { why }, plus "inside" for a file that holds other files */
export async function readFile(name, type, b, opt) {
  const o = opt || {}, e = ext(name), t = String(type || '').toLowerCase(), zip = b[0] === 0x50 && b[1] === 0x4b, ole = b[0] === 0xd0 && b[1] === 0xcf;
  try {
    if (!b.length) return { why: 'the file is empty' };
    if (String.fromCharCode(...b.slice(0, 5)) === '%PDF-' || e === 'pdf' || t === 'application/pdf') return await pdf(b, o.page);
    if (zip) {
      const names = []; unzipSync(b, { filter: (f) => { names.push(f.name); return false; } }); const has = (n) => names.includes(n);
      if (has('word/document.xml')) return { text: tidy(word(b)) }; if (has('xl/workbook.xml')) return { text: sheet(b) }; if (has('ppt/presentation.xml')) return { text: slides(b) };
      if (has('content.xml')) return { text: tidy(ent(strFromU8(unzip(b, (n) => n === 'content.xml')['content.xml']).replace(/<text:tab\/>|<\/table:table-cell>/g, '\t').replace(/<\/(text:p|text:h|table:table-row)>/g, '\n').replace(/<[^>]+>/g, ''))) };
      const files = names.filter((n) => !/\/$|^__MACOSX/.test(n)); if (o.inside) { const w = within(files, o.inside); if (!w) return { why: 'there is no "' + o.inside + '" inside' }; return await inner(w.hit, '', Buffer.from(unzip(b, (n) => n === w.hit)[w.hit]), w.rest, o); }
      return { text: 'A zip with ' + files.length + ' file' + (files.length === 1 ? '' : 's') + '. Read one by giving its name as "inside".' + (files.length > 200 ? ' The first 200 are named.' : ''), inside: files.slice(0, 200) };
    }
    if (ole && (e === 'msg' || t === 'application/vnd.ms-outlook')) return await letter(msg(Buffer.from(b)), o);
    if (ole && (e === 'xls' || t === 'application/vnd.ms-excel')) return { text: xls(Buffer.from(b)) };
    if (ole && e === 'ppt') return { why: 'it is an old PowerPoint file (.ppt), which cannot be read here. Ask for it as a PDF' };
    if (ole && /^(docx|xlsx|pptx)$/.test(e)) return { why: 'it is locked with a password' };
    if (!ole && /^(doc|xls)$/.test(e)) { const t = other(b); if (t) return { text: t }; }
    if (ole || e === 'doc') { try { const d = await new WordExtractor().extract(Buffer.from(b)); return { text: tidy([d.getHeaders ? d.getHeaders() : '', d.getBody(), d.getFootnotes ? d.getFootnotes() : ''].filter(Boolean).join('\n\n')) }; } catch (x) { return { why: 'the old Office file could not be read' + (/encrypt|password/i.test(String(x && x.message)) ? ', it is locked with a password' : '') }; } }
    if (e === 'eml' || t === 'message/rfc822') return await letter(await new PostalMime().parse(b), o);
    if (PIC[e] || /^image\/(jpeg|png|gif|webp)$/.test(t)) return picture(b, PIC[e] || t);
    if (e === 'html' || e === 'htm' || t === 'text/html') return { text: htmlToText(decode(b)) };
    if (e === 'rtf') return { text: rtf(decode(b)) };
    if (TEXT.test(e) || /^text\//.test(t) || /json|xml|csv/.test(t)) return { text: tidy(decode(b)) };
    return { why: 'this kind of file (' + (e || t || 'unknown') + ') cannot be read here' };
  } catch (x) { return { why: 'it could not be read: ' + String((x && x.message) || x).slice(0, 160) }; }
}

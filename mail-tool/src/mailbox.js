/* One mailbox. It is always opened read-only, so nothing in it can change; the only thing ever written is a new draft in
   the Drafts folder. There is no code here that sends, moves, deletes or marks a message. */
import tls from 'node:tls';
import { ImapFlow } from 'imapflow';
import MailComposer from 'nodemailer/lib/mail-composer';
import { APP, PLACE, fieldText, findServer, peek, print } from './boxes.js';
import { Names } from './names.js';
import { htmlToText, tidy } from './text.js';

const AWAY = /^(trash|bin|deleted( items| messages)?|junk( e-?mail)?|spam|bulk mail|drafts?|outbox|calendar|contacts|tasks|notes|journal|sync issues.*|rss.*|conversation history|suggested contacts)$/i;
const BUDGET = 40000; /* a call answers within this time and says where to go on */
export const ROOM = 60000; /* and with no more characters than this: Claude turns a longer answer away */
export const LEAST = 4000; /* of each mail in a conversation, at least this much is shown */
const MANY = 200, PART = 1200000, FILE = 25 * 1024 * 1024;
export class Trouble extends Error { constructor(kind, message, fix) { super(message); this.kind = kind; this.fix = fix || ''; } }

const addr = (a) => (a ? (a.name && a.name !== a.address ? a.name + ' <' + (a.address || '') + '>' : a.address || '') : ''), list = (L) => (L || []).map(addr).filter(Boolean);
const few = (L) => L.slice(0, 20).join(', ') + (L.length > 20 ? ' and ' + (L.length - 20) + ' more' : '');
const iso = (d) => { const x = d ? new Date(d) : null; return x && isFinite(x) ? x.toISOString().replace('.000Z', 'Z') : ''; };
const ids = (s) => String(s || '').match(/<[^<>\s]+>/g) || [];
const heads = (buf) => { const h = {}; for (const line of (buf ? buf.toString('utf8') : '').replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const m = /^([\w-]+):\s*(.*)$/.exec(line); if (m && !(m[1].toLowerCase() in h)) h[m[1].toLowerCase()] = m[2]; } return h; };
const WANTED = ['references', 'in-reply-to', 'list-unsubscribe', 'list-id', 'list-post', 'precedence', 'auto-submitted'];
const NAMES = new Names(), threadKey = (h, env) => { const own = env.messageId, refs = ids(h.references).concat(ids(h['in-reply-to'])); return NAMES.of(refs, own, (env.subject || '') + iso(env.date)); };

const ID = (box, uv, uid, folder) => box.address + '|' + uv + '.' + uid + '|' + folder;
export const parseId = (id) => { const m = /^([^|]+)\|(\d+)\.(\d+)\|(.+)$/.exec(String(id || '')); if (!m) throw new Trouble('id', '"' + String(id).slice(0, 80) + '" is not a message id from mail_list or mail_search.'); return { address: m[1], uv: m[2], uid: Number(m[3]), folder: m[4] }; };

/* a connection to a server whose certificate the person chose to trust: that one certificate and no other, checked before anything is sent */
const trusting = (pin) => ({ connect(o, ready) { const k = tls.connect({ host: o.host, port: o.port, servername: o.servername || o.host, minVersion: 'TLSv1.2', rejectUnauthorized: false }, () => { if (print(k.getPeerCertificate()) === pin) ready(); else k.destroy(Object.assign(new Error('it is not the certificate you chose to trust'), { code: 'CERT_CHANGED' })); }); return k; } });
const atPort = (h, port) => h + (port && port !== 993 ? ':' + port : '');
const HERE = 'type exactly this in DueDesk Mail under "Mail server": ', quoted = (box, server) => '"' + fieldText(box, server) + '"';
const badCert = (box, host, port, names, pin) => (names.length ? 'Ask the IT person if ' + names.map((n) => '"' + n + '"').join(' or ') + ' is your mail server. If yes, ' + (names.length > 1 ? 'with the right one of these names, ' : '') + HERE + quoted(box, names[0]) + '.' : pin ? 'Ask the IT person if "' + host + '" is your mail server and has its own certificate. If yes, copy this into DueDesk Mail under "Mail server", exactly as it is: ' + quoted(box, atPort(host, port) + '#' + pin) : askIT(box));
const askIT = (box) => 'Ask the IT person: "What is our incoming mail (IMAP) server?" Then, with their answer in place of mail.company.com, ' + HERE + quoted(box) + '.';
/* a server that was typed without an address and not used for this mailbox, because it is not certain that it was meant */
const spareLine = (box, L) => (L.length ? ' "Mail server" holds ' + L.join(' and ') + ' without an address, so it was not used. If the server of ' + box.address + ' is ' + L[0] + ', ' + HERE + quoted(box, L[0]) + '.' : ''), left = (box) => { const f = box.form; return !f ? [] : f.own.length ? f.own : f.free; };
/* the readable parts and the files of a message, from its outline alone */
function outline(root) {
  const texts = [], files = [];
  (function walk(n, alt) {
    if (!n) return; const type = String(n.type || '').toLowerCase(), P = n.parameters || {}, D = n.dispositionParameters || {}, name = D.filename || P.name || '', att = n.disposition === 'attachment';
    if (n.childNodes && type !== 'message/rfc822') { const group = type === 'multipart/alternative' ? n : alt; n.childNodes.forEach((c) => walk(c, group)); return; }
    const part = n.part || '1'; if (!att && !name && (type === 'text/plain' || type === 'text/html')) { texts.push({ part, type, charset: P.charset, size: n.size || 0, group: alt || n }); return; }
    if (type === 'text/calendar' && !att) { texts.push({ part, type, charset: P.charset, size: n.size || 0, group: n }); return; }
    if (/^application\/(pgp|pkcs7|x-pkcs7)-signature$/.test(type)) return;
    const bytes = Math.round((n.size || 0) * (/base64/i.test(n.encoding || '') ? 0.73 : 1)), pic = /^image\//.test(type); if (pic && !att && bytes < 15000) return; /* logos and spacers */
    files.push({ part, name: name || (type === 'message/rfc822' ? ((n.envelope && n.envelope.subject) || 'forwarded mail') + '.eml' : 'file-' + part + (pic ? '.' + type.slice(6) : '')), type, bytes, inline: !att && pic });
  })(root, null);
  /* a long conversation can hold seventy pictures all called image.png: the second becomes "image (2).png" */
  const had = new Map(); for (const f of files) { const n = f.name, k = n.toLowerCase(), c = (had.get(k) || 0) + 1; had.set(k, c); if (c > 1) { const dot = n.lastIndexOf('.'); f.name = dot > 0 ? n.slice(0, dot) + ' (' + c + ')' + n.slice(dot) : n + ' (' + c + ')'; } }
  return { texts, files };
}
/* an old way to write letters in plain marks: caf+AOk- is café */
const utf7 = (b) => b.toString('latin1').replace(/\+([A-Za-z0-9+/]*)-?/g, (m, x) => { if (!x) return '+'; const d = Buffer.from(x, 'base64'); return new TextDecoder('utf-16be').decode(d.subarray(0, d.length & ~1)); });
const show = (b, charset) => { if (/^(unicode-1-1-)?utf-?7$/i.test(charset || '')) return utf7(b); try { return new TextDecoder(String(charset || 'utf-8').toLowerCase()).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); } };
/* the lines a mail program or a mailing list puts under everything */
const END = /^(--|_{3,}|-{3,}|sent from my\b|get outlook for\b|envoyé de|you received this message because|to unsubscribe|\[?(image|cid):)/i;
/* where the mail being answered begins, at or after a line; -1 if there is none */
function edge(L, from) {
  for (let i = Math.max(1, from); i < L.length; i++) { const s = L[i].trim(), next = (L[i + 1] || '').trim();
    if (/^-{2,}\s*original message\s*-{2,}$/i.test(s) || /^(on|le|am|el)\b.{6,200}(wrote|écrit|schrieb|escribió)\s*:$/i.test(s + (/:$/.test(s) ? '' : ' ' + next))) return i;
    if (/^\*?from:\*?\s/i.test(s) && /^\*?(sent|date):\*?\s/im.test(L.slice(i + 1, i + 4).join('\n')) && /^\*?subject:\*?/im.test(L.slice(i + 1, i + 8).join('\n'))) return i;
    if ((/^_{20,}$/.test(s) && /^\*?from:/i.test(next)) || (/^>/.test(s) && L.slice(i, i + 3).every((x) => /^\s*>/.test(x)))) return i; }
  return -1;
}
/* Did the writer answer below the lines they quote, or between them? Then the whole mail is new to read. "On Friday the auditor wrote:" with plain text
   after it is a sentence, not the head of a quote. Under the head of an Outlook mail all is old, whatever it looks like */
function below(L, cut) {
  const q = (x) => /^\s*>/.test(x), s = L[cut].trim(), rest = L.slice(cut + 1).filter((x) => x.trim()); if (q(L[cut])) return rest.some((x) => !q(x) && !END.test(x.trim()));
  if (!/^(on|le|am|el)\b/i.test(s)) return false; if (rest.length && !/:$/.test(s) && !q(rest[0])) rest.shift(); /* the head took two lines */
  const at = rest.findIndex(q); return at < 0 ? !rest.slice(0, 6).some((x) => /^\*?(from|to|sent|date|subject|cc):/i.test(x.trim())) && !/@|\d{1,2}[:.h]\d{2}/.test(s) : rest.slice(at).some((x) => !q(x) && !END.test(x.trim()));
}
/* what was new in a reply: everything above the mail it answers. A forwarded mail is what the sender wants read, so it stays */
export function newest(t, forwarded) {
  const L = t.split('\n'); let cut = edge(L, 1); if (forwarded && cut >= 0) cut = edge(L, cut + 6); if (cut > 0 && below(L, cut)) cut = -1; const kept = cut > 0 ? L.slice(0, cut).join('\n').trim() : t; return kept ? { text: kept, cut: cut > 0 } : { text: t, cut: false };
}
/* a mail with weeks of older mails below it: the new part and the first of the older ones, and how much was left out */
export function top(t, keep) {
  if (t.length < keep * 1.5) return { text: t, left: 0 }; const L = t.split('\n'); let n = 0, i = 0; while (i < L.length && n < keep) n += L[i++].length + 1;
  const cut = edge(L, i); if (cut < 0) return { text: t, left: 0 }; const text = L.slice(0, cut).join('\n').trim(); return { text, left: t.length - text.length };
}

export class Mailbox {
  constructor(box, opt) { this.box = box; this.opt = opt || {}; this.line = Promise.resolve(); this.refused = null; this.server = null; this.c = null; }
  /* one thing at a time in a mailbox */
  run(fn, once) { const p = this.line.then(() => this.go(fn, once)); this.line = p.catch(() => {}); return p; }
  async go(fn, once) {
    clearTimeout(this.idle);
    try { try { return await fn(await this.open()); } catch (e) { if (e instanceof Trouble || once || (this.c && this.c.usable)) throw e; this.drop(); return await fn(await this.open()); } }
    catch (e) { if (e instanceof Trouble) throw e; throw new Trouble('mail', 'The mail server of ' + this.box.address + ' answered with a problem: ' + String((e && (e.responseText || e.message)) || e).slice(0, 200) + '.'); }
    finally { NAMES.save(); this.idle = setTimeout(() => this.drop(), 45000); if (this.idle.unref) this.idle.unref(); }
  }
  drop() { clearTimeout(this.idle); const c = this.c; this.c = null; this.folders = null; if (c) { try { c.close(); } catch (e) { /* gone already */ } } }

  async open() {
    if (this.c && this.c.usable) return this.c; if (this.refused) throw this.refused; const a = this.box.address;
    if (!this.server) { const s = await findServer(this.box, this.opt.find); if (!s.none && !s.closed) this.server = s; else throw s.closed ? new Trouble('provider', a + ' is a ' + s.name + ' mailbox, and ' + s.name + ' does not let a mail program sign in with a password.', (s.provider === 'microsoft' ? 'Connect it in Claude itself, with your normal password: Settings > Connectors > Microsoft 365 > Connect. Then empty this address in DueDesk Mail.' : 'Forward its mail to a mailbox that Claude can read.') + spareLine(this.box, this.box.form ? this.box.form.own : []))
      : s.certificate ? new Trouble('server', 'A mail server answers at ' + s.certificate.host + ', but its security certificate ' + (s.certificate.names.length ? 'is not for that name, it is for ' + s.certificate.names.join(', ') : 'is not one that computers trust by themselves') + '. The password was not sent.', badCert(this.box, s.certificate.host, s.certificate.port, s.certificate.names, s.certificate.pin))
      : new Trouble('server', 'No mail server was found for ' + a + ' (tried ' + s.tried.join(', ') + ').', 'Check the address and the internet connection.' + spareLine(this.box, left(this.box)) + ' If that does not help: ' + askIT(this.box)); }
    const app = APP[this.server.provider], pass = app && app.plain ? this.box.password.replace(/\s+/g, '') : this.box.password;
    if (app && app.looks && !app.looks.test(pass)) throw (this.refused = new Trouble('password', a + ' is a' + (/^[AEI]/i.test(this.server.name) ? 'n ' : ' ') + this.server.name + ' mailbox, and what was typed looks like its normal password. ' + this.server.name + ' does not take that one from a mail program: it wants an app password. Nothing was sent.', app.fix));
    const S = this.server, make = (user) => new ImapFlow({ host: S.host, port: S.port, secure: S.port !== 143, ...(S.port === 143 ? { doSTARTTLS: true } : {}), auth: { user, pass }, logger: false, disableAutoIdle: true, clientInfo: { name: 'DueDesk Mail' }, connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 60000, tls: { minVersion: 'TLSv1.2' }, ...(S.pin && S.port !== 143 ? { transport: trusting(S.pin) } : {}) });
    let c = make(a); c.on('error', () => {});
    try { await c.connect(); }
    catch (e) {
      let err = e; if (e && e.authenticationFailed && (!S.provider || S.provider === 'yandex')) { c = make(a.split('@')[0]); c.on('error', () => {}); try { await c.connect(); err = null; } catch (x) { err = x && x.authenticationFailed ? e : x; } } /* some servers want the name without the company */
      if (err) throw await this.why(err, S);
    }
    this.c = c; return c;
  }
  async why(e, S) {
    const a = this.box.address, m = String((e && (e.responseText || e.message)) || e).slice(0, 160);
    /* a wrong password is not tried again until the person changes it: repeated tries can lock a mailbox */
    if (e && e.authenticationFailed) { const app = APP[S.provider]; return (this.refused = app ? new Trouble('password', S.name + ' did not accept the password for ' + a + '.' + (app.maybe ? '' : ' It wants an app password, not the normal one.'), app.fix) : new Trouble('password', 'The mail server ' + S.host + ' did not accept the password for ' + a + '.', 'Open Claude > ' + PLACE + ', and type the password again. It is the normal password of this mailbox: the one you type when you open your work mail. Only if you need a second step to open that mail, such as a code on your phone, may it want an "app password" instead: the IT person knows.' + (S.typed ? '' : spareLine(this.box, left(this.box))))); }
    if (/CERT|ALTNAME|SELF_SIGNED|UNABLE_TO_VERIFY|EXPIRED/i.test(String(e && e.code) + ' ' + m)) { const names = e && e.cert && /ALTNAME/i.test(String(e.code)) ? String(e.cert.subjectaltname || '').replace(/DNS:/g, '').split(/,\s*/).filter((x) => x && x[0] !== '*').slice(0, 3) : []; return new Trouble('server', S.pin ? 'The mail server ' + S.host + ' now shows another security certificate than the one you chose to trust. The password was not sent.' : 'The security certificate of ' + S.host + ' is not in order (' + m + '). The password was not sent.', badCert(this.box, S.host, S.port, names, await peek(S.host, S.port))); }
    this.server = this.box.server ? S : null; return new Trouble('network', 'The mail server ' + S.host + ' could not be reached (' + m + ').', 'Check the internet connection, or the company VPN if mail needs it, and try again.');
  }

  async places(c) {
    if (this.folders) return this.folders; const L = await c.list({ statusQuery: { messages: true, uidNext: true } }), real = L.filter((f) => !f.flags.has('\\Noselect') && !f.flags.has('\\NonExistent')), all = c.capabilities.has('X-GM-EXT-1') && real.find((f) => f.specialUse === '\\All');
    const read = all ? [all] : real.filter((f) => !['\\Trash', '\\Junk', '\\Drafts', '\\All', '\\Flagged', '\\Important'].includes(f.specialUse || '') && !AWAY.test(f.name) && !(f.status && f.status.messages === 0));
    read.sort((x, y) => (y.path === 'INBOX') - (x.path === 'INBOX') || (y.specialUse === '\\Sent') - (x.specialUse === '\\Sent') || x.path.localeCompare(y.path));
    const drafts = real.find((f) => f.specialUse === '\\Drafts') || real.find((f) => /^drafts?$/i.test(f.name)); return (this.folders = { read, drafts, gmail: !!all, sent: (real.find((f) => f.specialUse === '\\Sent') || {}).path || '', skipped: real.filter((f) => !read.includes(f) && f !== drafts).map((f) => f.path) });
  }
  async inside(c, folder, fn) { const lock = await c.getMailboxLock(folder, { readOnly: true }); try { if (!c.mailbox || !c.mailbox.readOnly) throw new Trouble('mail', 'The folder could not be opened read-only.'); return await fn(c.mailbox); } finally { lock.release(); } }

  check() {
    return this.run(async (c) => { const p = await this.places(c), inbox = p.read[0]; let newest = ''; if (inbox) await this.inside(c, inbox.path, async (m) => { if (m.exists) { const f = await c.fetchOne('*', { internalDate: true }); newest = iso(f && f.internalDate); } });
      return { address: this.box.address, ok: true, server: this.server.host, provider: this.server.name, folders: p.read.map((f) => f.path), skipped: p.skipped, drafts: p.drafts ? p.drafts.path : null, newest_mail: newest, ...(this.server.provider === 'google' ? { tip: 'This is a Google mailbox. Claude can also read it with the computer off: Settings > Connectors > Gmail > Add another account.' } : {}) }; });
  }
  row(f, folder, uv, sent) {
    const e = f.envelope || {}, h = heads(f.headers), o = outline(f.bodyStructure), from = (e.from || [])[0] || {}, mine = String(from.address || '').toLowerCase() === this.box.address, r = { id: ID(this.box, uv, f.uid, folder), date: iso(e.date) || iso(f.internalDate), received: iso(f.internalDate), way: mine || sent || (f.labels && f.labels.has('\\Sent')) ? 'out' : 'in', from: addr(from), to: list(e.to).slice(0, 6), subject: e.subject || '(no subject)', folder, thread: threadKey(h, e), unread: !(f.flags && f.flags.has('\\Seen')) };
    const cc = list(e.cc).slice(0, 6); if (cc.length) r.cc = cc; const real = o.files.filter((x) => !x.inline).map((x) => x.name), pics = o.files.length - real.length; if (real.length) r.files = real; if (pics) r.pictures = pics; if (/auto-/i.test(h['auto-submitted'] || '')) r.bulk = true; else if (/<mailto:/i.test(h['list-post'] || '')) r.group = true; else if (h['list-unsubscribe'] || h['list-id'] || /bulk|list/i.test(h.precedence || '')) r.bulk = true; if (f.flags && f.flags.has('\\Answered')) r.answered = true; r.mid = e.messageId || ''; return r;
  }
  /* everything received or sent since a moment, folder by folder; "next" goes on where the time or the room ran out */
  list({ since, until, next, limit, find }) {
    return this.run(async (c) => {
      const t0 = Date.now(), p = await this.places(c), from = new Date(since || Date.now() - 7 * 864e5), to = until ? new Date(until) : null; if (!isFinite(from) || (to && !isFinite(to))) throw new Trouble('ask', 'The time must look like 2026-12-28 or 2026-12-28T07:00:00+03:00.');
      const max = Math.min(Math.max(1, limit || 80), 100), rows = [], seen = new Set(); let size = 0, start = 0, after = 0; if (next) { const m = /^(\d+)\|(.+)$/.exec(next), i = m ? p.read.findIndex((f) => f.path === m[2]) : -1; if (i < 0) throw new Trouble('ask', 'That "next" is not known.'); start = i; after = Number(m[1]); }
      const full = () => rows.length >= max || size > ROOM - 8000, late = () => Date.now() - t0 > BUDGET;
      for (let i = start; i < p.read.length; i++) { const f = p.read[i];
        if (i > start && (late() || full())) return { rows: this.once(rows, seen), next: '0|' + f.path };
        /* the last mail that was looked at, to go on after it; null when the folder is done. The first forty are read however late it is, so that each call gets further */
        const more = await this.inside(c, f.path, async (m) => {
          const q = Object.assign({ since: new Date(from.getTime() - 864e5) }, to ? { before: new Date(to.getTime() + 2 * 864e5) } : {}, find || {}); let last = after; after = 0; const uids = ((await c.search(q, { uid: true })) || []).filter((u) => u > last).sort((x, y) => x - y);
          for (let k = 0; k < uids.length; k += 40) { if (late() && (k || i > start)) return last;
            const L = await c.fetchAll(uids.slice(k, k + 40).join(','), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, headers: WANTED, ...(p.gmail ? { labels: true } : {}) }, { uid: true });
            for (const x of L.sort((a, b) => a.uid - b.uid)) { if (full()) return last; last = x.uid; const d = new Date(x.internalDate || 0); if (d < from || (to && d > to)) continue; if (p.gmail && x.labels && (x.labels.has('\\Draft') || x.labels.has('\\Trash'))) continue; if (x.flags && (x.flags.has('\\Draft') || x.flags.has('\\Deleted'))) continue; const r = this.row(x, f.path, String(m.uidValidity), f.path === p.sent); rows.push(r); size += JSON.stringify(r).length; } }
          return null; });
        if (more !== null) return { rows: this.once(rows, seen), next: more + '|' + f.path };
      }
      return { rows: this.once(rows, seen), next: null };
    });
  }
  /* the same mail in two folders counts once */
  once(rows, seen) { return rows.filter((r) => { if (r.mid && seen.has(r.mid)) return false; if (r.mid) seen.add(r.mid); return true; }).map(({ mid, ...r }) => r).sort((a, b) => (a.received < b.received ? -1 : a.received > b.received ? 1 : 0)); }

  async at(c, id, fn) { const q = parseId(id); return this.inside(c, q.folder, async (m) => { if (String(m.uidValidity) !== q.uv) throw new Trouble('id', 'That message id is from before the mail server renumbered the folder. List the mail again.'); const f = await c.fetchOne(String(q.uid), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, headers: WANTED.concat('reply-to'), ...(c.capabilities.has('X-GM-EXT-1') ? { threadId: true } : {}) }, { uid: true }); if (!f) throw new Trouble('id', 'That message is no longer in ' + q.folder + '. It may have been moved: list the mail again.'); return fn(f, q); }); }
  async body(c, f) {
    const o = outline(f.bodyStructure), groups = new Map(); for (const t of o.texts) groups.set(t.group, (groups.get(t.group) || []).concat(t)); const out = [], fetched = async (t) => { const r = await c.downloadMany(String(f.uid), [t.part], { uid: true, maxBytes: PART }), b = r && r[t.part] && r[t.part].content; return b ? show(b, t.charset) : ''; }; let short = false;
    for (const [, L] of groups) { const plain = L.filter((t) => t.type === 'text/plain'), html = L.filter((t) => t.type === 'text/html'), cal = L.filter((t) => t.type === 'text/calendar'); let text = ''; if (L.some((t) => t.size > PART)) short = true;
      for (const t of plain) text += (text ? '\n' : '') + tidy(await fetched(t)); if (html.length && text.replace(/\s/g, '').length < 60) { let h = ''; for (const t of html) h += htmlToText((await fetched(t)).replace(/src\s*=\s*(["'])data:[\s\S]*?\1/gi, '')); if (h.length > text.length) text = h; } if (text) out.push(tidy(text)); for (const t of cal) out.push('Calendar invitation:\n' + tidy(await fetched(t))); }
    return { text: out.join('\n\n'), files: o.files, short };
  }
  async letter(c, f, q, brief) {
    const e = f.envelope || {}, b = await this.body(c, f), n = brief ? newest(b.text, /^\s*(fwd?|tr|wg|rv)\s*:/i.test(e.subject || '')) : { text: b.text, cut: false };
    return { id: q.id, date: iso(e.date) || iso(f.internalDate), from: list(e.from).join(', '), to: few(list(e.to)), cc: few(list(e.cc)), subject: e.subject || '(no subject)', folder: q.folder, thread: threadKey(heads(f.headers), e), text: n.text, cut: n.cut, short: b.short, files: b.files };
  }
  read(id) { return this.run((c) => this.at(c, id, (f, q) => this.letter(c, f, Object.assign(q, { id }), false))); }
  /* A conversation, oldest first, each mail with only what was new in it. A mail program drops the oldest mails from its list when a conversation gets
     long, so for every mail that is found the ones it names and the ones that answer it are looked up too, until nothing new comes. "skip" leaves the
     newest ones out, to go on with older ones */
  thread(id, skip) {
    return this.run(async (c) => {
      const t0 = Date.now(), late = (part) => Date.now() - t0 > BUDGET * (part || 1), p = await this.places(c), all = new Map(), asked = new Set(); let partial = false, todo = new Set();
      const keep = (f, folder, uv) => { const e = f.envelope || {}, h = heads(f.headers), mid = e.messageId || folder + '|' + f.uid; for (const x of ids(h.references).concat(ids(h['in-reply-to']), ids(e.messageId))) if (!asked.has(x)) todo.add(x); if (!all.has(mid) && !(f.flags && f.flags.has('\\Draft'))) all.set(mid, { folder, uid: f.uid, id: ID(this.box, uv, f.uid, folder), date: iso(e.date) || iso(f.internalDate) }); };
      const first = await this.at(c, id, async (f, q) => { keep(f, q.folder, q.uv); const h = heads(f.headers); return { folder: q.folder, thread: f.threadId || '', ids: [ids(h.references)[0], ids(h['in-reply-to'])[0], ids(f.envelope && f.envelope.messageId)[0]].filter(Boolean) }; }), where = [first.folder].concat(p.read.map((f) => f.path)).filter((x, i, a) => a.indexOf(x) === i);
      const look = (folder, queries) => this.inside(c, folder, async (m) => { for (const q of queries) { if (late(0.6)) { partial = true; return; } const uids = (await c.search(q, { uid: true })) || []; if (uids.length > MANY) partial = true; if (uids.length) for (const f of await c.fetchAll(uids.slice(-MANY).join(','), { uid: true, envelope: true, flags: true, internalDate: true, headers: WANTED }, { uid: true })) keep(f, folder, String(m.uidValidity)); } });
      if (first.thread) for (const folder of where) await look(folder, [{ threadId: first.thread }]);
      /* the first mail, the one before and this one find most of a conversation at once; the rest is looked up after that */
      for (let now = first.thread ? [] : [...new Set(first.ids)]; now.length && !partial; now = [...todo].filter((x) => !asked.has(x)), todo = new Set()) {
        if (all.size > MANY) { partial = true; break; } const Q = []; now.forEach((x) => asked.add(x)); for (let k = 0; k < now.length; k += 12) Q.push({ or: now.slice(k, k + 12).flatMap((x) => [{ header: { references: x } }, { header: { 'in-reply-to': x } }].concat(all.has(x) ? [] : { header: { 'message-id': x } })) });
        for (const folder of where) if (!partial) await look(folder, Q);
      }
      const L = [...all.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), out = [], end = Math.max(0, L.length - (skip || 0)); let size = 0;
      for (let i = end - 1; i >= 0 && out.length < 40 && (!out.length || !late()); i--) { const x = L[i], l = await this.inside(c, x.folder, async () => { const f = await c.fetchOne(String(x.uid), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, headers: WANTED }, { uid: true }); return f && this.letter(c, f, { folder: x.folder, id: x.id }, true); }); if (!l) { L.splice(i, 1); continue; } size += JSON.stringify(Object.assign({}, l, { text: '' })).length + Math.min(l.text.length, LEAST); if (out.length && size > ROOM) break; out.unshift(l); }
      return { letters: out, total: L.length, partial };
    });
  }
  file(id, want) {
    return this.run((c) => this.at(c, id, async (f) => {
      const { files } = outline(f.bodyStructure), k = String(want || '').trim(), x = files.find((q) => q.part === k) || files.find((q) => q.name === k) || files.find((q) => q.name.toLowerCase() === k.toLowerCase()) || (!k && files.length === 1 ? files[0] : null);
      if (!x) throw new Trouble('ask', files.length ? 'Say which file: ' + files.map((q) => '"' + q.name + '"').join(', ') + '.' : 'This message has no files.'); if (x.bytes > FILE) return { name: x.name, type: x.type, bytes: x.bytes, why: 'it is larger than 25 MB' };
      const r = await c.downloadMany(String(f.uid), [x.part], { uid: true, maxBytes: FILE + 1 }), d = r && r[x.part] && r[x.part].content; return d ? { name: x.name, type: x.type, bytes: d.length, data: d } : { name: x.name, type: x.type, bytes: x.bytes, why: 'the mail server did not give the file' };
    }));
  }
  /* a draft in the Drafts folder, for the person to read, change and send. Never sent from here. */
  draft({ to, cc, subject, text, reply_to }) {
    if (reply_to && parseId(reply_to).address.toLowerCase() !== String(this.box.address).toLowerCase()) throw new Trouble('ask', 'That mail is in ' + parseId(reply_to).address + ', and the draft would go into ' + this.box.address + '. Leave "address" out for a reply.');
    return this.run(async (c) => {
      const p = await this.places(c); if (!p.drafts) throw new Trouble('mail', 'This mailbox has no Drafts folder.'); const mail = { from: this.box.address, to, cc, subject, text, date: new Date() };
      if (reply_to) { const o = await this.at(c, reply_to, async (f) => { const h = heads(f.headers), e = f.envelope || {}; return { mid: e.messageId, refs: ids(h.references), subject: e.subject || '', from: list(e.replyTo && e.replyTo.length ? e.replyTo : e.from).join(', ') }; });
        if (o.mid) { const has = await this.inside(c, p.drafts.path, () => c.search({ header: { 'in-reply-to': o.mid } }, { uid: true })); if (has && has.length) return { saved: false, folder: p.drafts.path, why: 'A draft reply to this mail is already there, so no second one was made.' }; mail.inReplyTo = o.mid; mail.references = [...new Set(o.refs.concat(o.mid))].join(' '); }
        mail.to = to || o.from; mail.subject = subject || (/^re:/i.test(o.subject) ? o.subject : 'Re: ' + o.subject); }
      if (!mail.to || !mail.subject) throw new Trouble('ask', 'A draft needs "to" and "subject", or "reply_to".'); const raw = await new MailComposer(mail).compile().build(); const r = await c.append(p.drafts.path, raw, ['\\Draft', '\\Seen']); if (!r) throw new Trouble('mail', 'The mail server did not save the draft.'); return { saved: true, folder: p.drafts.path, to: mail.to, subject: mail.subject };
    }, true); /* never tried twice: that could leave two drafts */
  }
}

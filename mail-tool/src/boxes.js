/* The mailboxes the person typed into the form, and where each one's server is.
   Nobody should have to know what an IMAP server is, so it is looked up: from the address, from the mail records of its
   domain, and then by asking the names mail servers usually have. The password goes to one server only, over a checked,
   encrypted connection. */
import dns from 'node:dns/promises';
import tls from 'node:tls';

/* a field that was left empty can arrive as its own placeholder */
const given = (v) => { const s = String(v == null ? '' : v).trim(); return /^\$\{.*\}$/.test(s) ? '' : s; };
const MAIL = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/;

/* the start of a server's name: a word with a letter in it, or four numbers */
const HOST = /^(?:(?=[^:#]*\p{L})[\p{L}\p{N}][\p{L}\p{N}._-]*|\d+(?:\.\d+){3})(?=$|[:#])/u, SAMPLE = 'mail.company.com', inside = (host, domain) => host === domain || host.endsWith('.' + domain), hostOf = (server) => server.replace(/[:#].*$/, '');

export function readBoxes(env) {
  const typed = given(env.DUEDESK_SERVERS).replace(/\p{L}+:\/\//gu, ' ').replace(/(@[^\s,;:=]+):+/g, '$1 '), pairs = {}, loose = [], notes = []; let who = '';
  /* "jane@company.com mail.company.com", as often as needed. A server without an address before it is "loose" */
  for (const w of typed.split(/[\s,;=<>()"']+/).map((x) => x.replace(/\/.*$/, '').replace(/\.+$/, '').toLowerCase()).filter((x) => /[\p{L}\p{N}]/u.test(x))) {
    if (MAIL.test(w)) { if (who) notes.push(lone(who)); who = w; } else if (!HOST.test(w)) notes.push('"' + w + '" under "Mail server" is not the name of a server.'); else if (who) { pairs[who] = w; who = ''; } else loose.push(w);
  }
  if (loose.some((x) => /\./.test(x))) loose.splice(0, loose.length, ...loose.filter((x) => /\./.test(x))); /* "server: mail.company.com" */
  if (who) notes.push(lone(who));
  const out = [], all = [];
  for (const n of [1, 2, 3]) {
    const address = given(env['DUEDESK_ADDRESS_' + n]).toLowerCase(), password = given(env['DUEDESK_PASSWORD_' + n]); if (!address && !password) continue; all.push(address);
    if (!MAIL.test(address)) { notes.push('Mailbox ' + n + ': "' + (address || 'empty') + '" is not an email address.'); continue; }
    if (!password) { notes.push('Mailbox ' + n + ' (' + address + ') has no password.'); continue; }
    if (out.some((b) => b.address === address)) { notes.push('Mailbox ' + n + ' is the same address as another one.'); continue; }
    out.push({ n, address, password, server: pairs[address] || '' });
  }
  for (const a of Object.keys(pairs)) if (!all.includes(a)) notes.push('"Mail server" names a server for ' + a + ', which is none of the mailboxes in the form.');
  /* with one mailbox in the form there is no question whose server it is. With more, it is only for a mailbox of the server's own domain that is not found by itself */
  if (new Set(all).size === 1) { if (out.length && loose.length) out[0].server = out[0].server || loose.pop(); } else for (const b of out) b.form = { pairs, loose, own: loose.filter((x) => owner(all, x) === domain(b.address)), free: loose.filter((x) => !owner(all, x)) };
  return { boxes: out, notes };
}
const domain = (address) => address.split('@')[1] || '';
/* the mailbox domain that a server lies in: mail.branch.gov belongs to branch.gov, also when another mailbox is at gov */
const owner = (all, server) => all.map(domain).filter((d) => d && inside(hostOf(server), d)).sort((a, b) => b.length - a.length)[0];
/* where the form is, in the Claude app */
export const PLACE = 'Settings > Desktop app > Manage (next to Extensions) > DueDesk Mail (in an older Claude app: Settings > Extensions > DueDesk Mail)';
const lone = (a) => '"Mail server" holds ' + a + ' without a server after it. It should look like this: ' + a + ' ' + SAMPLE;
/* the whole text for the field "Mail server" that gives this mailbox this server and keeps what other mailboxes have there */
export function fieldText(box, server) {
  const f = box.form, name = server || SAMPLE; if (!f) return box.address + ' ' + name;
  return f.loose.filter((x) => x !== name).concat(Object.entries(f.pairs).filter(([a]) => a !== box.address).concat([[box.address, name]]).map((x) => x.join(' '))).join(', ');
}

/* Which password? Most mail servers take the person's normal one. These want an "app password": a second one, made for one
   program. "looks" tells the two apart, so that a normal password is stopped here and never sent */
const LETTERS = /^[a-z]{16}$/i;
export const APP = {
  google: { looks: LETTERS, plain: true, fix: 'The easy way, with your normal Google password: in Claude, open Settings > Connectors > Gmail > Add another account and sign in there. Then empty this address in DueDesk Mail. It also works with the computer off. Only if your school or company does not allow that: open https://myaccount.google.com/apppasswords, make an app password called DueDesk, and type its 16 letters here in place of the normal password. (That page needs 2-Step Verification to be on. If it says that the setting is not available, ask the IT person.)' },
  yahoo: { looks: LETTERS, plain: true, fix: 'Open https://login.yahoo.com/account/security, press "Create app password", call it DueDesk, press "Generate password", and type those 16 letters in DueDesk Mail in place of the normal password.' },
  icloud: { looks: /^[a-z]{4}(-?[a-z]{4}){3}$/i, fix: 'Open https://account.apple.com, then Sign-In and Security, then App-Specific Passwords, make one called DueDesk, and type it in DueDesk Mail in place of the normal password.' },
  aol: { fix: 'Open https://login.aol.com/account/security, press "Generate app password", call it DueDesk, and type the password it shows in DueDesk Mail in place of the normal password. (AOL offers this only in a browser where you have used your AOL mail for some days.)' },
  yandex: { fix: 'In Yandex Mail, open the settings, then "Email clients", and switch on "From the imap.yandex.com server via IMAP" and "App passwords and OAuth tokens". Then open https://id.yandex.com/security/app-passwords, make one for the email address, call it DueDesk, and type it in DueDesk Mail in place of the normal password.' },
  /* "maybe": these take the normal password, unless the person signs in with a second step */
  zoho: { maybe: true, fix: 'The easy way: in Claude, Settings > Connectors > Zoho Mail > Connect, and sign in there with your normal password. Then empty this address in DueDesk Mail. Else check two things in Zoho Mail. In its settings, under "Mail Accounts", "IMAP Access" must be on (a new free account does not have it). And if you sign in to Zoho with a second step, such as a code on your phone, make an app password at https://accounts.zoho.com under Security and type that one here.' },
  gmx: { maybe: true, fix: 'Check two things at GMX. In the settings of its Email tab, under "POP3 & IMAP", the access for other programs must be on: it is off at first. And if you sign in to GMX with a second step, such as a code on your phone, make an app password under "Security Options", "Manage application-specific passwords", and type that one in DueDesk Mail in place of the normal password.' },
  fastmail: { fix: 'The easy way: in Claude, Settings > Connectors > Fastmail > Connect, and sign in there with your normal password. Then empty this address in DueDesk Mail.' }
};
/* providers people know by name. "closed" ones take no password from a mail program, so there is another way for them */
const HOSTS = {
  google: { name: 'Google', host: 'imap.gmail.com' }, microsoft: { name: 'Microsoft', closed: true }, zoho: { name: 'Zoho Mail', host: 'imap.zoho.com' },
  fastmail: { name: 'Fastmail', host: 'imap.fastmail.com' }, titan: { name: 'Titan', host: 'imap.titan.email' }, yahoo: { name: 'Yahoo', host: 'imap.mail.yahoo.com' }, icloud: { name: 'iCloud', host: 'imap.mail.me.com' },
  godaddy: { name: 'GoDaddy', host: 'imap.secureserver.net' }, hostinger: { name: 'Hostinger', host: 'imap.hostinger.com' }, namecheap: { name: 'Namecheap Private Email', host: 'mail.privateemail.com' }, yandex: { name: 'Yandex', host: 'imap.yandex.com' }, proton: { name: 'Proton Mail', closed: true }, aol: { name: 'AOL', host: 'imap.aol.com' }, gmx: { name: 'GMX', host: 'imap.gmx.com' }
};
const BY_DOMAIN = [[/^(gmail|googlemail)\.com$/, 'google'], [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'microsoft'], [/^zoho(mail)?\.[a-z.]+$/, 'zoho'], [/^fastmail\.[a-z]+$/, 'fastmail'], [/^(yahoo|ymail|rocketmail)\.[a-z.]+$/, 'yahoo'], [/^(aol|aim)\.[a-z.]+$/, 'aol'], [/^gmx\.[a-z.]+$/, 'gmx'], [/^(yandex\.[a-z.]+|ya\.ru)$/, 'yandex'], [/^(icloud|me|mac)\.com$/, 'icloud'], [/^(proton\.me|protonmail\.[a-z]+|pm\.me)$/, 'proton']];
const BY_MX = [[/(^|\.)(google|googlemail)\.com$/, 'google'], [/(^|\.)(outlook\.com|office365\.us|microsoft)$/, 'microsoft'], [/(^|\.)zoho(mail)?\.[a-z.]+$/, 'zoho'], [/(^|\.)messagingengine\.com$/, 'fastmail'], [/(^|\.)titan\.email$/, 'titan'], [/(^|\.)secureserver\.net$/, 'godaddy'], [/(^|\.)hostinger\.[a-z]+$/, 'hostinger'], [/(^|\.)privateemail\.com$/, 'namecheap'], [/(^|\.)yandex\.[a-z]+$/, 'yandex'], [/^mx-aol\..*yahoodns\.net$/, 'aol'], [/(^|\.)yahoodns\.net$/, 'yahoo'], [/(^|\.)icloud\.com$/, 'icloud'], [/(^|\.)protonmail\.ch$/, 'proton']];

const within = (p, ms, otherwise) => { let t; return Promise.race([p.catch(() => otherwise), new Promise((r) => { t = setTimeout(() => r(otherwise), ms); })]).finally(() => clearTimeout(t)); };

/* does a mail server answer there, with a certificate that is good for that name? */
export function knock(host, port, ms) {
  return new Promise((done) => {
    let over = false; const end = (r) => { if (over) return; over = true; clearTimeout(cap); s.destroy(); done(Object.assign({ host, port }, r)); };
    const s = tls.connect({ host, port, servername: host, timeout: ms || 6000 }); s.setTimeout(ms || 6000, () => end({ ok: false, why: 'silent' }));
    s.on('error', (e) => { const c = e && e.code; end({ ok: false, why: /CERT|ALTNAME|SELF_SIGNED|UNABLE_TO_VERIFY|EXPIRED/i.test(String(c) + ' ' + (e && e.message)) ? 'certificate' : c === 'ENOTFOUND' || c === 'EAI_AGAIN' ? 'no such name' : 'refused', names: e && e.cert ? String(e.cert.subjectaltname || '').replace(/DNS:/g, '').split(/,\s*/).filter((x) => x && x[0] !== '*').slice(0, 3) : [] }); });
    s.on('end', () => end({ ok: false, why: 'silent' })); s.on('close', () => end({ ok: false, why: 'silent' })); const cap = setTimeout(() => end({ ok: false, why: 'silent' }), (ms || 6000) + 1000); /* some take the connection and hang up without a word */
    s.on('data', (d) => end(/^\* (OK|PREAUTH)/.test(String(d)) ? { ok: true } : { ok: false, why: 'not a mail server' }));
  });
}

/* the fingerprint of the certificate a server shows. Nothing is sent to it */
export const print = (cert) => String((cert && cert.fingerprint256) || '').replace(/:/g, '').toLowerCase().slice(0, 40);
export const peek = (host, port) => new Promise((done) => { const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 6000 }, () => { const p = print(s.getPeerCertificate()); s.destroy(); done(p); }); s.on('error', () => done('')); s.on('close', () => done('')); s.on('timeout', () => { s.destroy(); done(''); }); });
/* "mail.company.com", with ":port" if it is not the usual one, and "#fingerprint" to trust exactly one certificate that no authority vouches for */
const split = (server) => { const m = /^([^#:]*)(?::(\d+))?(?:#([0-9a-f]{40}))?$/i.exec(server) || ['', server.replace(/[#:].*$/, '')]; return { host: m[1], port: Number(m[2]) || 993, pin: (m[3] || '').toLowerCase() }; };
export async function findServer(box, opt) {
  const o = Object.assign({ mx: (d) => dns.resolveMx(d), srv: (d) => dns.resolveSrv('_imaps._tcp.' + d), knock, port: 993 }, opt), dom = domain(box.address);
  if (box.server) { const { host, port, pin } = split(box.server); return { host, port, pin, provider: '', name: 'your own mail server', typed: true }; }
  const known = (id) => (HOSTS[id].closed ? { provider: id, name: HOSTS[id].name, closed: true } : { provider: id, name: HOSTS[id].name, host: HOSTS[id].host, port: 993 });
  const d = BY_DOMAIN.find(([re]) => re.test(dom)); if (d) return Object.assign(known(d[1]), /^gmx\.(net|de|at|ch)$/.test(dom) ? { host: 'imap.gmx.net' } : {});
  const mx = (await within(o.mx(dom), 6000, [])).sort((a, b) => a.priority - b.priority).map((x) => String(x.exchange).toLowerCase().replace(/\.$/, ''));
  for (const x of mx) { const m = BY_MX.find(([re]) => re.test(x)); if (m) { const k = known(m[1]), zone = /zoho\.([a-z.]+)$/.exec(x); if (m[1] === 'zoho' && zone) k.host = 'imap.zoho.' + zone[1]; return k; } }
  const srv = (await within(o.srv(dom), 4000, [])).filter((x) => x && x.name && x.name !== '.').map((x) => ({ host: x.name, port: x.port }));
  const tries = srv.concat(['mail.' + dom, 'imap.' + dom, dom].concat(mx).map((host) => ({ host, port: o.port }))).filter((x, i, all) => all.findIndex((y) => y.host === x.host && y.port === x.port) === i).slice(0, 7);
  const got = await Promise.all(tries.map((t) => o.knock(t.host, t.port))), hit = got.find((g) => g.ok); if (hit) return { host: hit.host, port: hit.port, provider: '', name: 'your own mail server' };
  if (box.form && box.form.own.length === 1) return findServer({ address: box.address, server: box.form.own[0] }, opt);
  const cert = got.find((g) => g.why === 'certificate'); return { none: true, tried: tries.map((t) => t.host), certificate: cert ? { host: cert.host, port: cert.port, names: cert.names || [], pin: await peek(cert.host, cert.port) } : null };
}

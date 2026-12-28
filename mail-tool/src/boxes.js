/* The mailboxes the person typed into the form, and where each one's server is.
   Nobody should have to know what an IMAP server is, so it is looked up: from the address, from the mail records of its
   domain, and then by asking the names mail servers usually have. The password goes to one server only, over a checked,
   encrypted connection. */
import dns from 'node:dns/promises';
import tls from 'node:tls';

/* a field that was left empty can arrive as its own placeholder */
const given = (v) => { const s = String(v == null ? '' : v).trim(); return /^\$\{.*\}$/.test(s) ? '' : s; };
const MAIL = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/;

export function readBoxes(env) {
  const servers = {}, words = given(env.DUEDESK_SERVERS).split(/[\s,;=]+/).filter(Boolean); let who = '';
  /* "jane@company.com mail.company.com", as often as needed; a server alone is for the first mailbox */
  for (const w of words) { if (MAIL.test(w)) who = w.toLowerCase(); else { servers[who || '*'] = w.replace(/^imaps?:\/\//i, '').replace(/\/.*$/, ''); who = ''; } }
  const out = [], notes = [];
  for (const n of [1, 2, 3]) {
    const address = given(env['DUEDESK_ADDRESS_' + n]).toLowerCase(), password = given(env['DUEDESK_PASSWORD_' + n]); if (!address && !password) continue;
    if (!MAIL.test(address)) { notes.push('Mailbox ' + n + ': "' + (address || 'empty') + '" is not an email address.'); continue; }
    if (!password) { notes.push('Mailbox ' + n + ' (' + address + ') has no password.'); continue; }
    if (out.some((b) => b.address === address)) { notes.push('Mailbox ' + n + ' is the same address as another one.'); continue; }
    out.push({ n, address, password, server: servers[address] || (n === 1 && servers['*']) || '' });
  }
  return { boxes: out, notes };
}

/* Which password? Most mail servers take the person's normal one. These want an "app password": a second one, made for one
   program. "looks" tells the two apart, so that a normal password is stopped here and never sent */
const LETTERS = /^[a-z]{16}$/i;
export const APP = {
  google: { looks: LETTERS, plain: true, fix: 'The easy way, with your normal Google password: in Claude, open Settings > Connectors > Gmail > Add another account and sign in there. Then empty this address in DueDesk Mail. It also works with the computer off. Only if your school or company does not allow that: open https://myaccount.google.com/apppasswords, make an app password called DueDesk, and type its 16 letters here in place of the normal password. (That page needs 2-Step Verification to be on. If it says that the setting is not available, ask the IT person.)' },
  yahoo: { looks: LETTERS, plain: true, fix: 'Open https://login.yahoo.com/account/security, press "Create app password", call it DueDesk, press "Generate password", and type those 16 letters in DueDesk Mail in place of the normal password.' },
  icloud: { looks: /^[a-z]{4}(-?[a-z]{4}){3}$/i, fix: 'Open https://account.apple.com, then Sign-In and Security, then App-Specific Passwords, make one called DueDesk, and type it in DueDesk Mail in place of the normal password.' },
  fastmail: { fix: 'The easy way: in Claude, Settings > Connectors > Fastmail > Connect, and sign in there with your normal password. Then empty this address in DueDesk Mail.' }
};
/* providers people know by name. "closed" ones take no password from a mail program, so there is another way for them */
const HOSTS = {
  google: { name: 'Google', host: 'imap.gmail.com' }, microsoft: { name: 'Microsoft', closed: true }, zoho: { name: 'Zoho Mail', host: 'imap.zoho.com' },
  fastmail: { name: 'Fastmail', host: 'imap.fastmail.com' }, titan: { name: 'Titan', host: 'imap.titan.email' }, yahoo: { name: 'Yahoo', host: 'imap.mail.yahoo.com' }, icloud: { name: 'iCloud', host: 'imap.mail.me.com' },
  godaddy: { name: 'GoDaddy', host: 'imap.secureserver.net' }, hostinger: { name: 'Hostinger', host: 'imap.hostinger.com' }, namecheap: { name: 'Namecheap Private Email', host: 'mail.privateemail.com' }, yandex: { name: 'Yandex', host: 'imap.yandex.com' }, proton: { name: 'Proton Mail', closed: true }
};
const BY_DOMAIN = [[/^(gmail|googlemail)\.com$/, 'google'], [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'microsoft'], [/^zoho(mail)?\.[a-z.]+$/, 'zoho'], [/^fastmail\.[a-z]+$/, 'fastmail'], [/^(yahoo|ymail|rocketmail)\.[a-z.]+$/, 'yahoo'], [/^(icloud|me|mac)\.com$/, 'icloud'], [/^(proton\.me|protonmail\.[a-z]+|pm\.me)$/, 'proton']];
const BY_MX = [[/(^|\.)(google|googlemail)\.com$/, 'google'], [/(^|\.)(outlook\.com|office365\.us|microsoft)$/, 'microsoft'], [/(^|\.)zoho(mail)?\.[a-z.]+$/, 'zoho'], [/(^|\.)messagingengine\.com$/, 'fastmail'], [/(^|\.)titan\.email$/, 'titan'], [/(^|\.)secureserver\.net$/, 'godaddy'], [/(^|\.)hostinger\.[a-z]+$/, 'hostinger'], [/(^|\.)privateemail\.com$/, 'namecheap'], [/(^|\.)yandex\.[a-z]+$/, 'yandex'], [/(^|\.)icloud\.com$/, 'icloud'], [/(^|\.)protonmail\.ch$/, 'proton']];

const within = (p, ms, otherwise) => { let t; return Promise.race([p.catch(() => otherwise), new Promise((r) => { t = setTimeout(() => r(otherwise), ms); })]).finally(() => clearTimeout(t)); };

/* does a mail server answer there, with a certificate that is good for that name? */
export function knock(host, port, ms) {
  return new Promise((done) => {
    let over = false; const end = (r) => { if (over) return; over = true; s.destroy(); done(Object.assign({ host, port }, r)); };
    const s = tls.connect({ host, port, servername: host, timeout: ms || 6000 }); s.setTimeout(ms || 6000, () => end({ ok: false, why: 'silent' }));
    s.on('error', (e) => { const c = e && e.code; end({ ok: false, why: /CERT|ALTNAME|SELF_SIGNED|UNABLE_TO_VERIFY|EXPIRED/i.test(String(c) + ' ' + (e && e.message)) ? 'certificate' : c === 'ENOTFOUND' || c === 'EAI_AGAIN' ? 'no such name' : 'refused', names: e && e.cert ? String(e.cert.subjectaltname || '').replace(/DNS:/g, '').split(/,\s*/).filter((x) => x && x[0] !== '*').slice(0, 3) : [] }); });
    s.on('data', (d) => end(/^\* (OK|PREAUTH)/.test(String(d)) ? { ok: true } : { ok: false, why: 'not a mail server' }));
  });
}

/* the fingerprint of the certificate a server shows. Nothing is sent to it */
export const print = (cert) => String((cert && cert.fingerprint256) || '').replace(/:/g, '').toLowerCase().slice(0, 40);
export const peek = (host, port) => new Promise((done) => { const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 6000 }, () => { const p = print(s.getPeerCertificate()); s.destroy(); done(p); }); s.on('error', () => done('')); s.on('timeout', () => { s.destroy(); done(''); }); });
/* "mail.company.com", with ":port" if it is not the usual one, and "#fingerprint" to trust exactly one certificate that no authority vouches for */
const split = (server) => { const m = /^([^#:]*)(?::(\d+))?(?:#([0-9a-f]{40}))?$/i.exec(server) || ['', server.replace(/[#:].*$/, '')]; return { host: m[1], port: Number(m[2]) || 993, pin: (m[3] || '').toLowerCase() }; };
export async function findServer(box, opt) {
  const o = Object.assign({ mx: (d) => dns.resolveMx(d), srv: (d) => dns.resolveSrv('_imaps._tcp.' + d), knock, port: 993 }, opt), domain = box.address.split('@')[1];
  if (box.server) { const { host, port, pin } = split(box.server); return { host, port, pin, provider: '', name: 'your own mail server', typed: true }; }
  const known = (id) => (HOSTS[id].closed ? { provider: id, name: HOSTS[id].name, closed: true } : { provider: id, name: HOSTS[id].name, host: HOSTS[id].host, port: 993 });
  const d = BY_DOMAIN.find(([re]) => re.test(domain)); if (d) return known(d[1]);
  const mx = (await within(o.mx(domain), 6000, [])).sort((a, b) => a.priority - b.priority).map((x) => String(x.exchange).toLowerCase().replace(/\.$/, ''));
  for (const x of mx) { const m = BY_MX.find(([re]) => re.test(x)); if (m) { const k = known(m[1]), zone = /zoho\.([a-z.]+)$/.exec(x); if (m[1] === 'zoho' && zone) k.host = 'imap.zoho.' + zone[1]; return k; } }
  const srv = (await within(o.srv(domain), 4000, [])).filter((x) => x && x.name && x.name !== '.').map((x) => ({ host: x.name, port: x.port }));
  const tries = srv.concat(['mail.' + domain, 'imap.' + domain, domain].concat(mx).map((host) => ({ host, port: o.port }))).filter((x, i, all) => all.findIndex((y) => y.host === x.host && y.port === x.port) === i).slice(0, 7);
  const got = await Promise.all(tries.map((t) => o.knock(t.host, t.port))), hit = got.find((g) => g.ok); if (hit) return { host: hit.host, port: hit.port, provider: '', name: 'your own mail server' };
  const cert = got.find((g) => g.why === 'certificate'); return { none: true, tried: tries.map((t) => t.host), certificate: cert ? { host: cert.host, port: cert.port, names: cert.names || [], pin: await peek(cert.host, cert.port) } : null };
}

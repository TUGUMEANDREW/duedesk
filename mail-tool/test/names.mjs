/* loaded into the add-on under test: made-up domains point at the test server on this machine */
import dns from 'node:dns'; import dnsp from 'node:dns/promises';
const HOST = { 'mail.gov.test': '127.0.0.1', 'mail.wrong.test': '127.0.0.2', 'mail.own.test': '127.0.0.3', 'mail.dead.test': '127.0.0.4', 'mx1.hosted.test': '127.0.0.1', 'imap.srv.test': '127.0.0.1' }, real = dns.lookup, no = (h) => Object.assign(new Error('getaddrinfo ENOTFOUND ' + h), { code: 'ENOTFOUND' });
dns.lookup = (h, o, cb) => { if (typeof o === 'function') { cb = o; o = {}; } if (h in HOST) return process.nextTick(() => (o && o.all ? cb(null, [{ address: HOST[h], family: 4 }]) : cb(null, HOST[h], 4))); if (/\.test$/.test(h)) return process.nextTick(() => cb(no(h))); return real(h, o, cb); };
dnsp.lookup = async (h, o) => { if (h in HOST) return o && o.all ? [{ address: HOST[h], family: 4 }] : { address: HOST[h], family: 4 }; throw no(h); };
dnsp.resolveMx = async (d) => ({ 'hosted.test': [{ priority: 10, exchange: 'mx1.hosted.test' }], 'office.test': [{ priority: 0, exchange: 'office-test.mail.protection.outlook.com' }], 'school.test': [{ priority: 1, exchange: 'aspmx.l.google.com' }] })[d] || Promise.reject(no(d));
dnsp.resolveSrv = async (d) => ({ '_imaps._tcp.srv.test': [{ name: 'imap.srv.test', port: 993, priority: 0, weight: 1 }] })[d] || Promise.reject(no(d));

/* Whose server is the one typed in the form, and which password does a provider want: node test/servers.mjs. Needs no mail server: the lookups are answered here. */
import { APP, fieldText, findServer, readBoxes } from '../src/boxes.js';
let ok = 0, bad = 0; const is = (n, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('FAIL ' + n + ': ' + JSON.stringify(got) + ', not ' + JSON.stringify(want)); } };
const up = new Set(['mail.a.test', 'imap.aol.com']), MX = { 'aol-firm.test': 'mx-aol.mail.gm0.yahoodns.net', 'yahoo-firm.test': 'mx-biz.mail.am0.yahoodns.net', 'yandex-firm.test': 'mx.yandex.net', 'zoho-firm.test': 'mx.zoho.eu' };
const opt = { mx: async (d) => (MX[d] ? [{ priority: 1, exchange: MX[d] }] : []), srv: async () => [], knock: async (host, port) => ({ host, port, ok: up.has(host), why: 'no such name' }) };
const form = (servers, ...a) => readBoxes(Object.assign({ DUEDESK_SERVERS: servers }, ...a.map((x, i) => ({ ['DUEDESK_ADDRESS_' + (i + 1)]: x, ['DUEDESK_PASSWORD_' + (i + 1)]: 'pw' })))), hosts = async (servers, ...a) => { const L = []; for (const b of form(servers, ...a).boxes) { const s = await findServer(b, opt); L.push(s.none ? '-' : s.host + (s.port === 993 ? '' : ':' + s.port)); } return L.join(' '); };
/* a.test has a server that is found by itself; y.test and z.test have none */
for (const [n, servers, boxes, want] of [
  ['one mailbox: a server alone is its server', 'mail.x.test', ['jo@z.test'], 'mail.x.test'],
  ['one mailbox: also when another one would be found', 'mail.x.test:1993', ['jo@a.test'], 'mail.x.test:1993'],
  ['one mailbox: a name without dots', 'mailserver', ['jo@z.test'], 'mailserver'],
  ['two: never to the one that works', 'mail.z.test', ['jo@a.test', 'sam@z.test'], 'mail.a.test mail.z.test'],
  ['two: never to the one that works, a server somewhere else', 'mx.hoster.test', ['jo@a.test', 'sam@z.test'], 'mail.a.test -'],
  ['two: never to a provider people know', 'mx.hoster.test', ['jo@gmail.com', 'sam@z.test'], 'imap.gmail.com -'],
  ['two: both without a server, one is in its domain', 'mail.y.test', ['jo@z.test', 'sam@y.test'], '- mail.y.test'],
  ['two: both without a server, it can be either', 'mx.hoster.test', ['jo@z.test', 'sam@y.test'], '- -'],
  ['a branch is not its ministry', 'mail.branch.z.test', ['jo@z.test', 'sam@branch.z.test'], '- mail.branch.z.test'],
  ['address and server', 'sam@y.test mx.hoster.test', ['jo@z.test', 'sam@y.test'], '- mx.hoster.test'],
  ['with a colon', 'sam@y.test: mx.hoster.test', ['jo@z.test', 'sam@y.test'], '- mx.hoster.test'],
  ['with a colon and no space', 'Sam@y.test:MX.hoster.test', ['jo@z.test', 'sam@y.test'], '- mx.hoster.test'],
  ['with an arrow, two of them', 'sam@y.test -> mx.hoster.test, jo@z.test = imaps://m.z.test/', ['jo@z.test', 'sam@y.test'], 'm.z.test mx.hoster.test'],
  ['the address of its web page', 'https://mail.z.test/owa', ['jo@z.test'], 'mail.z.test']
]) is(n, await hosts(servers, ...boxes), want);
is('an address that is no mailbox is named', /sam@y\.tset/.test(form('sam@y.tset mail.y.test', 'jo@z.test', 'sam@y.test').notes.join()), true); is('an address without a server is named', /sam@y\.test without a server/.test(form('sam@y.test', 'jo@z.test', 'sam@y.test').notes.join()), true); is('a good form has no notes', form('sam@y.test mail.y.test', 'jo@z.test', 'sam@y.test').notes, []);
{ const [jo, sam] = form('jo@z.test m.z.test', 'jo@z.test', 'sam@y.test').boxes; is('the text to type keeps the server of the other mailbox', [fieldText(sam, 'mail.y.test'), fieldText(jo, 'n.z.test'), fieldText(form('', 'jo@z.test').boxes[0])], ['jo@z.test m.z.test, sam@y.test mail.y.test', 'jo@z.test n.z.test', 'jo@z.test mail.company.com']); }
for (const [a, provider, host] of [['x@aol.com', 'aol', 'imap.aol.com'], ['x@aol-firm.test', 'aol', 'imap.aol.com'], ['x@yahoo-firm.test', 'yahoo', 'imap.mail.yahoo.com'], ['x@yandex.com', 'yandex', 'imap.yandex.com'], ['x@yandex-firm.test', 'yandex', 'imap.yandex.com'], ['x@gmx.net', 'gmx', 'imap.gmx.net'], ['x@gmx.com', 'gmx', 'imap.gmx.com'], ['x@zoho-firm.test', 'zoho', 'imap.zoho.eu']]) { const s = await findServer({ address: a, server: '' }, opt); is(a + ' is known, with its password rule', [s.provider, s.host, !!(APP[s.provider] && APP[s.provider].fix)], [provider, host, true]); }
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);

/* What is new in a mail that answers another one: node test/quotes.mjs. Needs no server. n: the text that must be left; '' when the whole mail is new. */
import { newest } from '../src/mailbox.js';
let ok = 0, bad = 0; const R = 'On Mon, 21 Dec 2026 at 09:00, Ruth Bank <ruth@bank.example> wrote:', UNDER = '_______________________________________________';
for (const [name, text, n] of [
  ['an answer below the lines it quotes', 'Here are the points:\n> point one\n> point two\n> point three\nPlease do them by Friday.', ''],
  ['answers between the lines', 'See below.\n\n' + R + '\n> Can you sign?\nYes, on Friday.\n> And pay?\n> Today?\nNo.', ''],
  ['a sentence that ends in "wrote:"', 'Hello,\nOn Friday the auditor who visited us wrote:\nplease pay 5000 by Monday.', ''],
  ['an answer on top, as Gmail writes it', 'I will sign on Friday.\n\n' + R + '\n> Please sign the contract.\n> Regards', 'I will sign on Friday.'],
  ['the same with its head on two lines', 'Thanks.\n\nOn Mon, 21 Dec 2026 at 09:00, Ruth Bank <ruth@bank.example>\nwrote:\n> Please sign\n> now', 'Thanks.'],
  ['a signature under the quote', 'Thanks, agreed.\n\nOn 12 Jan 2027, at 10:00, Ruth wrote:\n> hi\n> there\n> again\n\nSent from my iPhone', 'Thanks, agreed.'],
  ['the foot of a mailing list', 'Agreed.\n\n> one\n> two\n> three\n' + UNDER, 'Agreed.'],
  ['a quote without marks', 'Fine with me.\n\nOn 12 Jan 2027, at 10:00, Ruth Bank wrote:\n\nPlease sign the contract by Friday.\nRegards', 'Fine with me.'],
  ['Outlook', 'Thank you.\n\nFrom: Jane <jane@gov.example>\nSent: Monday, 21 December 2026 10:00\nTo: Ruth Bank\nSubject: Re: x\n\nI will sign on Friday.', 'Thank you.'],
]) { const r = newest(text, false), want = n || text; if (r.text === want && r.cut === !!n) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(r)); } }
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);

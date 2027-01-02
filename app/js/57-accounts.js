/* DueDesk accounts: the mailboxes, Slack workspaces and calendars that feed the app, with plain steps to connect each one.
   DueDesk never signs in to mail and never keeps a password. Claude reads each account through a connector or a mail tool
   the person sets up, and files what it finds under the account's id. This screen lists the accounts, names them, gives each
   its space, and says exactly how it gets connected. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr } = D;

  /* kind id, name, icon, what it is for */
  const KINDS = [['work', 'Work mail', 'mail', 'Your job mailbox'], ['personal', 'Personal mail', 'mail', 'Gmail, Outlook.com or similar'], ['school', 'School mail', 'mail', 'University or college mailbox'],
    ['slack', 'Slack', 'slack', 'A Slack workspace'], ['calendar', 'Calendar', 'calendar', 'Google or Outlook calendar'], ['other', 'Other mail', 'mail', 'Any other mailbox']];
  /* provider id, name, which kinds it suits */
  const PROVS = [['google', 'Google (Gmail)', 'mail'], ['microsoft', 'Microsoft (Outlook)', 'mail'], ['imap', 'My company\'s own mail server', 'mail'], ['zoho', 'Zoho Mail', 'mail'], ['fastmail', 'Fastmail', 'mail'], ['titan', 'Titan', 'mail'], ['yahoo', 'Yahoo', 'mail'], ['icloud', 'iCloud', 'mail'], ['slack', 'Slack', 'slack'], ['gcal', 'Google Calendar', 'calendar'], ['mscal', 'Outlook calendar', 'calendar']];
  /* how Claude reads it */
  const VIAS = [['cloud', 'Claude, directly', 'Claude connects to it by itself. Your computer can be off.'], ['computer', 'DueDesk Mail', 'A small add-on on your computer reads it, for a company\'s own mail server. It works when that computer is on and the Claude app is open.'], ['file', 'Update files', 'You give Claude a file from DueDesk and import the file it sends back.']];
  D.ACC_KINDS = KINDS; D.ACC_PROVS = PROVS; D.ACC_VIAS = VIAS;
  const kindOf = (id) => KINDS.find((k) => k[0] === id) || KINDS[5], provName = (id) => (PROVS.find((p) => p[0] === id) || [0, 'Not set'])[1], viaName = (id) => (VIAS.find((v) => v[0] === id) || VIAS[2])[1];
  const group = (kind) => (kind === 'slack' ? 'slack' : kind === 'calendar' ? 'calendar' : 'mail');

  /* a guess from the address: the person can always change it */
  D.guessProvider = function (address, kind) {
    const g = group(kind), dom = (String(address || '').toLowerCase().split('@')[1] || '').trim();
    if (g === 'slack') return 'slack';
    if (g === 'calendar') return /outlook|hotmail|live\.|office|microsoft/.test(dom) ? 'mscal' : 'gcal';
    if (/^(gmail|googlemail)\.com$/.test(dom)) return 'google';
    if (/^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(dom)) return 'microsoft';
    if (/^zoho(mail)?\.[a-z.]+$/.test(dom)) return 'zoho'; if (/^fastmail\.[a-z]+$/.test(dom)) return 'fastmail';
    if (/^(yahoo|ymail|rocketmail)\.[a-z.]+$/.test(dom)) return 'yahoo'; if (/^(icloud|me|mac)\.com$/.test(dom)) return 'icloud';
    return '';
  };
  /* a company's own server takes the add-on, and so do Yahoo and iCloud, which Claude has no connector for; everything else Claude reaches by itself, also a second Google account */
  const ADDON = ['imap', 'yahoo', 'icloud'], defaultVia = (prov) => (ADDON.includes(prov) ? 'computer' : 'cloud'); D.defaultVia = defaultVia;
  /* The ways a provider really has (for the computer, mail-tool/src/boxes.js is the truth). A way that was saved before stays on offer: it may work */
  const ways = (prov, kept) => VIAS.filter(([v]) => !prov || v === kept || (v === 'file' ? S.mode !== 'claude' : v === defaultVia(prov) || prov === 'google'));
  const worked = (a) => { const s = S.review && S.review.sources && S.review.sources[a.id]; return !!s && !!s.read_to && (!s.state || s.state === 'ok'); };
  /* a saved way that cannot work, as a sentence. Not for one that was read already, nor for a tracker with a procedure of its own, which has its own tools */
  const shut = (a) => (!a.prov || a.proc || a.via === 'file' || D.ownProcedure() || worked(a) ? '' : a.via === 'computer' ? (group(a.kind) !== 'mail' ? 'DueDesk Mail reads mail only, not ' + (a.kind === 'slack' ? 'Slack' : 'a calendar') + '.' : a.prov === 'microsoft' ? 'Microsoft takes no password from a program like DueDesk Mail, so this mailbox cannot be read that way.' : '')
    : ADDON.includes(a.prov) ? 'Claude has no connection of its own to ' + (a.prov === 'imap' ? 'a company\'s mail server' : provName(a.prov)) + ', so this mailbox cannot be read that way.' : '');
  const change = (a) => 'Press Change next to this account' + (a.prov ? ', and under "How Claude reads it" choose "' + viaName(defaultVia(a.prov)) + '".' : ' and choose who runs it.') + ' DueDesk then shows the steps.';
  /* what the choice of provider means, in one line */
  D.provHint = (prov) => (ADDON.includes(prov) ? 'Read by DueDesk Mail, a small add-on for your computer. DueDesk shows the steps.' : !prov ? 'Not sure is fine: Claude finds out during the setup.' : prov === 'microsoft' ? 'Claude connects to it directly. At work or school, your IT person may have to allow it once.' : 'Claude connects to it directly.');

  /* the accounts: those the refresh procedure names (on a Claude copy) come first and are read-only here */
  D.accounts = function () {
    const own = arr(S.ws.accounts).filter((a) => a && a.id), proc = arr(S.app && S.app.mailboxes).filter((b) => b && b.id && !own.some((a) => a.id === b.id));
    return proc.map((b) => ({ id: b.id, kind: KINDS.some((k) => k[0] === b.id) ? b.id : b.id === 'slack' ? 'slack' : 'other', label: b.label || D.BOXL[b.id] || D.cap(b.id), address: b.address || '', prov: b.provider || '', via: b.via === 'computer' ? 'computer' : 'cloud', area: b.area || '', on: true, proc: true })).concat(own);
  };
  /* mail rows name their account by id, so labels follow the accounts */
  const BASE = Object.assign({}, D.BOXL);
  const syncLabels = () => { for (const k of Object.keys(D.BOXL)) if (!(k in BASE)) delete D.BOXL[k]; Object.assign(D.BOXL, BASE); for (const a of D.accounts()) if (a.label) D.BOXL[a.id] = a.label; };
  D.onData(syncLabels); syncLabels();

  const newId = (kind) => { const used = new Set(D.accounts().map((a) => a.id)), base = kind === 'other' ? 'mail' : kind; if (!used.has(base)) return base; let n = 2; while (used.has(base + n)) n++; return base + n; };
  const newLabel = (kind) => { const name = kindOf(kind)[1], used = new Set(D.accounts().map((a) => a.label)); if (!used.has(name)) return name; let n = 2; while (used.has(name + ' ' + n)) n++; return name + ' ' + n; };
  /* A scheduled task with no mailbox left to read is switched off by D.retime. One that was made by hand is out of the page's reach, so the owner is told */
  const saveOwn = (list, msg) => { const had = D.pcAccounts().length; return D.act.saveWs({ accounts: list }, msg).then((ok) => { if (ok) { D.retime(); if (had && !D.pcAccounts().length && D.workHand() && !D.ownProcedure()) D.toast('The scheduled task on your computer has nothing left to read. It was made by hand, so switch it off there: in the Claude app, under Scheduled.'); } return ok; }); };
  const leftOut = () => (S.mode !== 'claude' && !D.synced() ? 'The next file you save for Claude leaves it out.' : D.ownProcedure() ? 'Claude stops reading it once told.' : 'The next collection leaves it out.');
  const ownList = () => arr(S.ws.accounts).filter((a) => a && a.id);

  /* an account the person added without a known provider: nobody can say yet how it connects */
  const unknown = (a) => !a.prov && !a.proc && a.via !== 'file';
  /* the steps, in the words the person will see on screen */
  D.CONNECTORS = 'https://claude.ai/customize/connectors';
  D.APPLINK = 'https://claude.ai/download'; D.SCHED = 'https://claude.ai/scheduled-task'; D.WORKTASK = 'DueDesk work mail';
  const CON = { google: 'Gmail', microsoft: 'Microsoft 365', zoho: 'Zoho Mail', fastmail: 'Fastmail', titan: 'Titan Email', slack: 'Slack', gcal: 'Google Calendar', mscal: 'Microsoft 365' }; D.CON = CON; const WHO = { slack: 'Slack', google: 'Google', gcal: 'Google', microsoft: 'Microsoft', mscal: 'Microsoft', zoho: 'Zoho', fastmail: 'Fastmail', titan: 'Titan' };
  /* the sentences a person sends in the Claude app on their computer. The page's address goes in when Claude noted it at the setup */
  const where = () => (/^https:\/\//.test((S.app && S.app.link) || '') ? 'My DueDesk is ' + S.app.link + '. ' : 'My DueDesk is my artifact with that name. ');
  D.connectLine = () => 'Connect my work mail to DueDesk. ' + where() + 'Follow the part "Connect a mailbox on this computer" in its document config/procedure_duedesk.' + (D.workHand() ? ' My current work mail task is saved only on this computer, so the DueDesk page cannot start it: make the linked one, and tell me when I can delete the old one.' : '');
  D.workLine = () => 'Collect my work mail for DueDesk now. ' + where() + 'Follow its document config/procedure_duedesk, as the computer run.';
  D.IT_LINE = 'Hello, please allow the Microsoft 365 connector of Claude (by Anthropic) for our organisation, or for my account. It needs a one-time admin consent: a Global Administrator opens https://claude.ai/customize/connectors, connects Microsoft 365 and accepts for the organisation. I use it to read my own mail and calendar.';
  /* on some computers a double-click does not reach the Claude app; this way always does */
  const STUCK = 'Nothing opened? In the Claude app go to Settings, Desktop app, press Manage next to Extensions, then Advanced settings, then Install Extension, and pick the file you downloaded.';
  /* Which password? One answer for each mailbox: the normal one, except where a mail program gets an "app password" */
  const APPPASS = { google: ['Google', 'https://myaccount.google.com/apppasswords', 'Sign in as this address, type the name DueDesk and press Create. If the page says the setting is not available, turn on 2-Step Verification first, or ask your IT person.'], yahoo: ['Yahoo', 'https://login.yahoo.com/account/security', 'Press "Create app password", type the name DueDesk and press "Generate password".'], icloud: ['Apple', 'https://account.apple.com', 'Open Sign-In and Security, then App-Specific Passwords, and make one with the name DueDesk.'],
    fastmail: ['Fastmail', 'https://app.fastmail.com', 'Open Settings, then Privacy & Security, and make a new app password with the name DueDesk.'] };
  /* two more that are told by the address: in the list of providers they are "own mail server" */
  const APPDOM = [[/@(aol|aim)\.com$/i, ['AOL', 'https://login.aol.com/account/security', 'Press "Generate app password" and type the name DueDesk.']], [/@(yandex\.[a-z.]+|ya\.ru)$/i, ['Yandex', 'https://id.yandex.com/security/app-passwords', 'Make one for your email address, with the name DueDesk. In the settings of Yandex Mail, under Email clients, IMAP and app passwords must be switched on.']]];
  const appOf = (a) => (a.via !== 'computer' ? null : APPPASS[a.prov] || (APPDOM.find(([re]) => a.prov === 'imap' && re.test(a.address || '')) || [])[1] || null), L16 = ['google', 'yahoo', 'icloud'];
  D.passFor = function (a) {
    if (unknown(a) || a.via === 'file' || shut(a)) return null; const app = appOf(a);
    if (app) return { kind: 'app', title: 'An app password, not your normal one', text: 'An app password is a second password' + (L16.includes(a.prov) ? ' of 16 letters' : '') + ' that ' + app[0] + ' makes for one program. Your normal password stays as it is.' };
    if (a.via === 'computer') return { kind: 'normal', title: 'Your normal password for this mailbox', text: 'The one you type when you open this mail. You do not need an app password.' };
    const who = WHO[a.prov]; return { kind: 'normal', title: 'Your normal ' + (who ? who + ' ' : '') + 'password', text: 'You type it on the page of ' + (who || 'that service') + ', the way you always sign in. You do not need an app password.' };
  };
  /* the steps for one account. A step is a sentence, or a sentence with something to copy under it */
  D.accountSteps = function (a) {
    const who = a.address ? ' as ' + a.address : '', out = [], own = D.ownProcedure(), con = CON[a.prov] || 'the connector for this account', app = appOf(a), no = shut(a);
    if (no) return [no + ' ' + change(a)];
    if (a.via === 'file' && S.mode === 'claude' && !own) return ['It is set to "Update files". That is for a copy of DueDesk on your own device. Here Claude reads your accounts by itself. ' + change(a)];
    if (unknown(a)) out.push('Press Change next to this account and choose who runs it. The address does not tell, and the steps depend on it. A hint: if you open this mail at mail.google.com it is Google, at outlook.office.com it is Microsoft.', 'Not sure? Leave it. Claude finds out when it sets up your collection, or ask your IT person: "Who runs our email?"');
    else if (a.via === 'cloud') {
      const twin = ['google', 'gcal'].includes(a.prov) && D.accounts().some((x) => x.id !== a.id && x.prov === a.prov && x.via === 'cloud' && x.on !== false);
      out.push('Open ' + D.CONNECTORS + ' (in Claude: Customize, then Connectors).', (twin ? 'Open ' + con + ', press Add another account (or Connect, if it is not connected yet)' : 'Find ' + con + ' and press Connect') + '. Sign in' + who + ' with your normal password when it asks. It goes to ' + (WHO[a.prov] || 'that service') + ', never to DueDesk or Claude.');
      if (twin && a.prov === 'google') out.push('Still only one address there? Then Claude\'s ' + con + ' holds one account at a time, and this one is read on your computer instead: press Change next to it, choose DueDesk Mail under "How Claude reads it", and follow the steps it shows there.');
      if (a.prov === 'microsoft' || a.prov === 'mscal') out.push(['Does it say that an administrator has to approve? That is done once for your whole workplace. Send this to your IT person:', say(D.IT_LINE, 'say-it')]);
    } else if (a.via === 'computer') {
      if (['zoho', 'fastmail', 'titan'].includes(a.prov) && !own && !worked(a)) out.push('There is an easier way: press Change next to this account, and under "How Claude reads it" choose "Claude, directly". You then sign in with your normal password, and it is read also when this computer is off. To stay with DueDesk Mail, go on here.');
      out.push('Do this on the computer where you use the Claude app. No app yet? Get it at ' + D.APPLINK + ' and sign in.', 'Open ' + D.fileUrl('DueDesk-Mail.mcpb') + ' in your browser. It downloads one small file, DueDesk-Mail. Double-click that file. If Windows asks which app to use, choose Claude. Then press Install. Do you have the DueDesk zip? The same file is in it.', ...(app ? ['Make the app password: open ' + app[1] + '. ' + app[2] + ' Copy the ' + (L16.includes(a.prov) ? '16 letters' : 'password') + ' it shows.'] : []), 'Type ' + (a.address || 'the address of this mailbox') + ' and ' + (app ? 'that app password' : 'its normal password') + ', and press Save. Leave the other boxes empty. The password stays on your computer and goes only to ' + (app ? app[0] : 'your mail server') + '.', 'Now switch it on: on that same DueDesk Mail screen, the switch must say Enabled. It is off after the install.');
      if (S.mode === 'claude' && !own) out.push(['Send this in a new chat in the Claude app. The first button opens that chat with the sentence already in it:', say(D.connectLine(), 'say-connect', true), h('span', { class: 'fh', text: 'Claude checks the mailbox, collects it, and keeps to the times you chose. If it asks to make a scheduled task for this computer, allow it.' })]);
    } else out.push('Go to Settings, Data and backup, and press "Save a file for Claude".', 'Give that file to Claude in a new chat with the sentence shown there. Claude reads this ' + (group(a.kind) === 'mail' ? 'mailbox' : 'account') + ' and sends an update file back.', 'Under Import, press "Choose a file" and pick it.');
    if (a.via !== 'file' && !unknown(a)) out.push(S.mode !== 'claude' ? 'This copy is on your device, so Claude cannot write into it. Save a file for Claude in Settings, Data and backup, give it to Claude' + (a.via === 'computer' ? ' in the Claude app on that computer' : '') + ', and import the update file it sends back. For tasks that arrive by themselves, use DueDesk inside Claude.' : own ? 'Press "Send to Claude" below, so the next refresh reads this account and files it under its name.' : a.via === 'computer' ? 'That is all. From then on it is read ' + (D.times().auto ? D.lcFirst(D.workStarts()) + ', when that computer is on and the Claude app is open.' : 'when you press Collect now, with that computer on and the Claude app open.') : D.collecting() === 'wait' ? 'Then go back to the chat with Claude and type: continue.' : D.collecting() === 'start' ? 'Then press Start collecting on your Today screen.' : 'That is all. The next collection reads it. To read it at once, press Collect now in Settings, Accounts.');
    return out;
  };
  /* an address inside a sentence becomes a link */
  const linked = (s) => { if (Array.isArray(s)) return s; const m = /https:\/\/[^\s),]+/.exec(s); return m ? [s.slice(0, m.index), h('a', { href: m[0].replace(/\.$/, ''), target: '_blank', rel: 'noopener', text: m[0].replace(/^https:\/\//, '').replace(/\.$/, '') }), s.slice(m.index + m[0].replace(/\.$/, '').length)] : s; };
  D.withLink = linked;
  D.accountNote = (a) => 'DueDesk account "' + a.label + '" (' + kindOf(a.kind)[1] + ')' + (a.address ? ', address ' + a.address : '') + (a.prov ? ', ' + provName(a.prov) : '') + '. Read it ' + (a.via === 'cloud' ? 'through the Claude connector' : a.via === 'computer' ? 'with DueDesk Mail on my computer' : 'when I ask for an update file') + '. File what you find under box id "' + a.id + '"' + (a.area ? ' and space "' + a.area + '"' : '') + '. Never store its password, PINs or sign-in codes.' + (a.on === false ? ' This account is turned off: do not read it until I turn it on.' : '');

  const copyBox = (text) => { const ta = h('textarea', { class: 'in', id: 'acc-note', rows: '4', readonly: '', 'aria-label': 'Setup note for Claude' }, text);
    const copy = () => { const done = () => D.toast('Copied. Paste it to Claude.'); try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, () => { ta.select(); document.execCommand('copy'); done(); }); return; } } catch (e) { /* fall through */ } ta.focus(); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { D.toast('Select the text and copy it.'); } };
    return { ta, copy }; };

  /* how to connect: the steps for one account, with the note for Claude */
  D.accountHow = function (a) {
    D.dialog((box, close) => { const n = copyBox(D.accountNote(a)), steps = D.accountSteps(a), no = !!shut(a), stuck = a.via === 'computer' && !no ? STUCK : '', pw = D.passFor(a);
      box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Connect ' + a.label }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
        h('div', { class: 'dlg-b' }, h('p', { class: 'set-p3', text: (unknown(a) ? 'Provider not chosen yet' : no ? 'Not connected' : a.via === 'computer' ? 'Read by DueDesk Mail on your computer' : a.via === 'cloud' ? 'Claude connects to it directly' : viaName(a.via)) + (a.via !== 'computer' && a.prov ? ', ' + provName(a.prov) : '') + '. This page never asks for its password.' }), pw ? h('div', { class: 'acc-pw', id: 'acc-pw', 'data-kind': pw.kind }, ic('key'), h('div', null, h('small', { text: 'Which password?' }), h('b', { text: pw.title }), h('p', { text: pw.text }))) : null, h('ol', { class: 'acc-steps' }, steps.map((s) => h('li', null, linked(s)))), stuck ? h('p', { class: 'set-p3', id: 'acc-stuck', text: stuck }) : null, D.ownProcedure() && a.via !== 'file' ? [h('b', { class: 'acc-nl', text: 'Setup note for Claude' }), n.ta] : null),
        h('div', { class: 'dlg-f' }, D.btn('Close', close), !D.ownProcedure() || a.via === 'file' ? null : D.btn('Copy setup note', n.copy, { icon: 'copy', id: 'acc-copy' }), a.via !== 'file' && D.ownProcedure() && !D.preview() ? D.btn('Send to Claude', () => { close(); D.act.tell(D.accountNote(a)); }, { cls: 'pr', icon: 'chat', id: 'acc-send' }) : null));
    }, 'dlg lg');
  };

  /* add or change one account: pick a kind, then a short form. The provider is guessed from the address. */
  D.accountDialog = function (old) {
    /* chose: who runs it was picked by the person, so an address typed later does not change it */
    const st = old ? Object.assign({}, old, { chose: !!old.prov && old.prov !== D.guessProvider(old.address, old.kind) }) : { kind: '', label: '', address: '', prov: '', via: '', area: '', on: true };
    const spaceFor = (kind) => { const want = { work: 'work', personal: 'personal', school: 'school' }[kind], hit = want && S.spaces.find((s) => D.lc(s.id) === want); return hit ? hit.id : ui.space !== 'All' ? ui.space : (S.spaces[0] && S.spaces[0].id) || ''; };
    D.dialog(function build(box, close) {
      box.textContent = ''; const redraw = (focus) => { build(box, close); const e = focus && document.getElementById(focus); if (e) e.focus(); };
      const head = h('div', { class: 'dlg-h' }, h('h2', { text: old ? 'Change ' + old.label : st.kind ? 'Add ' + D.lc(kindOf(st.kind)[1]) : 'Add an account' }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x')));
      if (!st.kind) {
        box.append(head, h('div', { class: 'dlg-b' }, h('p', { class: 'set-p3', text: 'What do you want DueDesk to follow? You can add as many as you like, for example a second personal mailbox.' }),
          h('div', { class: 'acc-kinds' }, KINDS.map(([id, name, icon, d]) => h('button', { type: 'button', class: 'acc-k', id: 'acc-k-' + id, on: { click: () => { st.kind = id; st.label = newLabel(id); st.area = spaceFor(id); st.prov = group(id) === 'slack' ? 'slack' : group(id) === 'calendar' ? 'gcal' : ''; redraw('acc-addr'); } } }, ic(icon), h('b', { text: name }), h('small', { text: d }))))),
          h('div', { class: 'dlg-f' }, D.btn('Cancel', close)));
        return;
      }
      const g = group(st.kind), provs = PROVS.filter((p) => p[2] === g), via = st.via || defaultVia(st.prov), can = ways(st.prov, old && old.prov === st.prov ? old.via : '');
      const save = () => {
        const label = clean(D.$('#acc-label').value).slice(0, 40), address = clean(D.$('#acc-addr').value).slice(0, 120);
        if (!label) { D.toast('Give the account a name.', null, true); return; }
        if (g === 'mail' && address && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) { D.toast('That address does not look like an email address.', null, true); return; }
        st.hold = 0; if (!st.prov) st.prov = D.guessProvider(address, st.kind) || '';
        const list = ownList(), doc = { id: old ? old.id : newId(st.kind), kind: st.kind, label, address, prov: st.prov, via: st.via || defaultVia(st.prov), area: st.area, on: st.on !== false, added: (old && old.added) || D.TODAY };
        const next = old && list.some((x) => x.id === old.id) ? list.map((x) => (x.id === old.id ? doc : x)) : list.concat([doc]);
        close(); saveOwn(next, old ? 'Account saved' : 'Account added').then(() => { D.render(); if (!old) D.accountHow(doc); });
      };
      box.append(head, h('div', { class: 'dlg-b' },
        h('div', { class: 'g2' }, h('label', { class: 'fl' }, 'Name', h('input', { type: 'text', class: 'in', id: 'acc-label', value: st.label, maxlength: '40', on: { input: (e) => { st.label = e.target.value; } } }), h('span', { class: 'fh', text: 'How slicers and mail rows will show it.' })),
          h('label', { class: 'fl' }, g === 'slack' ? 'Workspace' : 'Address', h('input', { type: g === 'mail' || g === 'calendar' ? 'email' : 'text', class: 'in', id: 'acc-addr', value: st.address, maxlength: '120', placeholder: g === 'slack' ? 'yourteam.slack.com' : 'name@example.com', autocomplete: 'off', on: { input: (e) => { st.address = e.target.value; }, change: (e) => { st.address = e.target.value; const gp = D.guessProvider(st.address, st.kind); if (gp && gp !== st.prov && !st.chose) { st.prov = gp; st.via = ''; if (!st.hold) redraw('acc-addr'); } } } }), h('span', { class: 'fh', text: 'Only the address. DueDesk never asks for a password.' }))),
        provs.length > 1 ? h('label', { class: 'fl' }, g === 'mail' ? 'Who runs this mailbox?' : 'Provider', D.select((g === 'mail' ? [['', 'Not sure']] : []).concat(provs.map((p) => [p[0], p[1]])), st.prov || '', (v) => { st.prov = v; st.chose = !!v; st.via = ''; redraw('acc-prov'); }, { id: 'acc-prov', aria: 'Provider' }), g === 'mail' ? h('span', { class: 'fh', id: 'acc-prov-d', text: D.provHint(st.prov) }) : null) : null,
        !st.prov ? null : h('div', { class: 'fl' }, 'How Claude reads it', can.length > 1 ? D.seg(can.map((v) => [v[0], v[1]]), via, (v) => { st.via = v; redraw(); }, 'How Claude reads it') : h('b', { id: 'acc-via-one', text: viaName(via) }), h('span', { class: 'fh', id: 'acc-via-d', text: (VIAS.find((v) => v[0] === via) || VIAS[0])[2] })),
        S.spaces.length ? h('label', { class: 'fl' }, 'Space', D.select(S.spaces.map((s) => s.id), st.area, (v) => { st.area = v; }, { id: 'acc-space', aria: 'Space' }), h('span', { class: 'fh', text: 'Its mail and tasks start in this space.' })) : null,
        !old ? null : h('label', { class: 'fl' }, 'Box id', h('input', { type: 'text', class: 'in', value: old.id, disabled: '', 'aria-label': 'Box id' }), h('span', { class: 'fh', text: 'Claude files this account\'s mail under this id. It never changes.' }))),
      h('div', { class: 'dlg-f' }, old ? null : D.btn('Back', () => { st.kind = ''; redraw(); }, { icon: 'left' }), D.btn('Cancel', close), ((bt) => { bt.addEventListener('pointerdown', () => { st.hold = 1; }); return bt; })(D.btn(old ? 'Save' : 'Add account', save, { cls: 'pr', id: 'acc-save' }))));
    }, 'dlg lg');
  };

  /* where one account stands: 'ok', 'late' (should have been read by now), 'bad' (Claude could not get in), 'new', 'off' */
  D.accountState = function (a) {
    if (a.on === false) return { k: 'off', text: 'Off', note: '' };
    const s = (S.review && S.review.sources && S.review.sources[a.id]) || null, pc = a.via === 'computer', at = s && s.read_to, day = at ? D.dayOf(at) : '';
    if (s && s.state && s.state !== 'ok' && s.state !== 'waiting') return { k: 'bad', text: 'Could not be read', note: clean(s.note) || (at ? 'Last read ' + D.shortD(day) + ' ' + D.hmOf(at) + '.' : '') };
    if (!at) return S.mode !== 'claude' ? { k: 'new', text: 'Waits for an update file', note: '' } : pc && !D.workOn() && !D.ownProcedure() ? { k: 'new', text: 'No scheduled task yet', note: 'Nothing reads it by itself yet: no scheduled task on your computer is linked to it.' } : { k: 'new', text: 'Not read yet', note: '' };
    const text = 'Read ' + (day === D.TODAY ? 'today' : D.shortD(day)) + ' ' + D.hmOf(at); if (S.mode !== 'claude') return { k: 'ok', text, note: '' };
    const miss = day >= D.TODAY || D.ownProcedure() ? 0 : D.missed(day), link = !D.pcUnlinked(a) ? '' : D.workHand() ? 'Its scheduled task is saved only on your computer, so Collect now cannot start it. Press Link it, under Settings, Accounts.' : 'It is not read by itself yet: no scheduled task on your computer is linked to it.';
    return miss < 1 ? { k: 'ok', text, note: link } : { k: 'late', text, days: miss, note: link || (pc ? 'Waiting for your computer: it is read when that computer is on and the Claude app is open.' : 'The last collection did not read it.') };
  };
  D.workOn = () => !!clean(S.app && S.app.work_trigger_id);
  /* a task the owner made by hand in the Claude app is saved only on that computer: it runs, but no page can start or re-time it */
  D.workHand = () => D.workOn() && /\s/.test(clean(S.app.work_trigger_id));
  /* a mailbox on the computer that nothing the page can reach collects by itself */
  D.pcUnlinked = (a) => a.via === 'computer' && a.on !== false && !D.ownProcedure() && (!D.workOn() || D.workHand());
  D.pcAccounts = () => D.accounts().filter((a) => a.via === 'computer' && a.on !== false);
  const TONE = { ok: 'ok', late: 'warn', bad: 'warn', new: 'idle', off: '' };
  const card = (a) => { const k = kindOf(a.kind), st = D.accountState(a), own = !a.proc;
    const toggle = own ? D.toggle(a.on !== false, (on) => saveOwn(ownList().map((x) => (x.id === a.id ? Object.assign({}, x, { on }) : x)), on ? a.label + ' is on' : a.label + ' is off. ' + leftOut()), (a.on === false ? 'Turn on ' : 'Turn off ') + a.label) : null;
    return h('div', { class: 'acct' + (a.on === false ? ' off' : ''), 'data-acc': a.id }, h('span', { class: 'acc-i' }, ic(k[2])),
      h('div', { class: 'acc-b' }, h('b', { text: a.label }), h('span', { class: 'd', text: [a.address, unknown(a) ? 'Provider not chosen yet' : a.prov ? provName(a.prov) : '', unknown(a) || a.via === 'cloud' ? '' : viaName(a.via), a.area].filter(Boolean).join(' · ') }), st.note ? h('span', { class: 'd acc-w', text: st.note }) : null, a.proc ? h('span', { class: 'd', text: 'Set by your refresh procedure. Ask Claude to change it.' }) : null),
      h('span', { class: 'acc-s ' + TONE[st.k], text: st.text }),
      h('div', { class: 'acc-a' }, D.btn('How to connect', () => D.accountHow(a), { cls: 'sm', icon: 'link', aria: 'How to connect ' + a.label }), own ? D.btn('Change', () => D.accountDialog(a), { cls: 'sm gh', icon: 'note', aria: 'Change ' + a.label }) : null,
        own ? h('button', { type: 'button', class: 'btn sm gh ico', title: 'Remove', 'aria-label': 'Remove ' + a.label, on: { click: () => D.ask('Remove ' + a.label + '?', 'It leaves this list. Mail already filed under it stays. ' + leftOut(), 'Remove', () => saveOwn(ownList().filter((x) => x.id !== a.id), a.label + ' removed')) } }, ic('trash', 'sm')) : null, toggle)); };

  /* ---------- how tasks get in ----------
     Collecting is Claude's job. It can write into DueDesk only where both live in the same place, so the page inside Claude is the main way;
     an installed copy trades files with Claude by hand. Typing a task is for the odd extra one. */
  D.PROJECTS = 'https://claude.ai/code/projects/browse'; D.ROUTINES = 'https://claude.ai/code/routines';
  D.FILE_LINE = 'This is my DueDesk file. Follow the instructions inside it: read my mail and calendar, then give me the update file to import.';
  const PROC = 'config/procedure_duedesk';
  /* a tracker with a procedure of its own (not the one in the zip) says so in config/app */
  D.ownProcedure = () => S.mode === 'claude' && !!(S.app && clean(S.app.procedure)) && clean(S.app.procedure) !== PROC;
  /* 'hand' on a device; 'wait' when Claude has not made the scheduled task, so the chat has to go on; 'start' when it is there and has never run; else 'on' */
  D.collecting = () => (S.mode !== 'claude' ? 'hand' : !S.loaded['config/app'] ? 'on' : D.ownProcedure() ? 'on' : !S.app || !(clean(S.app.trigger_id) || clean(S.app.work_trigger_id)) ? 'wait' : S.app.cron === '' && !clean(S.app.schedule) && !clean(S.app.work_trigger_id) && !(S.review && S.review.at) && !S.refresh && (D.pcAccounts().length === 0 || D.accounts().some((a) => a.on !== false && a.via !== 'computer')) ? 'start' : 'on');
  const chatLink = () => { const u = [S.ws.chatUrl, S.app && S.app.chat_url].find((x) => /^https:\/\//.test(x || '')); return u ? h('a', { class: 'btn pr', href: u, target: '_blank', rel: 'noopener' }, ic('out', 'sm'), h('span', { text: 'Open the chat' })) : null; };
  /* inApp: also a button that opens a new chat in the Claude app with the text in it (support.claude.com, "Open Claude Desktop with a link") */
  const say = (text, id, inApp) => { const inp = h('input', { type: 'text', class: 'in', id, readonly: '', value: text, 'aria-label': 'What to send to Claude', on: { focus: (e) => e.target.select() } });
    const copy = () => { const done = () => D.toast('Copied. Paste it to Claude.'), hand = () => { inp.focus(); inp.select(); try { if (document.execCommand('copy')) { done(); return; } } catch (e) { /* by hand */ } D.toast('Select the text and copy it.'); }; if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, hand); else hand(); };
    const box = h('div', { class: 'say' }, inp, D.btn('Copy', copy, { icon: 'copy', aria: 'Copy: ' + text })); return inApp ? h('div', { class: 'say-app' }, h('a', { class: 'btn pr', id: id + '-app', href: 'claude://claude.ai/new?q=' + encodeURIComponent(text), target: '_blank', rel: 'noopener' }, ic('out', 'sm'), h('span', { text: 'Open it in the Claude app' })), h('span', { class: 'fh', text: 'Nothing opens? Copy the sentence and paste it there yourself:' }), box) : box; };
  D.say = say;
  const way = (tag, title, text, ...rest) => h('section', { class: 'way' + (tag ? ' best' : '') }, tag ? h('span', { class: 'way-t', text: tag }) : null, h('h4', { text: title }), text ? h('p', { text }) : null, rest);
  const steps = (...L) => h('ol', { class: 'acc-steps' }, L.map((x) => h('li', null, x)));
  D.waysIn = function () {
    const some = S.tasks.length > 0 && !S.ws.demo;
    return [h('p', { class: 'set-lead', text: 'Claude does the collecting: it reads your mail, Slack, calendar and attachments, and turns what they ask of you into tasks, events and alerts. There are two ways, and they differ in one thing: whether Claude can reach your DueDesk.' }),
      way('Best for most people', 'By itself: DueDesk inside Claude', 'Tasks arrive on the days and at the time you choose, also when your computer is off. You see the same DueDesk on your computer and your phone. The copy on this device cannot do this, because Claude cannot reach it. You need a paid Claude plan. Set-up is three steps:',
        steps(linked('Open ' + D.PROJECTS + ' and press New project. Name it DueDesk and press Create project. There is nothing to download.'), ['In the message box of that project, send this sentence:', say(D.SETUP_LINE, 'say-setup')], 'Open the link Claude gives you, answer the questions and press Start collecting. That is all: Claude reads your mail at once, and from then on at the time you chose.'),
        D.linkRow(),
        some ? h('div', { class: 'way-n' }, h('p', { text: 'Your tasks can move with you. Save a backup. When you make the project, press the + next to Context and choose that file.' }), D.btn('Save a backup', () => D.backup(), { icon: 'save', cls: 'sm' })) : null),
      way('', 'By hand: swap files with Claude', 'For a copy that has to stay on this device. Do this each time you want new tasks:',
        steps(['Save a file for Claude. It holds your open work, your rules and the instructions Claude needs.', h('div', null, D.btn('Save a file for Claude', () => D.saveForClaude(), { icon: 'save', cls: 'sm', id: 'for-claude' }))], ['In a new Claude chat with your mail connected, attach the file and send:', say(D.FILE_LINE, 'say-file')], ['Import the update file Claude sends back. Nothing is doubled, and what you changed or deleted stays that way.', h('div', null, D.btn('Import the update file', () => D.pickImport(), { icon: 'upload', cls: 'sm', id: 'imp-update' }))])),
      way('', 'Adding a task yourself', 'Press N, or type in the line above the task list. It is there for the odd task that is in nobody\'s mail. Work that repeats belongs in Routines, which open their tasks by themselves.')];
  };
  /* the way back to the chat: when Claude has not made the scheduled task yet, or did not let this page start it */
  D.nextStep = function (tried, why) {
    D.dialog((box, close) => { box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'One step left' }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
      h('div', { class: 'dlg-b' }, tried ? h('p', { id: 'next-why', text: 'Your answers are saved, but the first collection has not started. ' + (why || '') }) : null, h('p', { text: (tried ? 'Press Try again. If that does not help, go' : 'DueDesk is ready. Go') + ' back to the chat with Claude and send:' }), say('continue', 'say-next'), h('p', { class: 'set-p3', text: 'Claude checks that your mail and calendar are connected, collects your tasks for the first time, and keeps to the times you chose. New tasks then appear here by themselves.' })),
      h('div', { class: 'dlg-f' }, tried ? D.btn('Try again', () => { close(); D.begin(); }, { icon: 'bolt', id: 'next-again' }) : D.btn('Show me around first', () => { close(); D.tour(); }, { cls: 'gh', icon: 'target' }), chatLink() || D.btn('Close', close, { cls: 'pr' }))); });
  };
  /* the ways by hand, for when Claude did not take the request: only the owner's own computer reaches that mail server. Both are in the Claude app there */
  D.workNow = function (rest, why) {
    const gone = !D.workOn(); /* its scheduled task was deleted in Claude: a new one has to be made first */
    D.dialog((box, close) => { box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Collect work mail now' }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
      h('div', { class: 'dlg-b' }, why ? h('p', { id: 'work-why', text: D.names(D.pcAccounts()) + ' could not be started from here. ' + why }) : null, h('p', { text: (rest ? 'Your other accounts are being read. ' : '') + 'Only your own computer reaches your company\'s mail server, so this part starts there, in the Claude app. Do one of these:' }),
        way('Quickest', 'Ask Claude', 'On that computer, open a new chat with this sentence in it, and send it.', say(D.workLine(), 'say-work', true)),
        D.workHand() ? way('', 'So that Collect now can start it next time', 'Its scheduled task was made by hand, so it is saved only on that computer. Link it once, and this page can start it.', D.btn('Link it', () => { close(); D.linkHand(); }, { icon: 'link', cls: 'sm', id: 'work-link' })) : null,
        gone ? way('', 'So that it is collected by itself again', 'Its scheduled task is not there any more. Connect it once more, and Claude makes a new one.', D.btn('Connect it', () => { close(); D.accountHow(D.pcAccounts()[0]); }, { icon: 'link', cls: 'sm', id: 'work-connect' })) : way('', 'Or run its scheduled task', 'In the Claude app on that computer, press Scheduled on the left, then ' + D.WORKTASK + ', then Run now.', h('div', null, h('a', { class: 'btn sm', href: D.SCHED, target: '_blank', rel: 'noopener' }, ic('out', 'sm'), h('span', { text: 'Open Scheduled' })))), h('p', { class: 'set-p3', text: 'New tasks show up here by themselves when it is done. It takes a few minutes.' })),
      h('div', { class: 'dlg-f' }, D.btn('Close', close, { cls: 'pr' }))); }, 'dlg lg');
  };
  /* a task made by hand becomes one this page can start: one sentence, sent on that computer */
  D.linkHand = function () {
    const pc = D.pcAccounts();
    D.dialog((box, close) => { box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Link ' + D.names(pc) }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
      h('div', { class: 'dlg-b' }, h('p', { text: 'The scheduled task that reads ' + D.names(pc) + ' was made by hand, so it is saved only on your computer. It still runs at its time, but this page cannot start it or change its time. Do this once, on that computer:' }),
        steps(['Send this in a new chat in the Claude app. The button opens that chat with the sentence already in it:', say(D.connectLine(), 'say-connect', true)], 'Claude makes a new scheduled task for this computer. If it asks whether it may, allow it.', 'When the new task has run once, Claude tells you, and you can delete the old one.')),
      h('div', { class: 'dlg-f' }, D.btn('Close', close, { cls: 'pr' }))); }, 'dlg lg');
  };
  D.collectNudge = function () {
    const strip = (icon, b, text, label, fn, hide) => h('div', { class: 'strip', id: 'collect-strip' }, ic(icon, 'sm'), h('span', null, h('b', { text: b + ' ' }), text), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'lk', text: label, on: { click: fn } }), hide ? h('button', { type: 'button', class: 'act', title: 'Not now', 'aria-label': 'Hide this', on: { click: hide } }, ic('x', 'sm')) : null);
    if (D.preview() || D.synced()) return null; const c = D.collecting();
    if (c === 'wait') return S.canWrite === false ? null : strip('bolt', 'One step left.', 'Go back to the chat with Claude and type "continue". It connects your mail and starts collecting.', 'Show me', () => D.nextStep());
    if (c === 'start') return S.canWrite === false ? null : strip('bolt', 'Ready to start.', 'Claude can now read your mail and calendar, and turn them into tasks.', 'Start collecting', () => D.startDialog());
    if (c === 'hand') return S.mailDocs.length || S.ws.demo || P.collectHide ? null : strip('mail', 'Let Claude collect your tasks.', 'It reads your mail, Slack and calendar, so you do not have to type them in.', 'Show me how', () => D.openSetting('sources'), () => { D.savePrefs({ collectHide: true }); D.render(); });
    if (!D.ownProcedure()) {
      const pc = D.pcAccounts(), one = pc[0], bad = D.accounts().map((a) => [a, D.accountState(a)]).find(([, x]) => x.k === 'bad'), late = pc.map((a) => [a, D.accountState(a)]).find(([, x]) => x.k === 'late' && x.days > 1);
      if (one && D.pcUnlinked(one) && P.pcHide !== one.id) return strip('mail', one.label + (D.workHand() ? ' cannot be started from here.' : ' is not collected by itself yet.'), D.workHand() ? 'Its scheduled task is saved only on your computer. Linking it takes a minute there.' : 'It is on a mail server that only your computer reaches. Connecting it takes three minutes there.', D.workHand() ? 'Link it' : 'Show me how', () => (D.workHand() ? D.linkHand() : D.accountHow(one)), () => { D.savePrefs({ pcHide: one.id }); D.render(); });
      if (bad) return strip('alert', bad[0].label + ' could not be read.', bad[1].note, 'Show me', () => (bad[0].via === 'computer' ? D.openSetting('sources') : D.accountHow(bad[0])));
      if (late) return strip('mail', late[0].label + ' was last read ' + D.shortD(D.dayOf(S.review.sources[late[0].id].read_to)) + '.', 'It is read when your computer is on and the Claude app is open.', 'Collect it now', () => D.collectNow());
    }
    const at = S.review && S.review.at, age = at ? D.diff(D.dayOf(at), D.TODAY) : 0;
    return !D.ownProcedure() && age > 1 && (D.times().set ? D.missed(D.dayOf(at)) > 1 : age > 3) ? strip('alert', 'Nothing was collected for ' + age + ' days.', 'Collect now, or check the time it is set to.', 'Check it', () => D.syncDialog()) : null;
  };

  /* the Settings section */
  D.accountsSection = function () {
    const list = D.accounts();
    return [h('p', { class: 'set-lead', text: S.mode === 'claude' ? 'Claude reads each of these when it collects, and files what it finds under that name. DueDesk never signs in to them and never keeps a password.' : 'The list Claude works from: it goes into the file you save for Claude, and into DueDesk inside Claude if you move there. DueDesk never signs in to these accounts and never keeps a password.' }),
      list.length ? h('div', { class: 'accs' }, list.map(card)) : D.empty('No accounts yet', 'Add your work mail, personal mail, school mail, Slack or a calendar. Each gets its own name, space and slicer.'),
      h('div', { class: 'set-a' }, D.btn('Add an account', () => D.accountDialog(), { cls: 'pr', icon: 'plus', id: 'acc-add' }))];
  };
})();

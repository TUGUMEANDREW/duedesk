/* DueDesk accounts: the mailboxes, Slack workspaces and calendars that feed the app, with plain steps to connect each one.
   DueDesk never signs in to mail and never keeps a password. Claude reads each account through a connector or a mail tool
   the person sets up, and files what it finds under the account's id. This screen lists the accounts, names them, gives each
   its space, and says exactly how it gets connected. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, { h, ic, clean, arr } = D;

  /* kind id, name, icon, what it is for */
  const KINDS = [['work', 'Work mail', 'mail', 'Your job mailbox'], ['personal', 'Personal mail', 'mail', 'Gmail, Outlook.com or similar'], ['school', 'School mail', 'mail', 'University or college mailbox'],
    ['slack', 'Slack', 'slack', 'A Slack workspace'], ['calendar', 'Calendar', 'calendar', 'Google or Outlook calendar'], ['other', 'Other mail', 'mail', 'Any other mailbox']];
  /* provider id, name, which kinds it suits */
  const PROVS = [['google', 'Gmail or Google Workspace', 'mail'], ['microsoft', 'Outlook or Microsoft 365', 'mail'], ['imap', 'Other (IMAP)', 'mail'], ['slack', 'Slack', 'slack'], ['gcal', 'Google Calendar', 'calendar'], ['mscal', 'Outlook calendar', 'calendar']];
  /* how Claude reads it */
  const VIAS = [['cloud', 'Claude connector', 'Claude reads it in the cloud. Nothing runs on your computer.'], ['computer', 'On my computer', 'A mail tool on your computer reads it. Claude reaches it when that computer is linked to Claude.'], ['file', 'Update files', 'You ask Claude for a review and import the file it gives you.']];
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
    return '';
  };
  const defaultVia = (prov, id) => { if (prov === 'imap' || !prov) return 'computer'; if (prov === 'google' && D.accounts().some((a) => a.id !== id && a.prov === 'google' && a.via === 'cloud' && a.on !== false)) return 'computer'; return 'cloud'; };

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
  const saveOwn = (list, msg) => D.act.saveWs({ accounts: list }, msg);
  const ownList = () => arr(S.ws.accounts).filter((a) => a && a.id);

  /* the steps, in the words the person will see on screen. Claude's own menus are named as they are today: Settings, then Connectors. */
  const IMPORT = 'To import it: in DueDesk open Settings, then Data and backup, and under Import press "Choose a file".';
  D.accountSteps = function (a) {
    const who = a.address ? ' as ' + a.address : '', out = [];
    if (a.via === 'cloud') {
      const con = a.prov === 'google' ? 'Gmail' : a.prov === 'microsoft' ? 'Microsoft 365' : a.prov === 'slack' ? 'Slack' : a.prov === 'gcal' ? 'Google Calendar' : a.prov === 'mscal' ? 'Microsoft 365' : 'the connector for this account';
      out.push('In Claude (claude.ai or the Claude app), open Settings, then Connectors.', 'Find ' + con + ' and connect it. Sign in' + who + ' when it asks. The password goes to ' + (a.prov === 'slack' ? 'Slack' : a.prov === 'google' || a.prov === 'gcal' ? 'Google' : 'Microsoft') + ', never to DueDesk or Claude.');
      if (a.prov === 'google') out.push('A Gmail connector holds one Google account at a time. If another account already uses it, change this one to "On my computer".');
      if (a.prov === 'microsoft' || a.prov === 'mscal') out.push('If Connectors does not list Microsoft 365 on your plan, change this account to "On my computer".');
    } else if (a.via === 'computer') {
      out.push('On a computer that is often on, set up a mail tool that Claude can use (an MCP mail server, such as the one in the DueDesk Claude setup notes). Give it this mailbox' + who + '. Its password or app password stays in that tool, on your computer.', 'Link that computer to Claude, so a refresh can reach it.');
    } else {
      out.push('Ask Claude to review this ' + (group(a.kind) === 'mail' ? 'mailbox' : 'account') + ' and give you a DueDesk update file.', IMPORT);
    }
    if (a.via !== 'file') out.push(S.mode === 'claude' ? 'Press "Send to Claude" below, so the next refresh reads this account and files it under its name.' : 'Press "Copy setup note" below and paste it to Claude, so its reviews read this account and file it under its name.');
    if (a.via !== 'file' && S.mode !== 'claude') out.push('This copy of DueDesk lives on your device, so Claude cannot write into it directly. After each review, ask Claude for the DueDesk update file and import it. ' + IMPORT);
    return out;
  };
  D.accountNote = (a) => 'DueDesk account "' + a.label + '" (' + kindOf(a.kind)[1] + ')' + (a.address ? ', address ' + a.address : '') + (a.prov ? ', ' + provName(a.prov) : '') + '. Read it ' + (a.via === 'cloud' ? 'through the Claude connector' : a.via === 'computer' ? 'through the mail tool on my computer' : 'when I ask for an update file') + '. File what you find under box id "' + a.id + '"' + (a.area ? ' and space "' + a.area + '"' : '') + '. Never store its password, PINs or sign-in codes.' + (a.on === false ? ' This account is turned off: do not read it until I turn it on.' : '');

  const copyBox = (text) => { const ta = h('textarea', { class: 'in', id: 'acc-note', rows: '4', readonly: '', 'aria-label': 'Setup note for Claude' }, text);
    const copy = () => { const done = () => D.toast('Copied. Paste it to Claude.'); try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, () => { ta.select(); document.execCommand('copy'); done(); }); return; } } catch (e) { /* fall through */ } ta.focus(); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { D.toast('Select the text and copy it.'); } };
    return { ta, copy }; };

  /* how to connect: the steps for one account, with the note for Claude */
  D.accountHow = function (a) {
    D.dialog((box, close) => { const n = copyBox(D.accountNote(a));
      box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Connect ' + a.label }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
        h('div', { class: 'dlg-b' }, h('p', { class: 'set-p3', text: viaName(a.via) + (a.prov ? ', ' + provName(a.prov) : '') + '. DueDesk never asks for this password.' }), h('ol', { class: 'acc-steps' }, D.accountSteps(a).map((s) => h('li', { text: s }))), a.via !== 'file' ? [h('b', { class: 'acc-nl', text: 'Setup note for Claude' }), n.ta] : null),
        h('div', { class: 'dlg-f' }, D.btn('Close', close), a.via === 'file' ? null : D.btn('Copy setup note', n.copy, { icon: 'copy', id: 'acc-copy' }), a.via !== 'file' && S.mode === 'claude' && !D.preview() ? D.btn('Send to Claude', () => { close(); D.act.tell(D.accountNote(a)); }, { cls: 'pr', icon: 'chat', id: 'acc-send' }) : null));
    }, 'dlg lg');
  };

  /* add or change one account: pick a kind, then a short form. The provider is guessed from the address. */
  D.accountDialog = function (old) {
    const st = old ? Object.assign({}, old) : { kind: '', label: '', address: '', prov: '', via: '', area: '', on: true };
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
      const g = group(st.kind), provs = PROVS.filter((p) => p[2] === g), via = st.via || defaultVia(st.prov, old && old.id);
      const save = () => {
        const label = clean(D.$('#acc-label').value).slice(0, 40), address = clean(D.$('#acc-addr').value).slice(0, 120);
        if (!label) { D.toast('Give the account a name.', null, true); return; }
        if (g === 'mail' && address && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) { D.toast('That address does not look like an email address.', null, true); return; }
        st.hold = 0; if (!st.prov) st.prov = D.guessProvider(address, st.kind) || '';
        if (!st.prov) { D.toast('Choose who provides this account.', null, true); return; }
        const list = ownList(), doc = { id: old ? old.id : newId(st.kind), kind: st.kind, label, address, prov: st.prov, via: st.via || defaultVia(st.prov, old && old.id), area: st.area, on: st.on !== false, added: (old && old.added) || D.TODAY };
        const next = old && list.some((x) => x.id === old.id) ? list.map((x) => (x.id === old.id ? doc : x)) : list.concat([doc]);
        close(); saveOwn(next, old ? 'Account saved' : 'Account added').then(() => { D.render(); if (!old) D.accountHow(doc); });
      };
      box.append(head, h('div', { class: 'dlg-b' },
        h('div', { class: 'g2' }, h('label', { class: 'fl' }, 'Name', h('input', { type: 'text', class: 'in', id: 'acc-label', value: st.label, maxlength: '40', on: { input: (e) => { st.label = e.target.value; } } }), h('span', { class: 'fh', text: 'How slicers and mail rows will show it.' })),
          h('label', { class: 'fl' }, g === 'slack' ? 'Workspace' : 'Address', h('input', { type: g === 'mail' || g === 'calendar' ? 'email' : 'text', class: 'in', id: 'acc-addr', value: st.address, maxlength: '120', placeholder: g === 'slack' ? 'yourteam.slack.com' : 'name@example.com', autocomplete: 'off', on: { input: (e) => { st.address = e.target.value; }, change: (e) => { st.address = e.target.value; const gp = D.guessProvider(st.address, st.kind); if (gp && gp !== st.prov) { st.prov = gp; st.via = ''; if (!st.hold) redraw('acc-addr'); } } } }), h('span', { class: 'fh', text: 'Only the address. DueDesk never asks for a password.' }))),
        provs.length > 1 ? h('div', { class: 'fl' }, 'Provider', D.seg(provs.map((p) => [p[0], p[1]]), st.prov, (v) => { st.prov = v; st.via = ''; redraw(); }, 'Provider')) : null,
        h('div', { class: 'fl' }, 'How Claude reads it', D.seg(VIAS.map((v) => [v[0], v[1]]), via, (v) => { st.via = v; redraw(); }, 'How Claude reads it'), h('span', { class: 'fh', id: 'acc-via-d', text: (VIAS.find((v) => v[0] === via) || VIAS[0])[2] })),
        S.spaces.length ? h('label', { class: 'fl' }, 'Space', D.select(S.spaces.map((s) => s.id), st.area, (v) => { st.area = v; }, { id: 'acc-space', aria: 'Space' }), h('span', { class: 'fh', text: 'Its mail and tasks start in this space.' })) : null,
        !old ? null : h('label', { class: 'fl' }, 'Box id', h('input', { type: 'text', class: 'in', value: old.id, disabled: '', 'aria-label': 'Box id' }), h('span', { class: 'fh', text: 'Claude files this account\'s mail under this id. It never changes.' }))),
      h('div', { class: 'dlg-f' }, old ? null : D.btn('Back', () => { st.kind = ''; redraw(); }, { icon: 'left' }), D.btn('Cancel', close), ((bt) => { bt.addEventListener('pointerdown', () => { st.hold = 1; }); return bt; })(D.btn(old ? 'Save' : 'Add account', save, { cls: 'pr', id: 'acc-save' }))));
    }, 'dlg lg');
  };

  const status = (a) => { const s = (S.review && S.review.sources && S.review.sources[a.id]) || null; if (a.on === false) return ['Off', '']; if (s && s.read_to) return ['Read ' + D.shortD(D.dayOf(s.read_to)) + ' ' + D.hmOf(s.read_to), s.state && s.state !== 'ok' ? 'warn' : 'ok']; return [S.mode === 'claude' ? 'Not read yet' : a.via === 'file' ? 'Waits for an update file' : 'Waits for Claude', 'idle']; };
  const card = (a) => { const k = kindOf(a.kind), [st, cls] = status(a), own = !a.proc;
    const toggle = own ? D.toggle(a.on !== false, (on) => saveOwn(ownList().map((x) => (x.id === a.id ? Object.assign({}, x, { on }) : x)), on ? a.label + ' is on' : a.label + ' is off. Claude stops reading it once told.'), (a.on === false ? 'Turn on ' : 'Turn off ') + a.label) : null;
    return h('div', { class: 'acct' + (a.on === false ? ' off' : ''), 'data-acc': a.id }, h('span', { class: 'acc-i' }, ic(k[2])),
      h('div', { class: 'acc-b' }, h('b', { text: a.label }), h('span', { class: 'd', text: [a.address, a.prov ? provName(a.prov) : '', viaName(a.via), a.area].filter(Boolean).join(' · ') }), a.proc ? h('span', { class: 'd', text: 'Set by your refresh procedure. Ask Claude to change it.' }) : null),
      h('span', { class: 'acc-s ' + cls, text: st }),
      h('div', { class: 'acc-a' }, D.btn('How to connect', () => D.accountHow(a), { cls: 'sm', icon: 'link', aria: 'How to connect ' + a.label }), own ? D.btn('Change', () => D.accountDialog(a), { cls: 'sm gh', icon: 'note', aria: 'Change ' + a.label }) : null,
        own ? h('button', { type: 'button', class: 'btn sm gh ico', title: 'Remove', 'aria-label': 'Remove ' + a.label, on: { click: () => D.ask('Remove ' + a.label + '?', 'It leaves this list. Mail already filed under it stays. Tell Claude to stop reading it, too.', 'Remove', () => saveOwn(ownList().filter((x) => x.id !== a.id), a.label + ' removed')) } }, ic('trash', 'sm')) : null, toggle)); };

  /* the Settings section */
  D.accountsSection = function () {
    const list = D.accounts();
    return [h('p', { class: 'set-lead', text: 'The mailboxes, Slack and calendars DueDesk follows. DueDesk never signs in to them and never keeps a password: Claude reads each one through a connector or a mail tool that you set up, and DueDesk shows what it files.' }),
      list.length ? h('div', { class: 'accs' }, list.map(card)) : D.empty('No accounts yet', 'Add your work mail, personal mail, school mail, Slack or a calendar. Each gets its own name, space and slicer.'),
      h('div', { class: 'set-a' }, D.btn('Add an account', () => D.accountDialog(), { cls: 'pr', icon: 'plus', id: 'acc-add' }))];
  };
})();

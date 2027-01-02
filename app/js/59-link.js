/* DueDesk on an Android phone, linked to the DueDesk its owner already has inside Claude.
   There is one copy of the tasks: the one inside Claude. No app outside Claude can read its data, so a linked phone does not copy it. The phone
   keeps the address of that page and opens it in the phone's own browser, as a tab that belongs to this app (MainActivity.openTab).
   Nothing is merged, so nothing can be doubled or lost. What was typed into this phone before stays in it, put aside, until the link is stopped.
   P.link      the address, cleaned by D.linkFind; '' = not linked. It is a setting of this phone, so a backup never carries it
   P.linkMoved the day the phone's own tasks were saved for the page, or 'hidden' */
(function () {
  'use strict';
  const D = window.D, S = D.store, P = D.prefs, { h, ic, plural } = D;
  const X = (close) => h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'));
  const row = (t, d, c) => h('div', { class: 'set-row' }, h('div', null, h('b', { text: t }), h('span', { class: 'd' }, d)), h('div', { class: 'ctl' }, c));

  /* ---------- the address ----------
     Takes the first claude.ai address of an artifact out of any text. Everything after the path is dropped: a page needs none of it.
     why: 'empty', 'none' (no Claude address), 'claude' (a Claude address of something else, such as a chat) */
  const PAGE = /^\/(?:[a-z-]+\/){0,2}artifacts?\/[A-Za-z0-9_-]{6,}\/?$/;
  D.linkFind = function (text) {
    const s = String(text == null ? '' : text).trim(); if (!s) return { url: '', why: 'empty' };
    let claude = false;
    for (const raw of s.split(/\s+/)) {
      /* typed or copied without its beginning: claude.ai/... is meant */
      const m = /https?:\/\/.*/i.exec(raw) || /(?:^|[(<"'])((?:www\.)?claude\.ai\/.*)/i.exec(raw); if (!m) continue; let u = null;
      try { u = new URL((m[1] ? 'https://' + m[1] : m[0]).replace(/[.,;:!?)\]>"'\u201d\u2019]+$/, '')); } catch (e) { continue; }
      if (!/^(www\.)?claude\.ai$/.test(u.hostname) || u.username || u.password || u.port) continue;
      if (PAGE.test(u.pathname)) return { url: 'https://claude.ai' + u.pathname.replace(/\/$/, ''), why: '' };
      claude = true;
    }
    return { url: '', why: claude ? 'claude' : 'none' };
  };

  /* ---------- where it applies: only the Android app, from the version whose bridge can open a tab ---------- */
  const H = () => { const x = D.host(); return x && typeof x.openTab === 'function' ? x : null; };
  D.canLink = () => S.mode === 'local' && !!H();
  /* a phone that keeps its tasks in step with Claude (61-sync.js) shows them in its own screens; the link is then only a way to open the page */
  D.linked = () => (P.link && !P.sync && D.canLink() ? D.linkFind(P.link).url : '');
  D.linkOpen = function () { const u = D.linked(); if (!u) return false; let ok = false; try { ok = !!H().openTab(u); } catch (e) { ok = false; } if (!ok) D.toast('No browser on this phone could open the link.', null, true); return ok; };
  /* tasks that live only in this phone, sample data left out */
  const own = () => S.tasks.filter((t) => !D.isDemo('tasks', t)).length;

  /* ---------- the window where the link goes in ---------- */
  const SAY = { none: 'That is not a link to Claude. The link of your DueDesk starts with https://claude.ai/', claude: 'That is a Claude link, but not the link of a DueDesk page. Open your DueDesk in Claude and copy its link: it has the word "artifact" in it.' };
  /* o.url: a link that came from outside, already filled in. o.first: opened from the first questions, so Cancel goes back to them */
  D.linkDialog = function (o) {
    o = o || {}; const was = D.linked(); let done = false;
    D.dialog((box, close) => {
      const msg = h('p', { class: 'link-msg', id: 'link-msg', role: 'status' }), go = D.btn(was ? 'Use this link' : 'Link this phone', () => use(), { cls: 'pr', icon: 'link', id: 'link-go' });
      const inp = h('input', { type: 'text', class: 'in', id: 'link-url', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://claude.ai/\u2026', value: o.url || '', 'aria-label': 'The link of your DueDesk', on: { input: () => check(), keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); use(); } } } });
      const check = () => { const r = D.linkFind(inp.value), ok = !!r.url; go.disabled = !ok; msg.dataset.tone = ok ? 'ok' : r.why === 'empty' ? '' : 'warn'; msg.textContent = ok ? (inp.value.trim() === r.url ? 'This is a DueDesk link.' : 'Found the link: ' + r.url) : SAY[r.why] || ''; return r.url; };
      const use = () => { const url = check(); if (!url) return; done = true; D.savePrefs({ link: url, linkAt: D.TODAY }); close(); D.linkHome(); D.toast('Linked. Opening your DueDesk.'); D.linkOpen(); };
      const paste = () => { let t = ''; try { t = String(H().clip() || ''); } catch (e) { t = ''; } if (!t.trim()) { D.toast('Nothing to paste. Copy the link first.', null, true); return; } inp.value = t.trim().slice(0, 2000); check(); };
      box.append(h('div', { class: 'dlg-h' }, h('h2', { text: was ? 'Change the link' : 'Link this phone to your DueDesk in Claude' }), X(close)),
        h('div', { class: 'dlg-b' },
          h('ol', { class: 'acc-steps' }, h('li', { text: 'Open your DueDesk in Claude in a browser, on your computer or on this phone.' }), h('li', { text: 'Copy the address at the top of the browser. It starts with https://claude.ai/' }), h('li', { text: 'Paste it here.' })),
          h('div', { class: 'say' }, inp, typeof H().clip === 'function' ? D.btn('Paste', paste, { icon: 'copy', id: 'link-paste' }) : null), msg),
        h('div', { class: 'dlg-f' }, D.btn('Cancel', close), go));
      check();
    });
    const end = D.ui.dlgEnd; D.ui.dlgEnd = () => { if (end) end(); if (!done && o.first && !D.linked()) setTimeout(D.onboard, 0); };
  };

  /* ---------- the screen of a linked phone ---------- */
  const short = (u) => { const x = u.replace(/^https:\/\//, ''); return x.length > 34 ? x.slice(0, 20) + '\u2026' + x.slice(-10) : x; };
  D.linkHome = function () {
    const root = document.documentElement, url = D.linked(); let el = document.getElementById('linkhome');
    if (!url) { if (el) el.remove(); delete root.dataset.linked; return; }
    if (!el) { el = h('section', { id: 'linkhome', class: 'linkhome', 'aria-label': 'Linked to DueDesk in Claude' }); document.body.append(el); }
    root.dataset.linked = '1'; const sync = D.canSync && D.canSync(), n = own(), up = D.updPending ? D.updPending() : null, at = el.scrollTop; el.textContent = '';
    D.put(el, h('div', { class: 'linkhome-in' },
      h('div', { class: 'linkhome-l', 'aria-hidden': 'true' }, D.logo(56, { stone: 'var(--accent)' })),
      h('h1', { text: sync ? 'Use DueDesk like any other app' : 'This phone is linked to your DueDesk in Claude' }),
      h('p', { text: sync ? 'This app can now show your Claude tasks in its own screens, also without internet. A tick here is a tick there.' : 'Your tasks are kept in Claude. This app opens them, so you see the same tasks here and on your computer.' }),
      sync ? D.btn('Use my Claude tasks', () => D.syncDialogGo(), { cls: 'pr big', icon: 'check', id: 'link-sync' }) : null,
      up ? h('div', { class: 'note-c hint', id: 'link-upd' }, h('small', { text: 'A new version of this app is out' }), h('p', { text: 'Version ' + up.version + '. It takes a minute, and your link stays.' }), h('div', { class: 'set-a' }, D.btn('Update', () => D.updDialog(), { cls: 'pr', icon: 'download', id: 'link-upd-go' }), D.btn('Not now', () => { D.savePrefs({ updHide: up.version }); D.linkHome(); }, { cls: 'gh' }))) : null,
      D.btn(sync ? 'Open my DueDesk in the browser' : 'Open my DueDesk', () => D.linkOpen(), { cls: sync ? 'big' : 'pr big', icon: 'out', id: 'link-open' }),
      h('p', { class: 'set-p3', text: 'It opens in your browser, inside this app, and needs the internet. The first time, sign in to Claude with the account you use on your computer.' }),
      n && !P.linkMoved ? h('div', { class: 'note-c', id: 'link-own' }, h('small', { text: plural(n, 'task') + (n === 1 ? ' is' : ' are') + ' kept on this phone' }), h('p', { text: 'They were here before the link, and stay put aside. Not in your DueDesk in Claude yet? Save them to a file and add it there. Nothing is doubled.' }), h('div', { class: 'set-a' }, D.btn('Save them to a file', () => move(), { icon: 'save', id: 'link-save' }), D.btn('Hide this', () => { D.savePrefs({ linkMoved: 'hidden' }); D.linkHome(); }, { cls: 'gh', id: 'link-hide' }))) : null,
      h('p', { class: 'linkhome-u' }, 'Linked to ', h('span', { class: 'num', title: url, text: short(url) }), ' ', h('button', { type: 'button', class: 'lk', id: 'link-change', text: 'Change the link', on: { click: () => D.linkDialog({ url }) } })),
      up ? null : D.updRow(),
      h('div', { class: 'linkhome-f' }, h('button', { type: 'button', class: 'lk', id: 'link-help', text: 'Trouble opening it?', on: { click: help } }), h('button', { type: 'button', class: 'lk', id: 'link-stop', text: 'Stop using the link', on: { click: () => D.linkStop() } }))));
    el.scrollTop = at;
  };
  const help = () => D.dialog((box, close) => box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Trouble opening it?' }), X(close)),
    h('div', { class: 'dlg-b' }, [['It says there is no internet', 'Connect the phone, come back here and press Open my DueDesk.'], ['It asks you to sign in', 'Sign in to Claude with the same account as on your computer. You do this once.'], ['It says the page cannot be found', 'You are signed in to another Claude account, or the link is not the one of your DueDesk. Sign in with the right account, or press Change the link.'], ['Nothing opens', 'This phone has no browser that can open the link. Install Chrome, then try again.'], ['Is it private?', D.canSync && D.canSync() ? 'Yes. Your tasks are in Claude, and your browser shows them. This app can read them only after you press Use my Claude tasks, through one Google Sheet in your own Google Drive.' : 'Yes. Your tasks are in Claude. This app opens them in your browser and cannot read them.']].map(([t, d]) => h('div', { class: 'link-q' }, h('b', { text: t }), h('p', { text: d })))),
    h('div', { class: 'dlg-f' }, D.btn('Close', close, { cls: 'pr' }))));

  /* ---------- the phone's own tasks, as one file for the page ---------- */
  const move = async () => {
    const name = 'duedesk-phone-' + D.TODAY + '.json'; let ok = false;
    try { ok = await D.saveFile(name, JSON.stringify(await D.exportAll({ noDemo: true }))); } catch (e) { console.error(e); D.toast('The file could not be made.', null, true); }
    if (!ok) return; D.savePrefs({ linkMoved: D.TODAY }); D.linkHome();
    D.dialog((box, close) => box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Now add the file to your DueDesk in Claude' }), X(close)),
      h('div', { class: 'dlg-b' }, h('ol', { class: 'acc-steps' }, h('li', { text: 'Press Open my DueDesk.' }), h('li', { text: 'There, open Settings, then Data and backup.' }), h('li', { text: 'Press Choose a file and pick ' + name + '.' }), h('li', { text: 'Press Import. What is already there stays, and nothing is doubled.' }))),
      h('div', { class: 'dlg-f' }, D.btn('Close', close), D.btn('Open my DueDesk', () => { close(); D.linkOpen(); }, { cls: 'pr', icon: 'out' }))));
  };

  /* ---------- back to a DueDesk that lives on the phone ---------- */
  D.linkStop = function () {
    const n = own(); D.ask('Stop using the link?', 'This app will no longer open your DueDesk in Claude. Nothing in Claude is changed or deleted. ' + (n ? 'The phone goes back to its own copy, with ' + (n === 1 ? 'the task' : 'the ' + n + ' tasks') + ' it had.' : 'The phone goes back to its own copy, which has no tasks of yours.'), 'Stop using the link', () => {
      D.savePrefs({ link: '', linkAt: '', linkMoved: '' }); D.linkHome(); D.runRoutines(); D.render(); D.toast('The link is off.'); if (!S.ws.setupDone && !S.tasks.length) setTimeout(D.onboard, 0); });
  };

  /* ---------- the start of the app, and a link that comes from outside (duedesk://link) ---------- */
  /* It is never used without a question: anybody can make a link. True when it opened the window */
  const outside = () => { const x = H(); if (!x || typeof x.takeLink !== 'function') return false; let t = ''; try { t = String(x.takeLink() || ''); } catch (e) { t = ''; } if (!t) return false;
    const r = D.linkFind(t); if (!r.url) { D.toast('That is not the link of a DueDesk in Claude.', null, true); return false; }
    if (r.url === D.linked()) { D.linkOpen(); return true; } D.linkDialog({ url: r.url, first: !D.linked() && !S.ws.setupDone && !S.tasks.length }); return true; };
  D.hostLink = () => { if (S.ready && S.mode === 'local') outside(); };
  /* Android can end this app while its own file window is open. What was chosen there then waits for the page that starts afterwards */
  const late = () => { let t = {}; try { t = JSON.parse(H().late() || '{}'); } catch (e) { return false; }
    if ('saved' in t) D.hostSaved(!!t.saved); else if ('image' in t) D.hostImage(); else if ('import' in t) { D.hostImport(t.import); return true; } return false; };
  D.linkBoot = function () {
    const url = D.linked(); if (url) D.linkHome(); if (D.updBoot) D.updBoot();
    if (late() || outside() || (D.syncResume && D.syncResume())) return;
    if (!url) { if (!P.sync && !S.ws.setupDone && !S.tasks.length) setTimeout(D.onboard, 0); return; }
    /* Android sometimes ends this app while its tab is open, and starts it again when the tab is closed: then the tab must not open again by itself */
    let fresh = true; try { fresh = typeof H().fresh !== 'function' || !!H().fresh(); } catch (e) { fresh = true; }
    if (fresh && !(D.updPending && D.updPending()) && !(D.canSync && D.canSync())) D.linkOpen();
  };
  D.onData(() => { if (D.linked()) D.linkHome(); });

  /* ---------- where the rest of the app offers it ---------- */
  D.linkBox = () => (D.canSync && D.canSync() ? D.syncBox() : D.canLink() ? h('div', { class: 'note-c hint', id: 'ob-linkbox' }, h('small', { text: 'Already use DueDesk inside Claude?' }), h('p', { text: 'Then there is nothing to set up here. Link this phone to it, and this app opens the same tasks you see on your computer.' }), D.btn('Link to my DueDesk in Claude', () => D.linkDialog({ first: true }), { cls: 'pr', icon: 'link', id: 'ob-link' })) : null);
  D.linkRow = () => (D.canSync && D.canSync() ? D.syncRows() : D.canLink() ? row('Already have DueDesk inside Claude?', 'Link this phone to it. The app then opens the same tasks you see on your computer, and this copy is put aside.', D.btn('Link to my DueDesk in Claude', () => D.linkDialog(), { icon: 'link', id: 'set-link' })) : null);
  /* inside Claude: the link of this page, to carry to the phone. The page cannot see its own address; Claude wrote it into config/app at the setup */
  D.linkShare = function () {
    if (S.mcp && S.own && D.phoneRows) return D.phoneRows();
    const url = D.linkFind(S.app && S.app.link).url, text = 'Get the DueDesk app: on your phone, open ' + D.fileUrl('DueDesk.apk') + ' and open the file it downloads. Press "Link to my DueDesk in Claude" in the app. ';
    if (!url) return row('Android phone', D.withLink(text + 'Then paste the address of this page. Copy it from the top of your browser: it starts with https://claude.ai/'), null);
    const inp = h('input', { type: 'text', class: 'in', id: 'link-val', readonly: '', value: url, 'aria-label': 'The link of this DueDesk', on: { focus: (e) => e.target.select() } });
    const copy = () => { const done = () => D.toast('Copied. Paste it in the app on your phone.'), hand = () => { inp.focus(); inp.select(); try { if (document.execCommand('copy')) { done(); return; } } catch (e) { /* by hand */ } D.toast('Select the link and copy it.'); }; if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, hand); else hand(); };
    const phone = /Android/i.test(navigator.userAgent || '');
    return h('div', { class: 'set-row stack' }, h('div', null, h('b', { text: 'Android phone' }), h('span', { class: 'd' }, D.withLink(text + 'Then paste this link. The app opens this DueDesk, with the same tasks. If the app has no such button, open this page in the browser of that phone and press "Link the app on this phone" here.'))),
      h('div', { class: 'ctl' }, h('div', { class: 'say' }, inp, D.btn('Copy the link', copy, { icon: 'copy', id: 'link-copy' })),
        phone ? h('div', { class: 'say-app' }, h('a', { class: 'btn pr', id: 'link-app', href: 'duedesk://link?u=' + encodeURIComponent(url), target: '_blank', rel: 'noopener' }, ic('link', 'sm'), h('span', { text: 'Link the app on this phone' })), h('span', { class: 'fh', text: 'Nothing happens? Copy the link and paste it in the app.' })) : null));
  };
})();

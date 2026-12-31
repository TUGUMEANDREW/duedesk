/* The Android app keeps itself up to date (55-settings.js has the row on About, and the same check for browsers and Windows).
   The screens of the app stay offline. Only a small part in Java (Updater.java) goes online, only to GitHub, and only for two things: the number of
   the newest version, and its file. This file says when, and shows how it goes; Android itself asks before anything is installed.
   P.updAuto  look once a day when the app starts    P.updHide  a version answered with "Not now"    P.updWas  the version before the last update
   Java answers through D.hostUpd(what, a, b): a word from a fixed list and two numbers, never text from the internet. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, arr } = D;
  const H = () => { const x = D.host(); return x && typeof x.updCheck === 'function' ? x : null; };
  D.updApp = () => S.mode === 'local' && !!H();
  const info = () => { try { const x = JSON.parse(String(H().appInfo() || '{}')); return x && typeof x === 'object' ? x : {}; } catch (e) { return {}; } };
  const redraw = () => { D.render(); if (D.linked && D.linked()) D.linkHome(); };

  /* the file to fetch: the app by itself when the release has it, else the zip with the app inside. Only a file of our own releases counts */
  D.updFile = function (rel) {
    const from = ('https://github.com/' + D.REPO + '/releases/download/').toLowerCase(), good = (a) => a && String(a.url || '').toLowerCase().indexOf(from) === 0, files = arr(rel && rel.files).filter(good);
    return files.find((a) => /\.apk$/i.test(a.name)) || files.find((a) => /^duedesk-[\d.]+\.zip$/i.test(a.name)) || files.find((a) => /\.zip$/i.test(a.name)) || null;
  };
  const newer = (r) => !!r && D.verCmp(r.version, D.VERSION) > 0;
  D.updPending = () => { if (!D.updApp()) return null; const r = D.updRelease(); return newer(r) && P.updHide !== r.version ? r : null; };
  /* the file is on the phone, checked, and only has to be installed */
  const ready = () => { const i = info(); return Number(i.ready) > Number(i.code); };

  /* ---------- asking for the newest version ---------- */
  const WHY = { 1: 'net', 2: 'none', 3: 'busy', 4: 'net' };
  D.appCheck = () => { try { H().updCheck(D.REPO); return true; } catch (e) { return false; } };
  D.updBoot = function () {
    if (!D.updApp()) return;
    if (P.updWas && D.verCmp(D.VERSION, P.updWas) > 0) { D.savePrefs({ updWas: '', updHide: '' }); setTimeout(() => D.toast('DueDesk was updated to ' + D.VERSION + '.'), 600); }
    const r = D.updRelease(), old = !r || !(Date.now() - Date.parse(r.checked_at || 0) < 24 * 36e5); if (P.updAuto !== false && old) D.updCheck(true);
  };

  /* ---------- the window: one window, its words follow what is going on ---------- */
  let U = { st: 'start', got: 0, all: 0, n: 0 }, box = null;
  const FAIL = {
    1: ['The download stopped. Check the connection and try again.', 'again'], 2: ['There is not enough free space on this phone. About 30 MB is needed.', 'again'],
    3: ['The downloaded file is not a DueDesk app, so nothing was installed.', 'page'], 4: ['The downloaded file was not made by the makers of your DueDesk, so it was not installed. Nothing on this phone changed.', ''],
    5: ['The file on GitHub is not newer than the DueDesk on this phone.', ''], 7: ['The file is far larger than a DueDesk should be, so the download was stopped.', ''], 8: ['Android could not open its installer. You can also get the file yourself and open it.', 'page'],
  };
  const mb = (kb) => (kb / 1024).toFixed(1).replace(/\.0$/, '');
  const get = () => { const f = D.updFile(D.updRelease()); if (!f) { set('nofile'); return; } U.got = 0; U.all = Math.round((Number(f.size) || 0) / 1024); set('down'); try { H().updGet(f.url); } catch (e) { U.n = 1; set('fail'); } };
  /* before Android asks: the version now in use is noted, so the next start can say that the update went in */
  const install = () => { if (info().allowed === false) { set('allow'); return; } D.savePrefs({ updWas: D.VERSION }); set('install'); try { H().updInstall(); } catch (e) { U.n = 8; set('fail'); } };
  const page = () => h('a', { class: 'btn', id: 'upd-go', href: D.updUrl(D.updRelease()), target: '_blank', rel: 'noopener noreferrer' }, ic('out', 'sm'), h('span', { text: 'Open the release page' }));
  const paint = () => {
    if (!box || !box.isConnected) return; const rel = D.updRelease() || { version: '' }, f = D.updFile(rel), close = D.closeDlg, p = (t, id) => h('p', { id: id || null, text: t }); let title = 'Update to DueDesk ' + rel.version, body = [], foot = [];
    const later = D.btn('Not now', close, { cls: 'gh' }), done = D.btn('Close', close, { cls: 'pr' }), again = D.btn('Try again', get, { cls: 'pr', icon: 'reset', id: 'upd-again' }), put = (label, id) => D.btn(label, install, { cls: 'pr', icon: 'download', id });
    if (U.st === 'nofile') { body = [p('This release has no app file for Android.')]; foot = [D.btn('Close', close), page()]; }
    else if (U.st === 'down') { body = [p('Downloading: ' + mb(U.got) + (U.all ? ' of ' + mb(U.all) : '') + ' MB', 'upd-say'), h('div', { class: 'prog', id: 'upd-bar' }, h('i', { style: 'width:' + (U.all ? Math.min(100, Math.round((U.got / U.all) * 100)) : 0) + '%' }))]; foot = [D.btn('Cancel', () => { try { H().updStop(); } catch (e) { /* it ends by itself */ } U.st = 'start'; close(); }, { id: 'upd-stop' })]; }
    else if (U.st === 'test') body = [p('Checking the file.', 'upd-say')];
    else if (U.st === 'allow' || U.st === 'still') { title = 'One thing first'; body = [p(U.st === 'still' ? 'It is still switched off. On the next screen, switch on "Allow from this source", then press Back.' : 'Android asks this once: may DueDesk install its own update? On the next screen, switch on "Allow from this source", then press Back.', 'upd-say'), h('p', { class: 'set-p3', text: 'If DueDesk closes when you do that, open it again: the new version is already on this phone.' })]; foot = [later, D.btn('Open the setting', () => { try { H().updAllow(); } catch (e) { U.n = 8; set('fail'); } }, { cls: 'pr', icon: 'out', id: 'upd-allow' })]; }
    else if (U.st === 'install') { body = [p('Android now asks whether to update DueDesk. Press Update. On older phones the button says Install.', 'upd-say'), h('p', { class: 'set-p3', text: 'DueDesk closes while it is put in. Then open it again.' })]; foot = [D.btn('Show it again', install, { id: 'upd-again' })]; }
    else if (U.st === 'back') { body = [p('The new version is not installed yet, and your DueDesk is unchanged. Press Install it to try once more.', 'upd-say'), h('p', { class: 'set-p3', text: 'Does it keep failing? Get the file from the release page and open it on this phone. Never remove DueDesk first: that would delete the tasks kept on this phone.' })]; foot = [page(), put('Install it', 'upd-install')]; }
    else if (U.st === 'fail') { const F = FAIL[U.n] || FAIL[1]; body = [p(F[0], 'upd-say')]; foot = F[1] === 'again' ? [later, again] : F[1] === 'page' ? [D.btn('Close', close), page()] : [done]; }
    else if (ready()) { body = [p('The new version is on this phone and checked. Android asks you once more before it goes in. Your tasks and settings stay.', 'upd-say')]; foot = [later, put('Install it', 'upd-install')]; }
    else { body = [p('You have ' + D.VERSION + '.' + (rel.published ? ' Version ' + rel.version + ' came out on ' + D.fullD(D.dayOf(rel.published)) + '.' : '')), p('The app downloads the new version from GitHub' + (f && f.size ? ' (' + Math.max(1, Math.round(f.size / 1048576)) + ' MB)' : '') + ' and checks that it is the real DueDesk. Then Android asks you to install it. Your tasks and settings stay.', 'upd-say')]; foot = [later, D.btn('Download and install', get, { cls: 'pr', icon: 'download', id: 'upd-get' })]; }
    box.textContent = ''; D.put(box, [h('div', { class: 'dlg-h' }, h('h2', { text: title })), h('div', { class: 'dlg-b' }, body), foot.length ? h('div', { class: 'dlg-f' }, foot) : null]);
  };
  const set = (st) => { U.st = st; paint(); };
  D.updAppDialog = function () { if (!['down', 'test'].includes(U.st)) U = { st: 'start', got: 0, all: 0, n: 0 }; D.dialog((b) => { box = b; }, 'dlg'); ui.dlgBuild = null; paint(); };

  /* ---------- what Java reports ---------- */
  D.hostUpd = function (what, a, b) {
    a = Number(a) || 0; b = Number(b) || 0; const open = box && box.isConnected;
    if (what === 'rel') { let j = null; if (a === 200) { try { j = JSON.parse(String(H().takeRel() || '')); } catch (e) { j = null; } } D.updAnswer(j, j ? '' : WHY[b] || 'net'); redraw(); return; }
    if (what === 'down') { if (U.st === 'start') return; /* the last word of a download that was called off */ U.got = a; if (b > 0) U.all = b; if (U.st === 'down' && open) { const s = document.getElementById('upd-say'), i = document.querySelector('#upd-bar i'); if (s && i) { s.textContent = 'Downloading: ' + mb(U.got) + (U.all ? ' of ' + mb(U.all) : '') + ' MB'; i.style.width = (U.all ? Math.min(100, Math.round((U.got / U.all) * 100)) : 0) + '%'; return; } } set('down'); return; }
    if (what === 'test') { set('test'); return; }
    if (what === 'ready') { if (open) install(); else { U.st = 'start'; redraw(); } return; }
    if (what === 'fail') { if (a === 6) { U.st = 'start'; if (open) D.closeDlg(); return; } U.n = a; set('fail'); return; }
    if (what === 'allow') { if (a) install(); else set('still'); return; }
    if (what === 'back') { D.savePrefs({ updWas: '' }); set('back'); redraw(); }
  };

  /* ---------- on Today, and under the row on About ---------- */
  D.updateNudge = function () {
    const r = D.updPending(); if (!r) return null;
    return h('div', { class: 'strip', id: 'upd-strip' }, ic('download', 'sm'), h('span', null, h('b', { text: 'DueDesk ' + r.version + ' is out. ' }), 'Your tasks stay as they are.'), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'lk', text: 'Update', on: { click: () => D.updDialog() } }), h('button', { type: 'button', class: 'act', title: 'Not now', 'aria-label': 'Hide this', on: { click: () => { D.savePrefs({ updHide: r.version }); D.render(); } } }, ic('x', 'sm')));
  };
  D.updAutoRow = () => (D.updApp() ? h('div', { class: 'set-row tg' }, h('div', null, h('b', { text: 'Look for a new version once a day' }), h('span', { class: 'd', text: 'When the app starts, it asks github.com for the number of the newest version. Nothing about you or your tasks is sent.' })), h('div', { class: 'ctl' }, D.toggle(P.updAuto !== false, (v) => { D.savePrefs({ updAuto: v }); redraw(); }, 'Look for a new version once a day'))) : null);
  D.updReady = () => D.updApp() && ready();
})();

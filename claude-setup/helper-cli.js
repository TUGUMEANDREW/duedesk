/* DueDesk helper: the part of a collection that must not go wrong, done by a script instead of by hand.
   tools/build-helper.mjs puts the merge rules (app/js/05-merge.js, app/js/06-sync-rules.js) in front of this file and writes duedesk-helper.js.
   It reads and writes files only. It never goes online, and it never writes to the tracker: Claude sends the batches it makes. */
const fs = require('fs'), path = require('path');
const { isObj, arr, str, norm, ms } = M.util, YMD = /^\d{4}-\d{2}-\d{2}$/;
const die = (m) => { console.log('STOP: ' + m); process.exit(1); };
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's');

/* ---------- the tracker, from the files db_list saved: one JSON object per line, or one array ---------- */
function readDb(dir) {
  if (!fs.existsSync(dir)) die('the folder ' + dir + ' does not exist');
  const base = {}, ver = {}, seen = []; let read = Infinity; for (const c of M.COLLS) base[c] = {}; /* read: when the first of these lists was saved */
  for (const f of fs.readdirSync(dir).sort()) {
    const c = M.COLLS.find((x) => new RegExp('^' + x + '(-\\d+)?\\.(txt|json|jsonl)$').test(f)); if (!c) continue; if (!seen.includes(c)) seen.push(c); read = Math.min(read, fs.statSync(path.join(dir, f)).mtimeMs);
    const text = fs.readFileSync(path.join(dir, f), 'utf8'), take = (d) => { if (isObj(d) && d.id != null && isObj(d.data)) { const id = String(d.id).split('/').pop(); base[c][id] = d.data; if (d.version) ver[c + '/' + id] = d.version; return true; } if (isObj(d) && d.tooLarge) die(c + '/' + d.id + ' was too large to list. Read it with db_get and add it to ' + f + ' as one line.'); return false; };
    let whole = null; try { whole = JSON.parse(text); } catch (e) { whole = null; }
    if (Array.isArray(whole)) whole.forEach(take); else if (isObj(whole) && !take(whole)) arr(whole.documents || whole.docs).forEach(take);
    else if (!whole) for (const line of text.split('\n')) { const s = line.trim(); if (s[0] !== '{') continue; try { take(JSON.parse(s)); } catch (e) { die('a line in ' + f + ' cannot be read. List ' + c + ' again.'); } }
    const more = /"nextCursor"\s*:\s*"([^"]+)"/.exec(text), n = Number((/-(\d+)\./.exec(f) || [0, 1])[1]); if (more && !fs.existsSync(path.join(dir, c + '-' + (n + 1) + path.extname(f)))) die(c + ' has another page. List it with the cursor and save it as ' + c + '-' + (n + 1) + '.txt.');
  }
  const miss = M.COLLS.filter((c) => !seen.includes(c)); return { base: M.withoutSample(base), ver, miss, read }; /* a collection works as if the sample were not there */
}
const need = (db, list) => { const m = db.miss.filter((c) => list.includes(c)); if (m.length) die('these collections were not listed: ' + m.join(', ') + '. An empty collection still needs its file.'); };

/* ---------- the owner's clock ---------- */
function clock(base, nowArg) {
  const ws = (base.config && base.config.workspace) || {}, now = nowArg ? new Date(nowArg) : new Date(); let tz = ws.tz || 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { tz = 'UTC'; }
  const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now)) p[x.type] = x.value;
  const off = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - now.getTime()) / 60000), a = Math.abs(off), two = (n) => String(n).padStart(2, '0');
  return { tz, today: p.year + '-' + p.month + '-' + p.day, now: p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':' + p.second + (off < 0 ? '-' : '+') + two(Math.floor(a / 60)) + ':' + two(a % 60) };
}
const accounts = (base) => { const cfg = base.config || {}, own = arr(cfg.workspace && cfg.workspace.accounts).filter((a) => a && a.id); return own.concat(arr(cfg.app && cfg.app.mailboxes).filter((b) => b && b.id && !own.some((a) => a.id === b.id))); };
/* two kinds of run: "cloud" reads what Claude connects to by itself, "computer" what DueDesk Mail reads on the owner's computer.
   With no cloud account at all, the computer's run is the only one and reads everything */
const inRun = (base, where) => { const on = accounts(base).filter((a) => a.on !== false), pc = on.filter((a) => a.via === 'computer'); return !where ? on : where === 'computer' ? (pc.length === on.length ? on : pc) : on.filter((a) => a.via !== 'computer'); };
const spaces = (base) => arr(base.config && base.config.workspace && base.config.workspace.spaces).map((s) => s && s.id).filter(Boolean);
const cats = (base) => arr(base.config && base.config.categories && base.config.categories.items).map((c) => c && c.name).filter(Boolean);
const readTo = (base, id) => { const s = base.meta.review && base.meta.review.sources && base.meta.review.sources[id]; let t = s && s.read_to ? s.read_to : ''; for (const m of Object.values(base.mail)) if (m && m.box === id && ms(m.read_to) > ms(t)) t = m.read_to; return t; };
const isOpen = (t) => !t.status || t.status === 'open';

/* ---------- brief: what Claude needs to know before it reads any mail ---------- */
function brief(db, k, where) {
  const b = db.base, L = [], since = b.meta.review && b.meta.review.at, ws = (b.config && b.config.workspace) || {}, say = (s) => L.push(s);
  say('Owner: ' + (ws.owner || 'not named') + '. Now: ' + k.now + ' (' + k.tz + '). Last collection: ' + (since || 'none, this is the first run') + '.');
  if (!ws.setupDone) say('NOTE: the owner has not answered the first questions in DueDesk yet.');
  const col = ws.collect, app = (b.config && b.config.app) || {}; if (col) say('Collect: ' + (str(col.words) || 'at the time in config/workspace.collect') + '.');
  if (where === 'computer' && app.work_now) say('FIRST: the owner pressed Collect now, so the page moved your scheduled task (' + app.work_trigger_id + ') to this minute. Put its usual time back before anything else: ' + (!app.work_now.back || app.work_now.back === 'off' ? 'switch the task off' : 'set its schedule to "' + app.work_now.back + '"') + ', then write work_now: null into config/app.');
  const A = accounts(b), mine = inRun(b, where), rest = A.filter((a) => a.on !== false && !mine.includes(a)), srcs = (b.meta.review && b.meta.review.sources) || {};
  const line = (a) => '- ' + a.id + ': ' + [a.label, a.address, a.prov || a.provider, 'space ' + (a.area || 'by content')].filter(Boolean).join(', ') + (a.kind === 'calendar' ? '' : ' | read from ' + (readTo(b, a.id) || '14 days ago (never read)')) + (a.via === 'computer' ? ' | with DueDesk Mail (mail_check, mail_list, mail_thread, mail_attachment)' : '');
  say('\nACCOUNTS TO READ NOW' + (where ? ' (this is the ' + where + ' run)' : '')); if (!A.length) say('none listed. Read the mail and calendar connectors you have, file mail under box "work" or "personal", and say so in your report.'); else if (!mine.length) say('none for this run.'); mine.forEach((a) => say(line(a)));
  if (rest.length) { say('\nREAD BY THE ' + (where === 'computer' ? 'CLOUD' : 'COMPUTER') + ' RUN, so leave them out here, also in sources:'); rest.forEach((a) => say('- ' + a.id + ': ' + [a.label, a.address].filter(Boolean).join(', ') + ' | ' + (srcs[a.id] && srcs[a.id].read_to ? 'read to ' + srcs[a.id].read_to : 'not read yet'))); }
  const rv0 = b.meta.review || {}, left = [], nameOf = (x) => { const a = A.find((y) => y.id === x); return a ? a.id : ''; };
  for (const [f, w] of [['skipped', 'left out'], ['unreachable', 'not reached']]) for (const x of arr(rv0[f])) { const id = isObj(x) ? str(x.account) : str(x); if (rest.some((a) => a.id === id)) continue; const what = isObj(x) ? [nameOf(id) || id, str(x.what), str(x.why)].filter(Boolean).join(', ') : id; if (what) left.push('- ' + w + ': ' + what); }
  if (left.length) { say('\nLEFT OVER FROM THE LAST RUN. Read it now, or say again why not:'); left.forEach(say); }
  const off = A.filter((a) => a.on === false); if (off.length) say('\nTURNED OFF, do not read: ' + off.map((a) => a.id).join(', ')); if (!where && mine.some((a) => a.via === 'computer') && mine.some((a) => a.via !== 'computer')) say('NOTE: say which run this is: add "--where cloud" or "--where computer".');
  const rv = b.meta.review; if (rv && rv.headline && ms(k.now) - ms(rv.at) < 20 * 36e5) say('\nTHE LAST REVIEW, ' + rv.at + '\nHeadline: ' + str(rv.headline) + '\nRecap: ' + str(rv.recap) + (rest.length ? '\nYours takes its place in DueDesk, so keep in it what is still true.' : ''));
  say('\nSPACES: ' + (spaces(b).join(', ') || 'none') + '\nCATEGORIES: ' + (arr(b.config.categories && b.config.categories.items).map((c) => c.name + (c.about ? ' (' + c.about + ')' : '')).join('; ') || 'none, leave cat out'));
  const rules = arr(b.config.rules && b.config.rules.items).filter((r) => r && !r.paused); say('\nTHE OWNER\'S RULES'); rules.length ? rules.forEach((r) => say('- ' + str(r.text))) : say('none');
  const more = b.config.additions && String(b.config.additions.text || '').trim(); if (more) say('\nTHE OWNER\'S OWN INSTRUCTIONS (config/additions). Follow them in this run. They add to the procedure and win where the two differ, except over "Rules that never bend".\n' + more);
  const msgs = Object.keys(b.inbox).filter((id) => b.inbox[id].status !== 'done' && !b.inbox[id].reply); say('\nMESSAGES WAITING FOR AN ANSWER'); msgs.length ? msgs.forEach((id) => say('- ' + id + ' (' + str(b.inbox[id].at).slice(0, 16) + '): ' + str(b.inbox[id].text))) : say('none');
  const notes = [], did = []; for (const id of Object.keys(b.tasks)) { const t = b.tasks[id]; for (const l of arr(t.log)) if (l && l.by === 'me' && (!since || ms(l.d) > ms(since))) notes.push('- ' + id + ' "' + str(t.title) + '": ' + str(l.t)); if (since && ms(t.me_at) > ms(since)) { const f = isObj(t.mine) ? Object.keys(t.mine).filter((x) => x !== '*' && x !== 'log' && ms(t.mine[x]) > ms(since)) : []; did.push('- ' + id + ' "' + str(t.title) + '": ' + (t.status === 'done' ? 'closed' : t.status === 'dropped' ? 'removed' : f.length ? 'changed ' + f.join(', ') : 'changed')); } }
  say('\nTHE OWNER\'S NOTES SINCE THE LAST RUN'); notes.length ? notes.forEach(say) : say('none'); say('\nWHAT THE OWNER DID SINCE THE LAST RUN (final, do not undo)'); did.length ? did.slice(0, 80).forEach(say) : say('none');
  const row = (id) => { const t = b.tasks[id]; return [id, t.due || 'no date', t.priority || 'Normal', t.kind || 'action', t.cat || '', t.who || '', str(t.title), t.key ? 'key ' + t.key : ''].join(' | '); }, ids = Object.keys(b.tasks);
  const open = ids.filter((id) => isOpen(b.tasks[id])).sort((x, y) => (b.tasks[x].due || '9').localeCompare(b.tasks[y].due || '9')); say('\nOPEN TASKS (' + open.length + '): id | due | priority | kind | category | who | title | key'); open.forEach((id) => say(row(id)));
  const month = new Date(Date.parse(k.today) - 21 * 864e5).toISOString().slice(0, 10), shut = ids.filter((id) => !isOpen(b.tasks[id]) && str(b.tasks[id].closed) >= month && b.tasks[id].source !== 'routine'); say('\nCLOSED IN THE LAST 3 WEEKS (' + shut.length + '), so you do not open them again'); shut.forEach((id) => say(id + ' | ' + b.tasks[id].status + (b.tasks[id].closed_by === 'me' ? ' by the owner' : '') + ' ' + b.tasks[id].closed + ' | ' + str(b.tasks[id].title)));
  const al = Object.keys(b.alerts).filter((id) => b.alerts[id].status !== 'resolved'); if (al.length) { say('\nOPEN ALERTS'); al.forEach((id) => say(id + ' | ' + (b.alerts[id].type || '') + ' | ' + str(b.alerts[id].title))); }
  const upTo = new Date(Date.parse(k.today) + 31 * 864e5).toISOString().slice(0, 10), evs = Object.keys(b.events).filter((id) => { const e = b.events[id]; return e && e.source !== 'mine' && e.status !== 'cancelled' && dayOfEvent(e, k) >= k.today && dayOfEvent(e, k) <= upTo; }).sort((x, y) => (dayOfEvent(b.events[x], k) + str(b.events[x].start)).localeCompare(dayOfEvent(b.events[y], k) + str(b.events[y].start)));
  say('\nEVENTS IN DUEDESK FOR THE NEXT 30 DAYS (' + evs.length + '): id | day | start | calendar | title | task. Compare them with the calendars you read: see "Events that are gone"'); evs.forEach((id) => { const e = b.events[id]; say([id, dayOfEvent(e, k), M.allDay(e) || !str(e.start) ? 'all day' : str(e.start), str(e.cal) || str(e.source) || 'calendar', str(e.title), e.task || ''].join(' | ')); });
  const rts = Object.keys(b.series); if (rts.length) { say('\nROUTINES: name | on or off | who | mail that belongs to it | what the owner wants remembered'); rts.forEach((id) => { const r = b.series[id]; say([str(r.title), r.active ? 'on' : r.suggested ? 'proposed, waiting for the owner' : 'off', str(r.who), str(r.match), M.routineNote(r)].join(' | ')); }); }
  const hd = b.config.holidays; if (hd && arr(hd.items).length) say('\nHOLIDAYS: ' + arr(hd.items).filter((x) => x && x.date >= k.today).length + ' ahead, the last one on ' + arr(hd.items).map((x) => (x && x.date) || '').sort().pop() + ', list looked at on ' + (hd.updated || 'an unknown day') + (str(hd.source) ? ', from ' + str(hd.source) : '') + '.');
  return L.join('\n');
}

/* the day of an event as the owner has it, whatever form its time was stored in */
function dayOfEvent(e, k) { return YMD.test(str(e.date)) ? str(e.date) : M.dayOf(e.start, k.tz); }

/* ---------- the owner's phone: its app and DueDesk meet in one Google Sheet. "phone" brings the owner's changes from there into the tracker, before any mail is
   read; "sheet" leaves what this run found for the phone, in a tab of its own. Claude makes the calls, this only says which ---------- */
const syncOf = (base) => { const s = base.config && base.config.app && base.config.app.sync; return isObj(s) && /^[\w-]{20,}$/.test(str(s.id)) ? s : null; };
/* the answer of get_values as it was saved: the bare answer, or wrapped by the tool or the app */
function readSheet(file) {
  const find = (x, n) => { if (n > 6) return null; if (typeof x === 'string') { const i = x.search(/[[{]/); if (i < 0) return null; for (const e of [x.length, Math.max(x.lastIndexOf('}'), x.lastIndexOf(']')) + 1]) try { return find(JSON.parse(x.slice(i, e)), n + 1); } catch (er) { /* try without the end */ } return null; } if (Array.isArray(x)) { for (const y of x) { const r = find(y, n + 1); if (r) return r; } return null; } if (!isObj(x)) return null; if (Array.isArray(x.values)) return x.values; for (const k of Object.keys(x)) { const r = isObj(x[k]) || Array.isArray(x[k]) || (typeof x[k] === 'string' && /[[{]/.test(x[k])) ? find(x[k], n + 1) : null; if (r) return r; } return null; };
  if (!fs.existsSync(file)) return null; const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), V = find(text, 0) || find(text.slice(text.indexOf('{"') < 0 ? 0 : text.indexOf('{"')), 0); return V && V[0] && V[0][0] === '~path' ? V : null;
}
const SKIP = 'Leave the phone out of this run and go on: DueDesk takes the changes in by itself when the owner opens it.';
function phone(db, file, out, k) {
  const b = db.base, sync = syncOf(b); if (!sync) { console.log('No phone is connected. Go on with the brief.'); return; }
  if (!file) { console.log('A phone is connected. Call the Google Sheets tool get_values with ' + JSON.stringify({ spreadsheetId: sync.id, range: 'docs!A1:' + Y.LAST }) + '\nThe answer is long, so it is saved to a file. Copy that file to db/sheet.txt and run: phone db db/sheet.txt out-phone\nIf you do not hold that tool, or the answer is shown instead of saved: ' + SKIP); return; }
  const V = readSheet(file); if (!V) { console.log('That file does not hold the sheet of the phone. ' + SKIP); return; }
  const ix = Y.index(V), G = (b.meta.deleted && isObj(b.meta.deleted.ids) && b.meta.deleted.ids) || {}, get = (x) => Y.read(x.sum, V[x.n - 1].slice(3)), writes = [], kill = [], said = [], bury = {}, back = []; let bad = 0;
  for (const p of Object.keys(ix.at)) {
    if (Y.DOWN.includes(p) || !Y.travels(p)) continue; const i = p.indexOf('/'), c = p.slice(0, i), id = p.slice(i + 1), L = (b[c] && b[c][id]) || null, r = ix.at[p]; if (L && Y.sumOf(p, { doc: L }) === r.sum) continue;
    let R = get(r); for (const x of ix.twice) if (x.path === p) R = Y.both(p, R, get(x), k.now); if (!R) { bad++; continue; }
    const o = Y.step(p, L, R, { role: 'page', gone: G[p], known: r.page, now: k.now }), name = '"' + str((L || R.doc || {}).title || (L || R.doc || {}).text || '').slice(0, 80) + '"';
    if (o.drop) { kill.push({ op: 'delete', path: p, ifVersion: db.ver[p] }); said.push(p.replace('/', ' ') + ' ' + name + ': deleted'); }
    else if (o.set) { const d = L ? Y.patch(o.set, L) : o.set; if (!Object.keys(d).length) continue; writes.push({ path: p, op: L ? 'merge' : 'set', data: d }); const what = Object.keys(d).filter((f) => !['mine', 'void', 'me_at', 'claude_at', 'cut', 'closed', 'closed_by'].includes(f) && (isObj(d[f]) || Array.isArray(d[f]) || str(d[f]) !== str(L && L[f]))).map((f) => (f === 'log' ? 'note' : f === 'status' ? str(d.status) : f)).join(', '); if (!L || what) said.push(p.replace('/', ' ') + ' ' + name + ': ' + (L ? what : 'typed on the phone')); }
    if (o.bury) bury[o.bury] = (bury[o.bury] || []).concat(Y.names(p, L)); if (o.unbury) back.push(...Y.names(p, R.doc));
  }
  if (kill.length > 40) { console.log('The sheet says that ' + kill.length + ' things were deleted at once. That is not taken over by a run. ' + SKIP); return; }
  let del = b.meta.deleted || {}; for (const t of Object.keys(bury)) del = M.bury(del, bury[t], t); if (back.length) del = M.unbury(del, back); if (Object.keys(bury).length || back.length) writes.push({ path: 'meta/deleted', op: 'set', data: del });
  if (bad) console.log(plural(bad, 'row') + ' of the sheet could not be read and ' + (bad === 1 ? 'was' : 'were') + ' left alone.');
  if (!writes.length && !kill.length) { console.log('Nothing new from the phone. Go on with the brief.'); return; }
  const files = writeOut(out, writes, db.ver, b); if (kill.length) fs.writeFileSync(path.join(out, 'deletes.json'), JSON.stringify(kill, null, 1));
  console.log('The owner did this on the phone. It is their own word:\n  ' + (said.slice(0, 60).join('\n  ') || 'small changes') + (said.length > 60 ? '\n  and ' + (said.length - 60) + ' more' : '') + '\n\nTo write, in order: ' + (files.join(', ') || 'nothing') + (kill.length ? ', then the deletes in ' + path.join(out, 'deletes.json') : '') + '\nThen list the tracker again into db (step 2), and go on with the brief.');
}
function sheet(after, file, out, k) {
  const b = after.base, sync = syncOf(b); if (!sync) { console.log('No phone is connected. Nothing to do.'); return; }
  const late = ['inbox', 'news'].filter((c) => after.miss.includes(c)); if (late.length) console.log('Not listed into the folder of the check: ' + late.join(' and ') + '. Your answers and the newsletters reach the phone only when these are there. List them and run this again.');
  const V = file ? readSheet(file) : null, ix = V ? Y.index(V) : null, from = ms(k.now) - 4 * 864e5, rows = [], long = [], who = 'run ' + k.now;
  for (const c of Y.COLLS) for (const id of Object.keys(b[c] || {})) {
    const p = c + '/' + id, d = b[c][id]; if (!Y.travels(p, { mail: sync.mail !== false })) continue;
    if (ix) { const r = ix.at[p]; if (r && r.sum === Y.sumOf(p, { doc: d })) continue; } else if (!Y.DOWN.includes(p) && Math.max(ms(d.claude_at), ms(d.read_to), Y.last(d), /^(mail|news)$/.test(c) ? ms(str(d.date)) + 864e5 : 0) < from) continue;
    const r = Y.row(p, { doc: d }, who); if (r) rows.push(r); else long.push(p);
  }
  if (long.length) console.log('Too long for the phone, it stays in DueDesk: ' + long.join(', ')); if (!rows.length) { console.log('The phone has everything already. Nothing to do.'); return; }
  const q = (x) => '"' + String(x).replace(/"/g, '""') + '"', head = ['~' + who].concat(Array(Y.PIECES + 2).fill('')), csv = [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); const f = path.resolve(out, 'run.csv'); fs.writeFileSync(f, csv); const sha = require('crypto').createHash('sha256').update(csv).digest('hex');
  console.log(plural(rows.length, 'item') + ' for the phone, in ' + f + ' (' + Math.ceil(csv.length / 1024) + ' KB). Now, with the Google connectors:\n' + [
    'Google Drive create_file ' + JSON.stringify({ title: 'DueDesk run for the phone (can be deleted)', contentMimeType: 'text/csv', base64Content: 'sha256:' + sha.toLowerCase() + ':' + f }) + '. The answer has the id of a new sheet: call it NEW. Never type the content yourself: if the tool does not take a file this way, stop here.',
    'Google Sheets get_spreadsheet for NEW, then for ' + sync.id + ', each with "fields": ["sheets.properties.sheetId", "sheets.properties.title"]. NEW has one tab: its sheetId is N. In the other one note the sheetId of "info" (I) and, if there is one, of "run" (R). Then Google Sheets get_values ' + JSON.stringify({ spreadsheetId: sync.id, range: 'info!A5' }) + '. Does it hold a time later than ' + k.now + ', another collection read the tracker after you and has left everything for the phone: put NEW in the bin and stop here.',
    'Google Sheets copy_sheet_to_another_spreadsheet ' + '{"spreadsheetId": NEW, "sheetId": N, "destinationSpreadsheetId": "' + sync.id + '"}. The answer has the sheetId of the copy: C.',
    'Google Sheets update_spreadsheet ' + '{"spreadsheetId": "' + sync.id + '", "requests": [{"deleteSheet": {"sheetId": R}}, {"updateSheetProperties": {"properties": {"sheetId": C, "title": "run"}, "fields": "title"}}, {"updateCells": {"start": {"sheetId": I, "rowIndex": 4, "columnIndex": 0}, "rows": [{"values": [{"userEnteredValue": {"stringValue": "' + head[0] + '"}}]}], "fields": "userEnteredValue"}}]}. Leave the first request out when there is no "run". All in this one call, so the phone never sees half of it. If this call fails, another collection has changed the tabs in between: do call 2 for ' + sync.id + ' again and then this call once more, with the same C. If you have to stop after the copy was made, delete the tab C with one update_spreadsheet.',
    'Google Drive trash_file for NEW.'].map((x, i) => (i + 1) + '. ' + x).join('\n') + '\nIf a call fails or a tool is missing, stop there, put NEW in the bin if it exists, and go on: the phone gets everything when the owner opens DueDesk.');
}

/* ---------- the update file, checked field by field before it goes anywhere ---------- */
function tidy(up, base, k, where) {
  const src = isObj(up) && isObj(up.data) ? up.data : up, bad = [], data = {}; if (!isObj(src)) die('update.json holds no collections');
  const SP = spaces(base), CT = cats(base), pick = (list, v) => list.find((x) => norm(x) === norm(v)), oneOf = (d, f, list, p) => { if (d[f] === undefined || d[f] === null) return; const h = pick(list, d[f]); if (h) d[f] = h; else { bad.push(p + ': ' + f + ' "' + d[f] + '" is not one of ' + list.join(', ')); delete d[f]; } };
  const date = (d, f, p) => { const v = d[f]; if (v === undefined || v === null || v === '') return; const m = /^(\d{4}-\d{2}-\d{2})(T|$)/.exec(String(v)); if (m && isFinite(Date.parse(m[1])) && new Date(m[1]).toISOString().slice(0, 10) === m[1]) d[f] = m[1]; else { bad.push(p + ': ' + f + ' "' + v + '" is not a date like 2027-01-31'); delete d[f]; } };
  const place = (d, p, isNew) => { if (SP.length && d.area) oneOf(d, 'area', SP, p); if (d.cat) { if (CT.length) oneOf(d, 'cat', CT, p); } if (isNew && !d.area && SP.length) d.area = SP[0]; }, https = (d, f, p) => { if (d[f] && !/^https?:\/\//i.test(d[f])) { bad.push(p + ': ' + f + ' is not a web address'); delete d[f]; } };
  const each = (c, fn) => { if (src[c] === undefined) return; if (!isObj(src[c])) { bad.push(c + ' must be a map of id to document'); return; } data[c] = {}; for (const id of Object.keys(src[c])) { const d = src[c][id], p = c + '/' + id; if (!isObj(d)) { bad.push(p + ' is not a document'); continue; } if (/[/\s]/.test(id)) { bad.push(p + ': an id has no spaces or slashes'); continue; } const x = JSON.parse(JSON.stringify(d)); delete x.id; delete x.mine; delete x.me_at; if (fn(x, id, p, !base[c][id]) !== false) data[c][id] = x; } };
  const log = (d) => { if (d.log !== undefined) d.log = arr(d.log).map((l) => (typeof l === 'string' ? { t: l } : l)).filter((l) => isObj(l) && str(l.t)).map((l) => ({ d: ms(l.d) ? l.d : k.now, t: str(l.t), by: 'claude' })); };
  each('tasks', (d, id, p, isNew) => {
    for (const f of ['pin', 'quad', 'snooze', 'due0']) delete d[f]; if (isNew && !str(d.title)) { bad.push(p + ' is new and has no title'); return false; } if (d.title) d.title = str(d.title).slice(0, 200);
    oneOf(d, 'priority', ['Critical', 'High', 'Normal', 'Low'], p); oneOf(d, 'status', ['open', 'done', 'dropped'], p); oneOf(d, 'kind', ['action', 'reply', 'waiting'], p); place(d, p, isNew); for (const f of ['due', 'opens', 'deadline', 'opened', 'closed']) date(d, f, p); https(d, 'link', p); log(d); for (const f of ['mail']) if (d[f] !== undefined) d[f] = arr(d[f]).map(String);
    if (d.subs !== undefined) d.subs = arr(d.subs).map((x) => (typeof x === 'string' ? { t: x, d: false } : x)).filter((x) => isObj(x) && str(x.t)); if (d.status && d.status !== 'open') { d.closed = d.closed || k.today; d.closed_by = 'claude'; }
    if (isNew) { d.source = ['email', 'slack', 'return', 'routine'].includes(d.source) ? d.source : 'email'; d.status = d.status || 'open'; d.kind = d.kind || 'action'; d.priority = d.priority || 'Normal'; d.opened = d.opened || k.today; } d.claude_at = k.now;
  });
  each('events', (d, id, p, isNew) => { const was = base.events[id]; if (isNew && !str(d.title)) { bad.push(p + ' is new and has no title'); return false; }
    /* a time that cannot be read would show as "All day" without a word */
    for (const f of ['start', 'end']) { const v = str(d[f]); if (!v) continue; const bare = /^\d{1,2}:\d{2}(:\d{2})?$/.test(v), full = M.fullTime('2000-01-01', v); if (!(YMD.test(v) ? isFinite(Date.parse(v)) : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(full) && isFinite(Date.parse(full)))) { bad.push(p + ': ' + f + ' "' + v + '" is not a time like 2027-01-08T12:00:00+03:00'); delete d[f]; } else if (bare && !d.date && !M.dayOf(d.start, k.tz) && !(was && dayOfEvent(was, k))) { bad.push(p + ': ' + f + ' "' + v + '" is a time without its day. Give the event its date, or write the day in front: <day>T' + v.padStart(5, '0')); delete d[f]; } }
    if (d.date !== undefined) date(d, 'date', p); M.placeTimes(d, k.tz, was && dayOfEvent(was, k)); if (isNew && !d.date) { bad.push(p + ' has no date'); return false; }
    oneOf(d, 'status', ['confirmed', 'tentative', 'cancelled'], p); if (d.status === 'cancelled' && was && was.source === 'mine') { bad.push(p + ' was added by the owner, not by a calendar, so it is not yours to cancel'); delete d.status; }
    place(d, p, isNew); https(d, 'link', p); log(d); if (isNew) { d.source = d.source || 'gcal'; if (d.source === 'mine') d.source = 'gcal'; } d.claude_at = k.now; });
  /* A calendar that suddenly shows nothing at all was most likely not read. It cancels nothing, unless the calendar itself marks the entry as cancelled */
  { const cal = (e) => str(e && e.cal) || str(e && e.source) || 'calendar', ups = Object.keys(base.events).filter((id) => { const e = base.events[id]; return e && e.source !== 'mine' && e.status !== 'cancelled' && dayOfEvent(e, k) >= k.today; }), E = data.events || {}, gone = {};
    for (const id of Object.keys(E)) { const sure = E[id].cancelled_in_calendar === true; delete E[id].cancelled_in_calendar; if (E[id].status === 'cancelled' && ups.includes(id) && !sure) (gone[cal(base.events[id])] = gone[cal(base.events[id])] || []).push(id); }
    for (const c of Object.keys(gone)) { const stays = ups.some((id) => cal(base.events[id]) === c && !gone[c].includes(id)) || Object.keys(E).some((id) => !base.events[id] && cal(E[id]) === c && E[id].status !== 'cancelled'); if (stays) continue; for (const id of gone[c]) delete E[id].status; bad.push('events: this would cancel everything that is ahead in "' + c + '" (' + gone[c].join(', ') + '). A calendar that shows nothing cancels nothing: these stay, and say in the review that it came back empty. If the calendar itself shows an entry as cancelled, add "cancelled_in_calendar": true to that one'); } }
  each('alerts', (d, id, p, isNew) => { if (isNew && !str(d.title)) { bad.push(p + ' is new and has no title'); return false; } oneOf(d, 'type', ['phishing', 'payment', 'security', 'data', 'deadline'], p); oneOf(d, 'status', ['open', 'watching', 'resolved'], p); if (d.status === 'resolved' && !isNew) d.resolved_at = ms(d.resolved_at) ? d.resolved_at : k.now; date(d, 'date', p); date(d, 'due', p); place(d, p, isNew); if (isNew) { d.status = 'open'; d.date = d.date || k.today; } d.claude_at = k.now; });
  /* a rhythm the page cannot read would open no task, or one on another day than the owner was shown */
  const rhythm = (d, p, isNew) => { oneOf(d, 'cadence', ['daily', 'weekly', 'monthly', 'custom'], p); for (const [f, a, z] of [['open_dow', 0, 6], ['due_dow', 0, 6], ['open_day', 1, 31], ['due_day', 1, 31], ['lead', 0, 90]]) { if (d[f] === undefined || d[f] === null) continue; const n = d[f] === '' ? NaN : Number(d[f]); if (Number.isInteger(n) && n >= a && n <= z) d[f] = n; else { bad.push(p + ': ' + f + ' "' + d[f] + '" is not a number from ' + a + ' to ' + z); delete d[f]; } }
    if (d.rule !== undefined && !(isObj(d.rule) && ['day', 'week', 'month', 'year'].includes(d.rule.unit))) { bad.push(p + ': rule needs a "unit": day, week, month or year'); delete d.rule; } if (isNew && d.cadence === 'custom' && !d.rule) bad.push(p + ': "custom" needs a "rule"'); };
  each('series', (d, id, p, isNew) => { delete d.active; delete d.next; delete d.since; if (isNew) { if (!str(d.title)) { bad.push(p + ' has no title'); return false; } d.active = false; d.suggested = true; if (/^new-/i.test(str(d.key))) delete d.key; if (!d.key && !/^new-/i.test(id)) d.key = id; } rhythm(d, p, isNew); place(d, p, isNew); });
  const boxes = accounts(base).map((a) => a.id), mine = inRun(base, where).map((a) => a.id), other = accounts(base).filter((a) => a.on !== false).map((a) => a.id).filter((id) => !mine.includes(id));
  each('mail', (d, id, p) => {
    const m = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(id); if (m) { d.date = d.date || m[1]; d.box = d.box || m[2]; } date(d, 'date', p); if (!d.box || !d.date) { bad.push(p + ' needs box and date'); return false; } if (id !== d.date + '_' + d.box) { bad.push(p + ': its id must be ' + d.date + '_' + d.box); return false; }
    if (boxes.length && !boxes.includes(d.box) && d.box !== 'slack') bad.push(p + ': there is no account "' + d.box + '". Use one of ' + boxes.join(', ')); if (other.includes(d.box)) { bad.push(p + ': "' + d.box + '" is read by the other run, so it was left out'); return false; }
    if (ms(d.read_to) > ms(k.now) + 6e5) { bad.push(p + ': read_to is in the future'); delete d.read_to; }
    d.rows = arr(d.rows).filter(isObj).map((r, i) => { const x = Object.assign({}, r), q = p + ' row ' + (i + 1); delete x.mine; x.id = str(x.id) || id + '#' + (i + 1); if (!str(x.subject) && !str(x.summary)) bad.push(q + ' has no subject and no summary'); oneOf(x, 'kind', ['people', 'mine', 'auto', 'phish'], q); oneOf(x, 'dir', ['in', 'out', 'both'], q); oneOf(x, 'priority', ['Critical', 'High', 'Normal', 'Low'], q); if (x.area && SP.length) oneOf(x, 'area', SP, q);
      if (x.task && !base.tasks[x.task] && !(isObj(src.tasks) && src.tasks[x.task])) { bad.push(q + ' points at ' + x.task + ', which does not exist'); delete x.task; } if (str(x.action) && !x.task && x.kind !== 'auto') bad.push(q + ' has an action and no task: "' + str(x.action).slice(0, 60) + '"');
      if (x.att !== undefined) x.att = arr(x.att).filter((a) => isObj(a) && str(a.name)).map((a) => { if (a.read !== true && !str(a.why)) bad.push(q + ': "' + a.name + '" was not read and has no reason in why'); return a; }); return x; });
    const seen = new Set(); for (const r of d.rows) { if (seen.has(r.id)) bad.push(p + ' has two rows with the id ' + r.id); seen.add(r.id); }
  });
  each('news', (d, id, p) => { d.rows = arr(d.rows).filter(isObj); if (d.date !== undefined) date(d, 'date', p); if (!d.date) d.date = YMD.test(id.slice(0, 10)) ? id.slice(0, 10) : k.today; });
  each('inbox', (d, id, p, isNew) => { if (isNew) { bad.push(p + ' is not a message here'); return false; } for (const f of Object.keys(d)) if (!['status', 'reply', 'replied_at'].includes(f)) delete d[f]; if (d.reply) { d.status = 'done'; d.replied_at = d.replied_at || k.now; } });
  if (isObj(src.meta) && isObj(src.meta.review)) { const r = Object.assign({}, src.meta.review); r.at = ms(r.at) ? r.at : k.now; r.by = r.by || 'Claude'; data.meta = { review: r }; if (!str(r.headline)) bad.push('meta/review has no headline');
    /* every account of this run says how far it was read, and no account of the other run is spoken for */
    const S = isObj(r.sources) ? Object.assign({}, r.sources) : {}; for (const id of Object.keys(S)) { if (!isObj(S[id])) { delete S[id]; continue; } S[id] = Object.assign({}, S[id]); if (other.includes(id)) { bad.push('meta/review: "' + id + '" is read by the other run, so it was left out of sources'); delete S[id]; continue; } if (ms(S[id].read_to) > ms(k.now) + 6e5) { bad.push('meta/review: read_to of "' + id + '" is in the future'); delete S[id].read_to; } if (S[id].state && S[id].state !== 'ok' && !str(S[id].note)) bad.push('meta/review: say in "note" why "' + id + '" could not be read, and what the owner can do'); }
    const gap = mine.filter((id) => !S[id]); if (gap.length) bad.push('meta/review: sources says nothing about ' + gap.join(', ') + '. Give each one "state" and "read_to"'); r.sources = S; } else bad.push('meta/review is missing');
  if (isObj(src.config)) { data.config = {}; for (const id of Object.keys(src.config)) { const c = src.config[id];
    if (id === 'rules') data.config.rules = c;
    else if (id === 'holidays' && isObj(c)) { const items = arr(c.items).filter((x, i) => { const y = isObj(x) ? Object.assign({}, x) : {}, q = 'config/holidays item ' + (i + 1); date(y, 'date', q); if (!y.date || !str(y.name)) { bad.push(q + ' needs a date and a name'); return false; } x.date = y.date; x.name = str(y.name); return true; }); data.config.holidays = Object.assign({}, c, { items }); delete data.config.holidays.updated; }
    else if (id === 'additions' && isObj(c)) { if (c.text !== undefined) bad.push('config/additions: give only the new lines, as "add": ["…"]. What is there stays'); const add = arr(c.add).map(str).filter(Boolean); if (add.length) data.config.additions = { add }; }
    else bad.push('config/' + id + ' is the owner\'s and was left out'); } }
  for (const c of Object.keys(src)) if (!M.COLLS.includes(c)) bad.push('there is no collection called ' + c);
  return { data, bad };
}

/* ---------- batches in the form db_write_files takes ----------
   A call is refused as a whole. So where two collections fill one tracker, what the other one may have written in the same minute (the review, the routine tasks) goes last and by itself. last: is this write one of those? */
function writeOut(out, writes, ver, base, last) {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'docs'), { recursive: true }); const batches = [[]]; let size = 0, cut = null; if (last) { const end = writes.filter(last); cut = end[0]; writes = writes.filter((w) => !end.includes(w)).concat(end); }
  writes.forEach((w, i) => { const f = path.resolve(out, 'docs', String(i + 1).padStart(4, '0') + '.json'), text = JSON.stringify(w.data), n = Buffer.byteLength(text); if (n > 250000) die(w.path + ' is larger than one document may be (' + Math.round(n / 1024) + ' KB)'); fs.writeFileSync(f, text);
    if (batches[batches.length - 1].length >= 40 || size + n > 800000 || w === cut) { batches.push([]); size = 0; } size += n; const c = w.path.slice(0, w.path.indexOf('/')), id = w.path.slice(c.length + 1), was = (base[c] && base[c][id]) || ver[w.path], e = { op: was ? (w.op === 'set' ? 'set' : 'merge') : 'set', path: w.path, file_path: f }; if (was) { if (!ver[w.path]) die(w.path + ' has no version in the listing. List ' + c + ' again with db_list.'); e.ifVersion = ver[w.path]; } batches[batches.length - 1].push(e); });
  const names = batches.filter((b) => b.length).map((b, i) => { const f = path.join(out, 'batch-' + String(i + 1).padStart(2, '0') + '.json'); fs.writeFileSync(f, JSON.stringify(b, null, 1)); return f; }); return names;
}
const clone = (x) => JSON.parse(JSON.stringify(x));

/* a double from before this run stops nothing, but it is said */
const twice = (data) => { const L = M.doubles(data); return L.length ? 'Twice in DueDesk already, which stops nothing: ' + L.slice(0, 10).map((x) => x.join(' and ')).join('; ') + (L.length > 10 ? ' and ' + (L.length - 10) + ' more' : '') + '. Name them in your report, so that the owner can remove one of each.' : ''; };

/* Two collections can run at once. What the other one said after this one read its brief (seen: the time of the review that the brief showed) has not been read by this Claude, so it stays, after its own words */
const both = (a, b) => { const x = str(a), y = str(b), n = norm(x), m = norm(y); return !n || (' ' + m + ' ').includes(' ' + n + ' ') ? y || x : !m || (' ' + n + ' ').includes(' ' + m + ' ') ? x : x.replace(/([^.!?])$/, '$1.') + ' ' + y; };

function plan(db, up, out, k, where, seen) {
  const { data, bad } = tidy(up, db.base, k, where), mine = data.meta && data.meta.review, old = db.base.meta.review, met = !!mine && !!old && seen !== null && str(old.at) !== seen; if (met) { for (const f of ['headline', 'recap']) mine[f] = both(mine[f], old[f]); if (ms(old.at) > ms(mine.at)) mine.at = old.at; }
  const P = M.plan(db.base, data, { kind: 'run', now: k.now, exported: k.now, tz: k.tz }); let writes = P.writes;
  /* a deadline whose work is closed, or whose day went by with no open task, is over */
  const over = Object.keys(P.data.alerts).filter((id) => M.alertOver(P.data.alerts[id], P.data.tasks, k.today)); for (const id of over) { const p = { status: 'resolved', resolved_at: k.now, claude_at: k.now }, w = writes.find((x) => x.path === 'alerts/' + id); if (w) Object.assign(w.data, p); else writes.push({ path: 'alerts/' + id, op: 'merge', data: p }); P.data.alerts[id] = Object.assign({}, P.data.alerts[id], p); }
  const rt = M.openRoutines(P.data, k.today); writes = writes.concat(rt);
  writes = writes.filter((w) => w.path !== 'meta/refresh'); const after = M.apply(clone(db.base), clone(writes)), lost = M.verify(db.base, after);
  if (lost.length) { lost.slice(0, 20).forEach((x) => console.log('- ' + x)); die('this would undo something of the owner\'s. Nothing was written. Correct update.json and run plan again.'); }
  const s = P.stats;
  if (s.maybe.length) { fs.rmSync(out, { recursive: true, force: true }); console.log('ONE PIECE OF WORK OR TWO? Nothing is ready to write until each of these is decided in update.json:\n  ' + s.maybe.map((x) => x.id + ' "' + x.title + '": ' + x.why).join('\n  ') + '\nThe same work: give the change under the id that exists, not under a new one. Two pieces of work: keep it, and add "not_same": ["' + s.maybe[0].like + '"] with the id it was compared to. Then run plan again.'); if (bad.length) console.log('\nPROBLEMS in update.json (' + bad.length + '). Correct them too:\n  ' + bad.slice(0, 40).join('\n  ')); process.exitCode = 2; return; }
  const all = accounts(db.base).filter((a) => a.on !== false), pair = !!where && all.some((a) => a.via === 'computer') && all.some((a) => a.via !== 'computer'), other = pair && where === 'computer';
  const files = writeOut(out, writes, db.ver, db.base, pair ? (w) => rt.includes(w) || w.path === 'meta/review' : null), olds = other ? [] : M.stale(after, k.today).filter((p) => db.ver[p]) /* the cloud run clears up, when there is one */
  const ans = other ? [] : Object.keys(db.base.inbox).filter((id) => { const m = db.base.inbox[id]; return m.status === 'done' && m.replied_at && ms(k.now) - ms(m.replied_at) > 14 * 864e5; }).map((id) => 'inbox/' + id), kill = olds.concat(ans).filter((p) => !writes.some((w) => w.path === p) && db.ver[p]).map((p) => ({ op: 'delete', path: p, ifVersion: db.ver[p] }));
  if (kill.length) fs.writeFileSync(path.join(out, 'deletes.json'), JSON.stringify(kill.slice(0, 50), null, 1));
  const ls = (o) => Object.keys(o).map((c) => o[c] + ' in ' + c).join(', ') || 'none';
  console.log('New: ' + ls(s.added) + (rt.length ? ', and ' + plural(rt.length, 'routine task') + ' opened' : '') + (over.length ? '\nDeadlines that are over, now resolved: ' + over.join(', ') : '') + '\nUpdated: ' + ls(s.updated) + '\nAlready there and the same: ' + s.same);
  const ids = writes.filter((w) => w.path.indexOf('tasks/') === 0 && !db.base.tasks[w.path.slice(6)]).map((w) => w.path.slice(6) + ' "' + w.data.title + '"' + (w.data.due ? ' due ' + w.data.due : '')); if (ids.length) console.log('New tasks:\n  ' + ids.join('\n  '));
  if (s.joined.length) console.log('Joined to what was there: ' + s.joined.join('; ')); if (s.kept.length) console.log('Kept as the owner set it: ' + s.kept.slice(0, 40).join(', ')); if (s.deleted.length) console.log('Left out, the owner deleted it: ' + s.deleted.join(', ')); if (s.skipped.length) console.log('Left out: ' + s.skipped.join('; '));
  if (met) console.log('The other run finished while you worked, at ' + old.at + '. What it said in the review was put after your own words.');
  const two = twice(after); if (two) console.log(two);
  if (bad.length) console.log('\nPROBLEMS in update.json (' + bad.length + '). The fields named were left out. Correct them and run plan again:\n  ' + bad.slice(0, 40).join('\n  '));
  console.log('\nTo write, in order: ' + (files.join(', ') || 'nothing') + (kill.length ? ', then the deletes in ' + path.join(out, 'deletes.json') : ''));
}

/* ---------- a new tracker: the three documents it starts with, and the owner's backup if there is one ---------- */
function seed(dir, out, backup, k, link, more) {
  const docs = {}; for (const f of fs.readdirSync(path.join(dir, 'database'))) if (/\.json$/.test(f)) docs[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, 'database', f), 'utf8'));
  if (link) { if (!/^https:\/\//.test(link)) die('--link needs the address of their DueDesk, https://…'); docs.app.link = link; }
  if (more.trigger) { if (!/^trig_\w+$/.test(more.trigger)) die('--trigger needs the id of the scheduled task, trig_…'); docs.app.trigger_id = more.trigger; } if (/^https:\/\//.test(more.chat)) docs.app.chat_url = more.chat; if (more.connectors) docs.app.connectors = more.connectors.split(',').map((x) => x.replace(/_/g, ' ').trim()).filter(Boolean);
  const base = {}; for (const c of M.COLLS) base[c] = {}; let writes = Object.keys(docs).map((id) => ({ path: 'config/' + id, op: 'set', data: docs[id] }));
  if (backup) { const b = JSON.parse(fs.readFileSync(backup, 'utf8')), data = isObj(b.data) ? b.data : b, start = M.apply(clone(base), clone(writes)), P = M.plan(start, data, { kind: 'backup', now: k.now, exported: b.exported || '' }); writes = writes.concat(P.writes.filter((w) => !/^config\/(procedure|helper)/.test(w.path))); const seen = {}; writes = writes.filter((w) => { const s = seen[w.path]; if (s) { Object.assign(s.data, w.data); return false; } seen[w.path] = w; return true; }); console.log('From the backup: ' + Object.keys(P.stats.added).map((c) => P.stats.added[c] + ' in ' + c).join(', ')); }
  console.log('To write, in order: ' + writeOut(out, writes, {}, base).join(', '));
}

/* ---------- command line ---------- */
const [cmd, ...rest] = process.argv.slice(2), opt = (n) => { const i = rest.indexOf('--' + n); return i < 0 ? '' : rest.splice(i, 2)[1]; }, nowArg = opt('now'), backup = opt('backup'), link = opt('link'), more = { trigger: opt('trigger'), chat: opt('chat'), connectors: opt('connectors') }, whereArg = opt('where'), json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return die(f + ' cannot be read as JSON: ' + e.message); } };
if (whereArg && !['cloud', 'computer'].includes(whereArg)) die('--where is cloud or computer');
/* brief notes which run this is next to the listing, so that plan knows it too */
const whereOf = (dir) => { const f = path.join(dir, 'run.where'); if (whereArg) { fs.writeFileSync(f, whereArg); return whereArg; } return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : ''; };
const seenOf = (dir) => { const f = path.join(dir, 'run.seen'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : null; };
if (cmd === 'brief' && rest[0]) { const db = readDb(rest[0]); need(db, ['tasks', 'events', 'mail', 'inbox', 'config', 'meta', 'alerts', 'series']); console.log(brief(db, clock(db.base, nowArg), whereOf(rest[0]))); fs.writeFileSync(path.join(rest[0], 'run.seen'), str(db.base.meta.review && db.base.meta.review.at)); }
else if (cmd === 'plan' && rest[2]) { const db = readDb(rest[0]); need(db, M.COLLS.filter((c) => c !== 'stats')); plan(db, json(rest[1]), rest[2], clock(db.base, nowArg), whereOf(rest[0]), seenOf(rest[0])); }
else if (cmd === 'check' && rest[1]) { const a = readDb(rest[0]), b = readDb(rest[1]); need(b, ['tasks', 'events', 'alerts', 'series', 'meta']); const lost = M.verify(a.base, b.base); if (lost.length) { console.log('LOOK AT THESE:\n- ' + lost.join('\n- ')); process.exitCode = 1; } else console.log('Checked ' + plural(Object.keys(b.base.tasks).length, 'task') + ', ' + plural(Object.keys(b.base.events).length, 'event') + ' and ' + plural(Object.keys(b.base.mail).length, 'mail day') + '. Nothing of the owner\'s was lost, and no routine task was made twice.' + (twice(b.base) ? '\n' + twice(b.base) : '')); }
else if (cmd === 'seed' && rest[1]) seed(rest[0], rest[1], backup, clock({}, nowArg), link, more);
else if (cmd === 'phone' && rest[0]) { const db = readDb(rest[0]); need(db, M.COLLS.filter((c) => !['stats', 'news'].includes(c))); phone(db, rest[1], rest[2] || 'out-phone', clock(db.base, nowArg)); }
else if (cmd === 'sheet' && rest[2]) { const db = readDb(rest[0]); need(db, ['tasks', 'mail', 'events', 'alerts', 'series', 'config', 'meta']); sheet(db, rest[1], rest[2], clock(db.base, nowArg || db.read)); } /* the time of the lists: of two collections at once, the later lists hold all that the other one wrote */
else if (cmd === 'version') console.log('DueDesk helper ' + M.VERSION);
else console.log('DueDesk helper ' + M.VERSION + '\n  brief <db> --where cloud|computer   what to know before reading mail, and which accounts this run reads\n  plan <db> <update.json> <out>   check an update and make the batches to write\n  phone <db> [<sheet file> <out>]   what the owner changed on the phone, as batches to write\n  sheet <after> <sheet file> <out>  what this run found, for the phone\n  check <before> <after>          make sure nothing of the owner\'s was lost\n  seed <setup folder> <out> --link <their DueDesk> [--trigger id] [--chat address] [--connectors "Gmail, Slack"] [--backup file]   the first documents of a new tracker');

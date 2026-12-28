/* One name for a conversation, the same on every day.
   A mail lists the mails it answers, and the first of them would do as the name of the conversation. But Outlook drops the
   oldest ones when a conversation gets long, so the "first" changes after some days, and a tracker would then see a new
   conversation and make the same task twice. So the name each mail was given is remembered on this computer. The list holds
   codes only: no address, no subject, no text. */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const KEEP = 60000, code = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
export class Names {
  constructor(file) { this.file = file === undefined ? join(homedir(), '.duedesk-mail', 'conversations.json') : file; this.map = new Map(); this.changed = false; this.load(); }
  load() { try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(this.file, 'utf8')))) if (/^[0-9a-f]{16}$/.test(k) && /^c-[0-9a-f]{16}$/.test(v) && !this.map.has(k)) this.map.set(k, v); } catch (e) { /* the first time, or not readable: names are then made afresh */ } }
  /* refs: the mails this one answers, oldest first; own: its own id; other: what to use when it has neither */
  of(refs, own, other) {
    const all = [...new Set(refs.concat(own || []))].map(code); let name = ''; for (const k of all) if ((name = this.map.get(k) || '')) break;
    if (!name) name = 'c-' + (all[0] || code(other)); for (const k of all) if (!this.map.has(k)) { this.map.set(k, name); this.changed = true; } return name;
  }
  /* another copy of the add-on may have written in the meantime: what it knows is kept */
  save() { if (!this.changed || !this.file) return; this.changed = false; this.load(); try { mkdirSync(dirname(this.file), { recursive: true }); const t = this.file + '.' + process.pid; writeFileSync(t, JSON.stringify(Object.fromEntries([...this.map].slice(-KEEP))), { mode: 0o600 }); renameSync(t, this.file); } catch (e) { /* no place to write: the names still hold until the app is closed */ } }
}

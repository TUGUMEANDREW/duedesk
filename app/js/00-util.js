/* DueDesk: small helpers shared by every file. Plain scripts, one global (window.D), no build step. */
(function () {
  'use strict';
  const D = (window.D = window.D || {});
  D.VERSION = '3.9.0';
  D.APP = 'DueDesk';

  /* ---------- text ---------- */
  D.clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  D.lc = (s) => String(s == null ? '' : s).toLowerCase();
  D.arr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
  D.plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  D.pad2 = (n) => String(n).padStart(2, '0');
  D.cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  D.money = (n, cur) => (cur ? cur + ' ' : '') + Number(n || 0).toLocaleString('en-US');
  let uidT = 0, uidN = 0;
  D.uid = (p) => { const t = Date.now(); if (t === uidT) uidN++; else { uidT = t; uidN = 0; } return p + t.toString(36) + (uidN ? uidN.toString(36) : ''); };

  /* ---------- dates: every date is a YYYY-MM-DD string in the workspace time zone ---------- */
  D.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  D.weekStartsOn = 1; /* 1 Monday, 0 Sunday, 6 Saturday */
  D.setZone = (tz) => { try { new Intl.DateTimeFormat('en-CA', { timeZone: tz }); D.tz = tz; } catch (e) { /* keep the old zone */ } D.TODAY = D.today(); };
  const partsOf = (date, tz) => {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = {}; for (const x of f.formatToParts(date)) p[x.type] = x.value; return p;
  };
  D.zoneOffsetMin = (date) => { const p = partsOf(date, D.tz); return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - date.getTime()) / 60000); };
  D.today = () => { const p = partsOf(new Date(), D.tz); return p.year + '-' + p.month + '-' + p.day; };
  D.nowHM = () => { const p = partsOf(new Date(), D.tz); return p.hour + ':' + p.minute; };
  D.skew = 0; /* how far this phone's clock is off, when Google says so (61-sync.js) */ D.now = () => Date.now() + D.skew; D.nowISO = () => D.isoOf(D.now()); D.isoOf = (t) => { const d = new Date(t), off = D.zoneOffsetMin(d), a = Math.abs(off); return new Date(d.getTime() + off * 60000).toISOString().slice(0, 19) + (off >= 0 ? '+' : '-') + D.pad2(Math.floor(a / 60)) + ':' + D.pad2(a % 60); };
  /* a text without a zone is read as it is written, whatever zone this device is in: only one with an offset or a Z is turned into the workspace's time */
  const ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;
  D.dayOf = (iso) => { if (!iso) return ''; const m = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(String(iso)); if (m && (m[0].length === 10 || !ZONE.test(String(iso)))) return m[1]; try { const p = partsOf(new Date(iso), D.tz); return p.year + '-' + p.month + '-' + p.day; } catch (e) { return ''; } };
  D.hmOf = (iso) => { const s = String(iso || ''); if (!s || /^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const m = /(?:^|[T ])(\d{1,2}):(\d{2})/.exec(s); if (m && !ZONE.test(s)) return m[1].padStart(2, '0') + ':' + m[2]; try { const p = partsOf(new Date(iso), D.tz); return p.hour + ':' + p.minute; } catch (e) { return ''; } };
  const utc = (y) => new Date(y + 'T12:00:00Z');
  /* a day that exists: 2027-02-31 and 2027-13-45 are none */
  D.isYMD = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && (Number(s.slice(8)) < 29 || utc(s).getUTCDate() === Number(s.slice(8)));
  D.addDays = (y, n) => { const d = utc(y); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  D.addMonths = (y, n) => { const d = utc(y.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
  D.diff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  D.dow = (y) => utc(y).getUTCDay();
  D.weekStart = (y) => D.addDays(y, -((D.dow(y) - D.weekStartsOn + 7) % 7));
  D.weekEnd = (y) => D.addDays(D.weekStart(y), 6);
  D.monthEnd = (y) => D.addDays(D.addMonths(y, 1), -1);
  /* The name of a week for weekly routines. In a year whose first Thursday is 7 January (2027, 2038) it counts one more than the calendar does. It is never shown and never
     meets another week's name, and tasks, coming dates and what was deleted are stored under it: a corrected count would open one week twice and skip another. So it stays.
     For the calendar's own number, such as the keys of stats/weeks, use D.isoWeek */
  D.isoWeek = (y) => { const d = utc(y); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const yr = d.getUTCFullYear(); return yr + '-W' + D.pad2(Math.ceil(((d - Date.UTC(yr, 0, 1, 12)) / 864e5 + 1) / 7)); };
  D.weekKey = (y) => { const d = utc(y); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const yr = d.getUTCFullYear(); return yr + '-W' + D.pad2(Math.ceil(((d - Date.UTC(yr, 0, 1)) / 864e5 + 1) / 7)); };
  D.DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  D.DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  D.MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  D.MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* day first (26 Dec) or month first (Dec 26): a per-device choice in Settings */
  D.shortD = (y) => (D.isYMD(y) ? (D.prefs && D.prefs.dateFmt === 'mdy' ? D.MON[Number(y.slice(5, 7)) - 1] + ' ' + Number(y.slice(8)) : Number(y.slice(8)) + ' ' + D.MON[Number(y.slice(5, 7)) - 1]) : '');
  D.pretty = (y) => (D.isYMD(y) ? D.DOW[D.dow(y)] + ' ' + D.shortD(y) : '');
  D.longD = (y) => (D.isYMD(y) ? D.DOWL[D.dow(y)] + ' ' + (D.prefs && D.prefs.dateFmt === 'mdy' ? D.MONL[Number(y.slice(5, 7)) - 1] + ' ' + Number(y.slice(8)) : Number(y.slice(8)) + ' ' + D.MONL[Number(y.slice(5, 7)) - 1]) : '');
  D.fullD = (y) => (D.isYMD(y) ? D.pretty(y) + (y.slice(0, 4) !== D.TODAY.slice(0, 4) ? ' ' + y.slice(0, 4) : '') : '');
  D.rel = (y) => { if (!D.isYMD(y)) return ''; const d = D.diff(D.TODAY, y); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : d === -1 ? 'yesterday' : d > 1 ? 'in ' + D.plural(d, 'day') : D.plural(-d, 'day') + ' ago'; };
  D.relS = (y) => { if (!D.isYMD(y)) return ''; const d = D.diff(D.TODAY, y); return d > 9 ? 'in ' + d + 'd' : d < -9 ? -d + 'd ago' : D.rel(y); }; /* short form for narrow columns */
  D.TODAY = D.today();

  /* ---------- colour ---------- */
  const hex2 = (h) => { let s = String(h || '').trim(); if (/^#?[0-9a-f]{3}$/i.test(s)) s = s.replace('#', '').replace(/./g, '$&$&'); const m = /^#?([0-9a-f]{6})$/i.exec(s); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map((v) => D.pad2(Math.max(0, Math.min(255, Math.round(v))).toString(16))).join('').toUpperCase();
  D.mix = (a, b, t) => { const x = hex2(a), y = hex2(b); if (!x || !y) return a; return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  D.isHex = (h) => !!hex2(h);
  /* what a person types becomes #RRGGBB: three or six digits, with or without the #, any case, stray spaces. Anything else gives ''. */
  D.hexIn = (h) => { const c = hex2(h); return c ? toHex(c) : ''; };
  D.lum = (h) => { const c = hex2(h); if (!c) return 0; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  D.contrast = (a, b) => { const x = D.lum(a), y = D.lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  /* ---------- dom ---------- */
  D.h = function (tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'on') { for (const ev in v) if (v[ev]) { el.addEventListener(ev, v[ev]); if (ev === 'input') el.__live = true; else if (ev === 'change') el.__saves = true; } }
      else if (k === 'style') el.setAttribute('style', v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden' || k === 'draggable') { if (v || v === '') el[k] = true; }
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    el.append = safeAppend;
    for (let i = 2; i < arguments.length; i++) D.put(el, arguments[i]);
    return el;
  };
  /* append that skips null and false and flattens arrays, so views can write optional children inline */
  D.put = (el, c) => { if (c == null || c === false) return; if (Array.isArray(c)) { for (const x of c) D.put(el, x); return; } el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); };
  function safeAppend() { for (let i = 0; i < arguments.length; i++) D.put(this, arguments[i]); }
  D.safe = (el) => { if (el) el.append = safeAppend; return el; };
  D.$ = (sel, root) => D.safe((root || document).querySelector(sel));
  D.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const P = {
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    tasks: '<path d="M4 6.5l1.6 1.6L8.5 5M4 12.5l1.6 1.6 2.9-3.1M4 18.5l1.6 1.6 2.9-3.1M12 7h8M12 13h8M12 19h8"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7.5 8.5 6 8.5-6"/>',
    alert: '<path d="M12 3.5 21 19.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    routine: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V19.5a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3.5a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.2-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3.5a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.3a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.4 1z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.2 4.2L19 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 6-6 6 6 6"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', sort: '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>',
    group: '<rect x="3.5" y="4" width="17" height="6" rx="1.5"/><rect x="3.5" y="14" width="17" height="6" rx="1.5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    board: '<rect x="3.5" y="4" width="5" height="16" rx="1.2"/><rect x="10" y="4" width="5" height="10" rx="1.2"/><rect x="16.5" y="4" width="4" height="13" rx="1.2"/>',
    matrix: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.5"/>',
    key: '<circle cx="8" cy="15.5" r="4.5"/><path d="m11.3 12.2 8.2-8.2M16 7.5l3 3M13.5 10l2 2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    wait: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5.5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5.5-8 8.5s8 3.5 8 8.5"/>',
    reply: '<path d="M10 8 5 12.5l5 4.5"/><path d="M5 12.5h8.5a5.5 5.5 0 0 1 5.5 5.5v1"/>',
    note: '<path d="M5 4.5h14v10.5L14.5 19.5H5z"/><path d="M14.5 19.5V15H19M8.5 9h7M8.5 12.5h4"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
    more: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    side: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M9 4.5v15"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    out: '<path d="M14 5h5v5M19 5l-8 8M11 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V13"/>',
    video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="m15.5 10.5 5-3v9l-5-3"/>',
    clip: '<path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.8 17a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>',
    chat: '<path d="M5 5.5h14A1.5 1.5 0 0 1 20.500 7v8.500A1.500 1.500 0 0 1 19 17h-9l-4.500 3.500V17H5A1.500 1.500 0 0 1 3.500 15.500V7A1.500 1.500 0 0 1 5 5.500z"/>',
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.800 1 5.400L12 16.300 7.200 18.900l1-5.400-4-3.800L9.600 9z"/>',
    save: '<path d="M6 4h9.500L19 7.500V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8.500 4v5h6V4M8.500 20v-6h7v6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.500a5.500 5.500 0 0 1 0 11H11"/>',
    slack: '<path d="M9.500 4v9M14.500 11v9M4 14.500h9M11 9.500h9"/>',
    sheet: '<rect x="4" y="3.500" width="16" height="17" rx="2"/><path d="M4 9.500h16M4 15h16M10 3.500v17"/>',
    user: '<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20a7.500 7.500 0 0 1 15 0"/>',
    flag: '<path d="M5.500 21V4M5.500 5h11l-2 4 2 4h-11"/>', bolt: '<path d="M13 3 5 13.500h6.500L11 21l8-10.500h-6.500z"/>',
    sun: '<circle cx="12" cy="12" r="4.200"/><path d="M12 2.800v2.400M12 18.800v2.400M2.800 12h2.400M18.800 12h2.400M5.500 5.500l1.700 1.700M16.800 16.800l1.700 1.700M5.500 18.500l1.700-1.700M16.800 7.200l1.700-1.700"/>',
    sunrise: '<path d="M3 18.500h18M6.500 18.500a5.500 5.500 0 0 1 11 0M12 3.500v5M9 6l3-2.700L15 6M4.200 11.700l1.500 1.300M19.800 11.700l-1.500 1.300"/>', sunset: '<path d="M3 18.500h18M6.500 18.500a5.500 5.500 0 0 1 11 0M12 3.500v5M9 6l3 2.700L15 6M4.200 11.700l1.500 1.300M19.800 11.700l-1.500 1.300"/>',
    cloud: '<path d="M7 18.500a4.200 4.200 0 0 1-.400-8.400 5.500 5.500 0 0 1 10.600 1.200A3.700 3.700 0 0 1 17 18.500z"/>', partly: '<path d="M9 5.500a3.800 3.800 0 0 1 6.300 1.700M12 2v1.400M6.500 4.300l1 1M17.500 4.300l-1 1"/><path d="M8 19.500a3.700 3.700 0 0 1-.300-7.400 4.900 4.900 0 0 1 9.400 1.100 3.200 3.200 0 0 1-.100 6.300z"/>',
    fog: '<path d="M7 13.500a4 4 0 0 1-.300-8 5.300 5.300 0 0 1 10.200 1.200 3.500 3.500 0 0 1 .100 6.800M4 17h16M6.500 20.500h11"/>', rain: '<path d="M7 14.500a4 4 0 0 1-.300-8 5.300 5.300 0 0 1 10.200 1.200 3.500 3.500 0 0 1 .100 6.800M8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>',
    drizzle: '<path d="M7 14.500a4 4 0 0 1-.300-8 5.300 5.300 0 0 1 10.200 1.200 3.500 3.500 0 0 1 .100 6.800M9 17.500v.800M12 19.800v.800M15 17.500v.800"/>', snow: '<path d="M7 14a4 4 0 0 1-.300-8 5.300 5.300 0 0 1 10.200 1.200A3.500 3.500 0 0 1 17 14M8.500 17.500h.010M12 17h.010M15.500 17.500h.010M10.200 20.300h.010M13.800 20.300h.010"/>',
    storm: '<path d="M7 14.500a4 4 0 0 1-.300-8 5.300 5.300 0 0 1 10.200 1.200 3.500 3.500 0 0 1 .100 6.800M12.500 11.500 10 16h3l-2 4.500"/>',
    drag: '<path d="M9 6h.010M15 6h.010M9 12h.010M15 12h.010M9 18h.010M15 18h.010"/>', image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><circle cx="8.700" cy="9.700" r="1.600"/><path d="m4 17 5-4.500 3.500 3 3-2.500 4.500 4"/>', compare: '<path d="M12 3.500v17M4 6.500h5v11H4zM15 6.500h5v11h-5"/>', stones: '<ellipse cx="12" cy="18" rx="8" ry="2.800"/><ellipse cx="11.500" cy="12" rx="5.800" ry="2.400"/><ellipse cx="12.500" cy="6.700" rx="3.500" ry="2"/>',
    minus: '<path d="M5 12h14"/>', moon: '<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
    download: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 19.500h14"/>', upload: '<path d="M12 15.500V4.500M7.500 9 12 4.500 16.500 9M5 19.500h14"/>',
    shield: '<path d="M12 3.500 19 6v6c0 4.300-3 7.300-7 8.500-4-1.200-7-4.200-7-8.500V6z"/>', eye: '<path d="M2.500 12s3.500-6.500 9.500-6.500 9.500 6.500 9.500 6.500-3.500 6.500-9.500 6.500S2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
    palette: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.200 0 1.800-.800 1.800-1.700 0-1.300-1.200-1.600-1.200-2.800 0-1 .800-1.700 1.900-1.700h1.700a4.300 4.300 0 0 0 4.300-4.300c0-3.600-3.800-6.500-8.500-6.500z"/><path d="M7.500 12h.01M9.500 8h.01M14.500 7.500h.01"/>',
    book: '<path d="M5 4.500h10.500A2.500 2.500 0 0 1 18 7v13H7.500A2.500 2.500 0 0 1 5 17.500z"/><path d="M5 17.500A2.500 2.500 0 0 1 7.500 15H18"/>',
    news: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="M7.500 9h5M7.500 12.500h9M7.500 16h9"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.5-1.2 1-1.2 1.9M12 16.6v.3"/>',
    pin: '<path d="M9 4.500h6l-.800 5 3.300 3.500h-11l3.300-3.500zM12 13v7"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    table: '<rect x="3.5" y="4.500" width="17" height="15" rx="2"/><path d="M3.500 9.500h17M3.500 14.500h17M9.500 4.500v15"/>',
    select: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.500 12.300 2.500 2.500 4.800-5.300"/>',
    start: '<path d="M5 20V4M5 12h9M11 8.500l3.500 3.500-3.500 3.500M19 5v14"/>',
    type: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
    window: '<rect x="3" y="4.500" width="18" height="15" rx="2.500"/><rect x="7" y="8.500" width="10" height="7" rx="1.200"/>',
    rows: '<rect x="3.500" y="4.500" width="17" height="6" rx="1.500"/><path d="M6.500 7.500h5M3.500 15h17M3.500 19.500h11"/>',
    print: '<path d="M7 9V4.500h10V9M7 17H5a1.500 1.500 0 0 1-1.500-1.500v-5A1.500 1.500 0 0 1 5 9h14a1.500 1.500 0 0 1 1.500 1.500v5A1.500 1.500 0 0 1 19 17h-2"/><rect x="7" y="13.500" width="10" height="6" rx="1"/>',
    copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500V6a1.500 1.500 0 0 0-1.500-1.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    target: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><path d="M12 11.900v.2"/>',
    reset: '<path d="M4.500 12a7.500 7.500 0 1 0 2.300-5.400L4.500 9"/><path d="M4.500 4.500V9H9"/>',
    info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8v.3"/>', inbox: '<path d="M3.500 13.500 6 5.500h12l2.500 8v5h-17z"/><path d="M3.500 13.500H9a3 3 0 0 0 6 0h5.500"/>',
  };
  /* the mark. DueDesk's own is a card with a tick and an amber due dot; a workspace can pick another line mark, its own picture or its initials. */
  D.MARKS = {
    peak: ['Mountain', '<path d="M3.500 25.500 12.500 9l5 8.500 3-4.500 8 12.500z"/>'], compass: ['Compass', '<circle cx="16" cy="16" r="11.500"/><path d="m20.500 11.500-2.700 6.300-6.300 2.700 2.700-6.300z"/>'],
    leaf: ['Leaf', '<path d="M6 26C5 13 13 6 27 6c0 14-7 21-17 19M6 26 18 14"/>'], wave: ['Wave', '<path d="M3 13c4.300-5 8.700-5 13 0s8.700 5 13 0M3 21c4.300-5 8.700-5 13 0s8.700 5 13 0"/>'],
    dawn: ['Sunrise', '<path d="M3 24h26M8 24a8 8 0 0 1 16 0M16 6v5M5.800 11.800l3.300 3.300M26.200 11.800l-3.300 3.300"/>'], anchor: ['Anchor', '<circle cx="16" cy="7.500" r="3"/><path d="M16 10.500V27M10 14.500h12M5 18c.500 5.500 5 9 11 9s10.500-3.500 11-9"/>'],
    flag: ['Flag', '<path d="M9 28V5M9 6.500h14l-3.500 5 3.500 5H9"/>'], rings: ['Rings', '<circle cx="12" cy="16" r="7.500"/><circle cx="20" cy="16" r="7.500"/>'],
  };
  const svgBox = (size) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('width', size || 28); s.setAttribute('height', size || 28); s.setAttribute('class', 'logo'); s.setAttribute('aria-hidden', 'true'); return s; };
  let logoN = 0; /* each copy of the mark needs its own mask id */
  D.logo = (size, o) => { const s = svgBox(size), stone = (o && o.stone) || 'currentColor', id = 'ddm' + (++logoN);
    s.innerHTML = '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32"><rect width="32" height="32" fill="#fff"/><circle cx="24.5" cy="7.5" r="7.4" fill="#000"/><path d="M8.7 18.3l3.9 3.9 7.2-7.5" fill="none" stroke="#000" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/></mask></defs><rect x="3.5" y="7.5" width="21" height="21" rx="5.5" fill="' + stone + '" mask="url(#' + id + ')"/><circle cx="24.5" cy="7.5" r="5" fill="' + ((o && D.hexIn(o.top)) || '#F2B23E') + '"/>'; return s; };
  D.initials = (name) => { const w = D.clean(name).split(/[\s&/_-]+/).filter(Boolean); return ((w[0] || 'C').charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || '').charAt(1) || '')).toUpperCase(); };
  /* the workspace's own logo, wherever the app shows one. doc = config/logo */
  D.brandMark = (size, doc, o) => {
    doc = doc || {}; const col = D.hexIn(doc.color);
    if (doc.kind === 'image' && /^data:image\/(png|jpeg|webp);base64,/.test(doc.data || '')) { const im = document.createElement('img'); im.src = doc.data; im.width = im.height = size || 28; im.alt = ''; im.className = 'logo logo-img' + (doc.dark && !(o && o.onLight) ? ' plate' : ''); return im; }
    if (doc.kind === 'mark' && D.MARKS[doc.mark]) { const s = svgBox(size); s.setAttribute('fill', 'none'); s.setAttribute('stroke', col || 'currentColor'); s.setAttribute('stroke-width', '2.4'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.innerHTML = D.MARKS[doc.mark][1]; return s; }
    if (doc.kind === 'initials') { const s = svgBox(size), bg = col || '#F2B23E', t = D.initials(doc.text || (o && o.name) || D.APP); s.innerHTML = '<rect x="1" y="1" width="30" height="30" rx="8" fill="' + bg + '"/>'; const e = document.createElementNS('http://www.w3.org/2000/svg', 'text'); e.setAttribute('x', '16'); e.setAttribute('y', '21'); e.setAttribute('text-anchor', 'middle'); e.setAttribute('font-size', '14'); e.setAttribute('font-weight', '700'); e.setAttribute('font-family', 'inherit'); e.setAttribute('fill', D.lum(bg) > 0.32 ? '#14181F' : '#FFFFFF'); e.textContent = t; s.append(e); return s; }
    return D.logo(size, { stone: o && o.stone, top: doc.kind === 'stones' ? col : '' });
  };
  D.ic = (name, cls) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); s.innerHTML = P[name] || P.info; return s; };
  D.svg = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

  /* ---------- one-line entry: "Send report fri !high #Reports @work" ---------- */
  const WD = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const MN = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11, january: 0, february: 1, march: 2, april: 3, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
  const nextDow = (from, w, strict) => { let d = (w - D.dow(from) + 7) % 7; if (d === 0 && strict) d = 7; return D.addDays(from, d); };
  /* A short name such as "sat" or "sun" is a word too, and "may" more often than not. It counts as a day at the end of the line, before other such
     marks, or after a word that asks for a day. "the Friday report" is the name of a report, whatever its length. */
  const ASKS = /^(on|by|due|next|from|opens?|this|until|till|before)$/, NAMES = /^(the|a|an|my|our|his|her|their|your|its|every|each|last)$/, UNSURE = /^(sun|mon|wed|sat)$/, CLOCK = /^(\d{1,2}(:\d{2})?(am|pm)|\d{1,2}:\d{2})$/;
  const mark = (w) => { const l = D.lc(w).replace(/[,.;]$/, ''); return /^[!#@]\S/.test(w) || CLOCK.test(l) || WD[l] != null || MN[l] != null || /^(from|opens?|by|due|on|at|to|-|next|week|today|tomorrow|tmr|\d{1,2}|\d{4}(-\d{2}-\d{2})?)$/.test(l); };
  const mkDate = (day, mon, year) => { const T = D.TODAY; let y = year || Number(T.slice(0, 4)); let s = y + '-' + D.pad2(mon + 1) + '-' + D.pad2(day); if (!year && s < T) s = y + 1 + s.slice(4); return D.isYMD(s) && D.addDays(s, 0) === s ? s : ''; }; /* there is no 31 April */
  /* lists.task: a task has a day and no time, so a time that was typed stays in its title */
  D.parseLine = function (line, lists) {
    const out = { title: '', due: '', time: '', end: '', priority: '', cat: '', space: '', opens: '', found: [] };
    let words = D.clean(line).split(' ');
    const take = (i, n) => words.splice(i, n);
    const ends = (i) => words.slice(i).every(mark), asked = (i) => ASKS.test(D.lc(words[i - 1] || '')), named = (i) => NAMES.test(D.lc(words[i - 1] || ''));
    /* at the start of the line "Sat: buy milk", "wed 3pm meeting" and "May 5 pay the rent" begin with their day */
    const first = (i) => i === 0 && (words[0] === 'mon' || /:$/.test(words[0]) || CLOCK.test(D.lc(words[1] || '')));
    const dayOk = (i, l) => !named(i) && (!UNSURE.test(l) || asked(i) || first(i) || ends(i + 1)), monOk = (i, l, n) => !/^(may|mar|march)$/.test(l) || i === 0 || asked(i) || ends(i + n);
    /* the words that lead to a day go with it: "by this fri", "until sat" */
    const lead = (i) => { let k = i; while (k > 0 && i - k < 2 && (k === i ? /^(by|due|on|this|before|until|till)$/ : /^(by|due|on|before|until|till)$/).test(D.lc(words[k - 1]))) k--; return k; };
    const pre = (list, frag) => { const f = D.lc(frag); return list.find((x) => D.lc(x) === f) || list.find((x) => D.lc(x).startsWith(f)) || ''; };
    for (let i = 0; i < words.length; i++) {
      const w = words[i], l = D.lc(w).replace(i ? /[,.;]$/ : /[,.;:]$/, '');
      let m;
      if ((m = /^!(critical|crit|c|high|h|normal|n|low|l|[1-4])$/.exec(l))) { const k = m[1]; out.priority = /^c|^1/.test(k) ? 'Critical' : /^h|^2/.test(k) ? 'High' : /^l|^4/.test(k) ? 'Low' : 'Normal'; out.found.push(out.priority); take(i--, 1); continue; }
      if (w.charAt(0) === '#' && w.length > 1) { const c = pre(lists.cats || [], w.slice(1)); if (c) { out.cat = c; out.found.push(c); take(i--, 1); continue; } }
      if (w.charAt(0) === '@' && w.length > 1) { const s = pre(lists.spaces || [], w.slice(1)); if (s) { out.space = s; out.found.push(s); take(i--, 1); continue; } }
      if (!lists.task && ((m = /^(\d{1,2})(?::(\d{2}))?(am|pm)$/.exec(l)) || (m = /^(\d{1,2}):(\d{2})$/.exec(l)))) {
        let hh = Number(m[1]); const mm = Number(m[2] || 0), ap = m[3];
        if (ap === 'pm' && hh < 12) hh += 12; if (ap === 'am' && hh === 12) hh = 0;
        if (hh < 24 && mm < 60) { const t = D.pad2(hh) + ':' + D.pad2(mm); if (!out.time) out.time = t; else out.end = t; take(i--, 1); continue; }
      }
      if (lists.noDate) continue;
      let date = '', n = 1;
      if (l === 'today') date = D.TODAY;
      else if (l === 'tomorrow' || l === 'tmr') date = D.addDays(D.TODAY, 1);
      else if (l === 'next' && words[i + 1] && WD[D.lc(words[i + 1])] != null) { date = D.addDays(nextDow(D.TODAY, WD[D.lc(words[i + 1])], true), D.dow(D.TODAY) < WD[D.lc(words[i + 1])] ? 7 : 0); n = 2; }
      else if (l === 'next' && D.lc(words[i + 1]) === 'week') { date = D.addDays(D.weekStart(D.TODAY), 7); n = 2; }
      else if (l === 'in' && /^\d+$/.test(words[i + 1] || '') && /^(day|days|week|weeks|d|w)$/.test(D.lc(words[i + 2] || ''))) { date = D.addDays(D.TODAY, Number(words[i + 1]) * (/^w/.test(D.lc(words[i + 2])) ? 7 : 1)); n = 3; }
      else if (WD[l] != null && dayOk(i, l)) date = nextDow(D.TODAY, WD[l], false);
      else if (/^\d{1,2}$/.test(l) && MN[D.lc(words[i + 1] || '').replace(/[,.]$/, '')] != null && monOk(i, D.lc(words[i + 1]).replace(/[,.]$/, ''), 2)) { const y = /^\d{4}$/.test(words[i + 2] || '') ? Number(words[i + 2]) : 0; date = mkDate(Number(l), MN[D.lc(words[i + 1]).replace(/[,.]$/, '')], y); n = y ? 3 : 2; }
      else if (MN[l] != null && /^\d{1,2}$/.test((words[i + 1] || '').replace(/[,.]$/, '')) && monOk(i, l, 2)) { date = mkDate(Number(words[i + 1].replace(/[,.]$/, '')), MN[l], 0); n = 2; }
      else if (D.isYMD(l)) date = l;
      if (date) {
        const prev = D.lc(words[i - 1] || '');
        if (prev === 'open' || prev === 'opens' || prev === 'from') { out.opens = date; take(i - 1, n + 1); i -= 2; }
        else { const k = lead(i); take(k, i - k + n); i = k - 1; out.due = date; }
        continue;
      }
    }
    out.title = D.clean(words.join(' '));
    if (out.due) out.found.unshift('Due ' + D.pretty(out.due) + (out.time ? ' ' + out.time : ''));
    if (out.opens) out.found.unshift('Opens ' + D.pretty(out.opens));
    return out;
  };
})();

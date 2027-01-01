/* DueDesk small extras on Today: the weather beside the greeting (off until asked for) and the backup reminder. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr } = D, KEY = 'cairn.wx';

  /* ---------- weather ----------
     On a computer the app asks open-meteo.com itself, once every few hours, and only after it is turned on here.
     Inside Claude a page cannot go online, so it shows what a review wrote to meta/weather, if it wrote anything.
     The Android app has no internet permission, so it has no weather. */
  const CODES = [[[0], 'sun', 'Clear sky'], [[1], 'sun', 'Mainly clear'], [[2], 'partly', 'Partly cloudy'], [[3], 'cloud', 'Overcast'], [[45, 48], 'fog', 'Fog'], [[51, 53, 55, 56, 57], 'drizzle', 'Drizzle'], [[61, 80], 'rain', 'Light rain'], [[63, 81], 'rain', 'Rain'], [[65, 82], 'rain', 'Heavy rain'], [[66, 67], 'rain', 'Freezing rain'], [[71, 73, 75, 77, 85, 86], 'snow', 'Snow'], [[95, 96, 97, 99], 'storm', 'Thunderstorm']];
  const wx = () => (P.wx && typeof P.wx === 'object' ? P.wx : {}), save = (patch) => { P.wx = Object.assign({}, wx(), patch); D.savePrefs(); };
  const canAsk = () => S.mode === 'local' && !window.CairnHost && !window.DocketHost && !window.claude;
  D.weatherOn = () => canAsk() && wx().on === true;
  let cache = null, asking = false, last = 0; /* last: when it was asked, whatever the answer. An answer that does not fit must not start another question at the next drawing */ try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { cache = null; }
  const okHours = (d) => !!d && Array.isArray(d.hours) && d.hours.length > 0, num = (v) => typeof v === 'number' && isFinite(v);
  const get = (url) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); return fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).finally(() => clearTimeout(t)); };
  const askForecast = () => {
    const w = wx(); if (asking || !num(w.lat) || !num(w.lon) || Math.abs(Date.now() - last) < 30 * 60000) return; asking = true; last = Date.now();
    get('https://api.open-meteo.com/v1/forecast?latitude=' + w.lat.toFixed(2) + '&longitude=' + w.lon.toFixed(2) + '&hourly=temperature_2m,weather_code,is_day&timezone=auto&forecast_days=1').then((j) => {
      const H = (j && j.hourly) || {}, hours = arr(H.time).map((t, i) => ({ h: Number(String(t).slice(11, 13)), code: arr(H.weather_code)[i], temp: arr(H.temperature_2m)[i], is_day: arr(H.is_day)[i] })).filter((x) => num(x.h) && num(x.code) && num(x.temp)); if (!hours.length) throw new Error('empty');
      cache = { date: String(H.time[0]).slice(0, 10), at: Date.now(), place: w.place || '', lat: w.lat, lon: w.lon, off: j.utc_offset_seconds, hours }; try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { void e; } if (ui.tab === 'today') D.renderData();
    }).catch(() => { /* asked again in half an hour */ }).then(() => { asking = false; });
  };
  /* the place can have another day than this device, around midnight: with its offset from UTC each hour of the answer is a moment in time */
  const zoned = (d) => num(d.off) && D.isYMD(d.date), away = (d, x) => Date.parse(d.date + 'T00:00:00Z') + (x.h * 3600 - d.off) * 1000 + 18e5 - Date.now(), near = (d) => d.hours.reduce((a, b) => (Math.abs(away(d, b)) < Math.abs(away(d, a)) ? b : a));
  D.weatherNow = function () {
    let d = null, x = null;
    if (S.mode === 'claude') { if (okHours(S.weather) && S.weather.date === D.TODAY && wx().off !== true) d = S.weather; }
    else if (D.weatherOn()) { const w = wx(), fits = okHours(cache) && cache.lat === w.lat && cache.lon === w.lon; if (fits && zoned(cache)) { x = near(cache); if (Math.abs(away(cache, x)) < 4 * 36e5) d = cache; } else if (fits && cache.date === D.TODAY) d = cache; if (!d || Math.abs(Date.now() - cache.at) > 4 * 36e5 || (x && away(cache, x) < -36e5)) askForecast(); }
    if (!d) return null;
    const hr = Number(D.nowHM().slice(0, 2)); x = x || d.hours.reduce((a, b) => (Math.abs(b.h - hr) < Math.abs(a.h - hr) ? b : a)); const c = CODES.find((k) => k[0].includes(x.code)); if (!c || !num(x.temp)) return null;
    const night = x.is_day === 0 || x.is_day === false, f = wx().unit === 'f', temp = Math.round(f ? x.temp * 1.8 + 32 : x.temp) + '\u00b0' + (f ? 'F' : 'C');
    return { icon: c[1] === 'sun' && night ? 'moon' : c[1], temp, tip: c[2] + ', ' + temp + (clean(d.place) ? ', ' + clean(d.place) : '') };
  };
  const find = (name, box) => {
    box.textContent = 'Looking for it\u2026';
    get('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(name) + '&count=6&language=en&format=json').then((j) => {
      const R = arr(j && j.results).filter((x) => x && num(x.latitude) && num(x.longitude)); box.textContent = ''; if (!R.length) { box.append(h('p', { class: 'set-p3', text: 'No place by that name. Try the nearest town.' })); return; }
      for (const x of R) box.append(h('button', { type: 'button', class: 'wxr', on: { click: () => { save({ place: clean(x.name), lat: Math.round(x.latitude * 100) / 100, lon: Math.round(x.longitude * 100) / 100 }); last = 0; cache = null; D.renderNow(); } } }, h('b', { text: x.name }), h('span', { text: [x.admin1, x.country].filter(Boolean).join(', ') })));
    }).catch(() => { box.textContent = ''; box.append(h('p', { class: 'set-p3', text: 'open-meteo.com could not be reached. Check the connection and try again.' })); });
  };
  D.weatherSetting = function (row, tog) {
    const unit = () => row('Degrees', null, D.seg([['c', 'Celsius'], ['f', 'Fahrenheit']], wx().unit === 'f' ? 'f' : 'c', (v) => { save({ unit: v }); D.renderNow(); }, 'Degrees'));
    if (S.mode === 'claude') return okHours(S.weather) ? [tog('Weather', 'The icon beside the greeting, from the last review.', wx().off !== true, (v) => { save({ off: !v }); D.renderNow(); }), unit()] : null;
    if (!canAsk()) return null;
    const on = wx().on === true, box = h('div', { class: 'wxrs', 'aria-live': 'polite' }), inp = on ? h('input', { class: 'in', id: 'wx-place', type: 'text', maxlength: '60', placeholder: 'Your town or city', 'aria-label': 'Your town or city', on: { keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } } } }) : null; if (inp) inp.value = wx().place || '';
    const go = () => { const v = clean(inp.value); if (v.length > 1) find(v, box); };
    return [tog('Weather', 'An icon and the temperature beside the greeting. When it is on, the town you search for, its position and your internet address go to open-meteo.com. Nothing else leaves this device.', on, (v) => { save({ on: v }); D.renderNow(); }),
      on ? row('Place', wx().place && num(wx().lat) ? 'Showing ' + wx().place + '.' : 'Search, then pick from the list.', h('div', { class: 'wxp' }, inp, D.btn('Find', go, { cls: 'sm' }))) : null, on ? box : null, on ? unit() : null];
  };

  /* ---------- backup reminder: only where the tasks live on this device alone ---------- */
  D.backupNudge = function () {
    if (S.mode !== 'local' || S.ws.demo || ui.demo) return null; const own = S.tasks.filter((t) => t.id.indexOf('demo-') !== 0); if (own.length < 5) return null;
    if (D.synced()) return null; /* Claude has them too */ const last = D.isYMD(P.lastBackup) ? P.lastBackup : '', age = last ? D.diff(last, D.TODAY) : null; if ((last && age <= 14) || (D.isYMD(P.bkSnooze) && P.bkSnooze > D.TODAY)) return null;
    const hide = () => { D.savePrefs({ bkSnooze: D.addDays(D.TODAY, 14) }); D.render(); };
    return h('div', { class: 'strip', id: 'bk-strip' }, ic('save', 'sm'), h('span', null, h('b', { text: 'Your tasks live only on this device. ' }), last ? 'The last backup is ' + age + ' days old.' : 'There is no backup yet.'), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'lk', text: 'Save a backup', on: { click: () => D.backup().then(() => D.render()) } }), h('button', { type: 'button', class: 'act', title: 'Remind me in two weeks', 'aria-label': 'Remind me in two weeks', on: { click: hide } }, ic('x', 'sm')));
  };
})();

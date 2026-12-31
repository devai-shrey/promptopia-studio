// PROMPTOPIA Studio phone app. All data comes from the private API; the access key stays on this phone.
const API = 'https://nfnsbgjemhpnasnzsawn.supabase.co/functions/v1/api';
const $ = i => document.getElementById(i), app = $('app');
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
let key = store.get('key'), S = null, view = 'today', open = null, up = null, timer, drawn = '';

// ---------- helpers ----------
function el(t, a, ...kids) {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(a || {})) if (v != null && v !== false) k.startsWith('on') ? e[k] = v : k === 'class' ? e.className = v : ['value', 'checked', 'disabled'].includes(k) ? e[k] = v : e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
const btn = (s, on, c = '') => el('button', { type: 'button', class: c, onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await on(b); } catch (x) { toast(x.message); } finally { b.disabled = false; } } }, s);
const toast = s => { const t = $('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 2600); };
const pad = n => String(n).padStart(2, '0');
const day = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = d => `${day(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const when = s => new Date(s).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const date = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
const plain = s => s.replace(/\*\*/g, '');
async function api(a, b = {}) {
  let r; try { r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', 'x-key': key || '' }, body: JSON.stringify({ a, ...b }) }); } catch { throw new Error('No connection. Try again.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { store.set('key', null); key = null; S = null; login('That code did not work.'); throw new Error('Not signed in'); }
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.'); return j;
}
async function copy(t, what) {
  try { await navigator.clipboard.writeText(t); } catch { const x = el('textarea', { value: t, style: 'position:fixed;top:0;opacity:0' }); document.body.append(x); x.select(); document.execCommand('copy'); x.remove(); }
  toast(what + ' copied');
}
const go = (v, id = null) => { view = v; open = id; drawn = ''; draw(); scrollTo(0, 0); };
const act = (a, b, msg) => async () => { await api(a, b); if (msg) toast(msg); await load(true); };

// ---------- sign in ----------
function login(msg) {
  $('nav').hidden = true; const i = el('input', { id: 'code', type: 'password', autocomplete: 'off', autocapitalize: 'none', placeholder: 'Access code' });
  app.replaceChildren(el('div', { class: 'card' }, el('h1', {}, 'Promptopia Studio'), el('p', {}, 'Scan the code that Studio shows on your Mac, or paste your access code here.'), msg && el('p', { class: 'danger', role: 'alert' }, msg), el('label', {}, 'Access code', i),
    btn('Open my studio', async () => { const v = i.value.trim().replace(/^.*#k=/, ''); if (!v) return i.focus(); key = v; await load(true); store.set('key', v); }, 'go')));
}

// ---------- notifications ----------
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, ios = /iPhone|iPad/.test(navigator.userAgent);
async function subscribe() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked. Allow them in your phone settings.');
  const r = await navigator.serviceWorker.ready, s = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(S.vapid) });
  const { sent } = await api('sub', { sub: s.toJSON() }); store.set('push', '1'); toast(sent ? 'Notifications are on' : 'Saved, but the test did not arrive'); drawn = ''; draw();
}
const NS = 'http://www.w3.org/2000/svg';
const ICON = {
  today: 'M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5 6.8 15M17.2 9l2.6-1.5M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', scripts: 'M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h6', reels: 'M4 5h16v14H4zM10 9.2v5.6l4.8-2.8z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  up: 'M12 16V4M7 9l5-5 5 5M4 20h16', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', back: 'M15 5l-7 7 7 7', check: 'M5 12.5l4.5 4.5L19 7.5', bell: 'M6 17V11a6 6 0 0 1 12 0v6M4 17h16M10 20.5h4', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', save: 'M12 4v12M7 11l5 5 5-5M4 20h16', send: 'M4 12l16-8-6 16-3-7z', plus: 'M12 5v14M5 12h14' };
const icon = n => { const e = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); e.setAttribute('viewBox', '0 0 24 24'); e.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[n]); e.append(p); return e; };
const ib = (n, s, on, c = '') => { const b = btn('', on, c); b.append(icon(n), el('span', {}, s)); return b; };
function canNotify() { return 'PushManager' in window && 'Notification' in window && (Notification.permission !== 'granted' || !store.get('push')); }
function setup() {
  if (ios && !standalone) return el('div', { class: 'note' }, el('p', {}, 'For notifications, tap Share, then "Add to Home Screen". Open it from there and paste your access code.'), ib('copy', 'Copy access code', () => copy(key, 'Access code')));
  if (canNotify()) return el('div', { class: 'note' }, el('p', {}, 'Know the moment a reel is ready.'), ib('bell', 'Turn on notifications', subscribe, 'go'));
  return null;
}

// ---------- upload ----------
// Small pieces, each retried on its own. A piece is only given up when nothing at all has moved for 40 seconds.
const PARALLEL = 3;
const send = (url, blob, on) => new Promise((ok, no) => {
  const x = new XMLHttpRequest(); let t; const alive = () => { clearTimeout(t); t = setTimeout(() => x.abort(), 40000); }, end = f => () => { clearTimeout(t); f(); };
  x.open('PUT', url); x.setRequestHeader('content-type', 'application/octet-stream'); x.upload.onprogress = e => { alive(); on(e.loaded); };
  x.onload = end(() => x.status < 300 ? ok() : no(new Error('part ' + x.status))); x.onerror = x.onabort = end(() => no(new Error('network'))); alive(); x.send(blob);
});
const awake = () => new Promise(ok => { const f = () => { if (!document.hidden && navigator.onLine !== false) { document.removeEventListener('visibilitychange', f); removeEventListener('online', f); ok(); } }; document.addEventListener('visibilitychange', f); addEventListener('online', f); f(); });
const left = () => { const u = up, dt = (Date.now() - u.t0) / 1000, r = (u.sent - u.s0) / dt; if (dt < 6 || r < 1000) return ''; const s = (u.file.size - u.sent) / r; return s < 60 ? ' · under a minute left' : ` · about ${Math.round(s / 60)} min left`; };
const say = () => up.stopped ? 'Paused. What was sent is saved.' : `${(up.sent / 1e6).toFixed(0)} of ${(up.file.size / 1e6).toFixed(0)} MB${left()}. Keep this open.`;
async function upload(file, meta) {
  if (up) throw new Error('Another upload is running');
  up = { title: meta.title, file, sent: 0, s0: 0, t0: Date.now() }; drawn = ''; draw();
  try { up.job = await api('add', { ...meta, name: /\.(mp4|mov|m4v)$/i.test(file.name) ? file.name : 'clip.' + (file.type.includes('quicktime') ? 'mov' : 'mp4'), size: file.size }); up.done = up.job.urls.map(() => 0); }
  catch (e) { up = null; drawn = ''; draw(); throw e; }
  return resume();
}
async function resume() {
  const u = up, { file, job, done } = u; u.stopped = false; u.t0 = Date.now(); u.s0 = u.sent = done.reduce((a, b) => a + b, 0); drawn = ''; draw();
  const lock = await navigator.wakeLock?.request('screen').catch(() => null), live = [...done], bar = () => { u.sent = live.reduce((a, b) => a + b, 0); const e = $('bar'); if (e) { e.value = u.sent / file.size; $('pct').textContent = say(); } };
  const todo = done.map((d, i) => d ? -1 : i).filter(i => i >= 0);
  try {
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      while (todo.length && !u.stopped) {
        const i = todo.shift(), b = file.slice(i * job.part, (i + 1) * job.part);
        for (let n = 0; ; n++) try { await awake(); await send(job.urls[i], b, x => { live[i] = Math.min(x, b.size); bar(); }); live[i] = done[i] = b.size; bar(); break; }
        catch { live[i] = 0; bar(); if (u.stopped) return; if (n >= 8) { u.stopped = true; throw new Error('The connection keeps dropping. Tap Continue when it is better.'); } await new Promise(z => setTimeout(z, Math.min(1500 * 2 ** n, 15000))); }
      }
    }));
    await api('uploaded', { id: job.id }); up = null; toast('Uploaded. Your Mac takes it from here.'); await load(true); go('reels');
  } catch (e) { u.stopped = true; drawn = ''; draw(); throw e; }
  finally { lock?.release?.(); }
}
addEventListener('beforeunload', e => { if (up) e.preventDefault(); });
const picker = (text, get, c = 'go') => {   // opens the phone's own camera and gallery menu
  const f = el('input', { type: 'file', accept: 'video/*', hidden: true }), b = ib('up', text, () => f.click(), c);
  f.onchange = () => { const x = f.files[0]; f.value = ''; if (x) upload(x, get()).catch(e => toast(e.message)); }; return [f, b];
};
const progress = () => up && el('section', { class: 'card' }, el('strong', {}, up.title || 'New reel'), el('progress', { id: 'bar', max: 1, value: up.sent / up.file.size, 'aria-label': 'Upload' }), el('p', { class: 'dim', id: 'pct' }, say()),
  up.stopped && up.job && el('div', { class: 'row' }, btn('Continue upload', resume, 'go'), btn('Cancel', async () => { await api('remove', { id: up.job.id }); up = null; await load(true); })));

// ---------- pieces ----------
const LABEL = { uploading: 'Uploading', queued: 'In line', working: 'Editing', review: 'Ready for you', approved: 'Scheduled', posting: 'Posting', manual: 'Time to post', posted: 'Posted', failed: 'Stopped' };
const BUSY = ['queued', 'working'], NEED = ['review', 'manual', 'failed'];
const soft = d => { const t = new Date(), k = day(d), hm = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }); const tm = new Date(); tm.setDate(t.getDate() + 1); return (k === day(t) ? 'Today' : k === day(tm) ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) + ', ' + hm; };
const sub = v => v.status === 'approved' ? soft(new Date(v.post_at)) : v.status === 'posted' ? soft(new Date(v.posted_at)) : BUSY.includes(v.status) ? (S.mac || v.status === 'working' ? v.step : 'Waiting for your Mac to be on') : v.status === 'uploading' ? 'Not finished' : v.error || '';
const pill = v => el('span', { class: 'pill ' + (NEED.includes(v.status) ? v.status === 'failed' ? 'bad' : 'hot' : v.status === 'posted' ? 'vi' : '') }, LABEL[v.status]);
const STEPS = ['Uploaded', 'Editing', 'Your OK', 'Scheduled', 'Posted'], AT = { uploading: 0, queued: 1, working: 1, review: 2, failed: 1, approved: 3, manual: 4, posting: 4, posted: 5 };
const steps = v => el('ol', { class: 'steps' }, STEPS.map((s, i) => { const n = v.status === 'failed' && v.post_at ? 4 : AT[v.status]; return el('li', { class: i < n ? 'ok' : i === n ? 'now' : '', 'aria-current': i === n && 'step' }, s); }));
const rich = t => t.split(/\n\s*\n/).map(p => el('p', {}, p.split('**').map((x, i) => i % 2 ? el('b', {}, x) : x)));
const head = (title, small, right) => el('header', {}, el('div', {}, small && el('p', { class: 'dim' }, small), el('h1', {}, title)), right);
const gear = () => el('button', { type: 'button', class: 'round', 'aria-label': 'Settings', onclick: () => go('settings') }, icon('gear'));
const back = (to, label) => el('button', { type: 'button', class: 'back', onclick: () => go(to) }, icon('back'), el('span', {}, label));
const tabs = (names, on, pick) => el('div', { class: 'tabs', role: 'group' }, names.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === on), onclick: () => pick(k) }, t)));
const sure = (b, ask, normal) => { if (b.dataset.sure) return true; b.dataset.sure = 1; const s = b.querySelector('span') || b; s.textContent = ask; setTimeout(() => { delete b.dataset.sure; s.textContent = normal; }, 4000); return false; };

let tab = 'script';
function script(s) {
  const c = el('section', { class: 'card script' }), text = el('textarea', { id: 'cap', rows: 14, maxlength: 2200, value: s.caption, 'aria-label': 'Instagram caption' }), notes = el('textarea', { rows: 2, placeholder: 'For example: keep the pause after the first line' }), lang = el('select', {}, el('option', { value: 'en' }, 'English'), el('option', { value: 'hi' }, 'Hindi or Hinglish'));
  const save = async () => { const v = text.value.trim(); if (v === s.caption) return; await api('caption', { n: s.n, caption: v }); s.caption = v; toast('Caption saved'); }; text.onchange = () => save().catch(e => toast(e.message));
  const body = el('div', { class: 'txt' });
  const paint = () => {
    bar.replaceWith(bar = tabs([['script', 'Script'], ['caption', 'Caption']], tab, k => { tab = k; paint(); }));
    if (tab === 'script') body.replaceChildren(...rich(s.text), s.note ? el('p', { class: 'dim' }, 'On screen: ' + s.note) : '');
    else body.replaceChildren(text, el('p', { class: 'dim' }, 'This goes on Instagram with the reel. Tap to edit. You can still change it before it posts.'));
  };
  let bar = el('div'); c.append(el('p', { class: 'dim' }, `${s.date === day(new Date()) ? 'Today' : date(s.date)} · Trick ${pad(s.n)}`, s.done && el('span', { class: 'pill vi', style: 'margin-left:10px' }, 'Filmed')), el('h2', {}, s.title), bar, body); paint();
  const row = el('div', { class: 'row' }, ib('copy', 'Copy', () => tab === 'script' ? copy(plain(s.text), 'Script') : copy(text.value, 'Caption')));
  if (!up) row.append(...picker('Upload video', () => ({ title: `Trick ${pad(s.n)} ${s.title}`, notes: notes.value, lang: lang.value, script: s.n, caption: text.value.trim() })));
  c.append(el('div', { class: 'dock' }, row), el('details', {}, el('summary', {}, 'Notes and language'), el('div', { class: 'txt' }, el('label', {}, 'Notes for the edit', notes), el('label', {}, 'Language you speak', lang))), ib('check', s.done ? 'Not filmed yet' : 'Mark as filmed', act('done', { n: s.n, done: !s.done }, s.done ? 'Back in your list' : 'Marked as filmed'), 'quiet'));
  return c;
}
const big = v => el('button', { type: 'button', class: 'big', onclick: () => go('reels', v.id) }, v.img ? el('img', { src: v.img, alt: '' }) : el('span', { class: 'ph' }), el('span', { class: 'over' }, pill(v), el('strong', {}, v.title), el('span', {}, { review: 'Watch, then approve or change', manual: 'Save the reel and post it', failed: v.error || 'Tap to see why' }[v.status])));
const tile = v => el('button', { type: 'button', class: 'tile', onclick: () => go('reels', v.id) }, v.img ? el('img', { src: v.img, alt: '', loading: 'lazy' }) : el('span', { class: 'ph' }, icon('reels')), pill(v), el('strong', {}, v.title), el('span', { class: 'dim' }, sub(v)));

function slot(n = 0) {   // next free days at your usual time
  const [h, m] = S.time.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); const taken = new Set(S.videos.filter(v => ['approved', 'posting'].includes(v.status) && v.id !== open).map(v => day(new Date(v.post_at))));
  for (let k = 0; ; d.setDate(d.getDate() + 1)) if (d > Date.now() + 6e5 && !taken.has(day(d)) && k++ === n) return d;
}
function detail(v) {
  const auto = S.insta && !S.insta.error, out = [back('reels', 'Reels'), head(v.title, null, pill(v)), steps(v)];
  if (v.error) out.push(el('p', { class: 'warn' }, v.error));
  if (v.url && !BUSY.includes(v.status)) out.push(el('video', { src: v.url, poster: v.img, controls: true, playsinline: true, preload: 'metadata' }));
  if (['review', 'approved'].includes(v.status)) {
    const cap = el('textarea', { id: 'cap', rows: 9, value: v.caption, maxlength: 2200 }), at = el('input', { type: 'datetime-local', value: local(v.post_at ? new Date(v.post_at) : slot()), 'aria-label': 'Date and time' }), reel = el('input', { type: 'checkbox', checked: v.post_reel }), story = el('input', { type: 'checkbox', checked: v.post_story });
    const chips = el('div', { class: 'chips' }), name = () => { const t = new Date(at.value); go1.querySelector('span').textContent = isNaN(t) ? 'Choose a time' : v.status === 'approved' ? 'Save for ' + soft(t) : 'Approve for ' + soft(t); };
    const paint = () => { chips.replaceChildren(...[slot(0), slot(1)].map(d => el('button', { type: 'button', 'aria-pressed': String(local(d) === at.value), onclick: () => { at.value = local(d); paint(); } }, soft(d)))); name(); };
    const save = async t => { await api('approve', { id: v.id, at: t.toISOString(), caption: cap.value, reel: reel.checked, story: story.checked }); toast('Scheduled for ' + soft(t)); await load(true); go('reels'); };
    const go1 = ib('check', '', () => { const t = new Date(at.value); if (isNaN(t)) throw new Error('Choose a time'); if (t < Date.now() - 6e4) throw new Error('That time has passed. Choose a later one.'); return save(t); }, 'go wide'); at.onchange = paint; paint();
    out.push(el('section', { class: 'card' }, el('h3', {}, 'Caption'), cap, ib('copy', 'Copy caption', () => copy(cap.value, 'Caption'), 'quiet')),
      el('section', { class: 'card' }, el('h3', {}, 'When to post'), chips, at, el('div', { class: 'row' }, el('label', { class: 'chk' }, reel, 'Reel'), el('label', { class: 'chk' }, story, 'Story')), !auto && el('p', { class: 'dim' }, S.insta?.error || 'Instagram is not connected yet, so you will get a reminder and post it yourself.')));
    const t = el('textarea', { id: 'chg', rows: 3, placeholder: 'Tell Claude what to change' });
    out.push(el('section', { class: 'card' }, el('h3', {}, 'Want something different?'), el('div', { class: 'chips' }, ['Shorter hook', 'More effects', 'Calmer effects', 'Different music', 'Fix a caption word:'].map(x => el('button', { type: 'button', onclick: () => { t.value = (t.value.trim() ? t.value.trim() + '. ' : '') + x + (x.endsWith(':') ? ' ' : ''); t.focus(); } }, x))), t, ib('send', 'Send to Claude', async () => { if (!t.value.trim()) return t.focus(); await api('change', { id: v.id, text: t.value, caption: cap.value }); toast('Sent. You will be notified when it is ready.'); await load(true); go('reels'); }, 'wide')),
      el('section', { class: 'plain' }, ib('send', auto ? 'Post now' : 'Post it myself now', async b => { if (auto && !sure(b, 'Tap again to post now', 'Post now')) return; await save(new Date()); }, 'quiet'), v.status === 'approved' && ib('back', 'Cancel schedule', act('unschedule', { id: v.id }, 'Schedule cancelled'), 'quiet'), ...more(v)), el('div', { class: 'dock fixed' }, go1));
    return out;
  }
  const c = el('section', { class: 'card' });
  if (BUSY.includes(v.status)) c.append(el('p', {}, sub(v)), el('p', { class: 'dim' }, S.mac ? 'You can close the app. A notification comes when it is ready.' : 'Turn on your Mac to start the edit.'));
  if (v.status === 'uploading' && up?.job?.id !== v.id) c.append(el('p', {}, 'This upload did not finish. Delete it and upload the video again.'));
  if (v.status === 'manual') c.append(el('p', {}, 'Save the reel, copy the caption, then post both in Instagram.'), el('div', { class: 'row' }, v.save && el('a', { class: 'b', href: v.save }, icon('save'), el('span', {}, 'Save video')), ib('copy', 'Copy caption', () => copy(v.caption, 'Caption'))), ib('check', 'I posted it', act('posted', { id: v.id }, 'Nice work'), 'go wide'), btn('Choose another time', act('unschedule', { id: v.id }), 'quiet'));
  if (v.link) c.append(el('a', { class: 'b go wide', href: v.link, target: '_blank', rel: 'noopener' }, 'See it on Instagram'));
  if (v.status === 'failed') c.append(btn('Try again', act('retry', { id: v.id }, 'Trying again'), 'go wide'));
  if (v.caption && ['posted', 'posting'].includes(v.status)) c.append(ib('copy', 'Copy caption', () => copy(v.caption, 'Caption')));
  if (c.childNodes.length) out.push(c); out.push(el('section', { class: 'plain' }, ...more(v))); return out;
}
const more = v => [v.save && !BUSY.includes(v.status) && v.status !== 'manual' && el('a', { class: 'b quiet', href: v.save }, icon('save'), el('span', {}, 'Save video')), !['working', 'posting'].includes(v.status) && up?.job?.id !== v.id && ib('bin', 'Delete', async b => { if (!sure(b, 'Tap again to delete', 'Delete')) return; await api('remove', { id: v.id }); toast('Deleted. The copy on your Mac stays.'); await load(true); go('reels'); }, 'quiet danger')];

// ---------- screens ----------
let list = 'todo';
const SCREEN = {
  today() {
    const need = S.videos.filter(v => NEED.includes(v.status)), busy = S.videos.filter(v => BUSY.includes(v.status) || v.status === 'posting'), n = new Date(), s = S.scripts.find(x => x.date === day(n));   // only today's script, filmed or not; the next one comes on its own day
    return [head(need.length ? 'Waiting for you' : s?.done ? 'Filmed for today' : 'Ready to film', n.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), gear()), setup(), ...need.map(big), progress(),
      ...busy.map(v => el('button', { type: 'button', class: 'card live', onclick: () => go('reels', v.id) }, el('strong', {}, v.title), el('span', { class: 'dim' }, sub(v)), steps(v))), need.length || busy.length ? el('h2', { class: 'gap' }, s?.done ? 'Filmed today' : 'Today\'s script') : null, s ? script(s) : el('p', { class: 'empty' }, 'No script is planned for today. Pick one in Scripts, or ask Claude for more.')];
  },
  scripts() {
    const s = open != null && S.scripts.find(x => x.n === open), n = S.scripts.filter(x => x.done).length; if (s) return [back('scripts', 'Scripts'), progress(), script(s)];
    const show = S.scripts.filter(x => x.done === (list === 'done'));
    return [head('Scripts', `${n} of ${S.scripts.length} filmed`, gear()), el('div', { class: 'meter' }, el('i', { style: `width:${n / Math.max(1, S.scripts.length) * 100}%` })), tabs([['todo', 'To film'], ['done', 'Filmed']], list, k => { list = k; drawn = ''; draw(); }), el('div', { class: 'list' }, show.length ? show.map(x => el('button', { type: 'button', class: 'line', onclick: () => go('scripts', x.n) }, el('span', { class: 'num' }, pad(x.n)), el('span', {}, el('strong', {}, x.title), el('span', { class: 'dim' }, x.date === day(new Date()) ? 'Today' : date(x.date))))) : el('p', { class: 'empty' }, list === 'done' ? 'Scripts you film appear here.' : 'Everything is filmed.'))];
  },
  reels() {
    const v = open && S.videos.find(x => x.id === open); if (v) return detail(v);
    return [head('Reels', null, gear()), progress(), up ? null : el('div', { class: 'free' }, picker('Upload any video', () => ({ title: '', notes: '', lang: 'en' }), 'wide'), el('p', { class: 'dim' }, 'No script needed. Claude names it and writes the caption.')), S.videos.length ? el('div', { class: 'grid' }, S.videos.map(tile)) : el('p', { class: 'empty' }, 'Your reels appear here after you upload a video.')];
  },
  settings() {
    const time = el('input', { type: 'time', value: S.time, 'aria-label': 'Usual posting time' }); time.onchange = () => api('settime', { time: time.value }).then(() => { S.time = time.value; toast('Saved'); }).catch(e => toast(e.message));
    const line = (a, b, good) => el('div', { class: 'set' }, el('span', {}, a), el('span', { class: good ? 'good' : 'dim' }, b));
    return [back('today', 'Today'), head('Settings'), setup(), el('section', { class: 'card' }, line('Your Mac', S.mac ? 'Connected' : 'Offline', S.mac), line('Instagram', S.insta?.name ? '@' + S.insta.name : 'Not connected', S.insta?.name), line('Notifications', !canNotify() && 'Notification' in window && Notification.permission === 'granted' ? 'On' : 'Off', !canNotify() && 'Notification' in window && Notification.permission === 'granted'), S.insta?.error && el('p', { class: 'warn' }, S.insta.error), S.insta?.type && !/BUSINESS/i.test(S.insta.type) && el('p', { class: 'dim' }, 'Stories post by themselves only from a Business account. Switch the type in Instagram settings.')),
      el('section', { class: 'card' }, el('label', {}, 'Usual posting time', time)), el('section', { class: 'plain' }, btn('Sign out', b => { if (!sure(b, 'Tap again to sign out', 'Sign out')) return; store.set('key', null); store.set('push', null); key = S = null; login(); }, 'quiet danger'))];
  }
};
function draw() {
  if (!S) return; const v = open && view === 'reels' && S.videos.find(x => x.id === open), sig = JSON.stringify([day(new Date()), view, open, list, up?.title, up?.stopped, v || S.videos.map(x => [x.id, x.title, x.status, x.step, x.version, x.error]), S.scripts.map(x => x.done), S.mac, S.insta, S.time], (k, x) => ['url', 'save', 'img', 'updated_at'].includes(k) ? undefined : x);
  if (sig === drawn) return; const a = document.activeElement; if (drawn && app.contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) return;
  const vid = app.querySelector('video'); if (drawn && vid && !vid.paused) return; drawn = sig;
  const n = S.videos.filter(x => NEED.includes(x.status)).length; $('nav').hidden = false; document.body.classList.toggle('deep', !!v && ['review', 'approved'].includes(v.status));
  $('nav').replaceChildren(...[['today', 'Today'], ['scripts', 'Scripts'], ['reels', 'Reels']].map(([k, t]) => el('button', { type: 'button', 'aria-current': view === k && 'page', onclick: () => go(k) }, icon(k), el('span', {}, t), k === 'reels' && n ? el('i', { 'aria-label': n + ' waiting' }, String(n)) : null)));
  app.replaceChildren(...SCREEN[view]().flat(3).filter(x => x != null && x !== false));
}
async function load(now) { S = await api('state'); if (now) { drawn = ''; document.activeElement?.blur?.(); } draw(); }

// ---------- start ----------
if (location.hash.startsWith('#k=')) { key = decodeURIComponent(location.hash.slice(3)); store.set('key', key); history.replaceState(null, '', location.pathname); }
else if (/^#v=[\w-]+$/.test(location.hash)) { view = 'reels'; open = location.hash.slice(3); history.replaceState(null, '', location.pathname); }
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', e => { if (e.data?.id) { load(true).catch(() => {}); go('reels', e.data.id); } }); }
if (key) load(true).catch(e => { if (key) app.replaceChildren(el('div', { class: 'card' }, el('p', {}, e.message), btn('Try again', () => load(true), 'go'))); }); else login();
setInterval(() => { if (key && S && !document.hidden) load().catch(() => {}); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && key && S) load().catch(() => {}); });

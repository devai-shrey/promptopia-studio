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
function setup() {
  const out = [];
  if (ios && !standalone) out.push(el('div', { class: 'note' }, el('p', {}, 'To get notifications, add this to your Home Screen: tap Share, then "Add to Home Screen". Open it from there and paste your access code.'), btn('Copy access code', () => copy(key, 'Access code'))));
  else if ('PushManager' in window && 'Notification' in window && (Notification.permission !== 'granted' || !store.get('push'))) out.push(el('div', { class: 'note' }, el('p', {}, 'Get a notification when a reel is ready to approve.'), btn('Turn on notifications', subscribe, 'go')));
  if (!S.mac && S.videos.some(v => ['queued', 'working'].includes(v.status))) out.push(el('div', { class: 'note' }, el('p', {}, 'Your Mac is offline. Editing starts when it is on with Studio running.')));
  return out;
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
function uploader(s) {
  const f = el('input', { type: 'file', accept: 'video/*', hidden: true }), notes = el('textarea', { rows: 2, placeholder: 'For example: keep the pause after the first line' }), lang = el('select', {}, el('option', { value: 'en' }, 'English'), el('option', { value: 'hi' }, 'Hindi or Hinglish')), title = s ? null : el('input', { maxlength: 80, placeholder: 'What is this reel about?' });
  f.onchange = () => { const x = f.files[0]; f.value = ''; if (x) upload(x, { title: s ? `Trick ${pad(s.n)} ${s.title}` : title.value || 'New reel', notes: notes.value, lang: lang.value, script: s?.n }).catch(e => toast(e.message)); };
  return [f, title && el('label', {}, 'Title', title), el('details', {}, el('summary', {}, 'Notes and language'), el('div', { class: 'txt' }, el('label', {}, 'Notes for the edit', notes), el('label', {}, 'Language you speak', lang))), btn('Upload video', () => f.click(), 'go wide')];
}
const progress = () => up && el('div', { class: 'card' }, el('strong', {}, up.title), el('progress', { id: 'bar', max: 1, value: up.sent / up.file.size, 'aria-label': 'Upload' }), el('p', { class: 'dim', id: 'pct' }, say()),
  up.stopped && up.job && btn('Continue upload', resume, 'go wide'), up.stopped && up.job && btn('Cancel upload', async () => { await api('remove', { id: up.job.id }); up = null; await load(true); }, 'wide'));

// ---------- screens ----------
const words = s => el('div', { class: 'txt' }, s.text.split(/\n\s*\n/).map(p => el('p', {}, p.split('**').map((x, i) => i % 2 ? el('b', {}, x) : x))), s.note && el('p', { class: 'dim' }, 'On screen: ' + s.note));
const scriptCard = s => el('div', { class: 'card' }, el('p', { class: 'dim' }, s.date === day(new Date()) && !s.done && el('span', { class: 'tag' }, 'Today · '), `${date(s.date)} · Trick ${pad(s.n)}`), el('h2', { class: s.done && 'done' }, s.title), words(s), btn('Copy script', () => copy(plain(s.text), 'Script'), 'wide'), !up && uploader(s), btn(s.done ? 'Undo filmed' : 'Mark as filmed', act('done', { n: s.n, done: !s.done }, s.done ? 'Back in your list' : 'Marked as filmed'), 'wide'));
const LABEL = { uploading: 'Uploading', queued: 'In line', working: 'Editing', review: 'Ready for you', approved: 'Scheduled', posting: 'Posting', manual: 'Time to post', posted: 'Posted', failed: 'Stopped' };
const status = v => el('span', { class: 'dim' }, el('span', { class: 'tag ' + (v.status === 'failed' ? 'bad' : v.status === 'posted' ? 'vi' : '') }, LABEL[v.status]), v.status === 'approved' ? ' · ' + when(v.post_at) : v.status === 'posted' ? ' · ' + when(v.posted_at) : ['queued', 'working'].includes(v.status) ? ' · ' + v.step : '');
const item = v => el('button', { type: 'button', class: 'item', onclick: () => go('reels', v.id) }, v.img ? el('img', { src: v.img, alt: '' }) : el('span', { class: 'ph' }), el('span', {}, el('strong', {}, v.title), status(v)));

function slot() {   // next free day at your usual time
  const [h, m] = S.time.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); const taken = new Set(S.videos.filter(v => ['approved', 'posting'].includes(v.status)).map(v => day(new Date(v.post_at))));
  while (d < Date.now() + 6e5 || taken.has(day(d))) d.setDate(d.getDate() + 1); return d;
}
function detail(v) {
  const out = [el('button', { type: 'button', class: 'back', onclick: () => go('reels') }, '‹ All reels'), el('h1', {}, v.title), el('p', { style: 'margin-top:6px' }, status(v))], c = el('div', { class: 'card' });
  if (v.error) c.append(el('p', { class: 'danger' }, v.error));
  if (v.url && !['queued', 'working'].includes(v.status)) c.append(el('video', { src: v.url, poster: v.img, controls: true, playsinline: true, preload: 'metadata' }));
  const cap = el('textarea', { rows: 9, value: v.caption, maxlength: 2200 });
  if (['review', 'approved'].includes(v.status)) {
    const at = el('input', { type: 'datetime-local', value: local(v.post_at ? new Date(v.post_at) : slot()) }), reel = el('input', { type: 'checkbox', checked: v.post_reel }), story = el('input', { type: 'checkbox', checked: v.post_story });
    const save = async t => { await api('approve', { id: v.id, at: t.toISOString(), caption: cap.value, reel: reel.checked, story: story.checked }); toast('Scheduled for ' + when(t)); await load(true); go('reels'); };
    c.append(el('label', {}, 'Caption', cap), el('label', {}, 'Post at', at), el('div', { class: 'row' }, el('label', { class: 'chk' }, reel, 'Reel'), el('label', { class: 'chk' }, story, 'Story')));
    if (!S.insta) c.append(el('p', { class: 'note', style: 'margin:0' }, 'Instagram is not connected yet. You will get a reminder at this time and post it yourself.'));
    else if (S.insta.error) c.append(el('p', { class: 'danger' }, S.insta.error));
    c.append(btn(v.status === 'review' ? 'Approve and schedule' : 'Save changes', () => { const t = new Date(at.value); if (isNaN(t)) throw new Error('Choose a time'); if (t < Date.now() - 6e4) throw new Error('That time has passed. Choose a later one, or use Post now.'); return save(t); }, 'go wide'));
    let sure = false; c.append(btn(S.insta && !S.insta.error ? 'Post now' : 'Post it myself now', async b => { if (S.insta && !S.insta.error && !sure) { sure = true; b.textContent = 'Tap again to post to Instagram now'; setTimeout(() => { sure = false; b.textContent = 'Post now'; }, 5000); return; } await save(new Date()); }, 'wide'));
    if (v.status === 'approved') c.append(btn('Cancel schedule', act('unschedule', { id: v.id }, 'Schedule cancelled'), 'wide'));
    const t = el('textarea', { rows: 3, placeholder: 'For example: make the hook shorter and remove the whip' });
    out.push(c, el('div', { class: 'card' }, el('label', {}, 'Want something changed?', t), btn('Send changes to Claude', async () => { if (!t.value.trim()) return t.focus(); await api('change', { id: v.id, text: t.value }); toast('Sent. You will be notified when it is ready.'); await load(true); go('reels'); }, 'wide')));
  } else {
    if (v.status === 'manual') c.append(el('p', {}, 'Save the reel, copy the caption, then post both in Instagram.'));
    if (v.caption && !['queued', 'working'].includes(v.status)) c.append(btn('Copy caption', () => copy(v.caption, 'Caption'), 'wide'));
    if (v.status === 'manual') c.append(btn('I posted it', act('posted', { id: v.id }, 'Nice work'), 'go wide'), btn('Choose another time', act('unschedule', { id: v.id }), 'wide'));
    if (v.link) c.append(el('a', { class: 'b', href: v.link, target: '_blank', rel: 'noopener' }, 'See it on Instagram'));
    if (v.status === 'failed') c.append(btn('Try again', act('retry', { id: v.id }, 'Trying again'), 'go wide'));
    if (['queued', 'working'].includes(v.status)) c.append(el('p', {}, S.mac ? 'You will get a notification when it is ready.' : 'Your Mac is offline. Editing starts when it is on with Studio running.'));
    if (c.childNodes.length) out.push(c);
  }
  const end = el('div', { class: 'row', style: 'margin-top:18px' }); if (v.save && !['queued', 'working'].includes(v.status)) end.append(el('a', { class: 'b', href: v.save }, 'Save video'));
  if (!['working', 'posting'].includes(v.status) && up?.title !== v.title) { let sure = false; end.append(btn('Delete', async b => { if (!sure) { sure = true; b.textContent = 'Tap again to delete'; setTimeout(() => { sure = false; b.textContent = 'Delete'; }, 4000); return; } await api('remove', { id: v.id }); toast('Deleted. The copy on your Mac stays.'); await load(true); go('reels'); }, 'danger')); }
  out.push(end); return out;
}
function draw() {
  if (!S) return; const v = open && view === 'reels' && S.videos.find(x => x.id === open), sig = JSON.stringify([view, open, up?.title, up?.stopped, v || S.videos.map(x => [x.id, x.status, x.step, x.version]), S.scripts.map(x => x.done), S.mac, S.insta, S.time], (k, x) => ['url', 'save', 'img', 'updated_at'].includes(k) ? undefined : x);
  if (sig === drawn) return; if (drawn && app.contains(document.activeElement) && /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName)) return; drawn = sig;
  const wait = S.videos.filter(x => ['review', 'manual', 'failed'].includes(x.status)).length;
  $('nav').hidden = false; $('nav').replaceChildren(...[['today', 'Today'], ['scripts', 'Scripts'], ['reels', 'Reels']].map(([k, t]) => el('button', { type: 'button', 'aria-current': view === k && 'page', onclick: () => go(k) }, t, k === 'reels' && wait ? el('i', {}, String(wait)) : null)));
  if (view === 'today') {
    const s = S.scripts.find(x => !x.done), r = S.videos.filter(x => ['review', 'manual', 'failed'].includes(x.status));
    app.replaceChildren(el('h1', {}, r.length ? 'Waiting for you' : 'Next to film'), ...setup(), ...(r.length ? [el('div', {}, r.map(item)), el('h2', { style: 'margin-top:30px' }, 'Next to film')] : []), progress() || '', s ? scriptCard(s) : el('p', { class: 'dim', style: 'margin-top:16px' }, 'Every script is filmed. Ask Claude for the next batch.'));
  } else if (view === 'scripts') {
    const s = open != null && S.scripts.find(x => x.n === open), n = S.scripts.filter(x => x.done).length;
    if (s) app.replaceChildren(el('button', { type: 'button', class: 'back', onclick: () => go('scripts') }, '‹ All scripts'), progress() || '', scriptCard(s));
    else app.replaceChildren(el('h1', {}, 'Scripts'), el('p', { class: 'dim', style: 'margin:8px 0' }, `${n} of ${S.scripts.length} filmed`), ...S.scripts.map(x => el('button', { type: 'button', class: 'line', onclick: () => go('scripts', x.n) }, el('span', { class: 'dim' }, `${date(x.date)} · Trick ${pad(x.n)}`), el('br'), el('span', { class: x.done && 'done' }, x.title))));
  } else if (v) app.replaceChildren(...detail(v));
  else {
    const time = el('input', { type: 'time', value: S.time }); time.onchange = () => api('settime', { time: time.value }).then(() => { S.time = time.value; toast('Usual time saved'); }).catch(e => toast(e.message));
    app.replaceChildren(el('h1', {}, 'Reels'), ...setup(), progress() || '', el('div', {}, S.videos.length ? S.videos.map(item) : el('p', { class: 'dim', style: 'margin-top:14px' }, 'Your reels appear here after you upload a video.')), up ? '' : el('div', { class: 'card' }, el('h2', {}, 'Upload without a script'), uploader(null)),
      el('div', { class: 'card' }, el('label', {}, 'Your usual posting time', time), el('p', { class: 'dim' }, S.insta?.name ? `Instagram: @${S.insta.name}` : S.insta?.error || 'Instagram: not connected'), S.insta?.type && !/BUSINESS/i.test(S.insta.type) && el('p', { class: 'dim' }, 'Instagram only lets Business accounts post stories automatically. Switch the account type in Instagram settings.'), btn('Sign out', () => { store.set('key', null); store.set('push', null); key = S = null; login(); })));
  }
}
async function load(now) { S = await api('state'); if (now) { drawn = ''; document.activeElement?.blur?.(); } draw(); }

// ---------- start ----------
if (location.hash.startsWith('#k=')) { key = decodeURIComponent(location.hash.slice(3)); store.set('key', key); history.replaceState(null, '', location.pathname); }
else if (/^#v=[\w-]+$/.test(location.hash)) { view = 'reels'; open = location.hash.slice(3); history.replaceState(null, '', location.pathname); }
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', e => { if (e.data?.id) { load(true).catch(() => {}); go('reels', e.data.id); } }); }
if (key) load(true).catch(e => { if (key) app.replaceChildren(el('div', { class: 'card' }, el('p', {}, e.message), btn('Try again', () => load(true), 'go'))); }); else login();
setInterval(() => { if (key && S && !document.hidden) load().catch(() => {}); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && key && S) load().catch(() => {}); });

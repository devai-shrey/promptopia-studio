// SHAI phone app. All data comes from the private API; the access key stays on this phone.
const API = 'https://nfnsbgjemhpnasnzsawn.supabase.co/functions/v1/api';
const $ = i => document.getElementById(i), app = $('app');
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
let key = store.get('key'), S = null, view = 'today', open = null, world = store.get('world') === 'dxb' ? 'dxb' : 'pro', sel = null, up = null, timer, drawn = '';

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
const go = (v, id = null, d = null) => { view = v; open = id; sel = d; drawn = ''; draw(); scrollTo(0, 0); };
const act = (a, b, msg) => async () => { await api(a, b); if (msg) toast(msg); await load(true); };

// ---------- sign in ----------
function login(msg) {
  $('nav').hidden = true; const i = el('input', { id: 'code', type: 'password', autocomplete: 'off', autocapitalize: 'none', placeholder: 'Access code' });
  app.replaceChildren(el('div', { class: 'card glass' }, el('h1', {}, 'SHAI'), el('p', {}, 'Scan the code that Studio shows on your Mac, or paste your access code here.'), msg && el('p', { class: 'danger', role: 'alert' }, msg), el('label', {}, 'Access code', i),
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
  team: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.500a3.300 3.300 0 0 1 0 6.200M18 14.400c2.100.8 3.500 2.800 3.500 5.600', today: 'M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5 6.8 15M17.2 9l2.6-1.5M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', scripts: 'M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h6', reels: 'M4 5h16v14H4zM10 9.2v5.6l4.8-2.8z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  redo: 'M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6', up: 'M12 16V4M7 9l5-5 5 5M4 20h16', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', back: 'M15 5l-7 7 7 7', check: 'M5 12.5l4.5 4.5L19 7.5', bell: 'M6 17V11a6 6 0 0 1 12 0v6M4 17h16M10 20.5h4', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', save: 'M12 4v12M7 11l5 5 5-5M4 20h16', send: 'M4 12l16-8-6 16-3-7z', plus: 'M12 5v14M5 12h14', cam: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 1 3.5 10.9c-.6.5-.8 1-.8 2.1H9.300c0-1.100-.2-1.600-.8-2.100A6 6 0 0 1 12 3z', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', x: 'M6 6l12 12M18 6L6 18', chat: 'M4 5h16v11H10l-5 4v-4H4z', pen: 'M4 20l1-4L16 5l3 3L8 19zM13 20h7', mac: 'M5 5h14v10H5zM2 19h20', mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21', link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1-1', plan: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' };
const icon = n => { const e = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); e.setAttribute('viewBox', '0 0 24 24'); e.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[n]); e.append(p); return e; };
const ib = (n, s, on, c = '') => { const b = btn('', on, c); b.type = 'button'; b.append(icon(n), el('span', {}, s)); return b; };
function canNotify() { return 'PushManager' in window && 'Notification' in window && (Notification.permission !== 'granted' || !store.get('push')); }
function setup() {
  if (ios && !standalone) return el('div', { class: 'note' }, el('p', {}, 'For notifications, tap Share, then "Add to Home Screen". Open it from there and paste your access code.'), ib('copy', 'Copy access code', () => copy(key, 'Access code')));
  if (canNotify()) return el('div', { class: 'note' }, el('p', {}, 'Know the moment a reel is ready.'), ib('bell', 'Turn on notifications', subscribe, 'go'));
  return null;
}

// ---------- upload ----------
// Small pieces, each retried on its own. A piece is only given up when nothing at all has moved for 40 seconds.
const PARALLEL = 3;
const send = (url, blob, on, type = 'application/octet-stream') => new Promise((ok, no) => {
  const x = new XMLHttpRequest(); let t; const alive = () => { clearTimeout(t); t = setTimeout(() => x.abort(), 40000); }, end = f => () => { clearTimeout(t); f(); };
  x.open('PUT', url); x.setRequestHeader('content-type', type); x.upload.onprogress = e => { alive(); on(e.loaded); };
  x.onload = end(() => x.status < 300 ? ok() : no(new Error('part ' + x.status))); x.onerror = x.onabort = end(() => no(new Error('network'))); alive(); x.send(blob);
});
const awake = () => new Promise(ok => { const f = () => { if (!document.hidden && navigator.onLine !== false) { document.removeEventListener('visibilitychange', f); removeEventListener('online', f); ok(); } }; document.addEventListener('visibilitychange', f); addEventListener('online', f); f(); });
const left = () => { const u = up, dt = (Date.now() - u.t0) / 1000, r = (u.sent - u.s0) / dt; if (dt < 6 || r < 1000) return ''; const s = (u.file.size - u.sent) / r; return s < 60 ? ' · under a minute left' : ` · about ${Math.round(s / 60)} min left`; };
const say = () => up.stopped ? 'Paused. What was sent is saved.' : `${(up.sent / 1e6).toFixed(0)} of ${(up.file.size / 1e6).toFixed(0)} MB${left()}. Keep this open.`;
async function upload(file, meta) {
  if (up) throw new Error('Another upload is running');
  up = { title: meta.title, brand: meta.brand, final: meta.final, file, sent: 0, s0: 0, t0: Date.now() }; drawn = ''; draw();
  try { const pic = meta.final && await poster(file); up.job = await api(meta.final ? 'final' : 'add', { ...meta, name: /\.(mp4|mov|m4v)$/i.test(file.name) ? file.name : 'clip.' + (file.type.includes('quicktime') ? 'mov' : 'mp4'), size: file.size }); up.done = up.job.urls.map(() => 0); if (pic) await send(up.job.thumb, pic, () => {}, 'image/jpeg').catch(() => {}); }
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
        for (let n = 0; ; n++) try { await awake(); await send(job.urls[i], b, x => { live[i] = Math.min(x, b.size); bar(); }, u.final ? 'video/mp4' : undefined); live[i] = done[i] = b.size; bar(); break; }
        catch { live[i] = 0; bar(); if (u.stopped) return; if (n >= 8) { u.stopped = true; throw new Error('The connection keeps dropping. Tap Continue when it is better.'); } await new Promise(z => setTimeout(z, Math.min(1500 * 2 ** n, 15000))); }
      }
    }));
    await api('uploaded', { id: job.id }); up = null; toast(u.final ? 'Added. Approve it when you are ready.' : 'Uploaded. Your Mac takes it from here.'); world = u.brand || world; await load(true); go('reels', u.final ? job.id : null);
  } catch (e) { u.stopped = true; drawn = ''; draw(); throw e; }
  finally { lock?.release?.(); }
}
addEventListener('beforeunload', e => { if (up) e.preventDefault(); });
const poster = f => new Promise(ok => {   // a still for the finished reel's tile
  const v = el('video', { muted: true, playsinline: true }), t = setTimeout(() => ok(null), 8000), end = b => { clearTimeout(t); URL.revokeObjectURL(v.src); ok(b); };
  v.muted = true; v.onloadedmetadata = () => { v.currentTime = Math.min(3.2, v.duration / 2); }; v.onerror = () => end(null);
  v.onseeked = () => { const c = el('canvas'); c.width = 540; c.height = Math.round(540 * v.videoHeight / v.videoWidth) || 960; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(end, 'image/jpeg', .8); }; v.src = URL.createObjectURL(f);
});
const pick = on => { const f = el('input', { type: 'file', accept: 'video/*', hidden: true }); f.onchange = () => { const x = f.files[0]; f.remove(); if (x) on(x); }; document.body.append(f); f.click(); };
const picker = (text, get, c = 'go') => {   // opens the phone's own camera and gallery menu
  const f = el('input', { type: 'file', accept: 'video/*', hidden: true }), b = ib('up', text, () => f.click(), c);
  f.onchange = () => { const x = f.files[0]; f.value = ''; if (x) upload(x, get()).catch(e => toast(e.message)); }; return [f, b];
};
const progress = () => up && el('section', { class: 'card glass' }, el('strong', {}, up.title || 'New reel'), el('progress', { id: 'bar', max: 1, value: up.sent / up.file.size, 'aria-label': 'Upload' }), el('p', { class: 'dim', id: 'pct' }, say()),
  up.stopped && up.job && el('div', { class: 'row' }, btn('Continue upload', resume, 'go'), btn('Cancel', async () => { await api('remove', { id: up.job.id }); up = null; await load(true); })));

// ---------- two worlds (and one on the way) ----------
const WORLD = {
  pro: { name: 'PROMPTOPIA', does: 'what everyone is asking about AI today', unit: 'Trick', sign: 'PROMPTOPIA: midnight, cyan and violet' },
  dxb: { name: 'DXB LAB', does: 'the daily, honest story of my Dubai job hunt, run by my AI agent Muse', unit: 'Ep', sign: 'DXB LAB: dusk, gold and coral' },
  roam: { name: 'ROAM', does: 'Travel reels' }
};
const of = x => x.brand || 'pro', num = s => s.n > 1000 ? s.n - 1000 : s.n, tag = s => `${WORLD[of(s)].unit} ${pad(num(s))}`;
function enter(w, e) {
  if (w === world) return; const r = e?.currentTarget?.getBoundingClientRect?.();
  const f = () => { world = w; if (w !== 'roam') store.set('world', w); view = w === 'roam' ? 'roam' : view === 'roam' || view === 'settings' ? 'today' : view; open = null; sel = null; drawn = ''; draw(); scrollTo(0, 0); };
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion:reduce)').matches) return f();
  const s = document.documentElement.style; s.setProperty('--x', (r ? r.left + r.width / 2 : innerWidth / 2) + 'px'); s.setProperty('--y', (r ? r.top + r.height / 2 : 80) + 'px'); document.startViewTransition(f);
}
const waiting = w => S.videos.filter(v => of(v) === w && NEED.includes(v.status)).length;
const worlds = () => el('div', { class: 'worlds', role: 'group', 'aria-label': 'Series' }, Object.entries(WORLD).map(([k, w]) => el('button', { type: 'button', class: 'w-' + k, 'aria-pressed': String(k === world), onclick: e => enter(k, e) }, el('i', { class: 'orb' }, k === 'roam' && icon('lock')), el('span', {}, w.name), k !== world && k !== 'roam' && waiting(k) ? el('b', { class: 'dot', 'aria-label': waiting(k) + ' waiting' }, String(waiting(k))) : null)));

// ---------- sheets ----------
let shut = null;
function sheet(title, ...kids) {
  shut?.(); const was = document.activeElement;
  const body = el('div', { class: 'sheet glass', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, el('div', { class: 'grab' }), el('header', {}, el('h2', {}, title), el('button', { type: 'button', class: 'round', 'aria-label': 'Close', onclick: () => shut?.() }, icon('x'))), kids), w = el('div', { class: 'veil', onclick: e => { if (e.target === w) shut?.(); } }, body);
  const esc = e => { if (e.key === 'Escape') shut?.(); }; addEventListener('keydown', esc); document.body.append(w); body.querySelector('button').focus({ preventScroll: true });
  shut = () => { removeEventListener('keydown', esc); w.remove(); shut = null; was?.focus?.({ preventScroll: true }); }; return body;
}
const choice = (i, t, d, on) => el('button', { type: 'button', class: 'choice', onclick: on }, el('span', { class: 'ico' }, icon(i)), el('span', {}, el('strong', {}, t), el('span', { class: 'dim' }, d)));

// ---------- pieces ----------
const LABEL = { uploading: 'Uploading', queued: 'In line', working: 'Editing', review: 'Ready for you', approved: 'Scheduled', posting: 'Posting', manual: 'Time to post', posted: 'Posted', failed: 'Stopped' };
const auto = () => !!S.insta && !S.insta.error, via = () => !!S.insta?.via, held = v => via() && v.status === 'approved', label = v => held(v) ? v.post_at ? 'Scheduled' : 'Sending to Buffer' : v.status === 'approved' && !auto() ? 'Reminder set' : LABEL[v.status];   // without Instagram connected SHAI can only remind him
const BUSY = ['queued', 'working'], NEED = ['review', 'manual', 'failed'];
const soft = d => { const t = new Date(), k = day(d), hm = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }); const tm = new Date(); tm.setDate(t.getDate() + 1); return (k === day(t) ? 'Today' : k === day(tm) ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) + ', ' + hm; };
const sub = v => held(v) && !v.post_at ? 'Waiting for the time from Buffer' : v.status === 'approved' ? soft(new Date(v.post_at)) : v.status === 'posted' ? soft(new Date(v.posted_at)) : BUSY.includes(v.status) ? (S.mac || v.status === 'working' ? v.step : 'Waiting for your Mac to be on') : v.status === 'uploading' ? 'Not finished' : v.error || '';
const pill = v => el('span', { class: 'pill ' + (NEED.includes(v.status) ? v.status === 'failed' ? 'bad' : 'hot' : v.status === 'posted' ? 'vi' : '') }, label(v));
const STEPS = ['Filmed', 'Editing', 'Checked', 'Scheduled', 'Posted'], AT = { uploading: 0, queued: 1, working: 1, review: 2, failed: 1, approved: 3, manual: 4, posting: 4, posted: 5 };
const steps = v => el('ol', { class: 'steps' }, STEPS.map((s, i) => { const n = v.status === 'failed' && (v.post_at || v.buf) ? 4 : held(v) && v.post_at ? 4 : AT[v.status]; if (s === 'Scheduled' && held(v) && !v.post_at) s = 'Sending'; return el('li', { class: i < n ? 'ok' : i === n ? 'now' : '', 'aria-current': i === n && 'step' }, s); }));
const rich = t => t.split(/\n\s*\n/).map(p => el('p', {}, p.split('**').map((x, i) => i % 2 ? el('b', {}, x) : x)));
const head = (title, small, right) => el('header', {}, el('div', {}, el('h1', {}, title), small && el('p', { class: 'dim' }, small)), right);
const gear = () => el('button', { type: 'button', class: 'round glass', 'aria-label': 'Settings', onclick: () => go('settings') }, icon('gear'));
const masthead = () => [el('div', { class: 'top' }, el('strong', { class: 'logo' }, 'SHAI'), gear()), worlds()];
const back = (to, label) => el('button', { type: 'button', class: 'back', onclick: () => go(to) }, icon('back'), el('span', {}, label));
const tabs = (names, on, pick) => el('div', { class: 'tabs', role: 'group' }, names.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === on), onclick: () => pick(k) }, t)));
const sure = (b, ask, normal) => { if (b.dataset.sure) return true; b.dataset.sure = 1; const s = b.querySelector('span') || b; s.textContent = ask; setTimeout(() => { delete b.dataset.sure; s.textContent = normal; }, 4000); return false; };
const big = v => el('button', { type: 'button', class: 'big', onclick: () => go('reels', v.id) }, v.img ? el('img', { src: v.img, alt: '' }) : el('span', { class: 'ph' }), el('span', { class: 'over' }, pill(v), el('strong', {}, v.title), el('span', {}, { review: 'Watch, then approve or change', manual: 'Save the reel and post it', failed: v.error || 'Tap to see why' }[v.status])));
const tile = v => el('button', { type: 'button', class: 'tile', onclick: () => go('reels', v.id) }, v.img ? el('img', { src: v.img, alt: '', loading: 'lazy' }) : el('span', { class: 'ph' }, icon('reels')), pill(v), el('strong', {}, v.title), el('span', { class: 'dim' }, sub(v)));
const meta = (s, notes = '') => s ? { title: `${tag(s)} ${s.title}`, notes, script: s.n, caption: s.caption, brand: of(s) } : { title: '', notes, brand: world === 'dxb' ? 'dxb' : 'pro' };
const start = (f, m) => { shut?.(); upload(f, m).catch(e => toast(e.message)); };

// ---------- days ----------
// Tap a date and the page below shows that day. Scripts are made on the day itself, so later days only hold scheduled reels.
const onDay = k => S.videos.filter(v => ['approved', 'posting', 'manual'].includes(v.status) && v.post_at && day(new Date(v.post_at)) === k || v.status === 'posted' && v.posted_at && day(new Date(v.posted_at)) === k);
function days() {
  const t = new Date(), now = day(t), cur = sel || now, w = el('div', { class: 'week glass' });
  for (let i = -14; i <= 7; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i), k = day(d), vs = onDay(k), sc = S.scripts.filter(s => s.date === k);
    const mark = x => vs.some(v => of(v) === x) ? 'full' : sc.some(s => of(s) === x && s.done) ? 'half' : sc.some(s => of(s) === x) ? 'ring' : '', what = { full: 'reel', half: 'filmed', ring: 'script' };
    w.append(el('button', { type: 'button', 'aria-pressed': String(k === cur), 'aria-label': (k === now ? 'Today, ' : '') + d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ['pro', 'dxb'].filter(mark).map(x => `, ${WORLD[x].name} ${what[mark(x)]}`).join(''), onclick: () => { const y = scrollY; go('today', null, k === now ? null : k); scrollTo(0, y); } },
      el('span', {}, k === now ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })), el('strong', {}, String(d.getDate())), el('span', { class: 'marks' }, ['pro', 'dxb'].map(x => mark(x) && el('i', { class: `${mark(x)} m-${x}` })))));
  }
  requestAnimationFrame(() => { const b = w.querySelector('[aria-pressed=true]'); if (b) w.scrollLeft = b.offsetLeft - (w.clientWidth - b.offsetWidth) / 2; }); return w;
}

// ---------- script ----------
const WRITER = (w, facts) => `${w === 'dxb' ? `Write today's Instagram Reel script from this Muse summary of my Dubai job hunt. Tell viewers where it stands today. Use only these facts, and leave out names, prices, keys and links:\n\n${facts}` : facts ? `Write today's Instagram Reel script on this topic. Check the facts on the web first and list your sources:\n\n${facts}` : 'Search the web for what people in India are most curious about in AI right now: news from the last 3 days, viral tools, jobs, money, apps. Pick the strongest topic, check it with two trustworthy sources and list them. No rumours or politics. Then write today\'s Instagram Reel script on it.'}

I am Shrey, an AI engineer. Series: ${WORLD[w].name}, ${WORLD[w].does}. Exactly half Hindi and half English in Roman letters: a full English sentence, then a short Hindi one, alternating. Not Hindi with a few English words. ${w === 'dxb' ? 'Gen Z style: a wild one-line hook, short punchy lines, a plot twist or an honest L, 3 to 5 natural slang words (bhai, scene, literally, lowkey, no cap, plot twist, ghosted). Smart and confident, never preachy. No proverbs, morals or vegetable, shop or chai comparisons.' : 'Give one thing to try, such as a prompt to copy, in English.'} 64 to 85 words, 5 to 7 short paragraphs. The first line must stop the scroll. Psychologically gripping, never fake. The first line is under 10 words with no greeting, the real surprise comes in the second line, and one thing is held back until near the end. Exactly one request: send this to one particular person, or the comment word if I gave one. End with: "I'm Shrey, ${w === 'dxb' ? 'tumhara AI engineer bro. Ye hai DXB Lab. Follow kar lo, kal ka scene miss mat karna.' : 'tumhara AI engineer dost. Follow Promptopia. Roz ek nayi AI trick.'}" Then write the Instagram caption with at most 5 hashtags.`;
const ask = async (w, facts) => { await api('daily', { brand: w, facts }); shut?.(); toast(S.mac ? w === 'dxb' ? 'Claude is writing it.' : 'Claude is checking the web.' : 'Saved. Claude starts when your Mac is on.'); await load(true); go('today'); };
const byApp = (w, facts) => ib('chat', 'Use the Claude app instead', async () => { const f = facts(); if (w === 'dxb' && !f) throw new Error('Paste the summary first'); await copy(WRITER(w, f), 'Prompt'); sheet('Write it in the Claude app', el('p', {}, 'The prompt is copied. Paste it in Claude, then bring the script back here.'), el('a', { class: 'b go wide', href: 'https://claude.ai/new', target: '_blank', rel: 'noopener' }, 'Open Claude'), ib('edit', 'Add the script', () => bring(w, f), 'wide')); }, 'quiet');
function bring(w, facts) {   // a script written in the Claude app
  const a = el('input', { maxlength: 60 }), t = el('textarea', { rows: 8, maxlength: 4000 }), c = el('textarea', { rows: 5, maxlength: 2200 });
  sheet('Add today\'s script', el('label', {}, 'Title', a), el('label', {}, 'What you say', t), el('label', {}, 'Instagram caption', c), ib('check', 'Save script', async () => { if (!t.value.trim()) { t.focus(); throw new Error('Paste the script first'); } await api('daily', { brand: w, facts, text: t.value, title: a.value, caption: c.value }); shut?.(); toast('Script saved'); await load(true); go('today'); }, 'go wide'));
}
function feed(w, old = '') {   // the Muse summary, or his own topic
  const t = el('textarea', { id: 'facts', rows: 7, maxlength: 12000, value: old, placeholder: w === 'dxb' ? 'Paste the Muse summary here' : 'For example: everyone is talking about the new phone AI' });
  const f = () => t.value.trim(), paste = navigator.clipboard?.readText && ib('copy', 'Paste', async () => { try { t.value = await navigator.clipboard.readText(); } catch { t.focus(); throw new Error('Hold the box and tap Paste'); } }, 'wide');
  return [t, paste, ib('pen', 'Write my script', async () => { if (f().length < 12) { t.focus(); throw new Error(w === 'dxb' ? 'Paste the summary first' : 'Add a little more first'); } await ask(w, f()); }, 'go wide'), byApp(w, f)].filter(Boolean);
}
const again = s => of(s) === 'dxb' ? sheet('Today\'s Muse summary', el('p', { class: 'dim' }, 'Your real numbers make the strongest episode. This replaces today\'s script.'), ...feed('dxb', s.facts)) : sheet('Another topic', el('p', { class: 'dim' }, 'This replaces today\'s script.'), ib('plan', 'Find another one on the web', () => ask('pro', ''), 'go wide'), el('p', {}, 'Or give your own topic:'), ...feed('pro'));
function empty(w, s) {   // today, before there is a script
  const c = el('section', { class: 'card glass script' }), wait = s && (s.want === 'queued' || s.want === 'writing');
  if (wait) c.append(el('div', { class: 'writing' }, el('i', { class: 'orb spin' }), el('p', {}, !S.mac ? 'Claude starts when your Mac is on.' : (() => { const r = (S.runs || []).find(x => x.ref === 's' + s.n && onIt(x)); return r ? `${TEAM[r.agent][0]}: ${last(r)}` : 'Your team is starting on today\'s script. This takes a few minutes.'; })())), byApp(w, () => s.facts || ''));
  else {
    if (s?.want === 'failed') c.append(el('p', { class: 'warn' }, s.note || 'The script was not written. Try again.'));
    if (w === 'dxb') c.append(el('h2', {}, 'What happened in Dubai today?'), el('p', { class: 'dim' }, 'Paste the summary from Muse. Claude turns it into today\'s script.'), ...feed(w, s?.facts));
    else c.append(el('h2', {}, 'Today\'s script is on its way'), el('p', { class: 'dim' }, 'Early every morning your team researches, writes and checks a new script. Your Mac must be on.'), ib('plan', 'Find today\'s topic', () => ask('pro', ''), 'go wide'), ib('bulb', 'Use my own topic', () => sheet('Your topic', ...feed('pro')), 'wide'), byApp(w, () => ''));
  }
  return c;
}
function editScript(s) {
  const a = el('input', { value: s.title, maxlength: 80 }), t = el('textarea', { rows: 12, maxlength: 4000, value: s.text });
  sheet('Edit script', el('label', {}, 'Title', a), el('label', {}, 'What you say', t), el('p', { class: 'dim' }, 'Leave an empty line between parts. Put **two stars** around the words to highlight.'), ib('check', 'Save script', async () => { await api('script', { n: s.n, title: a.value, text: t.value }); toast('Script saved'); shut?.(); await load(true); }, 'go wide'));
}
let tab = 'script';
const WISH = ['New hook', 'More Gen Z', 'Funnier', 'Shorter', 'More drama', 'Simpler words', 'More Hindi', 'More English'];
function remake(s) {   // tell the same topic again, with his wish or without one
  const cap = tab === 'caption', t = el('textarea', { rows: 3, maxlength: 1000, placeholder: 'Optional. For example: start with the 38 applications' }), what = cap ? 'caption' : 'script';
  sheet('Recreate ' + what, el('p', {}, 'Leave it empty for a surprise, or say what you want. The topic and facts stay the same.'), el('div', { class: 'chips' }, WISH.map(x => el('button', { type: 'button', onclick: () => { t.value = (t.value.trim() ? t.value.trim() + ', ' : '') + x.toLowerCase(); } }, x))), t,
    ib('redo', 'Recreate ' + what, async () => { await api('remake', { n: s.n, part: what, how: t.value }); shut?.(); toast(S.mac ? 'Claude is on it. About a minute.' : 'Saved. Claude starts when your Mac is on.'); await load(true); }, 'go wide'),
    ib('chat', 'Use the Claude app instead', async () => { await copy(`Recreate this ${what} for my Instagram Reel. Same topic, same facts, nothing invented. ${t.value.trim() ? 'My wish: ' + t.value.trim() : 'Surprise me with a clearly different hook and structure.'}\n\n${cap ? s.caption : plain(s.text)}`, 'Prompt'); sheet('Recreate it in the Claude app', el('p', {}, 'The prompt is copied. Paste it in Claude, then bring the result back here.'), el('a', { class: 'b go wide', href: 'https://claude.ai/new', target: '_blank', rel: 'noopener' }, 'Open Claude'), !cap && ib('edit', 'Paste the new script', () => editScript(s), 'wide')); }, 'quiet'));
}
function script(s, hero) {
  const w = of(s), c = el('section', { class: 'card glass script' }), label = el('p', { class: 'dim' }, `${tag(s)}, ${s.date === day(new Date()) ? 'today' : date(s.date)}`, s.done && el('span', { class: 'pill vi' }, 'Filmed'));
  const text = el('textarea', { id: 'cap', rows: 13, maxlength: 2200, value: s.caption, 'aria-label': 'Instagram caption' }), save = async () => { const v = text.value.trim(); if (v === s.caption) return; await api('caption', { n: s.n, caption: v }); s.caption = v; toast('Caption saved'); }; text.onchange = () => save().catch(e => toast(e.message));
  const body = el('div', { class: 'txt' }), busy = s.want === 'queued' || s.want === 'writing', again1 = ib('redo', 'Recreate script', () => remake(s), 'wide'); let bar = el('div');
  const paint = () => {
    bar.replaceWith(bar = tabs([['script', 'Script'], ['caption', 'Caption']], tab, k => { tab = k; paint(); }));
    if (tab === 'script') body.replaceChildren(...rich(s.text));
    else body.replaceChildren(text, el('p', { class: 'dim' }, 'This goes on Instagram with the reel. Tap to edit. You can still change it before it posts.'));
    again1.hidden = busy || s.done && tab === 'script'; again1.querySelector('span').textContent = tab === 'caption' ? 'Recreate caption' : 'Recreate script';
  };
  c.append(label, el('h2', {}, s.title), up ? '' : el('div', { class: 'row' }, ib('cam', s.done ? 'Film again' : 'Film now', () => shoot(s), 'go'), ib('up', 'Upload', () => add(s))), s.ask || s.src?.length ? el('div', { class: 'ask' }, s.ask && el('p', {}, s.ask), (s.src || []).map(x => el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.title || new URL(x.url).hostname))) : '', bar, body); paint();
  c.append(el('div', { class: 'row three' }, ib('copy', 'Copy', () => tab === 'script' ? copy(plain(s.text), 'Script') : copy(text.value, 'Caption')), ib('edit', 'Edit', () => tab === 'script' ? editScript(s) : text.focus()), ib(s.done ? 'back' : 'check', s.done ? 'Not filmed' : 'Filmed', act('done', { n: s.n, done: !s.done }, s.done ? 'Not filmed' : 'Marked as filmed'))));
  if (busy) c.append(el('div', { class: 'writing' }, el('i', { class: 'orb spin' }), el('p', {}, S.mac ? 'Claude is writing a new version. This one stays until it is ready.' : 'Claude starts when your Mac is on.')));
  else if (s.note) c.append(el('p', { class: 'warn' }, s.note));
  c.append(again1); if (s.prev && !busy) c.append(ib('back', 'Bring back the last version', act('undo', { n: s.n }, 'The other version is back'), 'quiet'));
  if (!busy && !s.done && s.date === day(new Date())) c.append(ib('pen', of(s) === 'dxb' ? s.facts ? 'New Muse summary' : 'Add today\'s Muse summary' : 'Another topic', () => again(s), of(s) === 'dxb' && !s.facts ? 'wide' : 'quiet'));
  return c;
}

// ---------- add a video, with or without the Mac ----------
function add(s, file) {
  const notes = el('textarea', { rows: 2, placeholder: 'For example: keep the pause after the first line' }), m = () => meta(s, notes.value), use = f => file ? f(file) : pick(x => vet(s, x, f));
  sheet(file ? 'Who edits this take?' : 'Add your video', s && el('p', { class: 'dim' }, `${tag(s)} ${s.title}`),
    choice('mac', 'Edit on my Mac', S.mac ? 'Mac is on. Upload and you are done' : 'Mac is off. It starts when the Mac is back', () => use(f => start(f, m()))),
    choice('chat', 'Edit in the Claude app', 'No Mac needed. Sends your video and the prompt', () => use(f => handoff(s, f, notes.value))),
    !file && choice('check', 'It is already edited', 'Goes straight to approval', () => pick(f => start(f, { ...m(), final: true }))),
    el('label', {}, 'Note for the edit, if you have one', notes));
}
const PROMPT = (s, notes) => { const w = s ? of(s) : world === 'dxb' ? 'dxb' : 'pro'; return `Edit the attached video into a finished Instagram Reel with my "shai-reel-editor" skill.

Brand: ${w}  (${WORLD[w].sign})
Title: ${s ? `${tag(s)} ${s.title}` : 'choose a short, catchy one'}
${s ? `Chip on screen: ${tag(s)}\n` : ''}Notes: ${notes || 'none'}

Script I read (use it to correct the captions; keep Hinglish in Roman letters):
${s ? plain(s.text) : '(no script, go by what I say)'}

${s?.caption ? `Instagram caption, already approved:\n${s.caption}` : 'Also write the Instagram caption, at most 5 hashtags.'}

About 30 seconds, high energy, many different transitions and effects, my face and voice natural. Do not ask me questions. Check your own render, then send me the MP4 under 50 MB so I can add it in SHAI.`; };
function handoff(s, file, notes = '') {
  const p = PROMPT(s, notes), f = new File([file], /\.(mp4|mov|m4v)$/i.test(file.name || '') ? file.name : 'clip.mp4', { type: file.type || 'video/mp4' }), can = navigator.canShare?.({ files: [f] });
  const clip = () => navigator.clipboard?.writeText(p).catch(() => {});
  sheet('Edit in the Claude app', el('ol', { class: 'how' },
    el('li', {}, el('strong', {}, 'Send the video'), el('span', {}, can ? 'Pick Claude in the list. Your prompt is copied at the same time.' : 'Open Claude and attach the video with +.'),
      can ? ib('send', 'Send to Claude', async () => { clip(); try { await navigator.share({ files: [f], text: p }); toast('Prompt copied. Paste it in Claude.'); } catch (e) { if (e.name !== 'AbortError') throw new Error('This phone could not share the video. Attach it in Claude yourself.'); } }, 'go wide') : el('a', { class: 'b go wide', href: 'https://claude.ai/new', target: '_blank', rel: 'noopener', onclick: clip }, 'Open Claude')),
    el('li', {}, el('strong', {}, 'Paste the prompt'), el('span', {}, 'If the message box is empty, hold it and tap Paste. Then send.'), ib('copy', 'Copy prompt again', () => copy(p, 'Prompt'), 'wide')),
    el('li', {}, el('strong', {}, 'Bring the reel back'), el('span', {}, 'Save the finished reel from Claude, then add it here to approve and schedule.'), ib('up', 'Add finished reel', () => pick(x => start(x, { ...meta(s, notes), final: true })), 'wide'))),
    el('details', {}, el('summary', {}, 'See the prompt'), el('p', { class: 'dim pre' }, p)));
}
function plus() {
  const s = current();
  sheet('Create', s?.text && choice('cam', 'Film today\'s script', `${tag(s)} ${s.title}`, () => shoot(s)), choice('up', 'Add a video', 'Claude names it and writes the caption', () => add(null)), !s?.done && choice('bulb', world === 'dxb' ? 'Paste a Muse summary' : 'Use my own topic', 'Claude turns it into today\'s script', () => sheet(world === 'dxb' ? 'Muse summary' : 'Your topic', ...feed(world))));
}

// ---------- film ----------
// A real phone app records the voice in full quality, which a web page cannot promise, so that way comes first.
const shoot = s => sheet('Film', el('p', { class: 'dim' }, `${tag(s)} ${s.title}`),
  el('ol', { class: 'how' },
    el('li', {}, el('strong', {}, 'Open your teleprompter'), el('span', {}, 'The script is copied too. Turn Bluetooth off, paste the script and film.'), ib('cam', 'Copy script and open app', async () => { await copy(plain(s.text), 'Script'); store.get('tp') ? runTp() : setTp(s); }, 'go wide')),
    el('li', {}, el('strong', {}, 'Bring the video back'), el('span', {}, 'Save it to Photos, then add it here.'), ib('up', 'Add my video', () => add(s), 'wide'))),
  el('p', { class: 'dim' }, 'SHAI checks your voice before it uploads.'), store.get('tp') && ib('gear', 'App does not open?', () => setTp(s), 'quiet'));
const runTp = () => { location.href = 'shortcuts://run-shortcut?name=Teleprompter'; };   // a web page cannot open this app directly, an iPhone shortcut can
function setTp(s) {
  store.set('tp', null);
  sheet('Let SHAI open the app', el('p', {}, 'The iPhone needs a small shortcut for this. Do it once, about 1 minute.'), el('ol', { class: 'how' },
    el('li', {}, el('strong', {}, 'Make a new shortcut'), el('a', { class: 'b wide', href: 'shortcuts://create-shortcut' }, 'Open Shortcuts')),
    el('li', {}, el('strong', {}, 'Add the action Open App'), el('span', {}, 'Search for "Open App", tap it, then tap the word App and choose Teleprompter for Video.')),
    el('li', {}, el('strong', {}, 'Name it exactly Teleprompter'), el('span', {}, 'Tap the name at the top, choose Rename, type Teleprompter and tap Done.')),
    el('li', {}, el('strong', {}, 'Test it here'), ib('cam', 'Open my teleprompter', () => { store.set('tp', '1'); runTp(); shoot(s); }, 'go wide'))));
}

// camera and prompter in one
function film(s) {
  shut?.(); const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'].find(t => window.MediaRecorder?.isTypeSupported?.(t));
  if (!navigator.mediaDevices?.getUserMedia || !type) return sheet('Filming is not available here', el('p', {}, 'This browser cannot record MP4 video. Film with your camera app, then add the video.'), ib('up', 'Add a video', () => add(s), 'go wide'));
  const words = plain(s.text).split(/\s+/).length; let wpm = Number(store.get('wpm')) || 150, size = Number(store.get('psize')) || 30, stream, rec, parts = [], y = 0, last = 0, run = false, raf, lock, t0, dead = false;
  const cam = el('video', { playsinline: true, autoplay: true, class: 'cam' }); cam.muted = true;
  const mic = el('span', { class: 'mic' }, icon('mic'), el('span', {}, 'Microphone')), hint = el('p', { class: 'dim' }, 'Tap the words to pause or go on');
  const copyBox = el('div', { class: 'lines', style: `font-size:${size}px` }, rich(s.text)), pane = el('div', { class: 'pane' }, copyBox), clock = el('span', { class: 'pill' }, 'Ready'), count = el('div', { class: 'count' });
  const place = () => { copyBox.style.transform = `translateY(${-y}px)`; };
  const roll = t => { if (run) { y += (t - last) / 1000 * copyBox.scrollHeight / (words / wpm * 60); place(); } last = t; if (rec?.state === 'recording') { const n = Math.floor((Date.now() - t0) / 1000); clock.textContent = `${Math.floor(n / 60)}:${pad(n % 60)}`; } raf = requestAnimationFrame(roll); };
  const close = () => { dead = true; run = false; cancelAnimationFrame(raf); if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } stream?.getTracks().forEach(t => t.stop()); lock?.release?.(); box.remove(); document.body.classList.remove('filming'); };
  const rb = el('button', { type: 'button', class: 'rec', 'aria-label': 'Start recording', onclick: async () => {
    if (rec?.state === 'recording') { run = false; return rec.stop(); } if (!stream || count.textContent) return;
    y = 0; place(); tools.hidden = true; for (const n of [3, 2, 1]) { count.textContent = n; await new Promise(z => setTimeout(z, 800)); if (dead) return; } count.textContent = '';
    parts = []; rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192e3 }); rec.ondataavailable = e => e.data.size && parts.push(e.data);
    rec.onstop = () => { const f = new File(parts, `${tag(s)} take.mp4`, { type: 'video/mp4' }); close(); review(s, f); }; rec.start(1000); t0 = Date.now(); run = true; rb.classList.add('on'); rb.setAttribute('aria-label', 'Stop recording');
  } });
  const slide = (label, min, max, val, on) => { const r = el('input', { type: 'range', min, max, value: val }); r.oninput = () => on(Number(r.value)); return el('label', {}, label, r); };
  let fromBar = el('div'); const START = { low: 'Bottom', mid: 'Middle', top: 'Top' }, startAt = k => { store.set('pfrom', k); pane.dataset.from = k; const b = tabs(Object.entries(START), k, startAt); fromBar.replaceWith(b); fromBar = b; };   // where the first line waits; it then moves up towards the camera
  startAt(START[store.get('pfrom')] ? store.get('pfrom') : 'mid');
  const tools = el('div', { class: 'tools' }, slide('Speed', 100, 220, wpm, v => { wpm = v; store.set('wpm', v); }), slide('Text size', 22, 46, size, v => { size = v; store.set('psize', v); copyBox.style.fontSize = v + 'px'; }), el('div', { class: 'from' }, el('span', {}, 'Text starts'), fromBar));
  const box = el('div', { class: 'film', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Film' }, cam, pane, count, el('div', { class: 'bar' }, el('button', { type: 'button', class: 'round', 'aria-label': 'Close', onclick: close }, icon('x')), mic, clock), el('div', { class: 'ctl' }, tools, rb, hint));
  pane.onclick = () => { if (rec?.state === 'recording') run = !run; };
  document.body.append(box); document.body.classList.add('filming'); raf = requestAnimationFrame(roll);
  // the phone's own microphone at full quality; a Bluetooth headset or smart glasses would record like a phone call
  const sound = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: { ideal: 48000 } }, wireless = n => /bluetooth|airpod|buds|headset|hands.?free|glasses|ray.?ban|meta|beats|watch/i.test(n);
  const setMic = t => { const n = t?.label || 'Microphone', bad = wireless(n) || (t?.getSettings?.().sampleRate || 48000) < 32000; mic.lastChild.textContent = n.replace(/ ?microphone$/i, '') || n; mic.classList.toggle('bad', bad); hint.textContent = bad ? 'This microphone sounds like a phone call. Turn off Bluetooth for a clear voice.' : 'Tap the words to pause or go on'; };
  const own = async x => {   // swap to the built-in microphone when the phone picked another one
    let t = x.getAudioTracks()[0]; const all = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'audioinput'), best = all.find(d => /iphone|ipad|built.?in|internal|phone/i.test(d.label) && !wireless(d.label));
    if (t && best && best.label !== t.label) try { const y = await navigator.mediaDevices.getUserMedia({ audio: { ...sound, deviceId: { exact: best.deviceId } } }); x.removeTrack(t); t.stop(); t = y.getAudioTracks()[0]; x.addTrack(t); } catch { /* keeps the first one */ }
    setMic(t); return x;
  };
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, audio: sound }).then(own)
    .then(async x => { if (dead) return x.getTracks().forEach(t => t.stop()); stream = x; cam.srcObject = x; lock = await navigator.wakeLock?.request('screen').catch(() => null); }).catch(() => { close(); sheet('Camera is blocked', el('p', {}, 'Allow the camera and microphone for this app in your phone settings, or film with your camera app and add the video.'), ib('up', 'Add a video', () => add(s), 'go wide')); });
}
function quiet(db) {   // ten levels a second: is the voice missing at the start, or everywhere?
  if (db.length < 30) return ''; const top = [...db].sort((a, b) => b - a)[Math.floor(db.length * .1)]; if (top < -46) return 'Your voice is very quiet in this take. Film it again, closer to the phone.';
  let i = 0; while (i + 10 < db.length && Math.max(...db.slice(i, i + 10)) < top - 14) i++; return i >= 15 ? `The first ${Math.round((i + 9) / 10)} seconds are almost silent. If you were speaking there, film it again.` : '';
}
async function take(f) {   // after filming: was the voice recorded clearly?
  const b = new DataView(await f.slice(0, 3e5).arrayBuffer()); let rate = 0;
  for (let i = 0; i + 32 < b.byteLength; i++) if (b.getUint32(i) === 0x6d703461 && b.getUint32(i + 4) === 0) { rate = b.getUint32(i + 28) >>> 16; break; }   // the sound track's sample rate
  if (rate && rate < 32000) return 'Your voice was recorded in phone-call quality. Turn off Bluetooth (headphones, smart glasses) and film again.';
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, a = (await new C(1, 1, 44100).decodeAudioData(await f.arrayBuffer())), d = a.getChannelData(0), h = Math.floor(a.sampleRate / 10), db = [];
  for (let i = 0; i + h <= d.length; i += h) { let q = 0; for (let k = i; k < i + h; k += 4) q += d[k] * d[k]; db.push(10 * Math.log10(q * 4 / h + 1e-9)); }
  const o = new C(1, d.length, a.sampleRate), n = o.createBufferSource(), hp = o.createBiquadFilter(), hp2 = o.createBiquadFilter(); n.buffer = a; hp.type = hp2.type = 'highpass'; hp.frequency.value = hp2.frequency.value = 2400; n.connect(hp).connect(hp2).connect(o.destination); n.start();
  const hi = (await o.startRendering()).getChannelData(0); let x = 0, y = 0; for (let i = 0; i < d.length; i += 3) { x += hi[i] * hi[i]; y += d[i] * d[i]; }
  return quiet(db) || (10 * Math.log10((x + 1e-9) / (y + 1e-9)) < -23 ? 'Your voice sounds muffled. Turn off Bluetooth, keep the phone closer and film again.' : '');
}
function vet(s, f, go) {   // a video he adds: stop before the upload if the voice is bad
  let off = false; const box = sheet('Checking your voice', el('div', { class: 'writing' }, el('i', { class: 'orb spin' }), el('p', {}, 'This takes a few seconds.'))), t = setTimeout(() => next(''), 20000), mine = shut;
  const next = w => { if (off) return; off = true; clearTimeout(t); if (!box.isConnected) return; mine(); if (!w) return go(f);
    sheet('Your voice is not clear', el('p', { class: 'warn', role: 'alert' }, w), el('video', { src: URL.createObjectURL(f), controls: true, playsinline: true }), s?.text && ib('cam', 'Film again', () => shoot(s), 'go wide'), ib('check', 'Use it anyway', () => { shut?.(); go(f); }, 'wide')); };
  take(f).then(next).catch(() => next(''));
}
function review(s, f) {
  const note = el('p', { class: 'dim', role: 'status' }, 'Checking your voice...'); take(f).then(w => { note.textContent = w || 'Your voice sounds clear.'; note.className = w ? 'warn' : 'dim'; }).catch(() => { note.textContent = 'Play a few seconds to check your voice.'; });
  const u = URL.createObjectURL(f), can = navigator.canShare?.({ files: [f] });
  sheet('Keep this take?', note, el('video', { src: u, controls: true, playsinline: true }), ib('check', 'Use this take', () => add(s, f), 'go wide'), el('div', { class: 'row' }, ib('cam', 'Film again', b => { if (sure(b, 'Tap again', 'Film again')) film(s); }), can && ib('save', 'Save to phone', () => navigator.share({ files: [f] }).catch(() => {}))));
}

// ---------- Instagram ----------
const ext = (t, href) => el('a', { class: 'b wide', href, target: '_blank', rel: 'noopener' }, t);
function connect() {
  sheet('Turn on auto-posting', el('p', {}, 'Free, with Buffer. Do this once, about 5 minutes. Then approved reels and stories post by themselves.'), el('ol', { class: 'how' },
    el('li', {}, el('strong', {}, 'Make a free Buffer account'), el('span', {}, 'Choose the Free plan.'), ext('Open Buffer', 'https://buffer.com/signup')),
    el('li', {}, el('strong', {}, 'Connect Instagram there'), el('span', {}, 'In Buffer: Channels, then Instagram. Log in as shrey.ai.dev. It must be a Business or Creator account.')),
    el('li', {}, el('strong', {}, 'Create a key'), el('span', {}, 'In Buffer: Settings, then API. Create a personal key with all permissions and copy it.'), ext('Open Buffer API settings', 'https://publish.buffer.com/settings/api')),
    el('li', {}, el('strong', {}, 'Save the key in Supabase'), el('span', {}, 'Name: BUFFER_API_KEY. Value: paste the key. Never send the key to anyone or paste it in a chat.'), ib('copy', 'Copy the name', () => copy('BUFFER_API_KEY', 'Name'), 'wide'), ext('Open Supabase secrets', 'https://supabase.com/dashboard/project/nfnsbgjemhpnasnzsawn/functions/secrets')),
    el('li', {}, el('strong', {}, 'Check'), el('span', {}, 'SHAI shows your account name when it works.'), ib('check', 'Check connection', async () => { await load(true); if (auto()) { shut?.(); toast('Connected to @' + S.insta.name); } else throw new Error(S.insta?.error || 'Not connected yet. A new key can take a minute.'); }, 'go wide'))));
}

// ---------- the team ----------
const TEAM = {
  analyst: ['Analyst', 'Reads how every reel performed', 'M4 20V10M10 20V4M16 20v-7M21 20H3'], strategist: ['Strategist', 'Decides the direction, caption, tags and time', 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  researcher: ['Researcher', 'Finds the topic and checks the facts', 'M10.5 4a6.5 6.5 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500 21 21'], writer: ['Writer', 'Writes the script and caption', 'M4 20l1-4L16 5l3 3L8 19zM13 20h7'],
  critic: ['Script checker', 'Checks facts, hook and language', 'M6 3h8l4 4v14H6zM9 13l2.200 2.200L15.500 11'], editor: ['Editor', 'Cuts the reel in your approved style', 'M6 6l12 12M18 6 6 18M5 7.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  checker: ['Reel checker', 'Watches the finished reel for faults', 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z'], designer: ['Cover designer', 'Makes the Instagram cover', 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15.500 8.500h.01'],
  publisher: ['Publisher', 'Sends reel and story to Buffer', 'M4 12l16-8-6 16-3-7z']
};
for (const [k, t] of Object.entries(TEAM)) ICON['a_' + k] = t[2];
const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : soft(new Date(t)); };
const runsOf = a => (S.runs || []).filter(r => r.agent === a), onIt = r => r?.status === 'working' && Date.now() - new Date(r.log.at(-1)?.t || r.at) < 40 * 6e4, last = r => r?.log.at(-1)?.say || '';
const state1 = r => !r ? ['Waiting', ''] : onIt(r) ? ['Working', 'hot'] : r.status === 'failed' ? ['Look here', 'bad'] : r.status === 'done' ? ['Done', 'vi'] : ['Waiting', ''];
const face = (a, r) => el('span', { class: 'ico' + (onIt(r) ? ' spin' : '') }, icon('a_' + a));
function member(a) {
  const r = runsOf(a)[0], [t, c] = state1(r);
  return el('button', { type: 'button', class: 'line agent', onclick: () => log(a) }, face(a, r), el('span', {}, el('strong', {}, TEAM[a][0]), el('span', { class: 'dim' }, r ? last(r) : TEAM[a][1]), r && el('span', { class: 'dim small' }, `${/^(day|s\d)/.test(r.ref) && !/^(Dubai|Trick)/.test(r.title) ? '' : r.title + ', '}${ago(r.ended_at || r.log.at(-1)?.t || r.at)}`)), el('span', { class: 'pill ' + c }, t));
}
const trail = r => el('ol', { class: 'trail' }, r.log.map(x => el('li', {}, el('span', { class: 'dim small' }, new Date(x.t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })), el('span', {}, x.say))));
function log(a) {
  const l = runsOf(a).slice(0, 12); sheet(TEAM[a][0], el('p', { class: 'dim' }, TEAM[a][1]), ...(l.length ? l.map(r => el('section', { class: 'card glass' }, el('div', { class: 'set' }, el('strong', {}, r.title), el('span', { class: 'dim small' }, soft(new Date(r.at)))), trail(r))) : [el('p', { class: 'empty' }, 'Nothing yet. Every job this agent does appears here.')]));
}
const path = id => { const l = (S.runs || []).filter(r => r.ref === id).slice().reverse(); return l.length ? el('details', { class: 'card glass' }, el('summary', {}, 'Who did what'), l.map(r => el('div', { class: 'did' }, el('div', { class: 'set' }, el('strong', {}, TEAM[r.agent]?.[0] || r.agent), el('span', { class: 'pill ' + state1(r)[1] }, state1(r)[0])), trail(r)))) : ''; };
const NUM = [['views', 'views'], ['averageTimeWatched', 's watched'], ['shares', 'shares'], ['saves', 'saves'], ['follows', 'follows']];
const numbers = m => NUM.filter(([k]) => m?.[k] != null).map(([k, t]) => k === 'averageTimeWatched' ? `${Math.round(m[k] * 10) / 10} s average watch` : `${Number(m[k]).toLocaleString('en-IN')} ${Number(m[k]) === 1 ? t.replace(/s$/, '') : t}`).join(', ');
function direction(p) {   // today's plan, one series
  const row = (a, b) => b && el('div', {}, el('strong', {}, a), el('p', { class: 'dim' }, b)); return [row('Topic', p.topic), row('First line', p.hook), row('Length and build', p.shape), row('Caption', p.caption), row('The one request', p.ask), row('Hashtags', (p.tags || []).join(' ')), row('Usual time', p.time && new Date(`2026-01-01T${p.time}`).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })), row('Why', p.why)];
}
const pilot = () => { const t = el('input', { type: 'checkbox', checked: S.autopilot, role: 'switch' }); t.onchange = () => api('autopilot', { on: t.checked }).then(() => { S.autopilot = t.checked; toast(t.checked ? 'Autopilot is on' : 'Autopilot is off. You approve each reel'); drawn = ''; draw(); }).catch(e => { t.checked = !t.checked; toast(e.message); });
  return el('section', { class: 'card glass' }, el('label', { class: 'chk sw' }, el('span', {}, el('strong', {}, 'Autopilot'), el('span', { class: 'dim' }, S.autopilot ? 'You only film. Reels that pass every check post by themselves.' : 'Off. Each reel waits for your OK.')), t)); };

// ---------- one reel ----------
function slot(n = 0) {   // next free days at this series' usual time
  const v0 = S.videos.find(v => v.id === open), w = v0 ? of(v0) : world, [h, m] = (S.times?.[w] || S.time).split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); const taken = new Set(S.videos.filter(v => of(v) === w && ['approved', 'posting'].includes(v.status) && v.id !== open).map(v => day(new Date(v.post_at))));
  for (let k = 0; ; d.setDate(d.getDate() + 1)) if (d > Date.now() + 6e5 && !taken.has(day(d)) && k++ === n) return d;
}
const newVersion = (v, cap) => el('section', { class: 'card glass' }, el('h3', {}, 'Want something different?'), el('p', { class: 'dim' }, 'This reel was edited in the Claude app. Ask for the change in that chat, then add the new version here.'), ib('up', 'Add new version', () => pick(f => start(f, { title: v.title, caption: cap.value, script: v.script_n, brand: of(v), final: true })), 'wide'));
const FIXES = ['Cover:', 'Edit it again from scratch', 'Captions are missing', 'Empty part at the start', 'Music is too loud', 'My voice is missing at the start', 'A line is missing', 'Fix a caption word:', 'Shorter hook', 'More effects', 'Calmer effects', 'Different music'];
function fix(v) {   // say what is wrong; Claude changes only that
  const busy = BUSY.includes(v.status), t = el('textarea', { id: 'chg', rows: 3, maxlength: 3000, placeholder: 'For example: at 0:05 my voice is cut, keep that line' });
  return el('section', { class: 'card glass' }, el('h3', {}, 'What should change?'), v.next && el('p', { class: 'ask' }, 'Next: ' + v.next), el('div', { class: 'chips' }, FIXES.map(x => el('button', { type: 'button', onclick: () => { t.value = (t.value.trim() ? t.value.trim() + '. ' : '') + x + (x.endsWith(':') ? ' ' : ''); t.focus(); } }, x))), t,
    ib('send', 'Send to Claude', async () => { if (!t.value.trim()) return t.focus(); const c = $('cap'); await api('change', { id: v.id, text: t.value, ...(c ? { caption: c.value } : {}) }); toast(busy ? 'Saved. Claude does it right after this version.' : 'Sent. You will be notified when it is ready.'); await load(true); if (!busy) go('reels'); }, 'wide'), busy && el('p', { class: 'dim' }, 'You can write this while the edit is running.'));
}
function detail(v) {
  const live = auto(), out = [back('reels', 'Reels'), head(v.title, null, pill(v)), steps(v)], s = S.scripts.find(x => x.n === v.script_n);
  if (v.error) out.push(el('p', { class: 'warn' }, v.error));
  if (v.status === 'review' && v.team?.issues?.length) out.push(el('section', { class: 'note' }, el('strong', {}, 'The checker wants you to look at this'), v.team.issues.map(x => el('p', {}, x)), el('p', { class: 'dim' }, 'Approve it if it looks fine, or say what should change.')));
  const done = v.url && !BUSY.includes(v.status);
  if (done && v.rawUrl) { const box = el('div'), show = k => box.replaceChildren(tabs([['edit', 'Edited reel'], ['raw', 'Raw video']], k, show), el('video', { src: k === 'raw' ? v.rawUrl : v.url, poster: k === 'raw' ? null : v.img, controls: true, playsinline: true, preload: 'metadata' })); box.className = 'two'; show('edit'); out.push(box); }
  else if (done || v.rawUrl) out.push(!done && el('p', { class: 'dim' }, 'Your raw video'), el('video', { src: done ? v.url : v.rawUrl, poster: done ? v.img : null, controls: true, playsinline: true, preload: 'metadata' }));
  if (done && v.cover_ms && v.status !== 'posted') out.push(el('p', { class: 'dim' }, 'The picture above is your Instagram cover. To change it, tap Cover below and say what you want.'));
  if (!v.final && ['queued', 'working', 'review', 'approved', 'manual'].includes(v.status)) out.push(fix(v));
  out.push(path(v.id));
  if (['review', 'approved'].includes(v.status)) {
    const cap = el('textarea', { id: 'cap', rows: 9, value: v.caption, maxlength: 2200 }), at = el('input', { type: 'datetime-local', value: local(v.post_at ? new Date(v.post_at) : slot()), 'aria-label': 'Date and time' }), reel = el('input', { type: 'checkbox', checked: v.post_reel }), story = el('input', { type: 'checkbox', checked: v.post_story });
    const chips = el('div', { class: 'chips' }), name = () => { const t = new Date(at.value); go1.querySelector('span').textContent = isNaN(t) ? 'Choose a time' : v.status === 'approved' ? (live ? 'Save for ' : 'Remind me: ') + soft(t) : (live ? 'Approve for ' : 'Set reminder: ') + soft(t); };
    const paint = () => { chips.replaceChildren(...[slot(0), slot(1)].map(d => el('button', { type: 'button', 'aria-pressed': String(local(d) === at.value), onclick: () => { at.value = local(d); paint(); } }, soft(d)))); name(); };
    if (held(v)) {   // it is in Buffer: show what Buffer says, nothing else
      out.push(el('section', { class: 'card glass' }, v.post_at ? [el('h3', {}, 'Scheduled by Buffer'), el('p', { class: 'when' }, soft(new Date(v.post_at))), el('p', { class: 'dim' }, `The ${v.post_reel ? 'reel' : 'story'} goes out then.${v.post_reel && v.post_story ? ' The story goes out one minute later.' : ''} To move it, drag it in Buffer. SHAI picks up the new time.`)] : [el('div', { class: 'writing' }, el('i', { class: 'orb spin' }), el('p', {}, 'Sending to Buffer. The time appears here when Buffer confirms it, and you get a notification.'))], ext('Open Buffer', 'https://publish.buffer.com')),
        v.caption && el('section', { class: 'card glass' }, el('h3', {}, 'Caption'), el('p', { class: 'dim pre' }, v.caption), el('p', { class: 'dim' }, 'To change it, cancel first.')), el('section', { class: 'plain' }, ib('back', 'Cancel and take it out of Buffer', act('unschedule', { id: v.id }, 'Taken out of Buffer'), 'quiet'), ...more(v)));
      return out;
    }
    if (via()) {
      const send = async now => { await api('approve', { id: v.id, now, caption: cap.value, reel: reel.checked, story: story.checked }); toast(now ? 'Posting now' : 'Sent to Buffer. The time comes in a minute.'); await load(true); go('reels', v.id); };
      out.push(el('section', { class: 'card glass' }, el('h3', {}, 'Caption'), cap, ib('copy', 'Copy caption', () => copy(cap.value, 'Caption'), 'quiet')), el('section', { class: 'card glass' }, el('h3', {}, 'Post as'), el('div', { class: 'row' }, el('label', { class: 'chk' }, reel, 'Reel'), el('label', { class: 'chk' }, story, 'Story')), el('p', { class: S.insta.error ? 'warn' : 'dim' }, S.insta.error || 'The strategist picks the best free time. You see it here once Buffer confirms it.')));
      if (v.final) out.push(newVersion(v, cap));
      out.push(el('section', { class: 'plain' }, ib('send', 'Post now', async b => { if (sure(b, 'Tap again to post now', 'Post now')) await send(true); }, 'quiet'), ...more(v)), el('div', { class: 'dock fixed' }, ib('check', 'Approve and send to Buffer', () => send(false), 'go wide')));
      return out;
    }
    const save = async t => { await api('approve', { id: v.id, at: t.toISOString(), caption: cap.value, reel: reel.checked, story: story.checked }); toast((live ? 'Scheduled for ' : 'Reminder set for ') + soft(t)); await load(true); go('reels'); };
    const go1 = ib('check', '', () => { const t = new Date(at.value); if (isNaN(t)) throw new Error('Choose a time'); if (t < Date.now() - 6e4) throw new Error('That time has passed. Choose a later one.'); return save(t); }, 'go wide'); at.onchange = paint; paint();
    out.push(el('section', { class: 'card glass' }, el('h3', {}, 'Caption'), cap, ib('copy', 'Copy caption', () => copy(cap.value, 'Caption'), 'quiet')),
      el('section', { class: 'card glass' }, el('h3', {}, 'When to post'), chips, at, el('div', { class: 'row' }, el('label', { class: 'chk' }, reel, 'Reel'), el('label', { class: 'chk' }, story, 'Story')), !live && el('p', { class: 'dim' }, S.insta?.error || 'Instagram is not connected, so this only sets a reminder. You post it yourself.'), !live && ib('link', 'Turn on auto-posting', connect, 'wide')));
    if (v.final) out.push(newVersion(v, cap));
    out.push(el('section', { class: 'plain' }, ib('send', live ? 'Post now' : 'Post it myself now', async b => { if (live && !sure(b, 'Tap again to post now', 'Post now')) return; await save(new Date()); }, 'quiet'), v.status === 'approved' && ib('back', 'Cancel schedule', act('unschedule', { id: v.id }, 'Schedule cancelled'), 'quiet'), ...more(v)), el('div', { class: 'dock fixed' }, go1));
    return out;
  }
  const c = el('section', { class: 'card glass' });
  if (BUSY.includes(v.status)) c.append(el('p', {}, sub(v)), el('p', { class: 'dim' }, S.mac ? S.autopilot ? 'You can close the app. Your team edits, checks and posts it, and tells you the time.' : 'You can close the app. A notification comes when it is ready.' : 'Turn on your Mac to start the edit, or edit it in the Claude app now.'), S.mac ? '' : ib('chat', 'Edit in the Claude app', () => pick(f => handoff(s, f, '')), 'wide'));
  if (v.status === 'uploading' && up?.job?.id !== v.id) c.append(el('p', {}, 'This upload did not finish. Delete it and upload the video again.'));
  if (v.status === 'manual') c.append(el('p', {}, 'Save the reel, copy the caption, then post both in Instagram.'), el('div', { class: 'row' }, v.save && el('a', { class: 'b', href: v.save }, icon('save'), el('span', {}, 'Save video')), ib('copy', 'Copy caption', () => copy(v.caption, 'Caption'))), ib('check', 'I posted it', act('posted', { id: v.id }, 'Marked as posted'), 'go wide'), btn('Choose another time', act('unschedule', { id: v.id }), 'quiet'));
  if (v.link) c.append(el('a', { class: 'b go wide', href: v.link, target: '_blank', rel: 'noopener' }, 'See it on Instagram'));
  if (v.status === 'failed') c.append(btn('Try again', act('retry', { id: v.id }, 'Trying again'), 'go wide'), v.post_at || v.buf ? btn('I posted it myself', act('posted', { id: v.id }, 'Marked as posted'), 'quiet') : '');
  if (v.caption && ['posted', 'posting'].includes(v.status)) c.append(ib('copy', 'Copy caption', () => copy(v.caption, 'Caption')));
  if (c.childNodes.length) out.push(c); out.push(el('section', { class: 'plain' }, ...more(v))); return out;
}
const more = v => [v.save && !BUSY.includes(v.status) && v.status !== 'manual' && el('a', { class: 'b quiet', href: v.save }, icon('save'), el('span', {}, 'Save video')), !['working', 'posting'].includes(v.status) && up?.job?.id !== v.id && ib('bin', 'Delete', async b => { if (!sure(b, 'Tap again to delete', 'Delete')) return; await api('remove', { id: v.id }); toast('Deleted. The copy on your Mac stays.'); await load(true); go('reels'); }, 'quiet danger')];

// ---------- screens ----------
const mine = a => a.filter(x => of(x) === world), current = (k = day(new Date())) => mine(S.scripts).find(x => x.date === k);
const SCREEN = {
  today() {
    const now = day(new Date()), k = sel || now, s = current(k), out = [...masthead(), setup(), !auto() && el('button', { type: 'button', class: 'choice', style: 'margin-bottom:14px', onclick: connect }, el('span', { class: 'ico' }, icon('link')), el('span', {}, el('strong', {}, 'Auto-posting is off'), el('span', { class: 'dim' }, 'Turn it on for free so reels post by themselves'))), days()];
    if (k !== now) {   // another day: what was filmed, posted or is scheduled
      const vs = onDay(k), name = date(k); out.push(el('h1', { class: 'gap' }, name), ...vs.map(v => choice('reels', v.title, `${WORLD[of(v)].name}. ${label(v)}, ${sub(v)}`, () => go('reels', v.id))));
      if (s?.text) out.push(script(s)); else if (!vs.length || k < now) out.push(el('p', { class: 'empty' }, k > now ? `${WORLD[world].name}'s script is made on the day itself, so it is fresh.` : `No ${WORLD[world].name} script on this day.`)); return out;
    }
    const vs = mine(S.videos), need = vs.filter(v => NEED.includes(v.status)), busy = vs.filter(v => BUSY.includes(v.status) || v.status === 'posting');
    return [...out, ...need.map(big), progress(), ...busy.map(v => el('button', { type: 'button', class: 'card glass live', onclick: () => go('reels', v.id) }, el('strong', {}, v.title), el('span', { class: 'dim' }, sub(v)), steps(v))),
      el('h1', { class: 'gap' }, s?.done ? 'Filmed for today' : s?.text ? 'Ready to film' : 'Today\'s script'), s?.text ? script(s) : empty(world, s)];
  },
  reels() {
    const v = open && S.videos.find(x => x.id === open); if (v) return detail(v); const l = mine(S.videos);
    return [...masthead(), head('Reels', l.length ? `${l.filter(x => x.status === 'posted').length} posted, ${l.filter(x => x.status === 'approved').length} scheduled` : null), progress(), l.length ? el('div', { class: 'grid' }, l.map(tile)) : el('div', { class: 'card glass' }, el('p', {}, 'Your reels appear here after you film or add a video.'), ib('plus', 'Create', plus, 'go wide'))];
  },
  team() {
    const p = S.strategy, w = world === 'dxb' ? 'dxb' : 'pro', st = (S.stats || []).filter(x => x.brand === w), busy = (S.runs || []).filter(onIt).length;
    return [...masthead(), head('Your team', busy ? `${busy} working right now` : 'All jobs are done for now'), pilot(), !S.mac && el('p', { class: 'note' }, 'Your Mac is off. Research, scripts and editing start when it is on.'),
      el('section', { class: 'list glass' }, Object.keys(TEAM).map(member)),
      el('h2', { class: 'gap' }, 'Today\'s plan'), p ? el('section', { class: 'card glass plan' }, el('p', {}, p.summary), p.date !== day(new Date()) && el('p', { class: 'dim' }, `Made on ${date(p.date)}`), direction(p[w] || {}), p.test && el('div', {}, el('strong', {}, 'Today\'s test'), el('p', { class: 'dim' }, p.test)), p.sources?.length && el('div', { class: 'ask' }, p.sources.map(x => el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.title || new URL(x.url).hostname)))) : el('p', { class: 'empty' }, 'The strategist makes the plan early every morning.'),
      el('h2', { class: 'gap' }, 'Results'), p?.learned?.length ? el('ul', { class: 'card glass learned' }, p.learned.map(x => el('li', {}, x))) : null,
      st.length ? el('section', { class: 'list glass' }, st.map(x => el(/^https:\/\/(www\.)?instagram\.com\//.test(x.link || '') ? 'a' : 'div', { class: 'line res', href: x.link, target: '_blank', rel: 'noopener noreferrer' }, el('span', {}, el('strong', {}, x.title), el('span', { class: 'dim' }, numbers(x.m) || 'Numbers come about a day after posting'))))) : el('p', { class: 'empty' }, 'Results appear here about a day after a reel is posted through Buffer.')];
  },
  roam() { return [...masthead(), el('section', { class: 'soon' }, el('h1', {}, 'ROAM'), el('p', {}, 'Travel reels, with their own look, map-style titles and music.'), el('span', { class: 'pill' }, 'Coming soon'))]; },
  settings() {
    const time = (w, name) => { const t = el('input', { type: 'time', value: S.times?.[w] || S.time }); t.onchange = () => api('settime', { time: t.value, brand: w }).then(() => { toast('Saved'); return load(); }).catch(e => toast(e.message)); return el('label', {}, name, t); };
    const line = (a, b, good) => el('div', { class: 'set' }, el('span', {}, a), el('span', { class: good ? 'good' : 'dim' }, b)), bell = !canNotify() && 'Notification' in window && Notification.permission === 'granted';
    return [back('today', 'Today'), head('Settings'), setup(), el('section', { class: 'card glass' }, line('Your Mac', S.mac ? 'On' : 'Off', S.mac), line('Instagram', S.insta?.name ? '@' + S.insta.name : 'Not connected', S.insta?.name), !auto() && ib('link', 'Turn on auto-posting', connect, 'go wide'), line('Notifications', bell ? 'On' : 'Off', bell), S.insta?.error && el('p', { class: 'warn' }, S.insta.error), S.insta?.type && !/BUSINESS/i.test(S.insta.type) && el('p', { class: 'dim' }, 'Stories post by themselves only from a Business account. Switch the type in Instagram settings.')),
      via() ? el('section', { class: 'card glass' }, el('h3', {}, 'Posting times'), el('p', { class: 'dim' }, 'Your strategist chooses the time for each reel. To move one, drag it in Buffer.'), ext('Open Buffer', 'https://publish.buffer.com')) : el('section', { class: 'card glass' }, el('h3', {}, 'Usual posting time'), time('pro', 'PROMPTOPIA'), time('dxb', 'DXB LAB')),
      el('section', { class: 'plain' }, ib('copy', 'Copy access code', () => copy(key, 'Access code'), 'quiet'), btn('Sign out', b => { if (!sure(b, 'Tap again to sign out', 'Sign out')) return; store.set('key', null); store.set('push', null); key = S = null; login(); }, 'quiet danger'))];
  }
};
function draw() {
  if (!S) return; const v = open && view === 'reels' && S.videos.find(x => x.id === open); if (v) world = of(v); document.body.dataset.world = world;
  const sig = JSON.stringify([day(new Date()), world, view, open, sel, up?.title, up?.stopped, !!up, v || S.videos.map(x => [x.id, x.title, x.status, x.step, x.version, x.error, x.post_at]), S.scripts.map(x => [x.done, x.want, x.title, x.text, x.caption, x.note, !!x.prev]), S.mac, S.insta, S.times, S.autopilot, S.strategy?.at, view === 'team' ? [(S.runs || []).map(r => [r.id, r.status, r.log.length]), (S.stats || []).map(x => x.m), Math.floor(Date.now() / 6e4)] : [(S.runs || []).filter(onIt).map(r => [r.id, r.log.length])]], (k, x) => ['url', 'save', 'img', 'updated_at'].includes(k) ? undefined : x);
  if (sig === drawn) return; const a = document.activeElement; if (drawn && app.contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) return;
  const vid = app.querySelector('video'); if (drawn && vid && !vid.paused) return; drawn = sig;
  const n = waiting(world), tabOf = (k, t, i) => el('button', { type: 'button', 'aria-current': view === k && 'page', onclick: () => go(k) }, icon(i), el('span', {}, t), k === 'reels' && n ? el('i', { 'aria-label': n + ' waiting' }, String(n)) : null);
  $('nav').hidden = world === 'roam'; document.body.classList.toggle('deep', !!v && ['review', 'approved'].includes(v.status));
  $('nav').replaceChildren(el('div', { class: 'glass' }, tabOf('today', 'Today', 'today'), tabOf('reels', 'Reels', 'reels'), tabOf('team', 'Team', 'team')), el('button', { type: 'button', class: 'plus', 'aria-label': 'Create', onclick: plus }, icon('plus')));
  app.replaceChildren(...SCREEN[view]().flat(3).filter(x => x != null && x !== false));
}
async function load(now) { S = await api('state'); if (now) { drawn = ''; document.activeElement?.blur?.(); } draw(); }
const reach = id => { const m = /^s(\d+)$/.exec(id); if (!m) return go('reels', id); const s = S?.scripts.find(x => x.n === Number(m[1])); if (s) world = of(s); go('today', null, s && s.date !== day(new Date()) ? s.date : null); };   // from a notification

// ---------- start ----------
document.body.dataset.world = world; let first = null;
if (location.hash.startsWith('#k=')) { key = decodeURIComponent(location.hash.slice(3)); store.set('key', key); history.replaceState(null, '', location.pathname); }
else if (/^#v=[\w-]+$/.test(location.hash)) { first = location.hash.slice(3); history.replaceState(null, '', location.pathname); }
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', e => { if (e.data?.id) load(true).then(() => reach(e.data.id)).catch(() => {}); }); }
if (key) load(true).then(() => first && reach(first)).catch(e => { if (key) app.replaceChildren(el('div', { class: 'card glass' }, el('p', {}, e.message), btn('Try again', () => load(true), 'go'))); }); else login();
setInterval(() => { if (key && S && !document.hidden) load().catch(() => {}); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && key && S) load().catch(() => {}); });

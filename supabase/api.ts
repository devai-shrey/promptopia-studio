// SHAI API (PROMPTOPIA, DXB LAB and later ROAM). One function: the phone app, the Mac and the minute timer all call it.
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const media = db.storage.from("media");
const IG = "https://graph.instagram.com";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,x-key", "access-control-max-age": "86400" };
const MB = 1024 * 1024, MAX = 600 * 1024 * 1024;

const OLD = 5000;          // scripts from here up belong to the retired month plan and are not shown
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), hour = () => new Date(Date.now() + 5.5 * 36e5).getUTCHours();   // India time
const NEW = "New reel";   // placeholder until Claude names the reel
class Bad extends Error { constructor(m: string, public code = 400) { super(m); } }
// deno-lint-ignore no-explicit-any
type Row = any;
const ok = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error(JSON.stringify(r.error)); return r.data; };
const now = () => new Date().toISOString();
const str = (x: unknown, n: number) => String(x ?? "").trim().slice(0, n);
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const get = async (k: string) => (ok(await db.from("settings").select("v").eq("k", k).maybeSingle()) as Row)?.v;
const set = async (k: string, v: unknown) => { ok(await db.from("settings").upsert({ k, v })); };
const video = async (id: unknown): Promise<Row> => {
  if (!/^[0-9a-f-]{36}$/.test(String(id))) throw new Bad("Video not found", 404);
  const v = ok(await db.from("videos").select().eq("id", id).maybeSingle()); if (!v) throw new Bad("Video not found", 404); return v;
};
// changes a row only if it is still in one of the expected states
const move = async (id: string, from: string[], to: Row): Promise<Row> => {
  const r = ok(await db.from("videos").update({ ...to, updated_at: now() }).eq("id", id).in("status", from).select()) as Row[];
  if (!r.length) throw new Bad("That is no longer possible. The page will refresh.", 409); return r[0];
};
const link = async (p: string | null, s: number, download?: string) => p ? (await media.createSignedUrl(p, s, download ? { download } : undefined)).data?.signedUrl ?? null : null;

const upUrl = async (p: string) => ok(await media.createSignedUploadUrl(p, { upsert: true }))!.signedUrl;

// ---------- notifications ----------
async function vapid() {
  let k = await get("vapid");
  if (!k) { await db.from("settings").insert({ k: "vapid", v: webpush.generateVAPIDKeys() }); k = await get("vapid"); }
  return k as { publicKey: string; privateKey: string };
}
async function notify(title: string, body: string, id = "") {
  const k = await vapid(), subs = ok(await db.from("subs").select()) as Row[]; let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const d = webpush.generateRequestDetails(s.sub, JSON.stringify({ title, body, id }), { vapidDetails: { subject: "https://github.com/devai-shrey", ...k }, TTL: 86400, urgency: "high" });
      const r = await fetch(d.endpoint, { method: "POST", headers: d.headers as Row, body: d.body as Row }); await r.body?.cancel();
      if (r.ok) sent++; else if (r.status === 404 || r.status === 410) await db.from("subs").delete().eq("endpoint", s.endpoint); else console.error("push", r.status);
    } catch (e) { console.error("push", String(e)); }
  }));
  return sent;
}

// ---------- the team: what each agent is doing, shown live in the app ----------
const AGENTS = ["analyst", "strategist", "researcher", "writer", "critic", "editor", "checker", "designer", "publisher"];
async function crew(agent: string, x: Row) {   // never stops the work itself
  try {
    if (!AGENTS.includes(agent)) return; const ref = str(x.ref, 60), say = str(x.say, 400), end = ["done", "failed"].includes(x.status) ? x.status : null;
    const o = ok(await db.from("runs").select().eq("agent", agent).eq("status", "working").order("id", { ascending: false }).limit(5)) as Row[], r = o.find((a) => a.ref === ref);
    for (const a of o) if (a !== r && (agent !== "publisher" || Date.now() - Date.parse(a.at) > 36e5)) await db.from("runs").update({ status: "done", ended_at: now() }).eq("id", a.id);
    const line = say ? [{ t: now(), say }] : [], u: Row = { ...(end ? { status: end, ended_at: now() } : {}), ...(x.out ? { out: x.out } : {}) };
    if (r) ok(await db.from("runs").update({ ...u, log: [...r.log, ...(r.log.at(-1)?.say === say ? [] : line)].slice(-30) }).eq("id", r.id));
    else ok(await db.from("runs").insert({ agent, ref, title: str(x.title, 90), brand: x.brand === "dxb" ? "dxb" : "pro", log: line, ...u }));
  } catch (e) { console.error("crew", String(e)); }
}

// ---------- Instagram ----------
async function token() {
  const env = Deno.env.get("INSTAGRAM_TOKEN")?.trim(); if (!env) return null;
  const from = await sha(env), t = await get("ig_token");
  if (t?.from === from) return t.token as string;            // a refreshed copy of the token that was entered
  await set("ig_token", { from, token: env, at: 0 }); return env;
}
async function ig(path: string, params: Row, method = "GET") {
  const t = await token(); if (!t) throw new Error("Instagram is not connected");
  const q = new URLSearchParams({ ...params, access_token: t });
  const r = await fetch(method === "GET" ? `${IG}/${path}?${q}` : `${IG}/${path}`, method === "GET" ? {} : { method, body: q });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("Instagram: " + str(j.error?.error_user_msg || j.error?.message || r.status, 300));
  return j;
}
async function account() {
  const t = await token(); if (!t) return null; const h = await sha(t), a = await get("ig_account"); if (a?.h === h) return a;
  const m = await ig("me", { fields: "user_id,username,account_type" }), v = { h, id: m.user_id ?? m.id, name: m.username, type: m.account_type }; await set("ig_account", v); return v;
}
async function freshen() {
  const t = await token(), s = await get("ig_token"); if (!t || Date.now() - s.at < 7 * 864e5) return;
  try { const j = await ig("refresh_access_token", { grant_type: "ig_refresh_token" }); const a = await get("ig_account"); await set("ig_token", { from: s.from, token: j.access_token, at: Date.now() }); if (a) await set("ig_account", { ...a, h: await sha(j.access_token) }); }
  catch (e) { console.error(String(e)); await set("ig_token", { ...s, at: Date.now() - 6 * 864e5 }); }   // tries again tomorrow
}
async function publish(v: Row) {
  const g = v.ig ?? {}, a = await account(); if (!a) throw new Error("Instagram is not connected");
  const save = () => db.from("videos").update({ ig: g, updated_at: now() }).eq("id", v.id).then(ok);
  for (const [k, on] of [["reel", v.post_reel], ["story", v.post_story]] as const) {
    const s = g[k] ??= {}; if (!on || s.id) continue;
    if (!s.c) {
      const url = await link(v.preview, 7200); if (!url) throw new Error("The finished video is missing");
      const p: Row = { media_type: k === "reel" ? "REELS" : "STORIES", video_url: url }; if (k === "reel") { p.caption = v.caption; p.share_to_feed = "true"; }
      s.c = (await ig(`${a.id}/media`, p, "POST")).id; s.t = Date.now(); await save(); continue;
    }
    const st = await ig(s.c, { fields: "status_code,status" });
    if (st.status_code === "FINISHED") { s.id = (await ig(`${a.id}/media_publish`, { creation_id: s.c }, "POST")).id; await save(); }
    else if (st.status_code === "PUBLISHED") { s.id = "published"; await save(); }     // an earlier answer was lost; never post twice
    else if (st.status_code !== "IN_PROGRESS" || Date.now() - s.t > 30 * 6e4) {
      s.n = (s.n ?? 0) + 1; delete s.c; await save(); if (s.n >= 3) throw new Error("Instagram could not process the " + k + ". " + str(st.status, 200));
    }
  }
  if ((!v.post_reel || g.reel.id) && (!v.post_story || g.story.id)) {
    if (g.reel?.id && g.reel.id !== "published") try { g.link = (await ig(g.reel.id, { fields: "permalink" })).permalink; } catch { /* optional */ }
    await move(v.id, ["posting"], { status: "posted", step: "Posted", error: null, ig: g, posted_at: now() }); await notify("Posted to Instagram", v.title, v.id);
  }
}

// ---------- Buffer: the simple, free way to post (secret BUFFER_API_KEY) ----------
const bkey = () => Deno.env.get("BUFFER_API_KEY")?.trim();
async function bcall(url: string, body: Row, head: Row = {}) {
  const k = bkey(); if (!k) throw new Error("Buffer is not connected");
  const r = await fetch(url, { method: "POST", headers: { authorization: "Bearer " + k, "content-type": "application/json", ...head }, body: JSON.stringify(body), signal: AbortSignal.timeout(50e3) }), j = await r.json().catch(() => ({}));
  if (r.status === 401 || j.errors?.some((e: Row) => /UNAUTH/i.test(e.extensions?.code ?? ""))) throw new Error("Buffer did not accept the key. Make a new one and save it again.");
  if (r.status === 403 || j.errors?.some((e: Row) => e.extensions?.code === "FORBIDDEN")) throw new Error("The Buffer key may not do this. Make a new key with all permissions.");
  if (j.errors?.some((e: Row) => /NOT_FOUND/i.test(e.extensions?.code ?? "") || /not found/i.test(e.message ?? ""))) throw new Error("gone");
  if (!r.ok || j.errors?.length) throw new Error("Buffer: " + str(j.errors?.[0]?.message || j.message || j.error || r.status, 300)); return j;
}
const gql = async (query: string, variables: Row = {}) => (await bcall("https://api.buffer.com", { query, variables })).data;
const Q = {
  orgs: "{ account { organizations { id name } } }",
  channels: "query C($o: OrganizationId!) { channels(input: { organizationId: $o }) { id name service isDisconnected isLocked isQueuePaused } }",
  asset: "query A($o: OrganizationId!, $i: [AssetId!]!) { assets(input: { organizationId: $o, ids: $i }) { edges { node { id status } } } }",
  create: "mutation P($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id status dueAt } } ... on MutationError { message } } }",
  post: "query S($id: PostId!) { post(input: { id: $id }) { id status dueAt externalLink error { message } } }",
  stats: "query M($o: OrganizationId!, $c: [ChannelId!]!) { posts(first: 50, input: { organizationId: $o, filter: { status: [sent], channelIds: $c }, sort: [{ field: dueAt, direction: desc }] }) { edges { node { id text sentAt externalLink metricsUpdatedAt metrics { type value } } } } }",
  drop: "mutation D($id: PostId!) { deletePost(input: { id: $id }) { __typename ... on VoidMutationError { message } } }",
};
async function channel() {   // looked up once, then once a day, because Buffer counts requests
  const h = await sha(bkey()!), c = await get("buffer"); if (c?.h === h && Date.now() - c.at < (c.error || c.paused ? 2 * 6e4 : 864e5)) { if (c.error) throw new Error(c.error); return c; }
  try {
    const all: Row[] = []; for (const o of (await gql(Q.orgs)).account.organizations as Row[]) all.push(...((await gql(Q.channels, { o: o.id })).channels as Row[]).filter((x) => x.service === "instagram").map((x) => ({ ...x, org: o.id })));
    const x = all.find((a) => a.name === "shrey.ai.dev") ?? (all.length === 1 ? all[0] : null);
    if (!x) throw new Error(all.length ? "Buffer has several Instagram accounts. Connect shrey.ai.dev there." : "The key works. Now connect your Instagram account in Buffer.");
    if (x.isLocked) throw new Error(`Buffer has locked @${x.name}. Open Buffer, Channels, and unlock it or remove extra channels.`);
    if (x.isDisconnected) throw new Error(`Buffer lost its connection to @${x.name}. Open Buffer, Channels, and tap Reconnect.`);
    const v = { h, at: Date.now(), id: x.id, org: x.org, name: x.name, paused: !!x.isQueuePaused }; await set("buffer", v); return v;
  } catch (e) { await set("buffer", { h, at: Date.now(), error: (e as Error).message }); throw e; }
}
const clock = (t: string) => new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
// Buffer chooses the time from its own posting schedule. SHAI says "scheduled" only once Buffer has given that time.
// The story follows by itself as soon as the reel is out.
const idle = (v: Row) => { const g = v.ig, s = g?.reel?.p ? g.reel : g?.story; return !!(g?.due && s?.p && !s.id && Date.now() < Date.parse(g.due) + 2e4 && Date.now() - (g.seen ?? 0) < 3 * 36e5); };   // nothing to ask Buffer yet
async function viaBuffer(v: Row) {
  const g = v.ig?.by === "buffer" ? v.ig : { by: "buffer" }, c = await channel(), put = (u: Row = {}) => db.from("videos").update({ ig: g, ...u, updated_at: now() }).eq("id", v.id).then(ok);
  if (!g.due && !g.now && v.post_at) await put({ post_at: null, step: "Sending to Buffer" });   // an older time chosen in SHAI no longer counts
  if (!g.asset) {
    const url = await link(v.preview, 7200); if (!url) throw new Error("The finished video is missing");
    const a = await bcall("https://uploads.buffer.com/uploads/url", { url, metadata: { filename: "reel.mp4", organizationId: c.org } }, { prefer: "wait=30" }); if (!a.id) throw new Error("Buffer did not take the video");
    g.asset = a.id; g.t = Date.now(); g.ready = a.status === "ready"; await put();
  }
  if (!g.ready) {
    const n = (await gql(Q.asset, { o: c.org, i: [g.asset] })).assets.edges[0]?.node;
    if (n?.status === "failed" || Date.now() - g.t > 20 * 6e4) { delete g.asset; await put(); throw new Error("Buffer could not read the video"); }
    if (n?.status !== "ready") return; g.ready = true; await put();
  }
  const kinds = ([["reel", v.post_reel], ["story", v.post_story]] as const).filter(([, on]) => on).map(([k]) => k);
  const post = (k: string, mode: string, dueAt?: string): Row => ({ channelId: c.id, schedulingType: "automatic", mode, ...(dueAt ? { dueAt } : {}), needsApproval: false, text: k === "reel" ? v.caption : "", assets: [{ video: { id: g.asset, ...(k === "reel" && v.cover_ms ? { metadata: { thumbnailOffset: v.cover_ms } } : {}) } }], metadata: { instagram: { type: k, shouldShareToFeed: k === "reel" } } });
  for (const k of kinds) {
    const s = g[k] ??= {}, first = k === kinds[0], live = g.now || !first; if (s.id) continue;
    const timed = async (due: string | null) => {
      if (live || !due) return; const moved = !!g.due && g.due !== due, fresh = g.due !== due; if (fresh) { g.due = due; await put({ post_at: due, step: "Scheduled by Buffer" }); }
      if (k === "reel" && kinds.includes("story") && (fresh || !g.story?.p && !g.story?.asked && !g.story?.no)) {   // the story waits in Buffer too, one minute after the reel; if this fails it goes out right after the reel instead
        const y = g.story ??= {}, at = new Date(Math.max(Date.parse(due), Date.now()) + 6e4).toISOString();
        try {
          if (y.p) { const x = (await gql(Q.drop, { id: y.p })).deletePost; if (x.message) throw new Error(x.message); delete y.p; delete y.asked; }
          if (!y.asked) { y.asked = true; await put(); const z = (await gql(Q.create, { input: post("story", "customScheduled", at) })).createPost; if (z.post) { y.p = z.post.id; y.t = Date.parse(at); } else { delete y.asked; y.no = str(z.message, 200); } }
        } catch (e) { const m = (e as Error).message; console.error("story", m); if (/^(Buffer: |Buffer did|The Buffer key)/.test(m)) { delete y.asked; y.no = m; } }
        await put();
      }
      if (!fresh) return;
      await crew("publisher", { ref: v.id, title: v.title, brand: v.brand, say: `Buffer confirmed it: ${clock(due)}`, status: "done" });
      await notify(moved ? "Buffer changed the time" : "Buffer scheduled your reel", `${v.title}: ${clock(due)}`, v.id);
    };
    if (!s.p) {
      if (!live && c.paused) throw new Error("The queue is paused in Buffer. Open Buffer and resume it.");
      const unsure = new Error(`Buffer did not confirm the ${k}. Look in Buffer and on Instagram first. Tap Try again only if it is not there.`);   // never post twice
      if (s.asked) throw unsure; s.asked = true; await put();
      const d = (await gql(Q.create, { input: post(k, live ? "shareNow" : g.at ? "customScheduled" : "addToQueue", live ? undefined : g.at && new Date(Math.max(Date.parse(g.at), Date.now() + 3e5)).toISOString()) }).catch(async (e) => { if (!/^(Buffer: |Buffer did|The Buffer key)/.test(e.message)) throw unsure; delete s.asked; await put(); throw e; })).createPost;
      if (!d.post) { delete s.asked; await put(); throw new Error(`Buffer, ${k}: ` + str(d.message, 300)); }
      s.p = d.post.id; s.t = g.seen = Date.now(); await put(live ? { status: "posting", step: `Posting the ${k}` } : {}); await timed(d.post.dueAt); return;
    }
    const q = (await gql(Q.post, { id: s.p }).catch((e) => { if (e.message === "gone") return { post: null }; throw e; })).post; g.seen = Date.now();
    if (!q && !first) { s.id = "removed in Buffer"; await put(); continue; }   // he took the story out himself
    if (!q) { if (live) throw new Error(`The ${k} was removed in Buffer.`); await put({ status: "review", step: "Ready for you", post_at: null, ig: null }); await notify("Removed in Buffer", `${v.title} is back in SHAI for you to approve.`, v.id); return; }
    if (q.status === "sent") { s.id = s.p; if (k === "reel" && /^https:\/\/(www\.)?instagram\.com\//.test(q.externalLink ?? "")) g.link = q.externalLink; await put(); continue; }
    if (q.status === "error") { s.bad = true; await put(); throw new Error(`Instagram refused the ${k}: ` + str(q.error?.message, 300)); }
    await put(); await timed(q.dueAt);
    if (!live && !g.due && Date.now() - s.t > 30 * 6e4) throw new Error("Buffer gave no time. Open Buffer, Channels, and add posting times.");
    if (Date.now() - (live ? s.t : Date.parse(g.due ?? now())) > 30 * 6e4) throw new Error(`The ${k} is stuck in Buffer. Open Buffer to see it.`);
    return;
  }
  await move(v.id, ["posting", "approved"], { status: "posted", step: "Posted", error: null, ig: g, posted_at: now() }); await crew("publisher", { ref: v.id, title: v.title, brand: v.brand, say: "Posted on Instagram" + (kinds.length > 1 ? ", reel and story" : ""), status: "done" }); await notify("Posted to Instagram", v.title, v.id);
}
async function release(v: Row) {   // take a waiting reel out of Buffer before it is changed, cancelled or deleted here
  const g = v.ig; if (g?.by !== "buffer") return; const ks = [g.reel, g.story].filter(Boolean) as Row[];
  if (ks.some((s) => s.id)) throw new Bad("It is already on Instagram"); if (v.status === "approved" && !g.due && v.tick_at && Date.now() - Date.parse(v.tick_at) < 9e4) throw new Bad("Buffer is taking it right now. Try again in two minutes.");
  for (const s of ks) { if (s.asked && !s.p) throw new Bad("Buffer has not confirmed this reel. Delete it in Buffer first."); if (!s.p || s.bad) continue;
    try { const d = (await gql(Q.drop, { id: s.p })).deletePost; if (d.message) throw new Error(d.message); } catch (e) { if ((e as Error).message !== "gone") throw new Bad("Buffer did not let go of the reel. Try again, or delete it in Buffer."); } }
}
const connected = async () => !!bkey() || !!(await token());

// ---------- analyst: how each posted reel is doing, straight from Buffer ----------
async function analyse() {
  const t = Date.now(), last = (await get("analyst_at")) ?? 0; if (t - last < 6 * 36e5) return; await set("analyst_at", t);
  const ref = "day " + today(), tell = (say: string, status?: string, out?: Row) => crew("analyst", { ref, title: "Reel results", say, status, out });
  await tell("Reading the results of your reels in Buffer");
  try {
    const c = await channel(), vs = ok(await db.from("videos").select("id,title,brand,ig").order("created_at", { ascending: false }).limit(300)) as Row[], posts = ((await gql(Q.stats, { o: c.org, c: [c.id] })).posts.edges as Row[]).map((e) => e.node);
    const stories = new Set(vs.map((v) => v.ig?.story?.p).filter(Boolean)); let n = 0, views = 0;
    for (const p of posts) {
      const v = vs.find((x) => x.ig?.reel?.p === p.id); if (stories.has(p.id) || !v && !p.text) continue;
      const m = Object.fromEntries((p.metrics ?? []).filter((x: Row) => typeof x.value === "number").map((x: Row) => [x.type, x.value])); if (Object.keys(m).length) n++; views += m.views ?? 0;
      ok(await db.from("stats").upsert({ id: p.id, video_id: v?.id ?? null, brand: v?.brand ?? (/dxb|applications?\b|job (hunt|search)|landing dubai/i.test(p.text) ? "dxb" : /promptopia|\bAI\b|chatgpt/i.test(p.text) ? "pro" : "old"), title: v?.title ?? str(p.text.split("\n")[0], 90), caption: str(p.text, 600), posted_at: p.sentAt, link: p.externalLink, m, updated_at: now() }));
    }
    await tell(n ? `${n} ${n === 1 ? "reel has" : "reels have"} numbers now, ${views} views in all` : posts.length ? "No numbers yet. Buffer adds them about a day after posting" : "Nothing posted through Buffer yet", "done");
  } catch (e) { await tell("Could not read the results: " + (e as Error).message, "failed"); }
}
// a free time for a reel: the strategist's choice, moved only if it is past, at night or too close to another reel
const clockIST = (iso: string) => new Date(Date.parse(iso) + 5.5 * 36e5);
async function goodTime(v: Row, at: unknown) {
  const s = await get("strategy"), hm = /^([01]\d|2[0-3]):[0-5]\d$/.test(s?.[v.brand]?.time ?? "") ? s[v.brand].time : v.brand === "dxb" ? "20:30" : "18:30", min = Date.now() + 15 * 6e4;
  let t = Date.parse(String(at ?? "")); if (isNaN(t) || t < min || t > Date.now() + 36 * 36e5) { t = Date.parse(`${today()}T${hm}:00+05:30`); if (t < min) t += 864e5; }
  const busy = (ok(await db.from("videos").select("id,post_at,ig").eq("status", "approved").neq("id", v.id)) as Row[]).map((x) => Date.parse(x.post_at ?? x.ig?.at ?? "")).filter((x) => !isNaN(x));
  for (let i = 0; i < 200; i++, t += 30 * 6e4) { const h = clockIST(new Date(t).toISOString()).getUTCHours(); if (h >= 7 && h < 23 && !busy.some((b) => Math.abs(b - t) < 2.5 * 36e5)) break; }
  return new Date(t).toISOString();
}

async function tick() {
  const on = await connected();
  if (!bkey()) for (const v of ok(await db.from("videos").select("id,title").eq("status", "approved").lte("post_at", now())) as Row[]) {
    try { await move(v.id, ["approved"], on ? { status: "posting", step: "Posting to Instagram", tick_at: null } : { status: "manual", step: "Time to post" }); if (!on) await notify("Time to post", `${v.title}. Tap to save the reel and copy the caption.`, v.id); } catch { /* changed meanwhile */ }
  }
  for (const v of (ok(await db.from("videos").select().in("status", bkey() ? ["approved", "posting"] : ["posting"]).order("created_at").limit(40)) as Row[]).filter((v) => !bkey() || !idle(v)).slice(0, 3)) {
    // one run at a time per video, so two overlapping timers can never post the same reel twice
    let c = db.from("videos").update({ tick_at: now() }).eq("id", v.id).eq("status", v.status); c = v.tick_at ? c.eq("tick_at", v.tick_at) : c.is("tick_at", null);
    if (v.tick_at && Date.now() - Date.parse(v.tick_at) < 45e3 || !(ok(await c.select("id")) as Row[]).length) continue;
    try { await (bkey() ? viaBuffer(v) : publish(v)); }
    catch (e) { const m = (e as Error).message; await db.from("videos").update({ status: "failed", step: "Posting stopped", error: m, updated_at: now() }).eq("id", v.id); await crew("publisher", { ref: v.id, title: v.title, brand: v.brand, say: m, status: "failed" }); await notify("Posting stopped", `${v.title}: ${m}`.slice(0, 180), v.id); }
  }
  if (bkey()) await analyse();
  if (new Date().getMinutes() === 7) {
    await db.from("runs").delete().lt("at", new Date(Date.now() - 30 * 864e5).toISOString());
    if (!bkey() && on) await freshen();
    // the full-quality reel stays on the Mac; the online copy goes 7 days after posting, to stay inside the free storage
    for (const v of ok(await db.from("videos").select("id,preview,raw").eq("status", "posted").not("preview", "is", null).lt("posted_at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(20)) as Row[]) { await media.remove([v.preview, v.raw?.view].filter(Boolean)); await db.from("videos").update({ preview: null, raw: { ...v.raw, view: null } }).eq("id", v.id); }
  }
  // says whether posting is connected; names only, never a key
  let posting = "no key"; if (bkey()) posting = await channel().then((c) => "@" + c.name, (e) => (e as Error).message);
  return { ok: true, posting, names: Object.keys(Deno.env.toObject()).filter((n) => /buff|insta/i.test(n)).map((n) => JSON.stringify(n)) };
}

// ---------- actions ----------
const caption = (x: unknown) => {
  const c = String(x ?? "").trim(); if (c.length > 2200) throw new Bad("Instagram allows 2,200 characters in a caption");
  if ((c.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 5) throw new Bad("Instagram allows 5 hashtags"); return c;
};
const parts = (id: string, n: number) => Array.from({ length: n }, (_, i) => `raw/${id}/${String(i).padStart(3, "0")}`);
const clearRaw = async (v: Row) => { if (v.raw?.n && !v.raw.gone) { await media.remove(parts(v.id, v.raw.n)); await db.from("videos").update({ raw: { ...v.raw, gone: true } }).eq("id", v.id); } };
async function morning() {   // once a day the strategist thinks first; the scripts follow its plan
  if (hour() < 4 || (await get("strategy"))?.date === today()) return null;
  const t = (await get("strategy_try")) ?? {}, n = t.date === today() ? t.n : 0; if (n >= 3 || n && Date.now() - t.at < 15 * 6e4) return null;
  await set("strategy_try", { date: today(), n: n + 1, at: Date.now() });
  const [stats, scripts, old] = await Promise.all([db.from("stats").select("brand,title,posted_at,m,caption").order("posted_at", { ascending: false }).limit(50).then(ok), db.from("scripts").select("brand,date,title,text,done").lt("n", OLD).neq("text", "").order("date", { ascending: false }).limit(16).then(ok), get("strategy")]);
  return { date: today(), stats, scripts: (scripts as Row[]).map((s) => ({ ...s, text: s.text.split("\n")[0] })), last: old ? { date: old.date, summary: old.summary, learned: old.learned, test: old.test, pro: old.pro, dxb: old.dxb } : null };
}
const thinking = async () => { const s = await get("strategy"), t = await get("strategy_try"); return s?.date !== today() && !(t?.date === today() && t.n >= 3 && Date.now() - t.at > 15 * 6e4); };   // wait for the plan, but not forever
async function plan(brand: string, facts: string, own: Row = null) {
  const date = today(), s = ok(await db.from("scripts").select("n,done").eq("brand", brand).eq("date", date).lt("n", OLD).maybeSingle()) as Row;
  if (s?.done) throw new Bad("Today's script is already filmed. The next one comes tomorrow.");
  const u: Row = { title: "Today's script", text: "", caption: "", note: "", ask: "", src: [], redo: null, prev: null, facts, want: "queued", want_at: null, tries: 0, ...own };
  if (s) { ok(await db.from("scripts").update(u).eq("n", s.n)); return; }
  const l = ok(await db.from("scripts").select("n").eq("brand", brand).lt("n", OLD).order("n", { ascending: false }).limit(1)) as Row[];
  ok(await db.from("scripts").insert({ ...u, n: (l[0]?.n ?? (brand === "dxb" ? 1000 : 0)) + 1, date, brand }));
}
const act: Record<string, (b: Row) => Promise<unknown>> = {
  // --- phone
  async state() {
    const [scripts, videos, seen, time, k, dxb] = await Promise.all([db.from("scripts").select().lt("n", OLD).order("n", { ascending: false }).limit(200).then(ok), db.from("videos").select().order("created_at", { ascending: false }).limit(120).then(ok), get("mac_seen"), get("post_time"), vapid(), get("post_time_dxb")]);
    let insta: Row = null; try { if (bkey()) insta = { name: (await channel()).name, via: "Buffer" }; else { const a = await account(); insta = a && { name: a.name, type: a.type }; } } catch (e) { insta = { error: (e as Error).message, ...(bkey() ? { via: "Buffer" } : {}) }; }
    const vs = await Promise.all((videos as Row[]).map(async ({ raw, ig, tick_at: _t, ...v }) => ({ ...v, size: raw?.size, final: !!raw?.final, buf: ig?.by === "buffer", next: raw?.next ?? null, rawUrl: await link(raw?.view ?? null, 21600), url: ["review", "approved", "posting", "manual", "posted", "failed"].includes(v.status) ? await link(v.preview, 21600) : null, save: await link(v.status === "uploading" ? null : v.preview, 21600, `${v.title.replace(/[^\w -]+/g, "").trim() || "reel"}.mp4`), img: await link(v.thumb, 21600), link: ig?.link, preview: undefined, thumb: undefined })));
    return { scripts, videos: vs, mac: seen && Date.now() - seen < 9e4, time, times: { pro: time, dxb: dxb ?? "20:30" }, insta, vapid: k.publicKey,
      autopilot: (await get("autopilot")) !== false, strategy: (await get("strategy")) ?? null, runs: ok(await db.from("runs").select().order("id", { ascending: false }).limit(140)), stats: ok(await db.from("stats").select("id,brand,title,video_id,posted_at,link,m,updated_at").order("posted_at", { ascending: false }).limit(60)) };
  },
  async autopilot(b) { await set("autopilot", !!b.on); return {}; },
  async done(b) { ok(await db.from("scripts").update({ done: !!b.done, done_at: b.done ? now() : null }).eq("n", Number(b.n))); return {}; },
  async script(b) {   // his own edit of the words or the title
    const t = str(b.text, 4000), u: Row = { text: t, want: null, redo: null }; if (b.title != null) { u.title = str(b.title, 80); if (!u.title) throw new Bad("Give it a title"); } ok(await db.from("scripts").update(u).eq("n", Number(b.n))); return {};
  },
  async remake(b) {   // the same topic told again, with or without his wish; the last version can come back
    const s = ok(await db.from("scripts").select().eq("n", Number(b.n)).lt("n", OLD).maybeSingle()) as Row, part = b.part === "caption" ? "caption" : "script"; if (!s?.text) throw new Bad("There is no script yet", 404);
    if (s.want === "queued" || s.want === "writing") throw new Bad("Claude is already working on it"); if (s.done && part === "script") throw new Bad("This one is already filmed. You can still recreate its caption.");
    ok(await db.from("scripts").update({ redo: { part, how: str(b.how, 1000) }, want: "queued", want_at: null, note: "" }).eq("n", s.n)); return {};
  },
  async undo(b) {     // swaps with the version before
    const s = ok(await db.from("scripts").select().eq("n", Number(b.n)).maybeSingle()) as Row; if (!s?.prev) throw new Bad("There is no earlier version"); if (s.want === "queued" || s.want === "writing") throw new Bad("Wait until Claude is done");
    const { title, text, caption } = s; ok(await db.from("scripts").update({ ...s.prev, prev: { title, text, caption } }).eq("n", s.n)); return {};
  },
  async daily(b) { if (b.brand === "dxb" && !b.text && str(b.facts, 12000).length < 12 && !b.web) throw new Bad("Paste today's Muse summary first");
    // today's script: PROMPTOPIA from the web (or his own topic), DXB LAB from the Muse summary he pastes
    await plan(b.brand === "dxb" ? "dxb" : "pro", str(b.facts, 12000), b.text ? { text: str(b.text, 4000), title: str(b.title, 60) || "Today's script", caption: caption(b.caption), want: null } : null); return {};
  },
  async caption(b) { const c = caption(b.caption); ok(await db.from("scripts").update({ caption: c }).eq("n", Number(b.n))); return {}; },
  async final(b) {    // a reel finished in the Claude app or anywhere else: no editing, straight to review
    const size = Number(b.size); if (!(size > 0 && size <= 50 * MB)) throw new Bad("The finished reel must be under 50 MB");
    const r = ok(await db.from("videos").insert({ title: str(b.title, 80) || NEW, caption: caption(b.caption), brand: b.brand === "dxb" ? "dxb" : "pro", script_n: Number(b.script) || null, raw: { final: true, size } }).select().single()) as Row;
    return { id: r.id, part: size, urls: [await upUrl(`out/${r.id}/v1.mp4`)], thumb: await upUrl(`out/${r.id}/v1.jpg`) };
  },
  async add(b) {
    const size = Number(b.size); if (!/\.(mp4|mov|m4v)$/i.test(str(b.name, 200))) throw new Bad("Choose an MP4 or MOV video"); if (!(size > 0 && size <= MAX)) throw new Bad("The video must be under 600 MB");
    const part = Math.max(2 * MB, Math.ceil(size / 100 / MB) * MB), n = Math.ceil(size / part), r = ok(await db.from("videos").insert({ title: str(b.title, 80) || NEW, caption: caption(b.caption), notes: str(b.notes, 3000), lang: "en", brand: b.brand === "dxb" ? "dxb" : "pro", script_n: Number(b.script) || null, raw: { n, size, name: str(b.name, 200) } }).select().single()) as Row;
    const urls = await Promise.all(parts(r.id, n).map(async (p) => await upUrl(p))); return { id: r.id, part, urls };
  },
  async uploaded(b) {
    const v = await video(b.id);
    if (v.raw.final) {
      const o = ok(await media.list(`out/${v.id}`)) as Row[]; if (o.find((f) => f.name === "v1.mp4")?.metadata?.size !== v.raw.size) throw new Bad("Part of the video is missing. Please upload it again.");
      await move(v.id, ["uploading"], { status: "review", step: "Ready for you", version: 1, preview: `out/${v.id}/v1.mp4`, thumb: o.some((f) => f.name === "v1.jpg") ? `out/${v.id}/v1.jpg` : null }); if (v.script_n) await act.done({ n: v.script_n, done: true }); return {};
    }
    const l = ok(await media.list(`raw/${v.id}`, { limit: 1000 })) as Row[], got = l.reduce((s, f) => s + (f.metadata?.size ?? 0), 0);
    if (got !== v.raw.size) throw new Bad("Part of the video is missing. Please upload it again.");
    await move(v.id, ["uploading"], { status: "queued", step: "Waiting for your Mac" }); if (v.script_n) await act.done({ n: v.script_n, done: true }); return {};
  },
  async rawput(b) { const v = await video(b.id); if (v.raw.final || v.raw.view) return {}; return { url: await upUrl(`out/${v.id}/raw.mp4`) }; },
  async rawdone(b) { const v = await video(b.id); ok(await db.from("videos").update({ raw: { ...v.raw, view: `out/${v.id}/raw.mp4` } }).eq("id", v.id)); return {}; },
  async change(b) { const t = str(b.text, 3000); if (!t) throw new Bad("Say what to change"); const v = await video(b.id); if (v.raw.final) throw new Bad("This reel was finished outside the Mac. Ask for changes in that Claude chat, then add the new version."); 
    if (["queued", "working"].includes(v.status)) {   // still editing: kept, and applied right after this version
      ok(await db.from("videos").update({ raw: { ...v.raw, next: [v.raw.next, t].filter(Boolean).join("\n") } }).eq("id", v.id)); return {};
    }
    if (v.status === "approved") await release(v);
    await move(v.id, ["review", "approved", "manual"], { status: "queued", step: "Waiting for your Mac", feedback: t, post_at: null, ig: null, ...(b.caption != null ? { caption: caption(b.caption) } : {}) }); return {}; },
  async approve(b) {
    const v = await video(b.id), at = new Date(b.at), buf = !!bkey(); if (!buf && isNaN(+at)) throw new Bad("Choose a time"); if (!b.reel && !b.story) throw new Bad("Choose reel, story or both"); if (!v.preview) throw new Bad("The finished video is missing");
    const cap = caption(b.caption);
    if (buf) {
      if (v.status === "approved") await release(v);
      const t = b.now ? null : await goodTime(v, b.at ?? v.team?.at);
      await move(v.id, ["review", "approved", "manual"], { status: "approved", step: b.now ? "Posting now" : "Sending to Buffer", post_at: null, tick_at: null, caption: cap, post_reel: !!b.reel, post_story: !!b.story, ig: { by: "buffer", ...(b.now ? { now: true } : { at: t }) } });
      await crew("publisher", { ref: v.id, title: v.title, brand: v.brand, say: t ? `Sending it to Buffer for ${clock(t)}` : "Posting it now" }); return {};
    }
    await move(v.id, ["review", "approved", "manual"], { status: "approved", step: "Scheduled", post_at: at.toISOString(), caption: cap, post_reel: !!b.reel, post_story: !!b.story, ig: null }); return {};
  },
  async unschedule(b) { const v = await video(b.id); if (v.status === "approved") await release(v); await move(v.id, ["approved", "manual"], { status: "review", step: "Ready for you", post_at: null, ig: null }); return {}; },
  async retry(b) {
    const v = await video(b.id);
    if (v.ig?.by === "buffer") { for (const k of ["reel", "story"]) { const s = v.ig[k]; if (s && !s.id && (s.bad || !s.p)) v.ig[k] = {}; } ok(await db.from("videos").update({ ig: v.ig }).eq("id", v.id)); }
    if (v.ig?.by === "buffer" && v.preview) await move(v.id, ["failed"], { status: "approved", step: "Sending to Buffer", error: null, tick_at: null });
    else if (v.post_at && v.preview) await move(v.id, ["failed"], { status: "posting", step: "Posting to Instagram", error: null, tick_at: null });
    else await move(v.id, ["failed"], { status: "queued", step: "Waiting for your Mac", error: null }); return {};
  },
  async posted(b) { await move((await video(b.id)).id, ["manual", "review", "approved", "failed"], { status: "posted", step: "Posted by you", posted_at: now() }); return {}; },
  async remove(b) {
    const v = await video(b.id); if (["working", "posting"].includes(v.status)) throw new Bad("Wait until this step is finished"); if (v.status === "approved") await release(v); const p = [v.preview, v.thumb, v.raw?.view].filter(Boolean); await clearRaw(v); if (p.length) await media.remove(p); ok(await db.from("videos").delete().eq("id", v.id)); return {};
  },
  async settime(b) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) throw new Bad("Choose a time"); await set(b.brand === "dxb" ? "post_time_dxb" : "post_time", b.time); return {}; },
  async sub(b) {
    const e = String(b.sub?.endpoint ?? ""); if (!/^https:\/\/([\w-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com)\//.test(e)) throw new Bad("This browser cannot get notifications");
    ok(await db.from("subs").upsert({ endpoint: e, sub: b.sub })); return { sent: await notify("Notifications are on", "You will hear when a reel is ready for you.") };
  },
  // --- Mac
  async claim(b) {
    await set("mac_seen", Date.now()); const have = new Set<string>((b.have ?? []).map(String));
    const rows = ok(await db.from("videos").select("*, scripts(text)").in("status", ["queued", "working"]).order("created_at").limit(50)) as Row[];
    const v = rows.find((r) => r.status === "queued" || !have.has(r.id)); if (!v) {
      if (!(b.v >= 3)) return {}; const team = b.v >= 4;
      if (team) { const p = await morning(); if (p) return { plan: p }; }
      if (!team && hour() >= 6 && !(ok(await db.from("scripts").select("n").eq("brand", "pro").eq("date", today()).lt("n", OLD)) as Row[]).length) await plan("pro", "");   // every morning
      if (team && hour() >= 5 && !(await thinking())) for (const w of ["pro", "dxb"]) if (!(ok(await db.from("scripts").select("n").eq("brand", w).eq("date", today()).lt("n", OLD)) as Row[]).length) await plan(w, "");   // DXB LAB without a Muse summary starts from what he already told
      // one script at a time; picked up again if the Mac stopped halfway for 15 minutes
      const l = ok(await db.from("scripts").select().not("want", "is", null).order("n")) as Row[], w = l.find((x) => x.want === "queued" && (!x.want_at || Date.parse(x.want_at) < Date.now()) || x.want === "writing" && Date.now() - Date.parse(x.want_at) > 9e5); if (!w || l.some((x) => x !== w && x.want === "writing" && Date.now() - Date.parse(x.want_at) < 9e5)) return {};
      ok(await db.from("scripts").update({ want: "writing", want_at: now() }).eq("n", w.n)); const recent = ok(await db.from("scripts").select("title,text,date").eq("brand", w.brand).lt("n", OLD).neq("n", w.n).neq("text", "").order("date", { ascending: false }).limit(20)) as Row[];
      return { write: { n: w.n, brand: w.brand, facts: w.facts, date: today(), recent, title: w.title, strategy: (await get("strategy"))?.[w.brand] ?? null, past: w.brand === "dxb" ? ok(await db.from("scripts").select("date,facts").eq("brand", "dxb").lt("n", OLD).neq("n", w.n).neq("facts", "").order("date", { ascending: false }).limit(10)) : [], redo: w.redo ? { ...w.redo, title: w.title, text: w.text, caption: w.caption } : null } };
    }
    const known = have.has(v.id); if (!known && v.raw.gone) { await move(v.id, ["queued", "working"], { status: "failed", step: "Stopped", error: "This Mac no longer has the original clip. Upload it again." }); return {}; }
    await move(v.id, ["queued", "working"], { status: "working", step: known ? "Starting" : "Downloading to your Mac" });
    return { id: v.id, title: v.title, notes: v.notes, lang: v.lang, brand: v.brand, script: v.scripts?.text ?? "", feedback: v.feedback, caption: v.caption, name: v.raw.name, size: v.raw.size, urls: known ? [] : await Promise.all(parts(v.id, v.raw.n).map((p) => link(p, 7200))) };
  },
  async crew(b) { await set("mac_seen", Date.now()); await crew(String(b.agent), b); return {}; },
  async strategy(b) { const s = await get("strategy"); return { plan: s?.[b.brand === "dxb" ? "dxb" : "pro"] ?? null, summary: s?.summary ?? "", taken: (ok(await db.from("videos").select("title,post_at").eq("status", "approved").not("post_at", "is", null)) as Row[]).map((x) => `${x.title}: ${clock(x.post_at)}`) }; },
  async planned(b) {   // the strategist's plan for the day, cleaned before anyone uses it
    const one = (x: Row) => ({ topic: str(x?.topic, 400), hook: str(x?.hook, 400), shape: str(x?.shape, 400), caption: str(x?.caption, 400), ask: str(x?.ask, 200), why: str(x?.why, 400), time: /^([01]\d|2[0-3]):[0-5]\d$/.test(x?.time ?? "") ? x.time : "", tags: (Array.isArray(x?.tags) ? x.tags : []).map((t: unknown) => str(t, 40)).filter((t: string) => /^#[\p{L}\p{N}_]+$/u.test(t)).slice(0, 5) });
    const src = (Array.isArray(b.sources) ? b.sources : []).filter((x: Row) => /^https:\/\/[^\s"<>]+$/.test(x?.url ?? "")).slice(0, 5).map((x: Row) => ({ title: str(x.title, 120), url: str(x.url, 500) }));
    await set("strategy", { date: today(), at: now(), summary: str(b.summary, 600), learned: (Array.isArray(b.learned) ? b.learned : []).slice(0, 5).map((x: unknown) => str(x, 240)), test: str(b.test, 300), pro: one(b.pro), dxb: one(b.dxb), sources: src }); return {};
  },
  async written(b) {
    const s = ok(await db.from("scripts").select().eq("n", Number(b.n)).maybeSingle()) as Row; if (!s || s.want !== "writing") return {};   // he edited it himself meanwhile
    const tell = (t: string, m: string) => s.n < OLD ? notify(t, m, "s" + s.n) : null;
    if (b.error && !s.redo && s.tries < 2) { ok(await db.from("scripts").update({ want: "queued", want_at: new Date(Date.now() + 15 * 6e4).toISOString(), tries: s.tries + 1 }).eq("n", s.n)); return {}; }   // tries again by itself in 15 minutes
    if (b.error) { ok(await db.from("scripts").update({ want: s.redo ? null : "failed", redo: null, note: str(b.error, 200) }).eq("n", s.n)); await tell("Today's script is not written", str(b.error, 120)); return {}; }
    if (s.redo) {
      const prev = { title: s.title, text: s.text, caption: s.caption }, cap = str(b.caption, 2200), u: Row = s.redo.part === "caption" ? { caption: cap } : { title: str(b.title, 60) || s.title, text: str(b.text, 4000), caption: cap };
      ok(await db.from("scripts").update({ ...u, prev, redo: null, want: null, note: "" }).eq("n", s.n)); await tell(s.redo.part === "caption" ? "New caption is ready" : "New script is ready", u.title || s.title); return {};
    }
    const src = (Array.isArray(b.src) ? b.src : []).filter((x: Row) => /^https:\/\/[^\s"<>]+$/.test(x?.url ?? "")).slice(0, 4).map((x: Row) => ({ title: str(x.title, 120), url: str(x.url, 500) }));
    ok(await db.from("scripts").update({ text: str(b.text, 4000), caption: str(b.caption, 2200), title: str(b.title, 60) || s.title, ask: str(b.why, 300), src, want: null }).eq("n", s.n)); await tell("Your script is ready", str(b.title, 60) || s.title); return {};
  },
  async step(b) { await set("mac_seen", Date.now()); await db.from("videos").update({ step: str(b.step, 100), updated_at: now() }).eq("id", (await video(b.id)).id).eq("status", "working"); return {}; },
  async have(b) { await clearRaw(await video(b.id)); return {}; },
  async put(b) { const v = await video(b.id), n = v.version + 1, f = async (p: string) => ({ path: p, url: await upUrl(p) }); return { video: await f(`out/${v.id}/v${n}.mp4`), thumb: await f(`out/${v.id}/v${n}.jpg`) }; },
  async ready(b) {
    const v = await video(b.id), n = v.version + 1, old = [v.preview, v.thumb].filter(Boolean);
    const cap = str(b.caption, 2200); await move(v.id, ["working"], { status: "review", step: "Ready for you", version: n, preview: `out/${v.id}/v${n}.mp4`, thumb: `out/${v.id}/v${n}.jpg`, cover_ms: Number.isInteger(b.cover) && b.cover > 0 && b.cover < 6e5 ? b.cover : null, caption: cap || v.caption, team: b.team && typeof b.team === "object" ? { ok: !!b.team.ok, issues: (b.team.issues ?? []).slice(0, 6).map((x: unknown) => str(x, 240)), why: str(b.team.why, 400), at: str(b.team.at, 40) } : null, ...(v.title === NEW && str(b.title, 60) ? { title: str(b.title, 60) } : {}), feedback: null, error: null });
    if (old.length) await media.remove(old);
    if (v.raw.next) { ok(await db.from("videos").update({ status: "queued", step: "Applying your note", feedback: v.raw.next, raw: { ...v.raw, next: null } }).eq("id", v.id)); return {}; }
    if (b.team && bkey() && (await get("autopilot")) !== false) {   // autopilot: a reel that passed every check goes out without him
      if (b.team.ok) try { await act.approve({ id: v.id, caption: cap || v.caption, reel: v.post_reel, story: v.post_story, at: b.team.at }); return {}; } catch (e) { console.error("autopilot", String(e)); }
      else { await notify("A reel needs your eyes", `${v.title}: ${str(b.team.issues?.[0] ?? "the checker was not sure", 120)}`, v.id); return {}; }
    }
    await notify("Your reel is ready", `${v.title === NEW && b.title ? str(b.title, 60) : v.title}. Tap to approve or change it.`, v.id); return {};
  },
  async fail(b) { const v = await move((await video(b.id)).id, ["working"], { status: "failed", step: "Editing stopped", error: str(b.error, 500) }); await notify("Editing stopped", `${v.title}: ${str(b.error, 120)}`, v.id); return {}; },
};

Deno.serve(async (req) => {
  const out = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return out({ error: "SHAI" }, 405);
  try {
    const text = await req.text(); if (text.length > 60000) throw new Bad("Too long", 413);
    let b: Row; try { b = JSON.parse(text); } catch { throw new Bad("Bad request"); }
    const cron = req.headers.get("x-cron");
    if (cron) { if (await sha(cron) !== await sha(await get("cron"))) throw new Bad("Not allowed", 401); return out(b.a === "tick" ? await tick() : {}); }
    const keys = (await get("keys") ?? []) as string[]; if (!keys.includes(await sha(req.headers.get("x-key") ?? ""))) throw new Bad("Not allowed", 401);
    if (!Object.hasOwn(act, b.a)) throw new Bad("Unknown action"); return out(await act[b.a](b));
  } catch (e) { if (e instanceof Bad) return out({ error: e.message }, e.code); console.error(e); return out({ error: "Something went wrong. Try again." }, 500); }
});

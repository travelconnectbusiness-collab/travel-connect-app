/* functions/api/deletion.js - "Request deletion of my data" (owner's Part 3 item; privacy / DPDP wish).
   A logged-in person (business owner or customer) asks the app owner to delete their account and data. The request is only STORED here;
   the app owner (admin) reads the list and deletes by hand, then taps Done. Nothing is deleted automatically.
     POST /api/deletion?action=request  { reason, name, role }          -> { ok, already? }     (caller = headers X-TC-Mobile + X-TC-Device)
     POST /api/deletion?action=list     { token }                       -> { ok, rows:[...] }   (admin token; pending first, then the last 50 done)
     POST /api/deletion?action=done     { token, id }                   -> { ok }               (admin token)
   TABLE deletion_requests is created here when first used (CREATE TABLE IF NOT EXISTS) - no manual migration needed.
   One open request per mobile number: asking twice returns { ok:true, already:true }.
   2026-11-30 (privacy review / Google Play): 
     POST /api/deletion?action=web_request { mobile, name, contact, reason } -> { ok }  - from the PUBLIC page /delete-account.html, no login
       (Google Play wants a deletion request route outside the app). Stored as role "web" and marked NOT VERIFIED: the admin must confirm it
       is really that person (call the number) before erasing. 3 requests per network address per hour.
     POST /api/deletion?action=erase { token, mobile, id? } -> { ok, counts } (admin) - deletes EVERYTHING the server keeps for that mobile:
       account, phones, push addresses, login / e-mail codes, security log, businesses where it is the first number (with vehicles,
       documents, photos, plan / verify requests, chats of the business, association book), the second-number slot of other businesses,
       chats it wrote, trip requests it sent, call records it made or received, SOS alerts it sent, shop book + staff + lock + plan, bill
       reminders, owner digest, personal cloud vault, the cloud backup files (R2 backups/<mobile>/) and the personal-cloud files. Only the
       deletion request itself stays (mobile, name, dates) as the record that the deletion was done. D1 keeps its own 7-day recovery
       history (Cloudflare Time Travel), after which the erased rows are gone for good.
   2026-11-30 GRIEVANCES (IT Rules 2021 r.3(2): acknowledge within 24 hours, resolve within 15 days):
     POST ?action=grievance { name, mobile, contact, category, message } -> { ok, ref } - from /grievance.html (inside the app or on the web).
       The answer IS the acknowledgement (shown at once with a reference number). A phone that sends valid X-TC-Mobile / X-TC-Device
       headers is marked verified. 5 per network address per hour. The owner's phones get a push notification at once.
     POST ?action=g_list { token } / ?action=g_resolve { token, id, note } (admin) - the list with the days left of the 15, and Resolved.
     POST ?action=g_mine { } (logged-in phone) or { ref, mobile } (web) - the person's own complaints, status and the reply;
       when a complaint from the app is resolved, that person's phone gets a push.
     GET  ?action=g_count (the app owner's own trusted phone) -> { pending, oldest_days } - the owner's app shows a reminder.
   New deletion requests (in-app or web) also notify the owner's phones. */
import { callerOf } from "./_devauth.js";
import { verifyAdminToken } from "./_auth_helper.js";
import { allowed } from "./_ratelimit.js";
import { sendWebPush } from "./_webpush.js";

let ready = false;
async function init(env) {
  if (ready) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS grievances (id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT NOT NULL, mobile TEXT, name TEXT, contact TEXT, category TEXT, message TEXT, verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', resolved_at TEXT, note TEXT)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS deletion_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, mobile TEXT NOT NULL, name TEXT, role TEXT, reason TEXT, requested_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', done_at TEXT)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_delreq_status ON deletion_requests (status, id)").run();
  ready = true;
}
const cut = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const cleanMobile = (v) => String(v == null ? "" : v).replace(/[^0-9+]/g, "").slice(0, 15);

/* push to the app owner's phones (new complaint / deletion request) - never blocks the request */
async function notifyOwner(env, title, body) {
  try {
    const o = await env.DB.prepare("SELECT mobile FROM app_owner WHERE id=1").first();
    if (o && o.mobile) await notifyMobile(env, o.mobile, title, body, "/");
  } catch (e) { /* no owner / no table - nothing to send */ }
}
/* push to every phone of one mobile number (the owner, or the person whose complaint was answered) */
async function notifyMobile(env, mobile, title, body, url) {
  if (!env.VAPID_PRIVATE_JWK || !mobile) return;
  try {
    const { results } = await env.DB.prepare("SELECT * FROM push_subscriptions WHERE mobile=?").bind(String(mobile)).all();
    await Promise.all((results || []).map(async (sub) => {
      try {
        const r = await sendWebPush(env, sub, { type: "message", title, body, tag: "tc-grievance", url });
        if (r && r.stale) await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(sub.endpoint).run();
      } catch (e) { /* one phone failing never blocks the others */ }
    }));
  } catch (e) { /* no table - nothing to send */ }
}
const DAY = 86400000;
function daysLeft(created) { return Math.max(0, 15 - Math.floor((Date.now() - Date.parse(created)) / DAY)); }

/* one statement, counted; a missing table or column is skipped */
async function run(env, counts, label, sql, ...args) {
  try {
    const r = await env.DB.prepare(sql).bind(...args).run();
    const n = (r && r.meta && r.meta.changes) || 0;
    if (n) counts[label] = (counts[label] || 0) + n;
  } catch (e) { /* table / column not there - nothing to erase */ }
}
async function rows(env, sql, ...args) {
  try { const r = await env.DB.prepare(sql).bind(...args).all(); return r.results || []; } catch (e) { return []; }
}
async function pcKey(mobile, prev) {   /* same as perscloud.js objKey */
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tc-perscloud:" + mobile));
  const hex = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return "perscloud/" + hex + (prev ? ".prev" : "") + ".json";
}
export async function eraseMobile(env, m) {
  const counts = {}, files = [];
  /* 1. businesses: first number = that business is deleted; second number only = the slot is cleared */
  const biz = await rows(env, "SELECT id, logo_key FROM travel_partners WHERE mobile1=?", m);
  for (const b of biz) {
    const pid = b.id;
    if (b.logo_key) files.push(b.logo_key);
    for (const v of await rows(env, "SELECT * FROM vehicles WHERE partner_id=?", pid)) for (const k of Object.keys(v)) if (k.endsWith("_key") && v[k]) files.push(v[k]);
    for (const r of await rows(env, "SELECT doc1_key, doc2_key FROM verify_requests WHERE partner_id=?", pid)) { if (r.doc1_key) files.push(r.doc1_key); if (r.doc2_key) files.push(r.doc2_key); }
    for (const r of await rows(env, "SELECT photo_key, post1_key, post2_key FROM partner_media WHERE partner_id=?", pid)) for (const k of [r.photo_key, r.post1_key, r.post2_key]) if (k) files.push(k);
    for (const t of ["vehicles", "verify_requests", "upgrade_requests", "email_otps", "partner_media", "push_tests", "trip_alert_candidates", "message_hidden", "messages"]) {
      await run(env, counts, t, `DELETE FROM ${t} WHERE partner_id=?`, pid);
    }
    await run(env, counts, "assoc_rec", "DELETE FROM assoc_rec WHERE pid=?", pid);
    await run(env, counts, "assoc_org", "DELETE FROM assoc_org WHERE pid=?", pid);
    await run(env, counts, "trip_alerts (accepted by the business)", "UPDATE trip_alerts SET accepted_partner_id=NULL WHERE accepted_partner_id=?", pid);
    await run(env, counts, "travel_partners", "DELETE FROM travel_partners WHERE id=?", pid);
  }
  await run(env, counts, "second number slots", "UPDATE travel_partners SET mobile2=NULL WHERE mobile2=?", m);
  /* 2. what the person sent or received */
  for (const a of await rows(env, "SELECT id FROM trip_alerts WHERE customer_mobile=?", m)) await run(env, counts, "trip_alert_candidates", "DELETE FROM trip_alert_candidates WHERE alert_id=?", a.id);
  await run(env, counts, "trip_alerts", "DELETE FROM trip_alerts WHERE customer_mobile=?", m);
  await run(env, counts, "messages", "DELETE FROM messages WHERE customer_mobile=?", m);
  await run(env, counts, "message_hidden", "DELETE FROM message_hidden WHERE customer_mobile=?", m);
  await run(env, counts, "call_logs", "DELETE FROM call_logs WHERE caller_mobile=? OR callee_mobile=?", m, m);
  await run(env, counts, "sos_alerts", "DELETE FROM sos_alerts WHERE sender_mobile=?", m);
  await run(env, counts, "feedback", "DELETE FROM feedback WHERE mobile=?", m);
  await run(env, counts, "invite_links", "DELETE FROM invite_links WHERE recipient_mobile=?", m);
  await run(env, counts, "assoc_rec (author)", "UPDATE assoc_rec SET by_mobile=NULL WHERE by_mobile=?", m);
  await run(env, counts, "assoc_log (author)", "UPDATE assoc_log SET by_mobile=NULL WHERE by_mobile=?", m);
  /* 3. shop book */
  for (const t of ["shop_records", "shop_lock", "shop_plan"]) await run(env, counts, t, `DELETE FROM ${t} WHERE owner=?`, m);
  await run(env, counts, "shop_staff", "DELETE FROM shop_staff WHERE owner=? OR smobile=?", m, m);
  /* team book (team.js, 2026-12-03): the owner's book; as a staff member only the binding of his phone goes (entries he made in
     someone else's book belong to that business and stay, with the name he had there) */
  await run(env, counts, "team_records", "DELETE FROM team_records WHERE owner=?", m);
  await run(env, counts, "team_assign", "DELETE FROM team_assign WHERE owner=?", m);
  await run(env, counts, "team_limits", "DELETE FROM team_limits WHERE owner=?", m);
  await run(env, counts, "team_staff", "DELETE FROM team_staff WHERE owner=? OR smobile=?", m, m);
  /* 4. account, phones, codes, logs, small stores */
  for (const t of ["user_devices", "push_subscriptions", "login_otps", "email_verify_otps", "login_allow", "login_hits", "security_log",
                   "authorized_users", "authorized_categories", "bill_reminders", "owner_digest", "pc_store", "pc_plans", "pc_requests", "roadkm_usage"]) {
    await run(env, counts, t, `DELETE FROM ${t} WHERE mobile=?`, m);
  }
  await run(env, counts, "app_users", "DELETE FROM app_users WHERE mobile=?", m);
  /* 5. files: business files (only our own folders), cloud backup, personal cloud */
  const own = files.filter((k) => /^(partners|vehicles|verify)\//.test(String(k)));
  const bk = ["latest.json", "prev.json", "best.json"].map((f) => "backups/" + m + "/" + f);
  const all = own.concat(bk, [await pcKey(m, false), await pcKey(m, true)]);
  try { for (let i = 0; i < all.length; i += 900) await env.FILES.delete(all.slice(i, i + 900)); counts.files = all.length; } catch (e) { counts.files_error = 1; }
  return counts;
}

export async function onRequestPost({ request, env }) {
  const action = new URL(request.url).searchParams.get("action");
  let body;
  try { body = await request.json(); } catch (e) { return Response.json({ ok: false, error: "bad_request" }, { status: 400 }); }
  try { await init(env); } catch (e) { return Response.json({ ok: false, error: "server_error" }, { status: 500 }); }

  if (action === "request") {
    const c = await callerOf(env, request);
    if (!c.valid) return Response.json({ ok: false, error: "device_unverified", why: c.why }, { status: 403 });
    if (!(await allowed(env, "delreq:" + c.mobile, 5, 3600))) return Response.json({ ok: false, error: "slow_down" }, { status: 429 });
    const open = await env.DB.prepare("SELECT id FROM deletion_requests WHERE mobile=? AND status='pending' LIMIT 1").bind(c.mobile).first();
    if (open) return Response.json({ ok: true, already: true });
    await env.DB.prepare("INSERT INTO deletion_requests (mobile, name, role, reason, requested_at) VALUES (?,?,?,?,?)")
      .bind(c.mobile, cut(body.name, 80), cut(body.role, 20), cut(body.reason, 300), new Date().toISOString()).run();
    await notifyOwner(env, "🗑 Data deletion request", (cut(body.name, 40) || c.mobile) + " asked to delete their data (complete within 30 days)");
    return Response.json({ ok: true });
  }

  if (action === "web_request") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await allowed(env, "delweb:" + ip, 3, 3600))) return Response.json({ ok: false, error: "slow_down" }, { status: 429 });
    const mobile = cleanMobile(body.mobile);
    if (mobile.replace(/\D/g, "").length < 10 || !cut(body.name, 80)) return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    const open = await env.DB.prepare("SELECT id FROM deletion_requests WHERE mobile=? AND status='pending' LIMIT 1").bind(mobile).first();
    if (open) return Response.json({ ok: true, already: true });
    const reason = ("[web, NOT VERIFIED - call the number first] " + (cut(body.contact, 80) ? "contact: " + cut(body.contact, 80) + " - " : "") + cut(body.reason, 200)).slice(0, 300);
    await env.DB.prepare("INSERT INTO deletion_requests (mobile, name, role, reason, requested_at) VALUES (?,?,?,?,?)")
      .bind(mobile, cut(body.name, 80), "web", reason, new Date().toISOString()).run();
    await notifyOwner(env, "🗑 Data deletion request (web)", cut(body.name, 40) + " · " + mobile + " - NOT VERIFIED, call the number first");
    return Response.json({ ok: true });
  }

  if (action === "grievance") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await allowed(env, "grv:" + ip, 5, 3600))) return Response.json({ ok: false, error: "slow_down" }, { status: 429 });
    const msg = cut(body.message, 1500), name = cut(body.name, 80);
    let mobile = cleanMobile(body.mobile), verified = 0;
    const c = await callerOf(env, request);
    if (c.valid) { mobile = c.mobile; verified = 1; }
    if (!name || msg.length < 5 || (mobile.replace(/\D/g, "").length < 10 && !cut(body.contact, 80))) return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    const now = new Date(), ref = "TC-" + now.toISOString().slice(2, 10).replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    await env.DB.prepare("INSERT INTO grievances (ref, mobile, name, contact, category, message, verified, created_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(ref, mobile, name, cut(body.contact, 80), cut(body.category, 40), msg, verified, now.toISOString()).run();
    await notifyOwner(env, "⚖ New complaint " + ref, name + ": " + msg.slice(0, 80) + " (resolve within 15 days)");
    return Response.json({ ok: true, ref, resolve_by: new Date(now.getTime() + 15 * DAY).toISOString().slice(0, 10) });
  }

  /* 2026-11-30 the person's own complaints with their status and the Grievance Officer's reply.
     In the app (valid X-TC headers): the complaints sent from that logged-in number (verified ones only - nobody sees a complaint
     someone else typed with their number). On the web: one complaint by reference number + the mobile number given with it,
     10 look-ups per network address per hour. */
  if (action === "g_mine") {
    const pub = (r) => ({ ref: r.ref, category: r.category, message: r.message, created_at: r.created_at, status: r.status, resolved_at: r.resolved_at, reply: r.note || "",
      resolve_by: new Date(Date.parse(r.created_at) + 15 * DAY).toISOString().slice(0, 10) });
    const c = await callerOf(env, request);
    if (c.valid && !body.ref) {
      const { results } = await env.DB.prepare("SELECT * FROM grievances WHERE mobile=? AND verified=1 ORDER BY id DESC LIMIT 20").bind(c.mobile).all();
      return Response.json({ ok: true, rows: (results || []).map(pub) });
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await allowed(env, "grvq:" + ip, 10, 3600))) return Response.json({ ok: false, error: "slow_down" }, { status: 429 });
    const ref = cut(body.ref, 20).toUpperCase(), mob = cleanMobile(body.mobile);
    if (!ref || mob.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    const r = await env.DB.prepare("SELECT * FROM grievances WHERE ref=? AND mobile=?").bind(ref, mob).first();
    return Response.json({ ok: true, rows: r ? [pub(r)] : [] });
  }

  if (!(await verifyAdminToken(env, body.token))) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });

  if (action === "g_list") {
    const p = await env.DB.prepare("SELECT * FROM grievances WHERE status='pending' ORDER BY id").all();
    const d = await env.DB.prepare("SELECT * FROM grievances WHERE status<>'pending' ORDER BY id DESC LIMIT 50").all();
    const rows = (p.results || []).concat(d.results || []).map((r) => Object.assign(r, { days_left: r.status === "pending" ? daysLeft(r.created_at) : null }));
    return Response.json({ ok: true, rows });
  }
  if (action === "g_resolve") {
    const id = parseInt(body.id, 10);
    if (!id) return Response.json({ ok: false, error: "missing_id" }, { status: 400 });
    await env.DB.prepare("UPDATE grievances SET status='resolved', resolved_at=?, note=? WHERE id=?").bind(new Date().toISOString(), cut(body.note, 500), id).run();
    /* the person is told on their phone (complaints sent from the logged-in app only) */
    const g = await env.DB.prepare("SELECT ref, mobile, verified FROM grievances WHERE id=?").bind(id).first();
    if (g && g.verified) await notifyMobile(env, g.mobile, "✔ Complaint " + g.ref + " resolved", cut(body.note, 120) || "Open Complaint / Grievance to see the reply", "/grievance.html");
    return Response.json({ ok: true });
  }

  if (action === "erase") {
    const mobile = cleanMobile(body.mobile);
    if (mobile.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "missing_mobile" }, { status: 400 });
    const counts = await eraseMobile(env, mobile);
    const now = new Date().toISOString();
    /* 2026-12-01: 'erased' (not 'done'), so the list shows what really happened */
    if (body.id) await env.DB.prepare("UPDATE deletion_requests SET status='erased', done_at=? WHERE id=?").bind(now, parseInt(body.id, 10) || 0).run();
    else await env.DB.prepare("UPDATE deletion_requests SET status='erased', done_at=? WHERE mobile=? AND status IN ('pending','done')").bind(now, mobile).run();
    return Response.json({ ok: true, counts });
  }

  /* 2026-12-01 how much the server still keeps for a number (main tables + the cloud backup) - to check a request marked Done */
  if (action === "remaining") {
    const m = cleanMobile(body.mobile);
    if (m.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "missing_mobile" }, { status: 400 });
    const counts = {};
    const cnt = async (label, sql, ...a) => { try { const r = await env.DB.prepare(sql).bind(...a).first(); const n = (r && r.n) || 0; if (n) counts[label] = n; } catch (e) { /* no table */ } };
    await cnt("account", "SELECT COUNT(*) AS n FROM app_users WHERE mobile=?", m);
    await cnt("businesses", "SELECT COUNT(*) AS n FROM travel_partners WHERE mobile1=? OR mobile2=?", m, m);
    await cnt("messages", "SELECT COUNT(*) AS n FROM messages WHERE customer_mobile=?", m);
    await cnt("trip requests", "SELECT COUNT(*) AS n FROM trip_alerts WHERE customer_mobile=?", m);
    await cnt("call log", "SELECT COUNT(*) AS n FROM call_logs WHERE caller_mobile=? OR callee_mobile=?", m, m);
    await cnt("shop book", "SELECT COUNT(*) AS n FROM shop_records WHERE owner=?", m);
    await cnt("team book", "SELECT COUNT(*) AS n FROM team_records WHERE owner=?", m);
    await cnt("phones", "SELECT COUNT(*) AS n FROM user_devices WHERE mobile=?", m);
    await cnt("notifications", "SELECT COUNT(*) AS n FROM push_subscriptions WHERE mobile=?", m);
    try { if (env.FILES && (await env.FILES.head("backups/" + m + "/latest.json"))) counts["cloud backup"] = 1; } catch (e) { /* no bucket */ }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return Response.json({ ok: true, counts, total });
  }

  if (action === "list") {
    const p = await env.DB.prepare("SELECT id, mobile, name, role, reason, requested_at, status, done_at FROM deletion_requests WHERE status='pending' ORDER BY id").all();
    const d = await env.DB.prepare("SELECT id, mobile, name, role, reason, requested_at, status, done_at FROM deletion_requests WHERE status<>'pending' ORDER BY id DESC LIMIT 50").all();
    return Response.json({ ok: true, rows: (p.results || []).concat(d.results || []) });
  }

  if (action === "done") {
    const id = parseInt(body.id, 10);
    if (!id) return Response.json({ ok: false, error: "missing_id" }, { status: 400 });
    await env.DB.prepare("UPDATE deletion_requests SET status='done', done_at=? WHERE id=? AND status='pending'").bind(new Date().toISOString(), id).run();
    return Response.json({ ok: true });
  }

  return Response.json({ ok: false, error: "unknown_action" }, { status: 400 });
}

/* GET ?action=g_count - only the app owner's own trusted phone: how many complaints and deletion requests wait, and the oldest age */
export async function onRequestGet({ request, env }) {
  const action = new URL(request.url).searchParams.get("action");
  if (action !== "g_count") return Response.json({ ok: false, error: "unknown_action" }, { status: 400 });
  try { await init(env); } catch (e) { return Response.json({ ok: false, error: "server_error" }, { status: 500 }); }
  const c = await callerOf(env, request);
  const o = await env.DB.prepare("SELECT mobile FROM app_owner WHERE id=1").first().catch(() => null);
  if (!c.valid || !o || o.mobile !== c.mobile) return Response.json({ ok: false, error: "owner_only" }, { status: 403 });
  const g = await env.DB.prepare("SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM grievances WHERE status='pending'").first();
  const d = await env.DB.prepare("SELECT COUNT(*) AS n, MIN(requested_at) AS oldest FROM deletion_requests WHERE status='pending'").first();
  const age = (t) => (t ? Math.floor((Date.now() - Date.parse(t)) / DAY) : 0);
  return Response.json({ ok: true, pending: (g && g.n) || 0, oldest_days: age(g && g.oldest), deletions: (d && d.n) || 0, deletion_oldest_days: age(d && d.oldest) });
}

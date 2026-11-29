/* ---------- CLOUD BACKUP (Plus and above; was Premium only) ----------
   Stores one backup of a Premium owner's bills, quotations, trips, customers,
   etc. in R2 (env.FILES) under backups/<mobile>/. The data otherwise lives
   only in the phone's browser storage, which is separate for every web
   address and is lost if the app is uninstalled or site data is cleared.

   POST ?action=put   { mobile, device, data, force }  -> save a backup
   POST ?action=get   { mobile, device }               -> download it
   POST ?action=info  { mobile, device }               -> date + counts only

   Every call checks the DEVICE TOKEN recorded at login (same rule as the
   blood-donor actions), and the mobile must belong to a Plus / Premium / Platinum (or
   owner_free / owner_plus) partner - owner 2026-11-24: taxi / auto who need no Google Maps take Plus for a year
   (Rs 499) for the directory badge and this cloud backup of their accounts. A new backup that holds FEWER records than the one
   already stored is refused unless force=true - so a freshly installed,
   empty app can never wipe a good backup by accident. The previous backup
   is always kept as prev.json.

   PASSWORD-LOCKED BACKUP (2026-10-30, tc-perslock.js on the phone): a person who switched the password lock on sends
   { __enc:1, vault:{ salt, iter, iv, ct, ts, n } } - the WHOLE payload encrypted on the phone (AES-256-GCM, key from a password
   only that person knows). The server stores it as sent and cannot read it; "n" is only the record count for the status line.
   Rules: an encrypted backup over an encrypted one is refused when its count n is smaller (would_shrink, force=true overrides); a PLAIN backup never replaces an encrypted one unless force=true
   (error locked_backup_exists) - so a freshly installed empty app cannot overwrite a locked backup by accident.
   NO UNLOCKED COPY STAYS (2026-11-29, before the advert "not even Travel Connect can read your protected backup"): once a LOCKED backup is saved, the safety
   copies prev.json / best.json are kept only if they are locked too - an unlocked one (made before the lock was switched on) is deleted, and an unlocked
   latest is never moved into them. Every safety copy is now written with customMetadata enc "1" / "0". */

/* The phone adds more lists to the backup (tc-livetrip.js: liveTrips; tc-accbook.js: accVehicles, accEntries; tc-enq.js: bookings).
   They are saved as sent; listing them here also counts them, so a smaller backup can never wipe a bigger one. */
/* abuse guard (2026-11-29 audit): at most 8 uploads a minute per mobile in one server instance - the phone sends one every 25-90 s at most */
const PUT_HITS = new Map();
function tooFast(mobile) {
  const now = Date.now(), a = (PUT_HITS.get(mobile) || []).filter((t) => now - t < 60000);
  a.push(now); PUT_HITS.set(mobile, a);
  if (PUT_HITS.size > 5000) PUT_HITS.clear();
  return a.length > 8;
}
const LIST_KEYS = ["vehicles", "drivers", "customers", "enquiries", "quotes", "trips", "bills", "expenses", "liveTrips", "accVehicles", "accEntries", "bookings"];
const MAX_BYTES = 8 * 1024 * 1024;

/* is a stored safety copy locked? (metadata on copies written from 2026-11-29; an older copy is read once to find out) */
async function copyLocked(env, key) {
  const h = await env.FILES.head(key);
  if (!h) return null;
  const m = h.customMetadata && h.customMetadata.enc;
  if (m === "1") return true;
  if (m === "0") return false;
  try { const o = await env.FILES.get(key); return o ? isEnc(JSON.parse(await o.text()).data) : null; } catch (e) { return false; }
}

async function authUser(env, mobile, device) {
  mobile = (mobile || "").trim();
  device = (device || "").trim();
  if (!mobile || !device) return false;
  const row = await env.DB
    .prepare("SELECT mobile, blocked, device_token FROM app_users WHERE mobile=?")
    .bind(mobile)
    .first();
  if (!row || row.blocked) return false;
  if (row.device_token === device) return true;
  try {
    const known = await env.DB
      .prepare("SELECT 1 AS ok FROM user_devices WHERE mobile=? AND device_token=?")
      .bind(mobile, device)
      .first();
    if (known) return true;
  } catch (e) {}
  return false;
}

async function isPremium(env, mobile) {
  const rows = await env.DB
    .prepare("SELECT plan, plan_expires_at FROM travel_partners WHERE mobile1=? OR mobile2=?")
    .bind(mobile, mobile)
    .all();
  const now = Date.now();
  return (rows.results || []).some((r) => {
    if (r.plan === "owner_free" || r.plan === "owner_plus") return true;
    if (r.plan !== "premium" && r.plan !== "paid" && r.plan !== "platinum") return false;
    if (!r.plan_expires_at) return true;
    return new Date(r.plan_expires_at).getTime() > now;
  });
}

const isEnc = (d) => !!(d && d.__enc === 1 && d.vault && typeof d.vault === "object" &&
  typeof d.vault.ct === "string" && typeof d.vault.iv === "string" && typeof d.vault.salt === "string");

function countOf(data) {
  if (isEnc(data)) return { counts: {}, total: Math.max(0, Math.floor(Number(data.vault.n) || 0)), enc: true };
  const counts = {};
  let total = 0;
  for (const k of LIST_KEYS) {
    const n = Array.isArray(data && data[k]) ? data[k].length : 0;
    counts[k] = n;
    total += n;
  }
  return { counts, total };
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action");
  let body;
  try { body = await request.json(); } catch (e) {
    return Response.json({ ok: false, error: "bad_request" }, { status: 400 });
  }
  const mobile = (body.mobile || "").toString().trim();
  if (!(await authUser(env, mobile, body.device))) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 403 });
  }
  if (!(await isPremium(env, mobile))) {
    return Response.json({ ok: false, error: "not_premium" }, { status: 403 });
  }
  const base = `backups/${mobile}/`;

  if (action === "info" || action === "get") {
    const obj = await env.FILES.get(base + "latest.json");
    if (!obj) return Response.json({ ok: true, exists: false });
    const saved = JSON.parse(await obj.text());
    const c = countOf(saved.data);
    const enc = !!c.enc;
    if (action === "info") return Response.json({ ok: true, exists: true, savedAt: saved.savedAt, counts: c.counts, total: c.total, enc });
    return Response.json({ ok: true, exists: true, savedAt: saved.savedAt, counts: c.counts, total: c.total, enc, data: saved.data });
  }

  if (action === "put") {
    if (tooFast(mobile)) return Response.json({ ok: false, error: "too_fast" }, { status: 429 });
    if (!body.data || typeof body.data !== "object") {
      return Response.json({ ok: false, error: "no_data" }, { status: 400 });
    }
    const text = JSON.stringify({ savedAt: new Date().toISOString(), data: body.data });
    if (text.length > MAX_BYTES) {
      return Response.json({ ok: false, error: "too_big" }, { status: 413 });
    }
    const incoming = countOf(body.data);
    const old = await env.FILES.get(base + "latest.json");
    if (old) {
      const oldText = await old.text();
      let oldTotal = 0, oldEnc = false;
      try { const oc = countOf(JSON.parse(oldText).data); oldTotal = oc.total; oldEnc = !!oc.enc; } catch (e) {}
      if (oldEnc && !incoming.enc && !body.force) {
        return Response.json({ ok: false, error: "locked_backup_exists" }, { status: 409 });
      }
      /* an ENCRYPTED backup over an encrypted one: the count n (real records, personal lists included) must not be smaller - a new / empty phone
         with the same password can not wipe the real backup (31 Oct 2026: it did, because n was only 1 per vault) */
      if (!body.force && incoming.enc && oldEnc && incoming.total < oldTotal) {
        return Response.json({ ok: false, error: "would_shrink", server_total: oldTotal, local_total: incoming.total }, { status: 409 });
      }
      if (!body.force && !incoming.enc && !oldEnc && incoming.total < oldTotal) {
        return Response.json({ ok: false, error: "would_shrink", server_total: oldTotal, local_total: incoming.total }, { status: 409 });
      }
      /* a locked backup never keeps an unlocked copy of the old one */
      if (!(incoming.enc && !oldEnc)) {
        const meta = { httpMetadata: { contentType: "application/json" }, customMetadata: { enc: oldEnc ? "1" : "0" } };
        await env.FILES.put(base + "prev.json", oldText, meta);
        /* the biggest copy that ever got replaced by a smaller one stays as best.json (a second forced overwrite can not push it out of prev.json) */
        if (incoming.total < oldTotal) await env.FILES.put(base + "best.json", oldText, meta);
      }
    }
    if (incoming.enc) {
      for (const k of ["prev.json", "best.json"]) {
        if ((await copyLocked(env, base + k)) === false) await env.FILES.delete(base + k);
      }
    }
    await env.FILES.put(base + "latest.json", text, { httpMetadata: { contentType: "application/json" }, customMetadata: { enc: incoming.enc ? "1" : "0" } });
    return Response.json({ ok: true, savedAt: JSON.parse(text).savedAt, total: incoming.total, counts: incoming.counts, enc: !!incoming.enc });
  }

  return Response.json({ ok: false, error: "unknown_action" }, { status: 400 });
}

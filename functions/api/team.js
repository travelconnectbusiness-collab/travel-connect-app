/* ============================================================================
   functions/api/team.js  -  TEAM BOOK for taxi / travel / auto / pickup businesses (2026-12-03)
   Owner: "travel agencies: office staff and drivers enter on their own phones, the owner sees everything; nothing may ever be lost;
   staff must not see profit, commission, partner rates or the owner's accounts".

   WHAT IS HERE AND WHAT IS NOT
   - The owner's own bills, quotations, trips, profit, partner rates and accounts stay where they always were: on the owner's phone with the
     25-second automatic cloud backup (backup.js, optional Password Lock). NONE of that is sent to this book.
   - This book holds only what the team needs: enquiries, bookings (trips) given to a driver, start / end km, trip expenses, money collected.
     It lives in the cloud (D1) and syncs to every phone of the team, like the shop book (shop.js). Stored encrypted at rest by Cloudflare.
     (No extra key of our own: a lost or changed key would make every record unreadable for ever - owner's rule "no data may ever be lost".)

   NOTHING IS EVER DELETED OR OVERWRITTEN: every entry and every change is a NEW row (append only, INSERT OR IGNORE by id). A change is a
   "u" row that points at the record it changes; the phones show the latest values, the old ones stay. The owner can cancel ("c") a record,
   it is still kept. Only an admin erase for a deletion request (deletion.js eraseMobile) removes a book.

   WHO
   - OWNER = the logged-in phone of the business mobile (a taxi_travel / auto_rickshaw / pickup_goods business). Everything.
   - STAFF = a person who logs in with HIS OWN number, then joins with the owner's mobile + a one-time 6-digit code (24 h) from the owner.
     The phone (device token) is bound to that staff entry; one phone per staff; a new code unbinds the old phone. Afterwards the phone sends
     header X-TC-Team = the owner's mobile and the SERVER decides everything from the staff row (checked on EVERY call: a removed or switched
     off person gets nothing from the next call on - no keys were ever given out, so nothing has to be re-encrypted).
       role "office": may add enquiries (q) and bookings (b), money received (p) and expenses (x); sees all enquiries and bookings
                      (date, time, route, vehicle, driver, customer - to avoid double booking) but amounts only on his own entries.
       role "driver": sees ONLY the bookings given to him (team_assign) - date, time, pickup, route, customer, "amount to collect"
                      if the owner set one; may add km (k), expenses (x) and money collected (p) for those trips only.
     Staff may change (u) only their OWN entries and only for 15 minutes after making them; after that only the owner. Staff can never cancel.
     Every row is stamped by the SERVER with who made it (by_sid / by_name) - a phone can not name another person.
   LIMITS (owner 2026-12-03): Premium 1 office + 4 drivers, Platinum 4 office + 20 drivers (admin can change them in Prices & UPI:
   team_staff_premium / team_drivers_premium / team_staff_platinum / team_drivers_platinum). A bigger team (e.g. 10 + 100 for an agreed price)
   is set BY HAND per business: admin_limits. Free / Plus: no team. When the plan ends, staff are refused (plan_ended) - the book and every
   entry stay, the owner keeps full access, and the team works again when the plan is renewed.

   ACTIONS (POST /api/team?action=..., every call needs the logged-in phone headers X-TC-Mobile / X-TC-Device)
     owner : staff_list | staff_save {sid?,name,role,active?,regen?} | staff_remove {sid} | pull {since} | push {records} | me
     staff : join {owner, code} (any logged-in phone, rate limited) | me | pull {since} | push {records}
     admin : admin_limits {token, mobile, staff, drivers, note} (staff = -1 clears the hand-set limits) | admin_get {token, mobile}
   RECORD  { id, k, d (YYYY-MM-DD or ""), ts, x:{...} }   kinds:
     q enquiry  b booking / trip  u change {ref, f:{...}}  c cancel {ref} (owner)  k km {ref, s, e}  x expense {ref, t, a, nt}  p money {ref, a, m}
     A booking's driver is x.drv (staff id) - set on the booking or by a change u {ref, f:{drv}}; the server keeps team_assign up to date.
   ========================================================================== */
import { callerOf } from "./_devauth.js";
import { allowed } from "./_ratelimit.js";
import { shopProtect } from "./_loginotp.js";
import { planLevel } from "./partner_media.js";
import { verifyAdminToken } from "./_auth_helper.js";

const KINDS = new Set(["q", "b", "u", "c", "k", "x", "p"]);
const STAFF_KINDS = { office: new Set(["q", "b", "u", "p", "x"]), driver: new Set(["u", "k", "x", "p"]) };
const VEH_TYPES = new Set(["taxi_travel", "auto_rickshaw", "pickup_goods", ""]);   /* blank = taxi_travel, as everywhere else */
const MONEY = ["amt", "adv", "col", "rate", "a"];   /* amount fields hidden from staff on other people's rows */
/* 90: an "IN (...)" of the ids + the owner stays under D1's 100 bound values */
const MAX_PUSH = 90, ROWS = 16, PAGE = 400, MAX_BYTES = 2500, MAX_RECORDS = 200000, CODE_HOURS = 24, EDIT_MIN = 15;
const DEF = { team_staff_premium: 1, team_drivers_premium: 4, team_staff_platinum: 4, team_drivers_platinum: 20 };
let ready = false;

async function init(env) {
  if (ready) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS team_records (seq INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, d TEXT, ref TEXT, by_sid TEXT NOT NULL, by_name TEXT, at INTEGER NOT NULL, data TEXT NOT NULL, UNIQUE(owner, id))").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_team_owner_seq ON team_records (owner, seq)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS team_staff (owner TEXT NOT NULL, sid TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, code_hash TEXT, code_exp INTEGER, device TEXT, smobile TEXT, created TEXT, PRIMARY KEY(owner, sid))").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_team_staff_dev ON team_staff (device)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS team_assign (owner TEXT NOT NULL, ref TEXT NOT NULL, sid TEXT, PRIMARY KEY(owner, ref))").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS team_limits (owner TEXT PRIMARY KEY, staff INTEGER NOT NULL, drivers INTEGER NOT NULL, note TEXT, at TEXT)").run();
  ready = true;
}
const j = (o, s) => Response.json(o, { status: s || 200 });
const sha256Hex = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const cleanName = (s) => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
const cleanMobile = (s) => String(s == null ? "" : s).replace(/\D/g, "").slice(-10);
function newCode() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + (a[0] % 900000)); }
function newSid() { const a = new Uint8Array(5); crypto.getRandomValues(a); return "t" + [...a].map((b) => b.toString(16).padStart(2, "0")).join(""); }

/* how big a team this owner may have: the vehicle business with the highest running plan; a hand-set limit (admin) wins */
async function limitsOf(env, owner) {
  let lvl = 0, isVeh = false, bname = "";
  try {
    const mine = ((await env.DB.prepare("SELECT * FROM travel_partners WHERE mobile1=? OR mobile2=?").bind(owner, owner).all()).results) || [];
    mine.forEach((p) => { if (p.closed_at) return; /* a business its owner closed (2026-12-04): its team is paused, like an ended plan */ if (VEH_TYPES.has(String(p.business_type || ""))) { isVeh = true; lvl = Math.max(lvl, planLevel(p)); if (!bname) bname = String(p.business_name || "").slice(0, 60); } });
  } catch (e) { /* no table yet */ }
  const s = Object.assign({}, DEF);
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM upgrade_settings WHERE key LIKE 'team_%'").all();
    (results || []).forEach((r) => { if (r.key in s && /^\d{1,5}$/.test(String(r.value))) s[r.key] = parseInt(r.value, 10); });
  } catch (e) { /* defaults */ }
  let lim = { office: 0, driver: 0, level: lvl, vehicle: isVeh, hand: false, bname };
  if (isVeh && lvl >= 3) lim = Object.assign(lim, { office: s.team_staff_platinum, driver: s.team_drivers_platinum });
  else if (isVeh && lvl >= 2) lim = Object.assign(lim, { office: s.team_staff_premium, driver: s.team_drivers_premium });
  try {
    const h = await env.DB.prepare("SELECT staff, drivers, note FROM team_limits WHERE owner=?").bind(owner).first();
    if (h && isVeh && lvl >= 2) lim = Object.assign(lim, { office: h.staff, driver: h.drivers, hand: true, note: h.note || "" });
  } catch (e) { /* none */ }
  return lim;
}

/* who is calling: the owner (no header, or his own number) or a bound, active staff phone (header X-TC-Team = owner's mobile) */
async function whoIs(env, c, request) {
  const hdr = cleanMobile(request.headers.get("X-TC-Team"));
  if (!hdr || hdr === c.mobile) return { role: "owner", owner: c.mobile, sid: "owner", name: "" };
  const st = await env.DB.prepare("SELECT sid, name, role FROM team_staff WHERE owner=? AND device=? AND smobile=? AND active=1").bind(hdr, c.device, c.mobile).first();
  if (!st || !STAFF_KINDS[st.role]) return null;
  return { role: "staff", owner: hdr, sid: st.sid, name: st.name, srole: st.role };
}

function strip(x) { const o = Object.assign({}, x); MONEY.forEach((k) => { delete o[k]; }); return o; }
/* one stored row as this staff member may see it (null = not at all) */
function forStaff(row, w, mine) {
  const x = row.x || {}, own = row.by === w.sid;
  if (w.srole === "office") {
    if (row.k === "q" || row.k === "b") return own ? row : Object.assign({}, row, { x: strip(x) });
    if (row.k === "u") return own ? row : Object.assign({}, row, { x: Object.assign({}, x, { f: strip(x.f || {}) }) });
    if (row.k === "c") return row;
    return own ? row : null;   /* k / x / p of others: not shown */
  }
  /* driver: only the bookings given to him, and his own entries */
  if (own) return row;
  const ref = row.k === "b" ? row.id : row.ref;
  if (!ref || !mine.has(ref)) return null;
  if (row.k === "b") { const o = strip(x); if (x.col != null) o.col = x.col; return Object.assign({}, row, { x: o }); }   /* "amount to collect" is meant for him */
  if (row.k === "u") { const f = strip(x.f || {}); if (x.f && x.f.col != null) f.col = x.f.col; return Object.assign({}, row, { x: Object.assign({}, x, { f }) }); }
  if (row.k === "c") return row;
  return null;
}

function clean(r) {
  if (!r || typeof r !== "object") return null;
  const id = String(r.id == null ? "" : r.id);
  if (!/^[A-Za-z0-9_.-]{4,64}$/.test(id)) return null;
  const k = String(r.k || "");
  if (!KINDS.has(k)) return null;
  const d = r.d == null || r.d === "" ? "" : String(r.d);
  if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const x = r.x && typeof r.x === "object" && !Array.isArray(r.x) ? r.x : {};
  if (x.__e !== undefined) return null;   /* this book is never password-locked (the server must filter it for staff) */
  const ref = ["u", "c", "k", "x", "p"].includes(k) ? String(x.ref || "") : "";
  if (ref && !/^[A-Za-z0-9_.-]{4,64}$/.test(ref)) return null;
  if (["u", "c", "k"].includes(k) && !ref) return null;
  if (k === "u" && (!x.f || typeof x.f !== "object" || Array.isArray(x.f))) return null;
  const data = JSON.stringify({ ts: String(r.ts || "").slice(0, 30), x });
  if (data.length > MAX_BYTES) return null;
  return { id, k, d, ref, data, x };
}

export async function onRequestPost({ request, env }) {
  const action = new URL(request.url).searchParams.get("action");
  let body;
  try { body = await request.json(); } catch (e) { return j({ ok: false, error: "bad_request" }, 400); }
  try { await init(env); } catch (e) { return j({ ok: false, error: "server_error" }, 500); }

  /* ---- admin: a bigger (or smaller) team set by hand for one business ---- */
  if (action === "admin_limits" || action === "admin_get") {
    if (!(await verifyAdminToken(env, body && body.token))) return j({ ok: false, error: "unauthorized" }, 401);
    const m = cleanMobile(body && body.mobile);
    if (m.length !== 10) return j({ ok: false, error: "bad_mobile" }, 400);
    if (action === "admin_limits") {
      const st = parseInt(body.staff, 10), dr = parseInt(body.drivers, 10);
      if (st === -1) await env.DB.prepare("DELETE FROM team_limits WHERE owner=?").bind(m).run();
      else {
        if (!(st >= 0 && st <= 999 && dr >= 0 && dr <= 9999)) return j({ ok: false, error: "bad_number" }, 400);
        await env.DB.prepare("INSERT INTO team_limits (owner, staff, drivers, note, at) VALUES (?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET staff=excluded.staff, drivers=excluded.drivers, note=excluded.note, at=excluded.at")
          .bind(m, st, dr, cleanName(body.note), new Date().toISOString()).run();
      }
    }
    const lim = await limitsOf(env, m);
    const n = await env.DB.prepare("SELECT role, COUNT(*) AS n FROM team_staff WHERE owner=? AND active=1 GROUP BY role").bind(m).all();
    const used = { office: 0, driver: 0 }; (n.results || []).forEach((r) => { used[r.role] = r.n; });
    return j({ ok: true, limits: lim, used });
  }

  const c = await callerOf(env, request);
  if (!c.valid) return j({ ok: false, error: "device_unverified", why: c.why }, 403);

  /* ---- a staff member joining: any logged-in phone, the one-time code is the proof ---- */
  if (action === "join") {
    const ip = (request.headers.get("CF-Connecting-IP") || "x").slice(0, 45);
    const own = cleanMobile(body && body.owner), code = String(body && body.code || "").trim();
    if (!(await allowed(env, "tmj:" + own, 10, 900)) || !(await allowed(env, "tmjip:" + ip, 30, 900)) || !(await allowed(env, "tmjm:" + c.mobile, 10, 900))) return j({ ok: false, error: "slow_down" }, 429);
    if (own.length !== 10 || !/^\d{6}$/.test(code) || own === c.mobile) return j({ ok: false, error: "bad_code" }, 400);
    const st = await env.DB.prepare("SELECT sid, name, role FROM team_staff WHERE owner=? AND code_hash=? AND code_exp>? AND active=1").bind(own, await sha256Hex(own + ":" + code), Date.now()).first();
    if (!st) return j({ ok: false, error: "bad_code" }, 400);
    const lim = await limitsOf(env, own);
    if (!lim[st.role]) return j({ ok: false, error: "plan_ended" }, 403);
    await env.DB.prepare("UPDATE team_staff SET device=NULL, smobile=NULL WHERE owner=? AND device=?").bind(own, c.device).run();   /* one phone = one staff member */
    await env.DB.prepare("UPDATE team_staff SET device=?, smobile=?, code_hash=NULL, code_exp=NULL WHERE owner=? AND sid=?").bind(c.device, c.mobile, own, st.sid).run();
    return j({ ok: true, owner: own, owner_name: lim.bname || "", sid: st.sid, name: st.name, role: st.role });
  }

  const w = await whoIs(env, c, request);
  if (!w) return j({ ok: false, error: "staff_unknown" }, 403);
  const owner = w.owner, isStaff = w.role === "staff";
  if (isStaff && !["pull", "push", "me"].includes(action)) return j({ ok: false, error: "forbidden" }, 403);
  if (!isStaff) { const sp = await shopProtect(env, c.mobile); if (!sp.ok) return j({ ok: false, error: sp.error, why: "second_phone_no_email" }, 403); }
  const lim = await limitsOf(env, owner);
  if (isStaff && !lim[w.srole]) return j({ ok: false, error: "plan_ended" }, 403);   /* the book stays; the team works again after renewal */

  if (action === "me") return j({ ok: true, role: isStaff ? w.srole : "owner", sid: w.sid, name: w.name, owner, owner_name: lim.bname || "", limits: isStaff ? undefined : lim });

  if (action === "staff_list") {
    const { results } = await env.DB.prepare("SELECT sid, name, role, active, code_hash, code_exp, device, created FROM team_staff WHERE owner=? ORDER BY created").bind(owner).all();
    const now = Date.now();
    return j({ ok: true, limits: lim, staff: (results || []).map((r) => ({ sid: r.sid, name: r.name, role: r.role, active: r.active ? 1 : 0, bound: !!r.device, pending: !!(r.code_hash && r.code_exp > now) })) });
  }
  if (action === "staff_save") {
    if (!(await allowed(env, "tmsave:" + owner, 60, 3600))) return j({ ok: false, error: "slow_down" }, 429);
    if (!lim.vehicle) return j({ ok: false, error: "not_vehicle" }, 403);
    const name = cleanName(body && body.name), role = String(body && body.role || "");
    if (!name || !STAFF_KINDS[role]) return j({ ok: false, error: "bad_request" }, 400);
    let sid = String(body && body.sid || "");
    const active = body && body.active === 0 ? 0 : 1;
    let existing = null;
    if (sid) { existing = await env.DB.prepare("SELECT sid FROM team_staff WHERE owner=? AND sid=?").bind(owner, sid).first(); if (!existing) return j({ ok: false, error: "not_found" }, 404); }
    if (active) {
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM team_staff WHERE owner=? AND active=1 AND role=? AND sid<>?").bind(owner, role, sid || "-").first();
      if ((n ? n.n : 0) + 1 > lim[role]) return j({ ok: false, error: "team_limit", role, limit: lim[role] }, 409);
    }
    let code = "";
    if (!existing) sid = newSid();
    if ((!existing || (body && body.regen)) && active) code = newCode();
    const ch = code ? await sha256Hex(owner + ":" + code) : null, ce = code ? Date.now() + CODE_HOURS * 3600000 : null;
    if (!existing) {
      await env.DB.prepare("INSERT INTO team_staff (owner, sid, name, role, active, code_hash, code_exp, created) VALUES (?,?,?,?,?,?,?,?)").bind(owner, sid, name, role, active, ch, ce, new Date().toISOString()).run();
    } else {
      await env.DB.prepare("UPDATE team_staff SET name=?, role=?, active=? WHERE owner=? AND sid=?").bind(name, role, active, owner, sid).run();
      if (!active) await env.DB.prepare("UPDATE team_staff SET device=NULL, smobile=NULL, code_hash=NULL, code_exp=NULL WHERE owner=? AND sid=?").bind(owner, sid).run();
      if (code) await env.DB.prepare("UPDATE team_staff SET code_hash=?, code_exp=?, device=NULL, smobile=NULL WHERE owner=? AND sid=?").bind(ch, ce, owner, sid).run();
    }
    return j({ ok: true, sid, code, hours: CODE_HOURS });
  }
  if (action === "staff_remove") {
    /* the person is removed from the team; every entry he made stays in the book with his name */
    await env.DB.prepare("DELETE FROM team_staff WHERE owner=? AND sid=?").bind(owner, String(body && body.sid || "")).run();
    return j({ ok: true });
  }

  if (action === "pull") {
    const since = Math.max(0, parseInt(body && body.since, 10) || 0);
    const { results } = await env.DB.prepare("SELECT seq, id, kind, d, ref, by_sid, by_name, at, data FROM team_records WHERE owner=? AND seq>? ORDER BY seq LIMIT ?").bind(owner, since, PAGE + 1).all();
    const list = results || [], more = list.length > PAGE, page = list.slice(0, PAGE);
    let rows = page.map((r) => {
      let o = {}; try { o = JSON.parse(r.data); } catch (e) {}
      return { seq: r.seq, id: r.id, k: r.kind, d: r.d || "", ref: r.ref || "", by: r.by_sid, bn: r.by_name || "", at: r.at, ts: o.ts || "", x: o.x || {} };
    });
    if (isStaff) {
      let mine = new Set();
      if (w.srole === "driver") {
        const a = await env.DB.prepare("SELECT ref FROM team_assign WHERE owner=? AND sid=?").bind(owner, w.sid).all();
        mine = new Set((a.results || []).map((r) => r.ref));
      }
      rows = rows.map((r) => forStaff(r, w, mine)).filter(Boolean);
    }
    return j({ ok: true, rows, more, next: page.length ? page[page.length - 1].seq : since, edit_min: EDIT_MIN });
  }

  if (action === "push") {
    if (!(await allowed(env, "team:" + owner + ":" + w.sid, 400, 3600))) return j({ ok: false, error: "slow_down" }, 429);
    if (!isStaff && !lim.vehicle) return j({ ok: false, error: "not_vehicle" }, 403);
    const src = Array.isArray(body && body.records) ? body.records.slice(0, MAX_PUSH) : [];
    const now = Date.now(), recs = [], seen = new Set(), why = [];
    let mine = null;
    if (isStaff && w.srole === "driver") {
      const a = await env.DB.prepare("SELECT ref FROM team_assign WHERE owner=? AND sid=?").bind(owner, w.sid).all();
      mine = new Set((a.results || []).map((r) => r.ref));
    }
    for (const r of src) {
      const o = clean(r);
      if (!o || seen.has(o.id)) { why.push("bad"); continue; }
      if (isStaff) {
        if (!STAFF_KINDS[w.srole].has(o.k)) { why.push("kind"); continue; }
        if (o.k === "u") {   /* staff change only their own entry, only within 15 minutes, and never who drives it */
          const t = await env.DB.prepare("SELECT by_sid, at FROM team_records WHERE owner=? AND id=?").bind(owner, o.ref).first();
          if (!t || t.by_sid !== w.sid || now - t.at > EDIT_MIN * 60000 || "drv" in o.x.f) { why.push("edit"); continue; }
        }
        if (w.srole === "driver" && (o.k === "k" || o.k === "x" || o.k === "p") && !mine.has(o.ref)) { why.push("not_his"); continue; }
      }
      seen.add(o.id); recs.push(o);
    }
    /* an id that is already in the book is never written again (and can not move a driver) */
    if (recs.length) {
      const have = await env.DB.prepare("SELECT id FROM team_records WHERE owner=? AND id IN (" + recs.map(() => "?").join(",") + ")").bind(owner, ...recs.map((o) => o.id)).all();
      const hs = new Set((have.results || []).map((r) => r.id));
      for (let i = recs.length - 1; i >= 0; i--) if (hs.has(recs[i].id)) recs.splice(i, 1);
    }
    if (!recs.length) return j({ ok: true, saved: 0, rejected: why.length, why });
    const cnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM team_records WHERE owner=?").bind(owner).first();
    if (cnt && cnt.n + recs.length > MAX_RECORDS) return j({ ok: false, error: "book_full" }, 413);
    let saved = 0;
    for (let i = 0; i < recs.length; i += ROWS) {
      const part = recs.slice(i, i + ROWS);
      const sql = "INSERT OR IGNORE INTO team_records (owner, id, kind, d, ref, by_sid, by_name, at, data) VALUES " + part.map(() => "(?,?,?,?,?,?,?,?,?)").join(",");
      const args = []; part.forEach((o) => args.push(owner, o.id, o.k, o.d, o.ref, w.sid, isStaff ? w.name : "", now, o.data));
      const r = await env.DB.prepare(sql).bind(...args).run();
      saved += (r && r.meta && r.meta.changes) || 0;
    }
    /* who drives which booking (owner / office set it on the booking or in a change) */
    for (const o of recs) {
      let ref = "", drv;
      if (o.k === "b" && "drv" in o.x) { ref = o.id; drv = o.x.drv; }
      if (o.k === "u" && o.x.f && "drv" in o.x.f && !isStaff) { ref = o.ref; drv = o.x.f.drv; }
      if (ref) await env.DB.prepare("INSERT INTO team_assign (owner, ref, sid) VALUES (?,?,?) ON CONFLICT(owner, ref) DO UPDATE SET sid=excluded.sid").bind(owner, ref, drv ? String(drv).slice(0, 20) : null).run();
    }
    const last = await env.DB.prepare("SELECT MAX(seq) AS m FROM team_records WHERE owner=?").bind(owner).first();
    return j({ ok: true, saved, last: (last && last.m) || 0, rejected: why.length, why });
  }

  return j({ ok: false, error: "unknown_action" }, 400);
}

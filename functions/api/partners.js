import { verifyAdminToken } from "./_auth_helper.js";
import { getFlag } from "./_flags.js";
import { deviceCheck, deviceMust } from "./_devauth.js";
import { allowed as rateAllowed } from "./_ratelimit.js";
import { isComplete, applyLivePartnerVerified } from "./trip_class.js";
import { mediaGet, mediaPost, attachMedia, mediaPurge } from "./partner_media.js";

/* Must match the keys of TC_BUSINESS_TYPES in core.js exactly - used to
   tell a known, fixed category apart from free-typed "Other" text (see
   the registration authorization check below). */
const FIXED_BUSINESS_TYPES = [
  "taxi_travel",
  "auto_rickshaw",
  "pickup_goods",
  "restaurant",
  "petrol_pump",
  "workshop",
  "shop",
  "hospital",
  "homestay",
  "skilled_work",
];

/* Public contact number (e.g. a shop's own phone): shown to customers INSTEAD of the login numbers (mobile1/mobile2).
   undefined = not sent (leave as is) | null = cleared | false = not a valid number | string = digits (+ optional leading +) */
function cleanPublicPhone(v) {
  if (v === undefined) return undefined;
  const raw = String(v || "").trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return false;
  return (raw.startsWith("+") ? "+" : "") + digits;
}

/* portal password (2026-11-29 security audit): stored as PBKDF2-SHA256 with a random salt ("p2$<rounds>$<salt hex>$<hash hex>"), so a copy of
   the database does not reveal short passwords. An old plain SHA-256 hash still opens once and is replaced by the new form at that moment. */
const PW_ROUNDS = 100000;
const hex = (u) => [...new Uint8Array(u)].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
async function pbkdf2Hex(password, salt, rounds) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: rounds, hash: "SHA-256" }, k, 256));
}
async function pwHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return "p2$" + PW_ROUNDS + "$" + hex(salt) + "$" + (await pbkdf2Hex(password, salt, PW_ROUNDS));
}
function sameHex(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function pwCheck(password, stored) {
  stored = String(stored || "");
  if (stored.startsWith("p2$")) {
    const [, r, salt, h] = stored.split("$");
    return sameHex(await pbkdf2Hex(password, unhex(salt), parseInt(r, 10) || PW_ROUNDS), h || "");
  }
  return sameHex(await sha256Hex(password), stored);
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* Adds the description/business_hours columns the first time this file runs
   after the update - SQLite has no "ADD COLUMN IF NOT EXISTS", so this just
   swallows the "duplicate column" error on every run after the first. */
async function ensureNewColumns(env) {
  for (const stmt of [
    "ALTER TABLE travel_partners ADD COLUMN description TEXT",
    "ALTER TABLE travel_partners ADD COLUMN business_hours TEXT",
    "ALTER TABLE travel_partners ADD COLUMN business_subtype TEXT",
    "ALTER TABLE travel_partners ADD COLUMN plan_expires_at TEXT",
    "ALTER TABLE travel_partners ADD COLUMN current_lat REAL",
    "ALTER TABLE travel_partners ADD COLUMN current_lon REAL",
    "ALTER TABLE travel_partners ADD COLUMN current_location_at TEXT",
    "ALTER TABLE travel_partners ADD COLUMN tagline TEXT",
    "ALTER TABLE travel_partners ADD COLUMN email_verified INTEGER DEFAULT 0",
    "ALTER TABLE travel_partners ADD COLUMN public_phone TEXT",
    "ALTER TABLE travel_partners ADD COLUMN platinum INTEGER DEFAULT 0",
    "ALTER TABLE travel_partners ADD COLUMN closed_at TEXT",   /* 2026-12-04: the owner closed this business himself (hidden, nothing deleted; he can reopen) */
  ]) {
    try { await env.DB.prepare(stmt).run(); } catch (e) { /* column already exists */ }
  }
}

/* GET ?action=mine&mobile=...           - a partner looks up their own record
   GET ?action=pending&token=...         - admin: partners awaiting verification
   GET ?action=all&token=...             - admin: every partner
   GET ?action=logo&partner_id=...       - public: serves a partner's uploaded logo image
                                            (Premium branding only - no auth needed, since
                                            this has to load inside a printed bill/PDF the
                                            customer views, not just inside the app) */
export async function onRequestGet({ request, env }) {
  await ensureNewColumns(env);
  const url = new URL(request.url);
  const action = url.searchParams.get("action");

  /* shop photo / Premium ad posts + social links (partner_media.js) */
  if (action === "media_mine" || action === "media_image") return await mediaGet(env, action, url, request);

  if (action === "mine") {
    const mobile = url.searchParams.get("mobile");
    if (!mobile) return Response.json({ ok: false, error: "missing_mobile" });
    { const deny = await deviceCheck(env, request, "partners.mine", [mobile]); if (deny) return deny; }
    const row = await env.DB
      .prepare("SELECT * FROM travel_partners WHERE (mobile1=? OR mobile2=?) ORDER BY created_at ASC LIMIT 1")
      .bind(mobile, mobile)
      .first();
    const hasPassword = !!(row && row.portal_password_hash);
    if (row) delete row.portal_password_hash; /* never send the hash to the client */
    if (row) await applyLivePartnerVerified(env, [row]);
    return Response.json({ ok: true, partner: row || null, has_password: hasPassword });
  }

  /* Lists EVERY business this mobile has registered - a person can run more
     than one (e.g. a taxi business and a separate auto-rickshaw, or an
     aquarium shop, all under one phone number), each its own fully separate
     partner record/page. directory.js's partnerView() uses this to decide
     whether to go straight to the one business someone has (unchanged
     behaviour for the common case), or show a picker when there's more than
     one. */
  if (action === "mine_list") {
    const mobile = url.searchParams.get("mobile");
    if (!mobile) return Response.json({ ok: false, error: "missing_mobile" });
    { const deny = await deviceCheck(env, request, "partners.mine_list", [mobile]); if (deny) return deny; }
    const { results } = await env.DB
      .prepare("SELECT * FROM travel_partners WHERE (mobile1=? OR mobile2=?) ORDER BY created_at ASC")
      .bind(mobile, mobile)
      .all();
    results.forEach((r) => delete r.portal_password_hash);
    await applyLivePartnerVerified(env, results);
    return Response.json({ ok: true, partners: results });
  }

  if (action === "pending" || action === "all") {
    const token = url.searchParams.get("token");
    if (!(await verifyAdminToken(env, token))) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    const sql =
      action === "pending"
        ? "SELECT * FROM travel_partners WHERE verified=0 ORDER BY created_at DESC"
        : "SELECT * FROM travel_partners ORDER BY created_at DESC";
    const { results } = await env.DB.prepare(sql).all();
    return Response.json({ ok: true, partners: results });
  }

  /* Public, no auth needed - the searchable local business directory. Now
     also returns description and business_hours so the Directory listing
     can show what the business offers, and can compute (client-side)
     whether they're within their set hours right now. */
  if (action === "directory") {
    const { results } = await env.DB
      .prepare(
        `SELECT id, business_name, business_type, business_subtype, owner_name, mobile1, mobile2, location, pincode, lat, lon, available, description, business_hours, plan, plan_expires_at, brand_color, brand_font_family, logo_key, tagline, verified, email_verified, public_phone
         FROM travel_partners
         WHERE closed_at IS NULL
         ORDER BY CASE
           WHEN plan='owner_free' THEN 1
           WHEN plan='premium' AND (plan_expires_at IS NULL OR julianday(plan_expires_at)>=julianday('now')) THEN 1
           WHEN plan='paid' AND (plan_expires_at IS NULL OR julianday(plan_expires_at)>=julianday('now')) THEN 2
           WHEN plan='owner_plus' THEN 2
           ELSE 3
         END, verified DESC, business_name`
      )
      .all();
    await applyLivePartnerVerified(env, results);
    /* A business with a public contact number shows ONLY that number to customers: every existing call / WhatsApp /
       message button reads mobile1/mobile2, so they are replaced here and the owner's login numbers never leave the server. */
    for (const r of results) {
      if (r.public_phone) { r.mobile1 = r.public_phone; r.mobile2 = ""; r.has_public_phone = 1; }
      delete r.public_phone;
    }
    await attachMedia(env, results); /* shop photo / ad posts / social links - only what each plan allows */
    return Response.json({ ok: true, partners: results });
  }

  if (action === "logo") {
    const partnerId = url.searchParams.get("partner_id");
    if (!partnerId) return Response.json({ ok: false, error: "missing_partner_id" }, { status: 400 });
    const row = await env.DB.prepare("SELECT logo_key FROM travel_partners WHERE id=?").bind(partnerId).first();
    if (!row || !row.logo_key) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    const obj = await env.FILES.get(row.logo_key);
    if (!obj) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    /* cached by the phone for 15 minutes: the directory shows the same logos again and again, and each uncached view costs a Worker request */
    return new Response(obj.body, {
      headers: { "content-type": obj.httpMetadata?.contentType || "image/jpeg", "cache-control": "public, max-age=900" },
    });
  }

  return Response.json({ ok: false, error: "unknown_action" });
}

/* POST action=register - create a new partner (self-registration, not verified yet)
   POST action=update   - a verified-or-not partner edits their own details (ownership
                           checked by matching mobile, not by admin token)
   POST action=verify   - admin: approve or un-approve a partner */
/* OPEN REGISTRATION: false = a number no longer needs a category grant from
   the owner to register a business. Set true to enforce grants again. */
const REQUIRE_CATEGORY_GRANTS = false;

export async function onRequestPost({ request, env }) {
  await ensureNewColumns(env);
  const url = new URL(request.url);
  const urlAction = url.searchParams.get("action");

  /* media_upload (multipart) / media_links / media_remove (JSON) - the action is in the address, the body is read inside */
  if (urlAction === "media_upload" || urlAction === "media_links" || urlAction === "media_remove") return await mediaPost(request, env, urlAction);

  if (urlAction === "upload_logo") {
    const form = await request.formData();
    const partner_id = form.get("partner_id");
    const mobile = (form.get("mobile") || "").toString().trim();
    const file = form.get("logo");
    if (!partner_id || !mobile || !file || typeof file.arrayBuffer !== "function") {
      return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }
    const row = await env.DB
      .prepare("SELECT mobile1, mobile2, plan, logo_key FROM travel_partners WHERE id=?")
      .bind(partner_id)
      .first();
    if (!row || (row.mobile1 !== mobile && row.mobile2 !== mobile)) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 403 });
    }
    { const deny = await deviceMust(env, request, [mobile]); if (deny) return deny; }   /* a number alone never changes a logo */
    if (row.plan !== "premium" && row.plan !== "owner_free") {
      return Response.json({ ok: false, error: "not_premium" }, { status: 403 });
    }
    const buf = await file.arrayBuffer();
    if (buf.byteLength > 8 * 1024 * 1024) return Response.json({ ok: false, error: "too_big" }, { status: 413 });
    const nameParts = (file.name || "").split(".");
    const ext = nameParts.length > 1 ? nameParts.pop() : "jpg";
    const key = `partners/${partner_id}/logo-${Date.now()}.${ext}`;
    await env.FILES.put(key, buf, {
      httpMetadata: { contentType: file.type || "image/jpeg" },
    });
    await env.DB.prepare("UPDATE travel_partners SET logo_key=? WHERE id=?").bind(key, partner_id).run();
    /* the old logo is no longer used: delete it so replaced logos do not pile up in the storage */
    if (row.logo_key && row.logo_key !== key && String(row.logo_key).startsWith("partners/")) {
      try { await env.FILES.delete(row.logo_key); } catch (e) { /* harmless */ }
    }
    return Response.json({ ok: true, logo_key: key });
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  const action = body.action;

  if (action === "register") {
    const business_name = (body.business_name || "").trim();
    const owner_name = (body.owner_name || "").trim();
    const mobile1 = (body.mobile1 || "").trim();
    /* No silent default here on purpose - a blank business_type reaching
       the backend at all means something upstream (the category dropdown
       sitting on its unselected "-- Select --" option, or a bug in
       whatever pre-fills it) let a registration through without a real
       category choice. Silently treating that as "taxi_travel" used to
       create a business mislabelled as a Taxi/Travel Agency with
       whatever name the person actually typed (e.g. a cement shop
       registering as "Cement Shop" but filed under the Taxi category) -
       confusing in every direction: wrong category for search/matching,
       and no visible error telling the person anything had gone wrong.
       Rejecting it here instead means a genuinely missing category is
       caught at registration time, not discovered later as "my business
       is in the wrong place and nobody can explain why". */
    const business_type = (body.business_type || "").trim();
    if (!business_name || !owner_name || !mobile1 || !business_type) {
      return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }
    const publicPhone = cleanPublicPhone(body.public_phone);
    if (publicPhone === false) return Response.json({ ok: false, error: "bad_public_phone" }, { status: 400 });
    /* A mobile can register MULTIPLE businesses (each its own row/page), but
       never the SAME category twice - that specific combination is what has
       to stay unique now, not the bare mobile number on its own. */
    /* When the Authorized Users switch is ON, only listed numbers may register a business. */
    if (await getFlag(env, "require_allowlist", false)) {
      const listed = await env.DB.prepare("SELECT 1 AS x FROM authorized_users WHERE mobile=?").bind(mobile1).first();
      if (!listed) return Response.json({ ok: false, error: "not_authorized" }, { status: 403 });
    }
    const existing = await env.DB
      .prepare("SELECT id FROM travel_partners WHERE mobile1=? AND business_type=?")
      .bind(mobile1, business_type)
      .first();
    if (existing) {
      return Response.json(
        { ok: false, error: "already_registered", partner_id: existing.id },
        { status: 409 }
      );
    }
    /* Category-level authorization: if this mobile has ANY category grants
       on file at all, the category being registered now must be one of
       them - a number the owner only ever authorized for "Taxi" cannot
       self-register as "Restaurant" just by picking it from the dropdown.
       A mobile with NO category grants at all is left unrestricted, so this
       never silently blocks a number authorized before this feature
       existed, or one the owner simply hasn't categorised yet. */
    const catCountRow = await env.DB.prepare("SELECT COUNT(*) AS c FROM authorized_categories WHERE mobile=?").bind(mobile1).first();
    if (REQUIRE_CATEGORY_GRANTS && catCountRow && catCountRow.c > 0) {
      /* A business_type that isn't one of the fixed, known categories is
         whatever free text someone typed into "Other (please specify)" -
         there is no way for the admin to have pre-authorized that EXACT
         string in advance (the Grant Category dropdown only offers
         "Other" itself as a single option, since it obviously can't list
         every possible custom trade someone might type). So for a custom
         "Other" value, granting "other" once covers any such text from
         that number, rather than requiring an exact-string match that
         could never realistically be set up ahead of time. */
      const isKnownCategory = FIXED_BUSINESS_TYPES.includes(business_type);
      const categoryToCheck = isKnownCategory ? business_type : "other";
      const catAllowed = await env.DB.prepare("SELECT 1 FROM authorized_categories WHERE mobile=? AND category=?").bind(mobile1, categoryToCheck).first();
      if (!catAllowed) {
        return Response.json({ ok: false, error: "category_not_authorized" }, { status: 403 });
      }
    }
    const now = new Date().toISOString();
    const result = await env.DB
      .prepare(
        `INSERT INTO travel_partners
          (business_name, owner_name, mobile1, mobile2, email, location, pincode, business_type, business_subtype, lat, lon, description, business_hours, verified, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,?)`
      )
      .bind(
        business_name,
        owner_name,
        mobile1,
        body.mobile2 || null,
        body.email || null,
        body.location || null,
        body.pincode || null,
        business_type,
        body.business_subtype || null,
        body.lat != null && body.lat !== "" ? Number(body.lat) : null,
        body.lon != null && body.lon !== "" ? Number(body.lon) : null,
        body.description || null,
        body.business_hours || null,
        now
      )
      .run();
    if (publicPhone) await env.DB.prepare("UPDATE travel_partners SET public_phone=? WHERE id=?").bind(publicPhone, result.meta.last_row_id).run();
    return Response.json({ ok: true, partner_id: result.meta.last_row_id });
  }

  if (action === "update") {
    const mobile = (body.mobile || "").trim();
    if (!mobile || !body.partner_id) {
      return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }
    const row = await env.DB
      .prepare("SELECT mobile1, mobile2, plan, business_type FROM travel_partners WHERE id=?")
      .bind(body.partner_id)
      .first();
    if (!row || (row.mobile1 !== mobile && row.mobile2 !== mobile)) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 403 });
    }
    { const deny = await deviceCheck(env, request, "partners.update", [mobile]); if (deny) return deny; }
    const publicPhone = cleanPublicPhone(body.public_phone);
    if (publicPhone === false) return Response.json({ ok: false, error: "bad_public_phone" }, { status: 400 });
    const isPremium = row.plan === "premium" || row.plan === "owner_free";
    const brandColor = isPremium && body.brand_color ? String(body.brand_color).trim() : null;
    const brandFontSize = isPremium && body.brand_font_size ? String(body.brand_font_size).trim() : null;
    /* Font: Paid may choose from a short list, Premium from all. Stored as
       "key" or "key:weight" (weight 400/700/800). Anything else is ignored. */
    const isPaidOrBetter = isPremium || row.plan === "paid" || row.plan === "owner_plus";
    let brandFontFamily = null;
    if (isPaidOrBetter && body.brand_font_family) {
      const m = String(body.brand_font_family).trim().match(/^([a-z]+)(?::(400|700|800))?$/);
      const premiumFonts = ["helvetica","times","courier","poppins","playfair","oswald","pacifico","dancing","manjari","chilanka","notoserifml"];
      const paidFonts = ["helvetica","times","manjari"];
      if (m && (isPremium ? premiumFonts : paidFonts).includes(m[1])) brandFontFamily = m[0];
    }
    const brandDetailSize = isPremium && body.brand_detail_size ? String(body.brand_detail_size).trim() : null;
    /* Tagline is shown in the public Directory, so only Paid/Premium can set it. */
    const tagline = isPaidOrBetter && body.tagline != null ? String(body.tagline).trim().slice(0, 100) : null;
    const brandLogoSize = isPremium && body.brand_logo_size ? String(body.brand_logo_size).trim() : null;
    /* mobile1 is the account's actual login identity (what push
       subscriptions, trip-alert matching, and login itself all key off
       of) - editable only from the admin's own edit form (the owner's
       self-service "Edit Business Details" never exposes it, to avoid
       someone locking themselves out by mistyping it). Previously this
       UPDATE never included mobile1 at all: the admin form collected a
       corrected number, the request came back ok:true, but the digits
       typed were silently discarded and the old value stayed in place
       forever - exactly the "+91 prefix I already removed, but it's
       still not working" case. COALESCE(NULLIF(?,''),mobile1) only
       changes it when a genuinely non-empty value was sent, so a blank
       field can never accidentally wipe out someone's login number. */
    await env.DB
      .prepare(
        `UPDATE travel_partners SET business_name=?, owner_name=?, mobile1=COALESCE(NULLIF(?,''),mobile1), mobile2=?, email_verified=CASE WHEN LOWER(COALESCE(email,''))=LOWER(COALESCE(?,'')) THEN email_verified ELSE 0 END, email=?, location=?, pincode=?, business_type=?, business_subtype=?, description=?, business_hours=?, lat=COALESCE(?,lat), lon=COALESCE(?,lon), brand_color=COALESCE(?,brand_color), brand_font_size=COALESCE(?,brand_font_size), brand_font_family=COALESCE(?,brand_font_family), brand_detail_size=COALESCE(?,brand_detail_size), brand_logo_size=COALESCE(?,brand_logo_size), tagline=COALESCE(?,tagline)
         WHERE id=?`
      )
      .bind(
        body.business_name,
        body.owner_name,
        (body.mobile1 || "").trim(),
        body.mobile2 || null,
        body.email || null,
        body.email || null,
        body.location || null,
        body.pincode || null,
        row.business_type || "taxi_travel", /* CATEGORY LOCK: owner cannot change category; only admin_update can */
        body.business_subtype || null,
        body.description || null,
        body.business_hours || null,
        body.lat != null && body.lat !== "" ? Number(body.lat) : null,
        body.lon != null && body.lon !== "" ? Number(body.lon) : null,
        brandColor,
        brandFontSize,
        brandFontFamily,
        brandDetailSize,
        brandLogoSize,
        tagline,
        body.partner_id
      )
      .run();
    if (publicPhone !== undefined) await env.DB.prepare("UPDATE travel_partners SET public_phone=? WHERE id=?").bind(publicPhone, body.partner_id).run();
    return Response.json({ ok: true });
  }

  /* 2026-12-04 (owner): CLOSE / REOPEN MY BUSINESS - only from the logged-in phone of the business's own number (X-TC headers, always checked).
     Closing hides it from the directory, Active board, trip requests and new customer messages, switches it and its vehicles off, and
     pauses its team / shop staff / office bearers (team.js, shop.js, assoc.js read closed_at). NOTHING is deleted - bills, accounts, books,
     plan and history stay, and Reopen brings the business back as it was (vehicles are switched on again by the owner). */
  if (action === "close_mine" || action === "reopen_mine") {
    const pid = parseInt(body.partner_id, 10) || 0;
    const row = pid ? await env.DB.prepare("SELECT id, mobile1, mobile2, closed_at FROM travel_partners WHERE id=?").bind(pid).first() : null;
    if (!row) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    { const deny = await deviceMust(env, request, [row.mobile1, row.mobile2]); if (deny) return deny; }
    if (action === "close_mine") {
      if (!row.closed_at) {
        await env.DB.prepare("UPDATE travel_partners SET closed_at=?, available=0 WHERE id=?").bind(new Date().toISOString(), pid).run();
        try { await env.DB.prepare("UPDATE vehicles SET active=0, temp_location=NULL WHERE partner_id=?").bind(pid).run(); } catch (e) { /* no vehicles table */ }
      }
      return Response.json({ ok: true, closed: true });
    }
    await env.DB.prepare("UPDATE travel_partners SET closed_at=NULL WHERE id=?").bind(pid).run();
    return Response.json({ ok: true, closed: false });
  }

  if (action === "set_available") {
    const mobile = (body.mobile || "").trim();
    if (!mobile || !body.partner_id) {
      return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }
    const row = await env.DB
      .prepare("SELECT mobile1, mobile2, closed_at FROM travel_partners WHERE id=?")
      .bind(body.partner_id)
      .first();
    if (!row || (row.mobile1 !== mobile && row.mobile2 !== mobile)) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 403 });
    }
    { const deny = await deviceCheck(env, request, "partners.set_available", [mobile]); if (deny) return deny; }
    if (row.closed_at && body.available) return Response.json({ ok: false, error: "closed" }, { status: 409 });   /* reopen the business first */
    /* Turning Active ON is also the moment most likely to mean "I am
       wherever I actually am right now, not necessarily my registered
       home/office/stand" - a lat/lon sent along with it (best-effort from
       the phone's GPS, may be absent if permission was denied) updates
       current_lat/current_lon, which trip-alert distance matching prefers
       over the static registration location whenever it's present. */
    const lat = body.lat != null && body.lat !== "" ? Number(body.lat) : null;
    const lon = body.lon != null && body.lon !== "" ? Number(body.lon) : null;
    if (body.available && lat != null && lon != null) {
      await env.DB
        .prepare("UPDATE travel_partners SET available=1, current_lat=?, current_lon=?, current_location_at=? WHERE id=?")
        .bind(lat, lon, new Date().toISOString(), body.partner_id)
        .run();
    } else {
      await env.DB
        .prepare("UPDATE travel_partners SET available=? WHERE id=?")
        .bind(body.available ? 1 : 0, body.partner_id)
        .run();
    }
    return Response.json({ ok: true });
  }

  /* A lightweight, frequent-safe refresh of just the live position - used
     while a partner is Active and the app happens to be open (e.g. every
     time their Dashboard loads), so a driver who has been out running for
     a while still shows a reasonably current position without needing
     true continuous background GPS tracking (which a browser/PWA can't
     reliably do once the app isn't actively open anyway). */
  if (action === "update_location") {
    const mobile = (body.mobile || "").trim();
    const lat = body.lat != null && body.lat !== "" ? Number(body.lat) : null;
    const lon = body.lon != null && body.lon !== "" ? Number(body.lon) : null;
    if (!mobile || !body.partner_id || lat == null || lon == null) {
      return Response.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }
    const row = await env.DB
      .prepare("SELECT mobile1, mobile2 FROM travel_partners WHERE id=?")
      .bind(body.partner_id)
      .first();
    if (!row || (row.mobile1 !== mobile && row.mobile2 !== mobile)) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 403 });
    }
    { const deny = await deviceCheck(env, request, "partners.update_location", [mobile]); if (deny) return deny; }
    await env.DB
      .prepare("UPDATE travel_partners SET current_lat=?, current_lon=?, current_location_at=? WHERE id=?")
      .bind(lat, lon, new Date().toISOString(), body.partner_id)
      .run();
    return Response.json({ ok: true });
  }

  if (action === "verify") {
    if (!(await verifyAdminToken(env, body.token))) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    const part = await env.DB.prepare("SELECT id, mobile1, business_type, verified FROM travel_partners WHERE id=?").bind(body.partner_id).first();
    if (!part) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    if (body.verified) {
      /* Admin may fix the category while approving - after this the owner can never change it. */
      const newType = String(body.business_type || "").trim().slice(0, 60);
      if (newType && newType !== part.business_type) {
        const clash = await env.DB.prepare("SELECT id FROM travel_partners WHERE mobile1=? AND business_type=? AND id<>?").bind(part.mobile1, newType, part.id).first();
        if (clash) return Response.json({ ok: false, error: "category_conflict" }, { status: 409 });
        await env.DB.prepare("UPDATE travel_partners SET business_type=? WHERE id=?").bind(newType, part.id).run();
        part.business_type = newType;
      }
      /* Auto / Goods owners not on the Authorized list need a vehicle with complete documents before approval (admin can force). */
      if (!body.force && ["auto_rickshaw", "pickup_goods"].includes(part.business_type)) {
        const listed = await env.DB.prepare("SELECT 1 AS x FROM authorized_users WHERE mobile=?").bind(part.mobile1).first();
        if (!listed) {
          let ok = false;
          try {
            const { results } = await env.DB.prepare("SELECT v.*, ? AS business_type FROM vehicles v WHERE v.partner_id=?").bind(part.business_type, part.id).all();
            ok = results.some((v) => isComplete(v));
          } catch (e) {}
          if (!ok) return Response.json({ ok: false, error: "docs_missing" }, { status: 409 });
        }
      }
    }
    await env.DB
      .prepare("UPDATE travel_partners SET verified=? WHERE id=?")
      .bind(body.verified ? 1 : 0, body.partner_id)
      .run();
    return Response.json({ ok: true });
  }

  if (action === "delete") {
    if (!(await verifyAdminToken(env, body.token))) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    if (!body.partner_id) {
      return Response.json({ ok: false, error: "missing_partner_id" }, { status: 400 });
    }
    /* collect every stored file of this business first (logo, vehicle documents, verification photos) */
    const fileKeys = [];
    try {
      const pr = await env.DB.prepare("SELECT logo_key FROM travel_partners WHERE id=?").bind(body.partner_id).first();
      if (pr && pr.logo_key) fileKeys.push(pr.logo_key);
      const { results: vrows } = await env.DB.prepare("SELECT * FROM vehicles WHERE partner_id=?").bind(body.partner_id).all();
      for (const v of vrows || []) for (const k of Object.keys(v)) if (k.endsWith("_key") && v[k]) fileKeys.push(v[k]);
    } catch (e) { /* tables/columns may not exist yet */ }
    try {
      const { results: vr } = await env.DB.prepare("SELECT doc1_key, doc2_key FROM verify_requests WHERE partner_id=?").bind(body.partner_id).all();
      for (const r of vr || []) { if (r.doc1_key) fileKeys.push(r.doc1_key); if (r.doc2_key) fileKeys.push(r.doc2_key); }
    } catch (e) { /* verify_requests not created yet */ }
    for (const k of await mediaPurge(env, body.partner_id)) fileKeys.push(k); /* shop photo + ad posts */
    await env.DB.prepare("DELETE FROM vehicles WHERE partner_id=?").bind(body.partner_id).run();
    /* Also clear this business's verification / plan requests (tables exist
       only once upgrade.js has run, so each is wrapped). */
    for (const t of ["verify_requests", "upgrade_requests", "email_otps"]) {
      try { await env.DB.prepare(`DELETE FROM ${t} WHERE partner_id=?`).bind(body.partner_id).run(); } catch (e) { /* table not created yet */ }
    }
    await env.DB.prepare("DELETE FROM travel_partners WHERE id=?").bind(body.partner_id).run();
    /* the business is gone: its files are removed from the storage too (one call; only our own folders are touched) */
    const doomed = fileKeys.filter((k) => /^(partners|vehicles|verify)\//.test(String(k)));
    if (doomed.length) { try { await env.FILES.delete(doomed.slice(0, 1000)); } catch (e) { /* harmless */ } }
    return Response.json({ ok: true });
  }

  if (action === "admin_update") {
    if (!(await verifyAdminToken(env, body.token))) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    if (!body.partner_id) {
      return Response.json({ ok: false, error: "missing_partner_id" }, { status: 400 });
    }
    const publicPhone = cleanPublicPhone(body.public_phone);
    if (publicPhone === false) return Response.json({ ok: false, error: "bad_public_phone" }, { status: 400 });
    /* The admin edit form has no email box - if no email was sent, keep the
       one on file (otherwise saving would wipe a verified email). */
    if (body.email === undefined) {
      const cur = await env.DB.prepare("SELECT email FROM travel_partners WHERE id=?").bind(body.partner_id).first();
      body.email = cur ? cur.email : null;
    }
    await env.DB
      .prepare(
        `UPDATE travel_partners SET business_name=?, owner_name=?, mobile1=?, mobile2=?, email_verified=CASE WHEN LOWER(COALESCE(email,''))=LOWER(COALESCE(?,'')) THEN email_verified ELSE 0 END, email=?, location=?, pincode=?, business_type=?, business_subtype=?
         WHERE id=?`
      )
      .bind(
        body.business_name,
        body.owner_name,
        body.mobile1,
        body.mobile2 || null,
        body.email || null,
        body.email || null,
        body.location || null,
        body.pincode || null,
        body.business_type || "taxi_travel",
        body.business_subtype || null,
        body.partner_id
      )
      .run();
    if (publicPhone !== undefined) await env.DB.prepare("UPDATE travel_partners SET public_phone=? WHERE id=?").bind(publicPhone, body.partner_id).run();
    return Response.json({ ok: true });
  }

  if (action === "set_password") {
    const mobile = (body.mobile || "").trim();
    const password = (body.password || "").trim();
    if (!mobile || !password || password.length < 8) {   /* 8+ since 2026-11-29 (was 4) */
      return Response.json({ ok: false, error: "invalid_input" }, { status: 400 });
    }
    const row = await env.DB
      .prepare("SELECT mobile1, mobile2 FROM travel_partners WHERE id=?")
      .bind(body.partner_id)
      .first();
    if (!row || (row.mobile1 !== mobile && row.mobile2 !== mobile)) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 403 });
    }
    { const deny = await deviceCheck(env, request, "partners.set_password", [mobile]); if (deny) return deny; }
    const hash = await pwHash(password);
    await env.DB
      .prepare("UPDATE travel_partners SET portal_password_hash=? WHERE id=?")
      .bind(hash, body.partner_id)
      .run();
    return Response.json({ ok: true });
  }

  if (action === "verify_password") {
    const password = (body.password || "").trim();
    /* guessing limit: per business 10 tries / 15 min, per sender address 30 tries / 15 min */
    const ip = (request.headers.get("CF-Connecting-IP") || "x").slice(0, 45);
    if (!(await rateAllowed(env, "pwv:" + String(body.partner_id || "").slice(0, 12), 10, 900)) || !(await rateAllowed(env, "pwvip:" + ip, 30, 900))) {
      return Response.json({ ok: false, error: "slow_down" }, { status: 429 });
    }
    const row = await env.DB
      .prepare("SELECT verified, portal_password_hash FROM travel_partners WHERE id=?")
      .bind(body.partner_id)
      .first();
    if (!row || !row.verified || !row.portal_password_hash) {
      return Response.json({ ok: false, error: "not_available" }, { status: 403 });
    }
    if (!(await pwCheck(password, row.portal_password_hash))) {
      return Response.json({ ok: false, error: "wrong_password" }, { status: 401 });
    }
    if (!String(row.portal_password_hash).startsWith("p2$")) {
      try { await env.DB.prepare("UPDATE travel_partners SET portal_password_hash=? WHERE id=?").bind(await pwHash(password), body.partner_id).run(); } catch (e) {}
    }
    return Response.json({ ok: true });
  }

  return Response.json({ ok: false, error: "unknown_action" });
}

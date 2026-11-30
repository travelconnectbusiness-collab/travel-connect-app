import { sendWebPush } from "./_webpush.js";
import { deviceCheck, deviceMust, callerOf } from "./_devauth.js";

/* GET ?action=latest&since=<ISO timestamp> — returns any SOS alerts created after
   the given time, for other logged-in devices to poll and show an in-app alert for.
   GET ?action=history — returns every SOS alert from the last 48 hours, newest
   first, for a persistent history list (not just the temporary popup banner). */
/* 2026-11-30: SOS is only for VEHICLE businesses (taxi / travel, auto rickshaw, pickup / goods) - sending, receiving the push and seeing
   the list. Shops, workers, other businesses and customers are left out (owner's decision; Privacy Policy + Terms say so). */
const VEH_SQL = "COALESCE(NULLIF(business_type,''),'taxi_travel') IN ('taxi_travel','auto_rickshaw','pickup_goods')";
async function isVehicleBiz(env, mobile) {
  if (!mobile) return false;
  const r = await env.DB.prepare("SELECT 1 AS x FROM travel_partners WHERE (mobile1=? OR mobile2=?) AND " + VEH_SQL + " LIMIT 1").bind(String(mobile), String(mobile)).first();
  return !!r;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action");

  /* SOS alerts carry a name, a mobile number and a LOCATION - only a logged-in phone may read them (see _devauth.js) */
  if (action === "latest" || action === "history") {
    const deny = await deviceCheck(env, request, "sos.get", null);
    if (deny) return deny;
    /* 2026-11-30: SOS is shared only among vehicle businesses - anyone else gets an empty list (quietly, no error) */
    const c = await callerOf(env, request);
    if (!c.valid || !(await isVehicleBiz(env, c.mobile))) return Response.json({ ok: true, alerts: [], alert: null });
  }

  if (action === "latest") {
    const since = url.searchParams.get("since") || "1970-01-01T00:00:00.000Z";
    const { results } = await env.DB
      .prepare("SELECT * FROM sos_alerts WHERE created_at > ? ORDER BY created_at ASC LIMIT 20")
      .bind(since)
      .all();
    return Response.json({ ok: true, alerts: results });
  }

  if (action === "history") {
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { results } = await env.DB
      .prepare("SELECT * FROM sos_alerts WHERE created_at > ? AND (resolved IS NULL OR resolved=0) ORDER BY created_at DESC LIMIT 50")
      .bind(cutoff)
      .all();
    return Response.json({ ok: true, alerts: results });
  }

  return Response.json({ ok: false, error: "unknown_action" });
}

/* Anyone logged in can raise an SOS — it's recorded centrally so every other device
   polling this app can pick it up and alert, even if they weren't looking at the
   screen at that exact moment (as long as the app tab is open). It ALSO fans out a
   real push notification to every registered device here — this is what reaches
   someone even with the app fully closed / phone locked, which polling alone can
   never do. A subscription the push service reports as gone (404/410) is deleted
   so it stops being retried on future alerts. */
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  /* Anyone can mark an alert resolved — there's no separate per-user ownership
     check here, since any logged-in device might be the one that confirmed the
     person is safe (e.g. a different traveler who reached them first). This is
     intentionally simple, matching how the rest of the SOS system already
     trusts any logged-in device. */
  /* Only the mobile number that actually sent this SOS can mark it resolved —
     otherwise anyone using the app could clear someone else's still-active
     emergency out of the list without them actually having gotten help. */
  if (body.action === "resolve") {
    if (!body.id) return Response.json({ ok: false, error: "missing_id" }, { status: 400 });
    const alert = await env.DB.prepare("SELECT sender_mobile FROM sos_alerts WHERE id=?").bind(body.id).first();
    if (!alert) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    if (!body.mobile || alert.sender_mobile !== body.mobile) {
      return Response.json({ ok: false, error: "not_owner" }, { status: 403 });
    }
    const denyR = await deviceCheck(env, request, "sos.resolve", [String(body.mobile)]);
    if (denyR) return denyR;
    await env.DB.prepare("UPDATE sos_alerts SET resolved=1 WHERE id=?").bind(body.id).run();
    return Response.json({ ok: true });
  }

  /* only the phone logged in as the sender may raise an SOS in that name.
     2026-11-30: ALWAYS checked (before, an SOS without sender_mobile skipped the check - anyone could push a nameless alert to every
     business and use up the 30-per-hour limit so real ones were refused). SOS belongs to the business network: customer accounts
     never had the button, and the server now refuses them too (matches the Privacy Policy). */
  const denyS = await deviceMust(env, request, [String(body.sender_mobile || "")]);
  if (denyS) return denyS;
  if (!(await isVehicleBiz(env, body.sender_mobile))) return Response.json({ ok: false, error: "vehicle_only" }, { status: 403 });
  /* flood guard (always on): one sender max 5 alerts per hour, the whole app max 30 per hour - an SOS pushes a notification to every business owner */
  try {
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    const all = await env.DB.prepare("SELECT COUNT(*) AS c FROM sos_alerts WHERE created_at > ?").bind(hourAgo).first();
    if (all && all.c >= 30) return Response.json({ ok: false, error: "too_many_alerts" }, { status: 429 });
    if (body.sender_mobile) {
      const mine = await env.DB.prepare("SELECT COUNT(*) AS c FROM sos_alerts WHERE sender_mobile=? AND created_at > ?").bind(String(body.sender_mobile), hourAgo).first();
      if (mine && mine.c >= 5) return Response.json({ ok: false, error: "too_many_alerts" }, { status: 429 });
    }
  } catch (e) { /* the guard must never stop a real SOS */ }

  const now = new Date().toISOString();
  const result = await env.DB
    .prepare(
      "INSERT INTO sos_alerts (sender_name, sender_mobile, message, lat, lon, created_at) VALUES (?,?,?,?,?,?)"
    )
    .bind(
      body.sender_name || null,
      body.sender_mobile || null,
      body.message || null,
      body.lat ?? null,
      body.lon ?? null,
      now
    )
    .run();

  if (env.VAPID_PRIVATE_JWK) {
    try {
      /* Customers can now also turn on push notifications (for chat messages),
         but SOS is only for the vehicle-business network (2026-11-30) - only phones of a taxi / auto / pickup business get it,
         not the sender's own phone. */
      const { results: subs } = await env.DB
        .prepare(
          "SELECT s.* FROM push_subscriptions s WHERE s.mobile <> ? AND EXISTS (SELECT 1 FROM travel_partners WHERE (mobile1 = s.mobile OR mobile2 = s.mobile) AND " + VEH_SQL + ")"
        )
        .bind(String(body.sender_mobile))
        .all();
      const payload = {
        title: "🚨 SOS: " + (body.sender_name || "Someone") + " needs help!",
        body: body.message || "Needs urgent assistance.",
        mobile: body.sender_mobile || "",
        lat: body.lat ?? null,
        lon: body.lon ?? null
      };
      await Promise.all(subs.map(async (sub) => {
        let result;
        try {
          const r = await sendWebPush(env, sub, payload);
          result = { ok: r.ok ? 1 : 0, status_code: r.statusCode, error: null };
          if (r.stale) {
            await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(sub.endpoint).run();
          }
        } catch (e) {
          /* One failed subscription should never block the others. */
          result = { ok: 0, status_code: null, error: String(e && e.stack ? e.stack : e).slice(0, 500) };
        }
        /* Written to D1 (not just console.log) so this can be checked afterward
           with a plain SELECT, any time — no need to have a live log stream
           open and racing to catch the exact moment the SOS button is pressed. */
        try {
          await env.DB
            .prepare("INSERT INTO push_debug_log (endpoint, ok, status_code, error, created_at) VALUES (?,?,?,?,?)")
            .bind(sub.endpoint.slice(0, 100), result.ok, result.status_code, result.error, new Date().toISOString())
            .run();
        } catch (e) { /* the debug table itself is best-effort */ }
      }));
    } catch (e) {
      console.error("push fan-out FAILED entirely", { error: String(e && e.stack ? e.stack : e) });
    }
  }

  return Response.json({ ok: true, id: result.meta.last_row_id, created_at: now });
}

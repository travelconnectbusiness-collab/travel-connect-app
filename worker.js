import { onRequestGet as configGet, onRequestPost as configPost } from "./functions/api/config.js";
import { onRequestGet as authGet, onRequestPost as authPost } from "./functions/api/auth.js";
import { onRequestGet as partnersGet, onRequestPost as partnersPost } from "./functions/api/partners.js";
import { onRequestGet as vehiclesGet, onRequestPost as vehiclesPost } from "./functions/api/vehicles.js";
import { onRequestGet as sosGet, onRequestPost as sosPost } from "./functions/api/sos.js";
import { onRequestGet as pushGet, onRequestPost as pushPost } from "./functions/api/push.js";
import { onRequestGet as authorizedGet, onRequestPost as authorizedPost } from "./functions/api/authorized.js";
import { onRequestGet as feedbackGet, onRequestPost as feedbackPost } from "./functions/api/feedback.js";
import { onRequestGet as partnerPlanGet, onRequestPost as partnerPlanPost } from "./functions/api/partner_plan.js";
import { onRequestGet as emergencyGet, onRequestPost as emergencyPost } from "./functions/api/emergency.js";
import { onRequestGet as placesGet, onRequestPost as placesPost } from "./functions/api/places.js";
import { onRequestGet as callsGet, onRequestPost as callsPost } from "./functions/api/calls.js";
import { onRequestGet as messagesGet, onRequestPost as messagesPost } from "./functions/api/messages.js";
import { onRequestGet as tripAlertsGet, onRequestPost as tripAlertsPost } from "./functions/api/trip_alerts.js";
import { onRequestPost as backupPost } from "./functions/api/backup.js";
import { onRequestGet as upgradeGet, onRequestPost as upgradePost } from "./functions/api/upgrade.js";
import { onRequestGet as regdocsGet, onRequestPost as regdocsPost } from "./functions/api/regdocs.js";
import { allowed as rlAllowed } from "./functions/api/_ratelimit.js";
import { maybeRunExpirySweep, maybeRunDigestEvening } from "./functions/api/docs_expiry.js";
import { onRequestPost as ownerDigestPost } from "./functions/api/owner_digest.js";
import { onRequestPost as shopPost } from "./functions/api/shop.js";
import { onRequestPost as teamPost } from "./functions/api/team.js";   /* team book: office staff + drivers of taxi / travel businesses (2026-12-03) */
import { onRequestGet as deletionGet, onRequestPost as deletionPost } from "./functions/api/deletion.js";
import { onRequestPost as adminBackupPost } from "./functions/api/admin_backup.js";
import { onRequestPost as billRemindersPost, maybeRunBillReminders } from "./functions/api/bill_reminders.js";
import { onRequestPost as persCloudPost } from "./functions/api/perscloud.js";   /* My Accounts cloud backup (2026-11-18) */
import { onRequestPost as roadKmPost } from "./functions/api/roadkm.js";        /* Google road km, Premium (2026-11-19) */
import { onRequestPost as aiPost } from "./functions/api/ai.js";                /* in-app AI, Workers AI binding "AI" (2026-11-19) */
import { onRequestPost as assocPost } from "./functions/api/assoc.js";          /* association book in the cloud (2026-11-20) */

/* Package name of the Play Store app (Trusted Web Activity) - fixed for ever once it is on Play. */
const TWA_PACKAGE = "dev.travelconnect.app";

/* All /api/* routing lives here, separate from the top-level fetch handler,
   so the CORS wrapper in fetch() can capture whatever Response this
   produces and attach the Access-Control-Allow-Origin header to it in one
   place, rather than repeating that on every individual route. */
async function handleApi(request, env, url, ctx) {
  if (url.pathname === "/api/config") {
    if (request.method === "GET") return configGet({ request, env });
    if (request.method === "POST") return configPost({ request, env });
  }

  if (url.pathname === "/api/auth") {
    if (request.method === "GET") return authGet({ request, env });
    if (request.method === "POST") return authPost({ request, env });
  }

  if (url.pathname === "/api/partners") {
    if (request.method === "GET") return partnersGet({ request, env });
    if (request.method === "POST") return partnersPost({ request, env });
  }

  if (url.pathname === "/api/vehicles") {
    if (request.method === "GET") return vehiclesGet({ request, env });
    if (request.method === "POST") return vehiclesPost({ request, env });
  }

  if (url.pathname === "/api/sos") {
    if (request.method === "GET") return sosGet({ request, env });
    if (request.method === "POST") return sosPost({ request, env });
  }

  if (url.pathname === "/api/push") {
    if (request.method === "GET") return pushGet({ request, env });
    if (request.method === "POST") return pushPost({ request, env });
  }

  if (url.pathname === "/api/authorized") {
    if (request.method === "GET") return authorizedGet({ request, env });
    if (request.method === "POST") return authorizedPost({ request, env });
  }

  if (url.pathname === "/api/feedback") {
    if (request.method === "GET") return feedbackGet({ request, env });
    if (request.method === "POST") {
      /* feedback is open to everybody, so it is limited: 5 per hour per IP, and no huge bodies */
      if (Number(request.headers.get("content-length") || 0) > 20000) return Response.json({ ok: false, error: "too_large" }, { status: 413 });
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await rlAllowed(env, "fb:" + ip, 5, 3600))) return Response.json({ ok: false, error: "too_many" }, { status: 429 });
      return feedbackPost({ request, env });
    }
  }

  if (url.pathname === "/api/partner_plan") {
    if (request.method === "GET") return partnerPlanGet({ request, env });
    if (request.method === "POST") return partnerPlanPost({ request, env });
  }

  if (url.pathname === "/api/emergency") {
    if (request.method === "GET") return emergencyGet({ request, env });
    if (request.method === "POST") return emergencyPost({ request, env });
  }

  if (url.pathname === "/api/places") {
    if (request.method === "GET") return placesGet({ request, env });
    if (request.method === "POST") return placesPost({ request, env });
  }

  if (url.pathname === "/api/calls") {
    if (request.method === "GET") return callsGet({ request, env });
    if (request.method === "POST") return callsPost({ request, env });
  }

  if (url.pathname === "/api/messages") {
    if (request.method === "GET") return messagesGet({ request, env });
    if (request.method === "POST") return messagesPost({ request, env, ctx });
  }

  if (url.pathname === "/api/trip_alerts") {
    if (request.method === "GET") return tripAlertsGet({ request, env });
    if (request.method === "POST") return tripAlertsPost({ request, env, ctx });
  }

  if (url.pathname === "/api/regdocs") {
    if (request.method === "GET") return regdocsGet({ request, env });
    if (request.method === "POST") return regdocsPost({ request, env });
  }
  if (url.pathname === "/api/upgrade") {
    if (request.method === "GET") return upgradeGet({ request, env });
    if (request.method === "POST") return upgradePost({ request, env });
  }

  if (url.pathname === "/api/owner_digest") {
    if (request.method === "POST") return ownerDigestPost({ request, env });
  }

  if (url.pathname === "/api/shop") {
    if (request.method === "POST") return shopPost({ request, env });
  }

  if (url.pathname === "/api/team") {
    if (request.method === "POST") return teamPost({ request, env });
  }

  if (url.pathname === "/api/deletion") {
    if (request.method === "POST") return deletionPost({ request, env });
    if (request.method === "GET") return deletionGet({ request, env });   /* g_count: the owner's complaint reminder (2026-11-30) */
  }

  if (url.pathname === "/api/bill_reminders") {
    if (request.method === "POST") return billRemindersPost({ request, env });
  }

  if (url.pathname === "/api/admin_backup") {
    if (request.method === "POST") return adminBackupPost({ request, env });
  }

  if (url.pathname === "/api/backup") {
    if (request.method === "POST") return backupPost({ request, env });
  }

  if (url.pathname === "/api/perscloud") {
    if (request.method === "POST") return persCloudPost({ request, env });
  }

  if (url.pathname === "/api/roadkm") {
    if (request.method === "POST") return roadKmPost({ request, env });
  }

  if (url.pathname === "/api/assoc") {
    if (request.method === "POST") {
      if (Number(request.headers.get("content-length") || 0) > 8000000) return Response.json({ ok: false, error: "too_large" }, { status: 413 });
      return assocPost({ request, env });
    }
  }

  if (url.pathname === "/api/ai") {
    if (request.method === "POST") {
      if (Number(request.headers.get("content-length") || 0) > 20000) return Response.json({ ok: false, error: "too_large" }, { status: 413 });
      return aiPost({ request, env });
    }
  }

  return null;
}

/* SECURITY HEADERS (2026-11-29 security audit). Every page and file gets them:
   - Content-Security-Policy: scripts only from this site and cdnjs.cloudflare.com (jsPDF, html2canvas, qrcode); no plugins; no other site may
     frame the app (clickjacking; the app itself may - Privacy Policy / Terms open inside it, 2026-11-30); <base> and form targets stay on this site. 'unsafe-inline' is needed because the screens use onclick="..."
     attributes; there is NO 'unsafe-eval' (directory.js no longer uses new Function). Pictures, map frames and fetches may use any https site
     (OpenStreetMap / Google Maps / wa.me / Nominatim / OSRM) but never plain http.
   - Strict-Transport-Security: browsers use https only for a year; nosniff; no referrer path to other sites; no framing (old browsers).
   CSP_OFF = true switches the policy off in one line if a screen ever breaks because of it (then fix the screen and switch it back). */
const CSP_OFF = false;
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https:",
  "frame-src https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "upgrade-insecure-requests",
].join("; ");
function secure(res) {
  const r = new Response(res.body, res);
  if (!CSP_OFF) r.headers.set("Content-Security-Policy", CSP);
  r.headers.set("Strict-Transport-Security", "max-age=31536000");
  r.headers.set("X-Content-Type-Options", "nosniff");
  r.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  r.headers.set("X-Frame-Options", "SAMEORIGIN");
  /* Permissions-Policy (2026-11-29, securityheaders.com): only this site may ask for the camera, microphone (voice button) and location; everything else is off */
  r.headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), serial=(), bluetooth=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=()");
  return r;
}
/* CORS: only pages of travelconnect.dev itself (the app's own requests are same-origin and need nothing); the old "*" was for the
   dropped Capacitor app. Another website can no longer read any /api answer from a visitor's browser. */
const ORIGIN_OK = /^https:\/\/([a-z0-9-]+\.)?travelconnect\.dev$/;
function corsOrigin(request) {
  const o = request.headers.get("Origin") || "";
  return ORIGIN_OK.test(o) ? o : "";
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    /* CORS support for /api/* - needed because the Android app (built with
       Capacitor, wrapping this same web app) makes its API requests from a
       WebView context that the browser treats as cross-origin for POST
       requests specifically, even though the app's configured hostname
       matches this domain. A cross-origin POST with a JSON body triggers a
       CORS "preflight" OPTIONS request first; without an explicit response
       to that OPTIONS request (and without Access-Control-Allow-* headers
       on the real response), the browser blocks the POST before it's even
       sent - this is what caused login to fail with "Network error" in the
       Android app while GET-based lookups (which don't trigger a
       preflight) worked fine. The web app itself is unaffected by any of
       this, since its own requests are genuinely same-origin. */
    /* admin token out of the address (2026-11-29 pre-audit): the app now sends it in the X-TC-Admin header (tc-devhdr.js), so it no longer
       lands in browser history or request logs. The endpoints still read ?token=, so it is put back into the URL here, inside the Worker. */
    if (url.pathname.startsWith("/api/") && (request.method === "GET" || request.method === "HEAD")) {
      const adm = request.headers.get("X-TC-Admin");
      if (adm && !url.searchParams.has("token")) {
        url.searchParams.set("token", adm.slice(0, 200));
        request = new Request(url.toString(), request);
      }
    }
    if (url.pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") {
        const o = corsOrigin(request);
        return new Response(null, {
          status: 204,
          headers: o ? {
            "Access-Control-Allow-Origin": o,
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, X-TC-Mobile, X-TC-Device, X-TC-Shop, X-TC-Admin",
            "Access-Control-Max-Age": "86400",
            "Vary": "Origin",
          } : { "Vary": "Origin" },
        });
      }
      if (ctx && ctx.waitUntil) { ctx.waitUntil(maybeRunExpirySweep(env)); /* daily permit/insurance date check */ ctx.waitUntil(maybeRunDigestEvening(env)); /* evening: tomorrow's bookings */ ctx.waitUntil(maybeRunBillReminders(env)); /* morning: bill reminders of My Accounts */ }
      const apiRes = await handleApi(request, env, url, ctx);
      if (apiRes) {
        const withCors = new Response(apiRes.body, apiRes);
        const o = corsOrigin(request);
        if (o) withCors.headers.set("Access-Control-Allow-Origin", o);
        withCors.headers.set("Vary", "Origin");
        withCors.headers.set("X-Content-Type-Options", "nosniff");
        return withCors;
      }
    }

    /* Cloudflare's edge/CDN can cache static assets (JS/CSS/HTML) even when
       the browser itself asked for a fresh copy - this happened even after
       fixing the Service Worker's own caching, meaning the stale response
       was coming from Cloudflare's cache, not the browser's. Explicitly
       forcing "no-cache, must-revalidate" on the response for these file
       types makes both the browser AND any intermediate cache always
       re-check with the origin before using a cached copy - the standard
       fix for "I deployed a new version but people still see the old one"
       caused by CDN-level caching. */
    /* Play Store app (Trusted Web Activity, owner 2026-11-26): Android checks this file to open
       travelconnect.dev full-screen inside the Play app (no address bar). The SHA-256 key
       fingerprints are typed by the admin (Partner Plans -> Prices & UPI -> Play Store app),
       saved by upgrade.js as upgrade_settings.twa_sha256 - no file in the repo to keep in step. */
    if (url.pathname === "/.well-known/assetlinks.json") {
      let fps = [];
      try {
        const r = await env.DB.prepare("SELECT value FROM upgrade_settings WHERE key='twa_sha256'").first();
        fps = String((r && r.value) || "").split(",").map((s) => s.trim()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s)).slice(0, 4);
      } catch (e) { fps = []; }
      const links = fps.length ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: TWA_PACKAGE, sha256_cert_fingerprints: fps } }] : [];
      return new Response(JSON.stringify(links), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" } });
    }

    const res = await env.ASSETS.fetch(request);
    if (/\.(js|css|html)$/.test(url.pathname) || url.pathname === "/") {
      const newRes = secure(res);
      newRes.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      newRes.headers.set("Pragma", "no-cache");
      newRes.headers.set("Expires", "0");
      return newRes;
    }
    return secure(res);
  },
};

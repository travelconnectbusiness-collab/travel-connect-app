/* Device headers + "Security" screen (tc-devhdr.js, loaded by tc-regdocs.js).
   1) Every request to /api/... now carries two headers: X-TC-Mobile (the mobile this phone is logged in with) and X-TC-Device (the
      device token of this phone). The server (functions/api/_devauth.js) uses them to check that the request really comes from that
      logged-in phone - before, many actions only looked at a mobile number, and business numbers are public.
      Nothing is sent when nobody is logged in. Works for fetch(url, init), fetch(Request) and file uploads (FormData).
   2) Menu > "Security: device check" (only for the app owner, after the admin password): shows whether the server check is ON, what
      the "soft mode" saw during the last 3 days (requests that would have been refused), and a button to switch the check ON / OFF.
      Switch it ON only after every user has updated the app (the table then shows no "no_header" lines any more). */
/* 2026-12-01 APP PIN OFF: this file loads before core.js. When the person switched the App PIN off on this phone (tc-acctsec.js), the
   session is marked unlocked here, so core.js never shows the PIN screen - no flash of it either. */
try{ if(localStorage.getItem("tc_pin_off")==="1") sessionStorage.setItem("tc_pin_unlocked","1"); }catch(e){}
(function(){
 if(window.__tcDevHdr) return;
 window.__tcDevHdr=1;
 var $=function(id){ return document.getElementById(id); };
 var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
 var say=function(m){ try{ toast(m); }catch(e){ alert(m); } };

 /* ---- 1) headers on every /api call ---- */
 var of=window.fetch;
 function me(){
  try{
   var u=JSON.parse(localStorage.getItem("tc_user")||"null"), d=localStorage.getItem("tc_device_token");
   if(u&&u.mobile&&d) return {m:String(u.mobile),d:String(d)};
  }catch(e){}
  return null;
 }
 function isApi(url){
  if(!url) return false;
  if(url.charAt(0)==="/") return /^\/api\//.test(url);
  try{ var u=new URL(url,location.href); return u.origin===location.origin&&/^\/api\//.test(u.pathname); }catch(e){ return false; }
 }
 /* admin token: a GET /api address with ?token=<admin token> sends it in the X-TC-Admin header instead (2026-11-29 pre-audit), so the
    token is not kept in the address, browser history or request logs; worker.js puts it back for the endpoint */
 function moveAdminToken(url,init){
  try{
   if((init&&init.method&&String(init.method).toUpperCase()!=="GET")||url.indexOf("token=")<0) return null;
   var t=sessionStorage.getItem("tc_admin_token"); if(!t) return null;
   var u=new URL(url,location.href); if(u.searchParams.get("token")!==t) return null;
   u.searchParams.delete("token");
   return {url:(url.charAt(0)==="/"?u.pathname+u.search:u.toString()),t:t};
  }catch(e){ return null; }
 }
 if(typeof of==="function") window.fetch=function(input,init){
  try{
   var url=typeof input==="string"?input:(input&&input.url)||"";
   var api=isApi(url), who=api?me():null, mv=(api&&typeof input==="string")?moveAdminToken(url,init):null;
   if(who||mv){
    var h=new Headers((init&&init.headers)||(typeof input!=="string"&&input&&input.headers)||undefined);
    if(who){ h.set("X-TC-Mobile",who.m); h.set("X-TC-Device",who.d); }
    if(mv){ h.set("X-TC-Admin",mv.t); input=mv.url; }
    init=Object.assign({},init||{},{headers:h});
   }
  }catch(e){}
  return of.call(this,input,init);
 };

 /* ---- 2) Security screen (app owner only) ---- */
 function token(){ try{ return adminToken(); }catch(e){ return ""; } }
 window.tcDevSecOpen=function(){
  var t=token();
  if(!t){ try{ requireAdmin(window.tcDevSecOpen); }catch(e){} return; }
  modal('<h3 style="margin:0 0 6px">Security: device check</h3><p class="muted">Loading...</p>');
  of("/api/auth?action=devauth_status&token="+encodeURIComponent(t)).then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; }); }).then(function(x){
   if(x.s===401){ try{ sessionStorage.removeItem("tc_admin_token"); }catch(e){} closeModal(); say("Admin session ended - enter the password again"); try{ requireAdmin(window.tcDevSecOpen); }catch(e){} return; }
   if(!x.j||!x.j.ok){ modal('<h3>Security: device check</h3><p class="danger">Could not load.</p><button onclick="closeModal()" style="width:100%">Close</button>'); return; }
   draw(x.j);
  }).catch(function(){ modal('<h3>Security: device check</h3><p class="danger">No connection.</p><button onclick="closeModal()" style="width:100%">Close</button>'); });
 };
 function draw(j){
  var rows=(j.soft||[]), nohdr=0, other=0;
  rows.forEach(function(r){ if(r.why==="no_header") nohdr+=r.n; else other+=r.n; });
  var table=rows.length?'<table style="width:100%;font-size:12px;border-collapse:collapse">'+rows.slice(0,30).map(function(r){
   return '<tr><td style="padding:2px 4px;border-bottom:1px solid #eee">'+E(r.day.slice(5))+'</td><td style="padding:2px 4px;border-bottom:1px solid #eee">'+E(r.path)+'</td><td style="padding:2px 4px;border-bottom:1px solid #eee">'+E(r.why)+'</td><td style="padding:2px 4px;border-bottom:1px solid #eee;text-align:right"><b>'+E(r.n)+'</b></td></tr>';
  }).join("")+'</table>':'<div class="muted">Nothing recorded in the last 3 days.</div>';
  modal('<h3 style="margin:0 0 6px">Security: device check</h3>'+
   '<div style="padding:8px 10px;border-radius:10px;border:2px solid '+(j.enforce?'#2e8b57':'#e0a526')+';background:'+(j.enforce?'#eaf7f0':'#fff6e0')+';margin-bottom:8px"><b>'+(j.enforce?'ON - requests that fail the check are refused':'OFF (soft mode) - only counting, nothing is refused')+'</b></div>'+
   '<p class="muted" style="font-size:12.5px">The server checks that call logs, SOS, push, business edits and uploads come from the phone that is logged in with that mobile number. In soft mode it only counts what it would have refused.</p>'+
   '<div class="muted" style="font-size:12.5px;margin-bottom:4px">Last 3 days: <b>'+nohdr+'</b> from apps that do not send the device headers yet (old version) - <b>'+other+'</b> other mismatches.</div>'+
   '<div style="max-height:200px;overflow:auto;margin-bottom:8px">'+table+'</div>'+
   '<button class="primary" onclick="tcDevSecSet('+(j.enforce?'false':'true')+')" style="width:100%;margin-bottom:6px">'+(j.enforce?'Switch OFF (back to soft mode)':'Switch ON')+'</button>'+
   '<div class="muted" style="font-size:11.5px;margin-bottom:6px">Switch ON only when the "no header" number has stayed at 0 for a few days, i.e. everybody has updated the app. If something stops working, switch OFF here.</div>'+
   otpBox(j)+remBox(j)+
   '<button onclick="closeModal()" style="width:100%">Close</button>');
 }
 /* second switch: a NEW phone on an account with a verified e-mail needs an e-mailed code (server: _loginotp.js) */
 function otpBox(j){
  var on=!!j.otp_enforce, ev={}; (j.otp||[]).forEach(function(r){ ev[r.event]=r.n; });
  return '<div style="border-top:1px solid #ddd;margin:10px 0 8px;padding-top:10px"><b>New-phone e-mail code</b>'+
   '<div style="padding:8px 10px;border-radius:10px;border:2px solid '+(on?'#2e8b57':'#e0a526')+';background:'+(on?'#eaf7f0':'#fff6e0')+';margin:6px 0">'+(on?'ON - a new phone needs the code e-mailed to the owner':'OFF (soft mode) - new phones still log in, only counted')+'</div>'+
   '<div class="muted" style="font-size:12.5px;margin-bottom:6px">Last 3 days: new phone on a protected account <b>'+(ev.would_require_code||0)+'</b> (soft) / <b>'+(ev.login_needs_code||0)+'</b> (refused) &middot; codes sent <b>'+(ev.code_sent||0)+'</b> &middot; wrong codes <b>'+(ev.code_wrong||0)+'</b> &middot; phones trusted <b>'+(ev.device_trusted||0)+'</b> &middot; send failed <b>'+(ev.code_send_failed||0)+'</b></div>'+
   '<button class="primary" onclick="tcDevOtpSet('+(on?'false':'true')+')" style="width:100%;margin-bottom:6px">'+(on?'Switch OFF':'Switch ON')+'</button>'+
   '<div class="muted" style="font-size:11.5px;margin-bottom:8px">Applies only to owners whose e-mail is verified. Switch ON after everybody has this app version. If "send failed" is not 0, the e-mail service (RESEND_API_KEY) is not working - those owners could not log in on a new phone, so keep it OFF until a test code arrives.</div></div>';
 }

 /* reminder notification to accounts without a verified e-mail (server: email_reminder, max once per 20 hours) */
 function remBox(j){
  var r=j.reminder||{}, last=r.last?new Date(r.last).toLocaleString():"never";
  return '<div style="border-top:1px solid #ddd;margin:10px 0 8px;padding-top:10px"><b>E-mail reminder notification</b>'+
   '<div class="muted" style="font-size:12.5px;margin:6px 0">Accounts without a verified e-mail: <b>'+(r.unverified_accounts||0)+'</b> &middot; can get a notification (notifications ON, not accepted the risk): <b>'+(r.people||0)+'</b> people / '+(r.phones||0)+' phones &middot; last sent: '+E(last)+'</div>'+
   '<button onclick="tcDevRemind()" style="width:100%;margin-bottom:6px"'+(r.push_ready&&r.people?'':' disabled')+'>Send reminder to '+(r.people||0)+' people</button>'+
   '<div class="muted" style="font-size:11.5px;margin-bottom:8px">Message: "Protect your Travel Connect account - add and verify your e-mail". Once per 20 hours. People without notifications see the yellow bar in the app instead.</div></div>';
 }
 window.tcDevRemind=function(){
  if(!confirm("Send the e-mail reminder notification now?")) return;
  of("/api/auth",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"email_reminder",token:token()})}).then(function(r){ return r.json(); }).then(function(j){
   if(j&&j.ok){ say("Sent to "+j.sent+" phones"+(j.failed?(", "+j.failed+" failed"):"")); window.tcDevSecOpen(); }
   else if(j&&j.error==="too_soon") say("Already sent - wait "+j.retry_minutes+" min");
   else if(j&&j.error==="push_not_configured") say("Notifications are not set up on the server");
   else say("Could not send");
  }).catch(function(){ say("No connection"); });
 };
 /* a switch that was refused: an ended admin session (401 "unauthorized") asks for the admin password again and repeats the change; any other
    answer shows its reason, so "Could not change" is never a mystery */
 function adminFail(j,retry){
  var e=j&&j.error?String(j.error):"";
  if(e==="unauthorized"){
   try{ sessionStorage.removeItem("tc_admin_token"); }catch(x){}
   say("Admin session ended - enter the admin password again");
   try{ closeModal(); }catch(x){}
   try{ requireAdmin(retry); return; }catch(x){}
  }
  say("Could not change"+(e?": "+e:""));
 }
 window.tcDevOtpSet=function(on){
  if(on&&!confirm("Switch ON the e-mail code for new phones? Owners with a verified e-mail will get a code mail when they log in on a new phone.")) return;
  of("/api/auth",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"set_devotp",token:token(),on:!!on})}).then(function(r){ return r.json(); }).then(function(j){
   if(j&&j.ok){ say(on?"New-phone code is ON":"New-phone code is OFF"); window.tcDevSecOpen(); } else adminFail(j,function(){ window.tcDevOtpSet(on); });
  }).catch(function(){ say("No connection"); });
 };
 window.tcDevSecSet=function(on){
  if(on&&!confirm("Switch the device check ON? Anybody whose app is old (does not send the device headers) will be refused until they update.")) return;
  of("/api/auth",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"set_devauth",token:token(),on:!!on})}).then(function(r){ return r.json(); }).then(function(j){
   if(j&&j.ok){ say(on?"Device check is ON":"Device check is OFF"); window.tcDevSecOpen(); } else adminFail(j,function(){ window.tcDevSecSet(on); });
  }).catch(function(){ say("No connection"); });
 };

 var om=window.tcOpenMenu;
 if(typeof om==="function") window.tcOpenMenu=function(){
  var r=om.apply(this,arguments);
  try{
   var u=JSON.parse(localStorage.getItem("tc_user")||"null"), body=$("modalBody");
   if(u&&u.isAppOwner&&body&&!body.querySelector("#tcDevSecMenu")&&typeof tcMenuItem==="function"){
    var wrap=document.createElement("div"); wrap.id="tcDevSecMenu";
    wrap.innerHTML=tcMenuItem('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>',"Security: device check","closeModal();requireAdmin(tcDevSecOpen)");
    var items=body.querySelectorAll('[onclick*="tcApplyUpdate"]'), at=items.length?items[0]:null;
    if(at&&at.parentNode) at.parentNode.insertBefore(wrap,at); else body.appendChild(wrap);
   }
  }catch(e){}
  return r;
 };
})();

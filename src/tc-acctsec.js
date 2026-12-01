/* Account security (tc-acctsec.js, loaded by tc-regdocs.js).
   Works with functions/api/_loginotp.js (server). What the person sees:
   1) LOGIN PAGE: a notice - "full privacy protection works only after you verify your e-mail; without it anybody who knows your
      mobile number can log in as you on another phone".
   2) NEW PHONE on a protected account (verified e-mail): the login is answered "otp_required". This file catches that answer,
      asks the server to e-mail a 6-digit code, shows a small box to type it, and repeats the login when the code was right.
      (core.js is not changed - the login request is intercepted in window.fetch, only while the login page is on screen.)
   3) DASHBOARD (business owners with a listing whose e-mail is NOT verified): a yellow bar "Your account is not fully protected"
      with [Verify e-mail] and [Later] (hidden for 3 days). It is placed just above the dashboard box (a sibling of it, not inside it), so it never fights the
      order of the dashboard boxes.
   4) MENU > "My account security": e-mail state, how many phones are signed in, [Verify e-mail], [Sign out all other phones].
   5) E-MAIL FOR EVERY ACCOUNT (owners AND customers): box "Verify your e-mail" (e-mail -> 6-digit code -> verified, stored on the account by the
      server). A NEW account (server flag must_verify) gets the box right after login and cannot close it without verifying or ticking
      "I accept the risk" (kept on the server with the time). Older accounts only get the bar (owner dashboard / customer home) and, if the
      admin sends it, a reminder notification. Changing a verified e-mail needs a code sent to the NEW address.
   6) APP PIN ON / OFF (2026-12-01): most phones already open Chrome / the app only with a fingerprint or screen lock, so the App PIN is
      a choice per phone: a switch on the login page (instead of always "Create a PIN"), a tick "Don't ask for the PIN on this phone" on
      the PIN screen, and App PIN ON / OFF in My account security. Switching it off always needs the current PIN.
   7) FINGERPRINT / FACE UNLOCK (2026-12-01): with the App PIN on, the app can be opened with the fingerprint (or face / phone screen
      lock) ALREADY SAVED IN THE PHONE - nothing is enrolled in the app. Chrome's WebAuthn asks the phone; the fingerprint never leaves the
      phone, the app only learns "verified". Only the credential id is kept (localStorage tc_bio). The App PIN stays as the fallback.
   Nothing is stored except a 6-hour copy of the server's answer (localStorage tc_sec_info), the "Later" time (tc_sec_snooze) and the
   App PIN choice (tc_pin_off). */
(function(){
 if(window.__tcAcctSec) return;
 window.__tcAcctSec=1;
 var $=function(id){ return document.getElementById(id); };
 var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
 var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
 var say=function(m){ try{ toast(m); }catch(e){ alert(m); } };
 var of=window.fetch;
 var LS={
  get:function(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set:function(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
 };
 function user(){ try{ return JSON.parse(localStorage.getItem("tc_user")||"null"); }catch(e){ return null; } }
 function dev(){ try{ return typeof getDeviceToken==="function"?getDeviceToken():(localStorage.getItem("tc_device_token")||""); }catch(e){ return ""; } }
 function api(action,extra){
  var body=Object.assign({action:action},extra||{});
  return of.call(window,"/api/auth",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}).then(function(r){
   return r.json().then(function(j){ j=j||{}; j.__status=r.status; return j; });
  });
 }

 /* ------------------------------------------------------------------ 1) login page notice */
 function loginNotice(){
  var err=$("loginError");
  if(!err||!$("loginName")||$("tcLoginWarn")) return;
  var d=document.createElement("div"); d.id="tcLoginWarn";
  d.style.cssText="text-align:left;font-size:12px;line-height:1.45;color:#5c4400;background:#fff6e0;border:1px solid #e0a526;border-radius:10px;padding:8px 10px;margin:8px 0 2px";
  d.innerHTML="&#128274; <b>"+E(B("Privacy notice","സ്വകാര്യത"))+"</b><br>"+
   E(B("Your data is fully protected only after you verify your e-mail (Dashboard > More > Verification & Plan). With a verified e-mail, a new phone can log in to your account only with a code sent to that e-mail. Without it, anybody who knows your mobile number can log in as you on another phone. New users must verify an e-mail after logging in.",
       "ഇമെയിൽ വെരിഫൈ ചെയ്താൽ മാത്രമേ നിങ്ങളുടെ വിവരങ്ങൾ പൂർണ്ണമായും സുരക്ഷിതമാകൂ (ഡാഷ്ബോർഡ് > More > Verification & Plan). വെരിഫൈ ചെയ്ത അക്കൗണ്ടിൽ പുതിയ ഫോണിൽ ലോഗിൻ ചെയ്യാൻ ആ ഇമെയിലിൽ വരുന്ന കോഡ് വേണം. അല്ലെങ്കിൽ നിങ്ങളുടെ മൊബൈൽ നമ്പർ അറിയുന്ന ആർക്കും മറ്റൊരു ഫോണിൽ നിങ്ങളായി ലോഗിൻ ചെയ്യാം. പുതിയ ഉപയോക്താക്കൾ ലോഗിൻ ചെയ്ത ശേഷം ഇമെയിൽ വെരിഫൈ ചെയ്യണം."));
  err.parentNode.insertBefore(d,err);
 }

 /* ------------------------------------------------------------------ 2) e-mailed code for a new phone */
 var asking=null;
 function askCode(mobile,hint){
  if(asking) return asking;
  asking=new Promise(function(resolve){
   var old=$("tcOtpAsk"); if(old) old.remove();
   var d=document.createElement("div"); d.id="tcOtpAsk";
   d.style.cssText="position:fixed;left:0;top:0;right:0;bottom:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px";
   d.innerHTML='<div style="background:#fff;border-radius:16px;max-width:340px;width:100%;padding:20px 18px;box-shadow:0 8px 30px rgba(0,0,0,.3)">'+
    '<div style="font-weight:800;font-size:16px;color:#082b49;margin-bottom:6px">&#128274; '+E(B("New phone - enter the code","പുതിയ ഫോൺ - കോഡ് നൽകുക"))+'</div>'+
    '<div id="tcOtpText" class="muted" style="font-size:13px;margin-bottom:10px">'+E(B("This account is protected. We are sending a 6-digit code to its verified e-mail","ഈ അക്കൗണ്ട് സംരക്ഷിതമാണ്. വെരിഫൈ ചെയ്ത ഇമെയിലിലേക്ക് 6 അക്ക കോഡ് അയയ്ക്കുന്നു"))+' <b>'+E(hint||"")+'</b>.</div>'+
    '<input id="tcOtpCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="------" style="width:100%;box-sizing:border-box;font-size:24px;text-align:center;letter-spacing:8px;padding:10px;border-radius:10px;border:1px solid #c9d4dc;margin-bottom:8px">'+
    '<div id="tcOtpMsg" style="min-height:18px;font-size:12.5px;color:#a12d2d;margin-bottom:8px"></div>'+
    '<button id="tcOtpGo" class="primary" style="width:100%;padding:11px;border-radius:10px;border:none;background:#0b6b78;color:#fff;font-weight:700;font-size:15px;margin-bottom:6px">'+E(B("Verify and log in","വെരിഫൈ ചെയ്ത് ലോഗിൻ"))+'</button>'+
    '<div style="display:flex;gap:6px"><button id="tcOtpResend" style="flex:1;padding:9px;border-radius:10px;border:1px solid #c9d4dc;background:#f5f8fa">'+E(B("Send code again","കോഡ് വീണ്ടും അയയ്ക്കുക"))+'</button>'+
    '<button id="tcOtpCancel" style="flex:1;padding:9px;border-radius:10px;border:1px solid #c9d4dc;background:#f5f8fa">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>'+
    '<div class="muted" style="font-size:11.5px;margin-top:8px">'+E(B("Not your account? Cancel - nobody can log in without the code.","നിങ്ങളുടെ അക്കൗണ്ട് അല്ലേ? റദ്ദാക്കുക - കോഡ് ഇല്ലാതെ ആർക്കും ലോഗിൻ ചെയ്യാനാവില്ല."))+'</div></div>';
   document.body.appendChild(d);
   var msg=function(t,good){ var m=$("tcOtpMsg"); if(m){ m.textContent=t||""; m.style.color=good?"#1c6b2c":"#a12d2d"; } };
   var cool=null;
   function startCool(sec){
    var b=$("tcOtpResend"); if(!b) return; clearInterval(cool); var n=sec;
    b.disabled=true;
    cool=setInterval(function(){ n--; if(!$("tcOtpResend")){ clearInterval(cool); return; } if(n<=0){ clearInterval(cool); b.disabled=false; b.textContent=B("Send code again","കോഡ് വീണ്ടും അയയ്ക്കുക"); } else b.textContent=B("Send again in ","വീണ്ടും അയയ്ക്കാൻ ")+n+"s"; },1000);
   }
   function finish(v){ clearInterval(cool); var x=$("tcOtpAsk"); if(x) x.remove(); asking=null; resolve(v); }
   function send(){
    msg("");
    return api("login_otp_send",{mobile:mobile,device_token:dev()}).then(function(j){
     if(j.ok&&j.not_needed){ finish(true); return; }
     if(j.ok){ msg(B("Code sent. Check your e-mail (also the spam folder).","കോഡ് അയച്ചു. ഇമെയിൽ നോക്കുക (സ്പാം ഫോൾഡറും)."),true); startCool(60); return; }
     if(j.error==="wait"){ msg(B("A code was sent a moment ago. Use it, or wait to send again.","കോഡ് ഇപ്പോൾ അയച്ചിട്ടുണ്ട്. അത് ഉപയോഗിക്കുക, അല്ലെങ്കിൽ കാത്തിരിക്കുക."),true); startCool(j.retry_in||60); return; }
     if(j.error==="too_many"){ msg(B("Too many codes were asked for. Try again after an hour.","ഒരുപാട് കോഡുകൾ ചോദിച്ചു. ഒരു മണിക്കൂറിന് ശേഷം ശ്രമിക്കുക.")); return; }
     msg(B("The code could not be sent now. Try again later, or contact the app owner.","കോഡ് ഇപ്പോൾ അയയ്ക്കാനായില്ല. പിന്നീട് ശ്രമിക്കുക, അല്ലെങ്കിൽ ആപ്പ് ഉടമയെ ബന്ധപ്പെടുക."));
    }).catch(function(){ msg(B("No connection. Check the internet and try again.","കണക്ഷൻ ഇല്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.")); });
   }
   $("tcOtpGo").onclick=function(){
    var code=($("tcOtpCode").value||"").replace(/\D/g,"");
    if(code.length!==6){ msg(B("Enter the 6-digit code.","6 അക്ക കോഡ് നൽകുക.")); return; }
    $("tcOtpGo").disabled=true;
    api("login_otp_verify",{mobile:mobile,device_token:dev(),code:code}).then(function(j){
     if(j.ok){ finish(true); return; }
     $("tcOtpGo")&&($("tcOtpGo").disabled=false);
     if(j.error==="wrong_code") msg(B("Wrong code. Tries left: ","കോഡ് തെറ്റാണ്. ശ്രമങ്ങൾ ബാക്കി: ")+(j.attempts_left==null?"":j.attempts_left));
     else if(j.error==="expired") msg(B("The code has expired. Send a new one.","കോഡിന്റെ സമയം കഴിഞ്ഞു. പുതിയത് അയയ്ക്കുക."));
     else if(j.error==="too_many_attempts") msg(B("Too many wrong tries. Send a new code.","ഒരുപാട് തെറ്റായ ശ്രമങ്ങൾ. പുതിയ കോഡ് അയയ്ക്കുക."));
     else if(j.error==="no_code") msg(B("No code was sent from this phone yet. Tap 'Send code again'.","ഈ ഫോണിൽ നിന്ന് കോഡ് അയച്ചിട്ടില്ല. 'കോഡ് വീണ്ടും അയയ്ക്കുക' അമർത്തുക."));
     else msg(B("Could not check the code. Try again.","കോഡ് പരിശോധിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക."));
    }).catch(function(){ $("tcOtpGo")&&($("tcOtpGo").disabled=false); msg(B("No connection. Check the internet and try again.","കണക്ഷൻ ഇല്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.")); });
   };
   $("tcOtpResend").onclick=function(){ send(); };
   $("tcOtpCancel").onclick=function(){ finish(false); };
   send();
  });
  return asking;
 }

 /* catches the "otp_required" answer of a login made from the login page and repeats the login after the code */
 function isLogin(input,init){
  try{
   var url=typeof input==="string"?input:(input&&input.url)||"";
   if(url.indexOf("/api/auth")<0) return null;
   var method=((init&&init.method)||(typeof input!=="string"&&input&&input.method)||"GET").toUpperCase();
   if(method!=="POST") return null;
   var raw=init&&typeof init.body==="string"?init.body:"";
   if(raw.indexOf('"login"')<0) return null;
   var o=JSON.parse(raw);
   return o&&o.action==="login"?o:null;
  }catch(e){ return null; }
 }
 /* admin password window (core.js verifyAdmin shows "Incorrect password." for every refusal): name the real reason (2026-11-29) */
 function isAdminLogin(input,init){
  try{ var url=typeof input==="string"?input:(input&&input.url)||""; var raw=init&&typeof init.body==="string"?init.body:"";
   return url.indexOf("/api/auth")>=0&&raw.indexOf('"admin_login"')>=0; }catch(e){ return false; }
 }
 function adminWhy(res){
  if(res.status!==403&&res.status!==429) return;
  res.clone().json().then(function(j){
   var t=j&&j.error==="owner_phone_only"?B("Admin login works only on the app owner's own phone, logged in to the owner's account.","അഡ്മിൻ ലോഗിൻ ആപ്പ് ഉടമയുടെ അക്കൗണ്ടിൽ ലോഗിൻ ചെയ്ത സ്വന്തം ഫോണിൽ മാത്രമേ പറ്റൂ.")
    :j&&j.error==="too_many_attempts"?B("Too many wrong tries - wait 15 minutes.","തെറ്റായ ശ്രമങ്ങൾ കൂടുതലായി - 15 മിനിറ്റ് കാത്തിരിക്കുക."):"";
   if(t) setTimeout(function(){ var e=$("apErr"); if(e) e.textContent=t; },60);
  }).catch(function(){});
 }
 if(typeof of==="function") window.fetch=function(input,init){
  var p=of.apply(this,arguments), lo=isLogin(input,init);
  if(!lo&&isAdminLogin(input,init)){ p.then(adminWhy).catch(function(){}); return p; }
  if(!lo) return p;
  var self=this;
  return p.then(function(res){
   if(res.status===200&&$("loginName")){ setTimeout(function(){ LS.set("tc_sec_info",""); forcedDone=false; later(); },900); return res; }
   if(res.status!==403) return res;
   return res.clone().json().then(function(j){
    if(j&&j.error==="verify_email_first"&&$("loginName")){
     setTimeout(function(){ var e=$("loginError"); if(e) e.textContent=B("This account is already used on another phone. To log in on a new phone, first verify your e-mail on that phone (Menu > Security) - then this phone gets a code by e-mail. Lost that phone before verifying? Contact Travel Connect.","ഈ അക്കൗണ്ട് മറ്റൊരു ഫോണിൽ ഉപയോഗിക്കുന്നുണ്ട്. പുതിയ ഫോണിൽ ലോഗിൻ ചെയ്യാൻ ആദ്യം ആ ഫോണിൽ ഇമെയിൽ വെരിഫൈ ചെയ്യുക (Menu > Security) - അപ്പോൾ ഈ ഫോണിന് ഇമെയിലിൽ കോഡ് വരും. വെരിഫൈ ചെയ്യുന്നതിന് മുമ്പ് ആ ഫോൺ നഷ്ടപ്പെട്ടെങ്കിൽ Travel Connect-നെ ബന്ധപ്പെടുക."); },30);
     return res;
    }
    if(!j||j.error!=="otp_required"||!$("loginName")) return res;
    return askCode(String(lo.mobile||""),j.hint).then(function(okc){
     if(okc) return of.call(self,input,init);
     setTimeout(function(){ var e=$("loginError"); if(e) e.textContent=B("This account is protected - log in on a new phone needs the e-mailed code.","ഈ അക്കൗണ്ട് സംരക്ഷിതമാണ് - പുതിയ ഫോണിൽ ലോഗിൻ ചെയ്യാൻ ഇമെയിലിൽ വരുന്ന കോഡ് വേണം."); },30);
     return res;
    });
   }).catch(function(){ return res; });
  });
 };

 /* ------------------------------------------------------------------ server state of my account */
 function cachedInfo(){
  try{ var c=JSON.parse(LS.get("tc_sec_info")||"null"); if(c&&c.mobile===(user()||{}).mobile) return c; }catch(e){}
  return null;
 }
 function loadInfo(force){
  var u=user(); if(!u||!u.mobile||!dev()) return Promise.resolve(null);
  var c=cachedInfo();
  if(!force&&c&&Date.now()-c.at<6*3600*1000) return Promise.resolve(c);
  return api("security_info",{mobile:u.mobile,device_token:dev()}).then(function(j){
   if(!j.ok) return c;
   var o={at:Date.now(),mobile:u.mobile,verified:!!j.email_verified,hint:j.email_hint||"",devices:j.devices||1,limit:j.limit||0,enforce:!!j.enforce,must:!!j.must_verify,typed:j.email_typed||"",risk:!!j.risk_accepted};
   LS.set("tc_sec_info",JSON.stringify(o)); return o;
  }).catch(function(){ return c; });
 }
 function goVerify(){
  try{ if(typeof closeModal==="function") closeModal(); }catch(e){}
  window.tcEmailOpen(false,false);
 }
 window.tcSecVerify=goVerify;

 /* ------------------------------------------------------------------ e-mail verification box */
 window.tcEmailOpen=function(forced,change){
  var u=user(); if(!u||!u.mobile) return;
  if($("tcEmailAsk")) return;
  var info=cachedInfo()||{};
  var d=document.createElement("div"); d.id="tcEmailAsk";
  d.style.cssText="position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto";
  d.innerHTML='<div style="background:#fff;border-radius:16px;max-width:340px;width:100%;padding:20px 18px;box-shadow:0 8px 30px rgba(0,0,0,.3)">'+
   '<div style="font-weight:800;font-size:16px;color:#082b49;margin-bottom:6px">&#9993; '+E(change?B("Change your e-mail","ഇമെയിൽ മാറ്റുക"):B("Verify your e-mail","ഇമെയിൽ വെരിഫൈ ചെയ്യുക"))+'</div>'+
   '<div class="muted" style="font-size:13px;margin-bottom:10px">'+E(B("We send a 6-digit code to this e-mail. Once it is verified, a new phone can log in to your account only with a code sent here - nobody can use just your mobile number.","ഈ ഇമെയിലിലേക്ക് 6 അക്ക കോഡ് അയയ്ക്കും. വെരിഫൈ ചെയ്താൽ പുതിയ ഫോണിൽ ലോഗിൻ ചെയ്യാൻ ഇവിടെ വരുന്ന കോഡ് വേണം - മൊബൈൽ നമ്പർ മാത്രം വച്ച് ആർക്കും കഴിയില്ല."))+'</div>'+
   '<input id="tcEmEmail" type="email" autocomplete="email" placeholder="name@example.com" value="'+E(info.typed||"")+'" style="width:100%;box-sizing:border-box;font-size:15px;padding:10px;border-radius:10px;border:1px solid #c9d4dc;margin-bottom:8px">'+
   '<button id="tcEmSend" class="primary" style="width:100%;padding:10px;border-radius:10px;border:none;background:#0b6b78;color:#fff;font-weight:700;font-size:14px;margin-bottom:8px">'+E(B("Send code","കോഡ് അയയ്ക്കുക"))+'</button>'+
   '<div id="tcEmStep2" style="display:none"><input id="tcEmCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="------" style="width:100%;box-sizing:border-box;font-size:22px;text-align:center;letter-spacing:8px;padding:9px;border-radius:10px;border:1px solid #c9d4dc;margin-bottom:8px">'+
   '<button id="tcEmGo" class="primary" style="width:100%;padding:10px;border-radius:10px;border:none;background:#0b6b78;color:#fff;font-weight:700;font-size:14px;margin-bottom:8px">'+E(B("Verify","വെരിഫൈ ചെയ്യുക"))+'</button></div>'+
   '<div id="tcEmMsg" style="min-height:18px;font-size:12.5px;color:#a12d2d;margin-bottom:8px"></div>'+
   (forced?'<div style="border-top:1px solid #eee;padding-top:10px;margin-top:2px"><label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;line-height:1.4;color:#5c4400"><input id="tcEmRisk" type="checkbox" style="width:auto;margin-top:2px"> <span>'+E(B("I do not want to verify an e-mail now. I understand my account is then NOT protected - anybody who knows my mobile number can log in as me on another phone - and I accept this risk myself.","ഇപ്പോൾ ഇമെയിൽ വെരിഫൈ ചെയ്യുന്നില്ല. അതോടെ എന്റെ അക്കൗണ്ട് സംരക്ഷിതമല്ലെന്നും, എന്റെ മൊബൈൽ നമ്പർ അറിയുന്ന ആർക്കും മറ്റൊരു ഫോണിൽ എന്നായി ലോഗിൻ ചെയ്യാമെന്നും ഞാൻ മനസ്സിലാക്കുന്നു; ഈ റിസ്ക് എന്റെ സ്വന്തം ഉത്തരവാദിത്വമാണ്."))+'</span></label>'+
    '<button id="tcEmSkip" style="width:100%;margin-top:8px;padding:9px;border-radius:10px;border:1px solid #c9d4dc;background:#f5f8fa">'+E(B("Continue without e-mail","ഇമെയിൽ ഇല്ലാതെ തുടരുക"))+'</button></div>'
         :'<button id="tcEmClose" style="width:100%;padding:9px;border-radius:10px;border:1px solid #c9d4dc;background:#f5f8fa">'+E(B("Close","അടയ്ക്കുക"))+'</button>')+'</div>';
  document.body.appendChild(d);
  var msg=function(t,good){ var m=$("tcEmMsg"); if(m){ m.textContent=t||""; m.style.color=good?"#1c6b2c":"#a12d2d"; } };
  var done=function(){ var x=$("tcEmailAsk"); if(x) x.remove(); LS.set("tc_sec_info",""); var bb=$("tcSecBar"); if(bb) bb.remove(); later(); };
  var NO=B("No connection. Check the internet and try again.","കണക്ഷൻ ഇല്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.");
  $("tcEmSend").onclick=function(){
   var em=($("tcEmEmail").value||"").trim().toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)){ msg(B("Enter a valid e-mail address.","ശരിയായ ഇമെയിൽ വിലാസം നൽകുക.")); return; }
   $("tcEmSend").disabled=true; msg("");
   api("email_otp_send",{mobile:u.mobile,device_token:dev(),email:em}).then(function(j){
    $("tcEmSend")&&($("tcEmSend").disabled=false);
    if(j.ok){ $("tcEmStep2").style.display=""; msg(B("Code sent. Check your e-mail (also the spam folder).","കോഡ് അയച്ചു. ഇമെയിൽ നോക്കുക (സ്പാം ഫോൾഡറും)."),true); return; }
    if(j.error==="wait"){ $("tcEmStep2").style.display=""; msg(B("A code was sent a moment ago - use it, or wait a minute.","കോഡ് ഇപ്പോൾ അയച്ചിട്ടുണ്ട് - അത് ഉപയോഗിക്കുക, അല്ലെങ്കിൽ ഒരു മിനിറ്റ് കാത്തിരിക്കുക."),true); return; }
    if(j.error==="too_many"){ msg(B("Too many codes were asked for. Try again after an hour.","ഒരുപാട് കോഡുകൾ ചോദിച്ചു. ഒരു മണിക്കൂറിന് ശേഷം ശ്രമിക്കുക.")); return; }
    if(j.error==="bad_email"){ msg(B("Enter a valid e-mail address.","ശരിയായ ഇമെയിൽ വിലാസം നൽകുക.")); return; }
    if(j.error==="unauthorized"){ msg(B("Please log in again.","വീണ്ടും ലോഗിൻ ചെയ്യുക.")); return; }
    msg(B("The code could not be sent now. Try again later.","കോഡ് ഇപ്പോൾ അയയ്ക്കാനായില്ല. പിന്നീട് ശ്രമിക്കുക."));
   }).catch(function(){ $("tcEmSend")&&($("tcEmSend").disabled=false); msg(NO); });
  };
  $("tcEmGo").onclick=function(){
   var em=($("tcEmEmail").value||"").trim().toLowerCase(), code=($("tcEmCode").value||"").replace(/\D/g,"");
   if(code.length!==6){ msg(B("Enter the 6-digit code.","6 അക്ക കോഡ് നൽകുക.")); return; }
   $("tcEmGo").disabled=true;
   api("email_otp_verify",{mobile:u.mobile,device_token:dev(),email:em,code:code}).then(function(j){
    if(j.ok){ say(B("E-mail verified. Your account is protected.","ഇമെയിൽ വെരിഫൈ ആയി. അക്കൗണ്ട് സംരക്ഷിതമാണ്.")); done(); return; }
    $("tcEmGo")&&($("tcEmGo").disabled=false);
    if(j.error==="wrong_code") msg(B("Wrong code. Tries left: ","കോഡ് തെറ്റാണ്. ശ്രമങ്ങൾ ബാക്കി: ")+(j.attempts_left==null?"":j.attempts_left));
    else if(j.error==="expired") msg(B("The code has expired. Send a new one.","കോഡിന്റെ സമയം കഴിഞ്ഞു. പുതിയത് അയയ്ക്കുക."));
    else if(j.error==="too_many_attempts") msg(B("Too many wrong tries. Send a new code.","ഒരുപാട് തെറ്റായ ശ്രമങ്ങൾ. പുതിയ കോഡ് അയയ്ക്കുക."));
    else if(j.error==="no_code") msg(B("Send a code to this e-mail first.","ആദ്യം ഈ ഇമെയിലിലേക്ക് കോഡ് അയയ്ക്കുക."));
    else msg(B("Could not check the code. Try again.","കോഡ് പരിശോധിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക."));
   }).catch(function(){ $("tcEmGo")&&($("tcEmGo").disabled=false); msg(NO); });
  };
  if($("tcEmClose")) $("tcEmClose").onclick=function(){ var x=$("tcEmailAsk"); if(x) x.remove(); };
  if($("tcEmSkip")) $("tcEmSkip").onclick=function(){
   if(!$("tcEmRisk").checked){ msg(B("Tick the box to continue without an e-mail.","ഇമെയിൽ ഇല്ലാതെ തുടരാൻ ബോക്സ് ടിക്ക് ചെയ്യുക.")); return; }
   api("accept_email_risk",{mobile:u.mobile,device_token:dev()}).then(function(j){ if(j.ok) done(); else msg(B("Could not save. Try again.","സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.")); }).catch(function(){ msg(NO); });
  };
 };

 /* new accounts must decide (verify or accept the risk) - asked once per page load, never over the PIN screen or the login page */
 var forcedDone=false;
 function forcedCheck(){
  if(forcedDone||!user()||$("loginName")||$("tcPinOverlay")||$("tcEmailAsk")||$("tcOtpAsk")) return;
  forcedDone=true;
  loadInfo(false).then(function(info){ if(info&&info.must&&!info.verified) window.tcEmailOpen(true,false); });
 }

 /* ------------------------------------------------------------------ 3) dashboard bar */
 function snoozed(){ var t=parseInt(LS.get("tc_sec_snooze")||"0",10); return t&&Date.now()-t<3*86400000; }
 window.tcSecLater=function(){ LS.set("tc_sec_snooze",String(Date.now())); var b=$("tcSecBar"); if(b) b.remove(); };
 var busy=false;
 function homeHost(){
  var a=$("app"); if(!a) return null;
  var h2=a.querySelector(".card>h2");
  if(h2&&/Travel Connect Dashboard|ഡാഷ്ബോർഡ്/i.test(h2.textContent)) return h2.parentNode;
  var c=$("cCat"); if(c){ var k=c.closest?c.closest(".card"):null; if(k) return k; }
  return null;
 }
 function bar(){
  var a=$("app"); if(!a) return;
  var u=user(), host=homeHost(), cur=$("tcSecBar");
  if(!u||!u.mobile||!host||!host.parentNode||$("loginName")){ if(cur) cur.remove(); return; }
  if(cur||busy) return;
  busy=true;
  loadInfo(false).then(function(info){
   busy=false;
   if(!info||info.verified||$("tcSecBar")) return;
   var gap=info.risk?14*86400000:3*86400000, t=parseInt(LS.get("tc_sec_snooze")||"0",10);
   if(t&&Date.now()-t<gap) return;
   var host2=homeHost(); if(!host2||!host2.parentNode) return;
   var d=document.createElement("div"); d.id="tcSecBar";
   d.style.cssText="padding:8px 12px;margin:0 0 10px;border-radius:12px;border:2px solid #e0a526;background:#fff6e0;color:#5c4400;font-size:12.5px;line-height:1.4";
   d.innerHTML='<b>&#128274; '+E(B("Your account is not fully protected","നിങ്ങളുടെ അക്കൗണ്ട് പൂർണ്ണമായി സംരക്ഷിതമല്ല"))+'</b><br>'+
    E(B("Add and verify your e-mail. Then a new phone can log in as you only with a code sent to your e-mail - nobody can use just your mobile number.","ഇമെയിൽ ചേർത്ത് വെരിഫൈ ചെയ്യുക. അതിനുശേഷം പുതിയ ഫോണിൽ ലോഗിൻ ചെയ്യാൻ ഇമെയിലിൽ വരുന്ന കോഡ് വേണം - മൊബൈൽ നമ്പർ മാത്രം വച്ച് ആർക്കും കഴിയില്ല."))+
    '<div style="display:flex;gap:6px;margin-top:6px"><button class="primary" onclick="tcSecVerify()" style="padding:6px 11px;font-size:12px;border-radius:9px">&#9993; '+E(B("Verify e-mail","ഇമെയിൽ വെരിഫൈ ചെയ്യുക"))+'</button>'+
    '<button onclick="tcSecLater()" style="padding:6px 11px;font-size:12px;border-radius:9px">'+E(B("Later","പിന്നീട്"))+'</button></div>';
   host2.parentNode.insertBefore(d,host2);
  }).catch(function(){ busy=false; });
 }
 var t0=null;
 function later(){ clearTimeout(t0); t0=setTimeout(function(){ try{ loginNotice(); bar(); forcedCheck(); }catch(e){} try{ loginPinChoice(); }catch(e){} },160); }
 function start(){
  var a=$("app"); if(!a||!window.MutationObserver) return;
  new MutationObserver(later).observe(a,{childList:true});
  later();
 }
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();

 /* ------------------------------------------------------------------ 4) My account security screen */
 window.tcAcctSecOpen=function(){
  var u=user();
  if(!u||!u.mobile){ return; }
  modal('<h3 style="margin:0 0 6px">'+E(B("My account security","എന്റെ അക്കൗണ്ട് സുരക്ഷ"))+'</h3><p class="muted">...</p>');
  loadInfo(true).then(function(info){
   if(!info){ modal('<h3>'+E(B("My account security","എന്റെ അക്കൗണ്ട് സുരക്ഷ"))+'</h3><p class="danger">'+E(B("Could not load. Check the internet.","ലോഡ് ചെയ്യാനായില്ല. ഇന്റർനെറ്റ് നോക്കുക."))+'</p><button onclick="closeModal()" style="width:100%">'+E(B("Close","അടയ്ക്കുക"))+'</button>'); return; }
   var good=info.verified;
   modal('<h3 style="margin:0 0 8px">'+E(B("My account security","എന്റെ അക്കൗണ്ട് സുരക്ഷ"))+'</h3>'+
    '<div style="padding:8px 10px;border-radius:10px;border:2px solid '+(good?'#2e8b57':'#e0a526')+';background:'+(good?'#eaf7f0':'#fff6e0')+';margin-bottom:8px">'+
    (good?'<b>&#10003; '+E(B("Protected","സംരക്ഷിതം"))+'</b><br>'+E(B("A new phone can log in to your account only with a code sent to ","പുതിയ ഫോണിൽ ലോഗിൻ ചെയ്യാൻ കോഡ് വേണം, കോഡ് പോകുന്നത്: "))+'<b>'+E(info.hint)+'</b>'
         :'<b>&#9888; '+E(B("Not fully protected","പൂർണ്ണമായി സംരക്ഷിതമല്ല"))+'</b><br>'+E(B("Your e-mail is not verified. Anybody who knows your mobile number can log in as you on another phone. Verify your e-mail to protect the account.","നിങ്ങളുടെ ഇമെയിൽ വെരിഫൈ ചെയ്തിട്ടില്ല. മൊബൈൽ നമ്പർ അറിയുന്ന ആർക്കും മറ്റൊരു ഫോണിൽ നിങ്ങളായി ലോഗിൻ ചെയ്യാം. അക്കൗണ്ട് സംരക്ഷിക്കാൻ ഇമെയിൽ വെരിഫൈ ചെയ്യുക.")))+
    '</div>'+
    '<div style="font-size:13px;margin-bottom:8px">'+E(B("Phones signed in to this account: ","ഈ അക്കൗണ്ടിൽ ലോഗിൻ ചെയ്ത ഫോണുകൾ: "))+'<b>'+E(info.devices)+'</b>'+(info.limit?' / '+E(info.limit):'')+'</div>'+
    '<div id="secDevs" style="margin-bottom:8px"></div>'+
    (good?'<button onclick="closeModal();tcEmailOpen(false,true)" style="width:100%;margin-bottom:6px">&#9993; '+E(B("Change e-mail","ഇമെയിൽ മാറ്റുക"))+'</button>':'<button class="primary" onclick="tcSecVerify()" style="width:100%;margin-bottom:6px">&#9993; '+E(B("Verify e-mail","ഇമെയിൽ വെരിഫൈ ചെയ്യുക"))+'</button>')+
    '<button onclick="tcSecSignOutOthers()" style="width:100%;margin-bottom:6px"'+(info.devices>1?'':' disabled')+'>'+E(B("Sign out all other phones","മറ്റെല്ലാ ഫോണുകളും സൈൻ ഔട്ട് ചെയ്യുക"))+'</button>'+
    '<div class="muted" style="font-size:11.5px;margin-bottom:8px">'+E(B("Use this if you lost a phone or somebody else logged in as you. The other phones will have to log in again"+(good?" with the e-mailed code.":"."),"ഫോൺ നഷ്ടപ്പെടുകയോ മറ്റൊരാൾ നിങ്ങളായി ലോഗിൻ ചെയ്യുകയോ ചെയ്താൽ ഇത് ഉപയോഗിക്കുക. മറ്റ് ഫോണുകൾ വീണ്ടും ലോഗിൻ ചെയ്യേണ്ടി വരും"+(good?" (ഇമെയിൽ കോഡ് വേണം).":".")))+'</div>'+
    pinRow()+bioRow()+
    '<button onclick="closeModal()" style="width:100%">'+E(B("Close","അടയ്ക്കുക"))+'</button>');
   tcSecDevs();
  });
 };
 /* the phones of this account: "this phone" + the others with a Remove button (the oldest one is pushed out by itself when a new phone joins a full account) */
 window.tcSecDevs=function(){
  var u=user(), box=$("secDevs"); if(!u||!box) return;
  api("list_devices",{mobile:u.mobile,device_token:dev()}).then(function(j){
   box=$("secDevs"); if(!box||!j||!j.ok) return;
   var n=0;
   box.innerHTML=(j.devices||[]).map(function(d){
    if(!d.me) n++;
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #e5e8ee;font-size:13px"><span>&#128241; '+
     E(d.me?B("This phone","ഈ ഫോൺ"):B("Phone ","ഫോൺ ")+n)+' <span class="muted">· '+E(B("added ","ചേർത്തത് "))+E(d.at||"")+'</span></span>'+
     (d.me?'':'<button onclick="tcSecRemove(\''+d.id+'\')" style="padding:4px 10px">'+E(B("Remove","നീക്കുക"))+'</button>')+'</div>';
   }).join("")+(j.limit?'<div class="muted" style="font-size:11.5px;margin-top:6px">'+E(B("Up to "+j.limit+" phones. When a new phone joins a full account, the oldest phone is signed out.","പരമാവധി "+j.limit+" ഫോൺ. നിറഞ്ഞിരിക്കുമ്പോൾ പുതിയ ഫോൺ ചേർന്നാൽ ഏറ്റവും പഴയ ഫോൺ സൈൻ ഔട്ട് ആകും."))+'</div>':'');
  }).catch(function(){});
 };
 window.tcSecRemove=function(id){
  var u=user(); if(!u) return;
  if(!confirm(B("Sign out this phone?","ഈ ഫോൺ സൈൻ ഔട്ട് ചെയ്യട്ടെ?"))) return;
  api("remove_device",{mobile:u.mobile,device_token:dev(),target:id}).then(function(j){
   if(j.ok){ say(B("Phone signed out","ഫോൺ സൈൻ ഔട്ട് ആയി")); try{ LS.set("tc_sec_info",""); }catch(e){} window.tcAcctSecOpen(); }
   else say(B("Could not sign out the phone","ഫോൺ സൈൻ ഔട്ട് ചെയ്യാനായില്ല"));
  }).catch(function(){ say(B("No connection","കണക്ഷൻ ഇല്ല")); });
 };
 window.tcSecSignOutOthers=function(){
  var u=user(); if(!u) return;
  if(!confirm(B("Sign out every other phone from this account?","ഈ അക്കൗണ്ടിൽ നിന്ന് മറ്റെല്ലാ ഫോണുകളും സൈൻ ഔട്ട് ചെയ്യട്ടെ?"))) return;
  api("revoke_others",{mobile:u.mobile,device_token:dev()}).then(function(j){
   if(j.ok){ say(B("Other phones signed out","മറ്റ് ഫോണുകൾ സൈൻ ഔട്ട് ആയി")); try{ LS.set("tc_sec_info",""); }catch(e){} window.tcAcctSecOpen(); }
   else say(B("Could not sign out the other phones","മറ്റ് ഫോണുകൾ സൈൻ ഔട്ട് ചെയ്യാനായില്ല"));
  }).catch(function(){ say(B("No connection","കണക്ഷൻ ഇല്ല")); });
 };

 /* ------------------------------------------------------------------ 6) App PIN on / off */
 /* The App PIN is only a screen lock for this phone (it does not encrypt anything). Off = tc_pin_off "1" and no tc_pin_hash; tc-devhdr.js
    reads tc_pin_off before core.js loads, so the PIN screen never appears. Password Lock (backups, shop book) is separate and unchanged. */
 var bioAvail=null, bioTried=false;   /* block 7 - declared here because the PIN screen can already be open when this file runs */
 function hasHash(){ return !!LS.get("tc_pin_hash"); }
 function pinOff(){ return LS.get("tc_pin_off")==="1"; }
 function setOff(on){
  try{
   if(on){ localStorage.setItem("tc_pin_off","1"); localStorage.removeItem("tc_pin_hash"); localStorage.removeItem("tc_bio"); sessionStorage.setItem("tc_pin_unlocked","1"); }
   else localStorage.removeItem("tc_pin_off");
  }catch(e){}
 }
 /* core.js asks tcHasPinSet() whether the login page needs "Create a PIN" - a phone with the PIN off does not */
 window.tcHasPinSet=function(){ return hasHash()||pinOff(); };
 var NOTE=function(){ return B("Not needed if your phone or Chrome already opens only with your fingerprint or screen lock.","നിങ്ങളുടെ ഫോണോ Chrome-ഓ ഫിംഗർപ്രിന്റ് / സ്ക്രീൻ ലോക്ക് കൊണ്ട് മാത്രം തുറക്കുന്നതാണെങ്കിൽ ഇത് ആവശ്യമില്ല."); };
 /* login page: a small switch at the top of "Create a PIN for this device" (inside that box, so tc-emaillogin.js hides / shows both) */
 function loginPinChoice(){
  var n=$("loginPinNew"); if(!n||$("tcPinChoice")) return;
  var blk=n.parentNode&&n.parentNode.parentNode; if(!blk||!blk.firstElementChild) return;
  var parts=[].slice.call(blk.children);
  var c=document.createElement("label"); c.id="tcPinChoice";
  c.style.cssText="display:flex;flex-direction:row;align-items:flex-start;gap:10px;text-align:left;margin:0 0 10px;font-weight:400;cursor:pointer";
  c.innerHTML='<input type="checkbox" id="tcPinChoiceBox" style="width:20px;height:20px;padding:0;margin:1px 0 0;flex-shrink:0"><span style="font-size:13px"><b>'+E(B("Ask for an App PIN when the app opens","ആപ്പ് തുറക്കുമ്പോൾ ആപ്പ് PIN ചോദിക്കുക"))+'</b><br><span style="color:#8a98a3;font-size:11.5px">'+E(NOTE())+'</span></span>';
  blk.insertBefore(c,blk.firstElementChild);
  var box=$("tcPinChoiceBox"); box.checked=!pinOff();
  var sync=function(){ parts.forEach(function(x){ x.style.display=box.checked?"":"none"; }); setOff(!box.checked); };
  box.addEventListener("change",sync); sync();
 }
 /* PIN screen: "Don't ask for the PIN on this phone" - takes effect after the right PIN */
 function pinScreenChoice(){
  var e=$("tcPinEntry"); if(!e||$("tcPinOffBox")) return;
  var btn=e.parentNode.querySelector('button[onclick^="tcSubmitPinEntry"]'); if(!btn) return;
  var l=document.createElement("label");
  l.style.cssText="display:flex;flex-direction:row;align-items:flex-start;gap:8px;text-align:left;margin:0 0 12px;font-size:12.5px;font-weight:400;color:#455a69;cursor:pointer";
  l.innerHTML='<input type="checkbox" id="tcPinOffBox" style="width:18px;height:18px;padding:0;margin:1px 0 0;flex-shrink:0"><span>'+E(B("Don't ask for the PIN on this phone","ഈ ഫോണിൽ ഇനി PIN ചോദിക്കേണ്ട"))+'<br><span style="color:#8a98a3;font-size:11px">'+E(NOTE())+'</span></span>';
  btn.parentNode.insertBefore(l,btn);
  bioOnPinScreen(btn);
 }
 var se=window.tcSubmitPinEntry;
 if(typeof se==="function") window.tcSubmitPinEntry=function(){
  var box=$("tcPinOffBox"), want=!!(box&&box.checked);
  return Promise.resolve(se.apply(this,arguments)).then(function(r){
   if(want&&!$("tcPinOverlay")){ setOff(true); say(B("App PIN is off on this phone. Switch it on again any time in My account security.","ഈ ഫോണിൽ ആപ്പ് PIN ഓഫാക്കി. 'എന്റെ അക്കൗണ്ട് സുരക്ഷ'-യിൽ എപ്പോൾ വേണമെങ്കിലും വീണ്ടും ഓണാക്കാം.")); }
   return r;
  });
 };
 (function(){
  var go=function(){ try{ pinScreenChoice(); }catch(e){} };
  var st=function(){ if(!document.body||!window.MutationObserver) return; new MutationObserver(go).observe(document.body,{childList:true}); go(); };
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",st); else st();
 })();
 /* My account security: App PIN ON / OFF */
 function pinRow(){
  var on=!pinOff();
  return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #e5e8ee;margin:4px 0 8px">'+
   '<span style="font-size:13.5px"><b>'+E(B("App PIN","ആപ്പ് PIN"))+'</b> · <b style="color:'+(on?'#2e8b57':'#6a7a87')+'">'+E(on?B("ON","ഓൺ"):B("OFF","ഓഫ്"))+'</b><br><span class="muted" style="font-size:11.5px">'+E(B("Asked when the app opens on this phone. ","ഈ ഫോണിൽ ആപ്പ് തുറക്കുമ്പോൾ ചോദിക്കും. ")+NOTE())+'</span></span>'+
   '<button onclick="tcPinToggle()" style="padding:6px 12px;flex-shrink:0">'+E(on?B("Switch off","ഓഫാക്കുക"):B("Switch on","ഓണാക്കുക"))+'</button></div>';
 }
 window.tcPinToggle=function(){
  if(pinOff()){   /* ON: create a new PIN (core.js PIN screen) */
   setOff(false); try{ closeModal(); }catch(e){}
   if(typeof tcShowPinOverlay==="function") tcShowPinOverlay("setup");
   return;
  }
  if(!hasHash()){ setOff(true); window.tcAcctSecOpen(); return; }
  modal('<h3 style="margin:0 0 6px">'+E(B("Switch off the App PIN","ആപ്പ് PIN ഓഫാക്കുക"))+'</h3>'+
   '<p class="muted" style="font-size:13px">'+E(B("Enter your current App PIN to switch it off on this phone. ","ഈ ഫോണിൽ ഓഫാക്കാൻ ഇപ്പോഴത്തെ ആപ്പ് PIN നൽകുക. ")+NOTE())+'</p>'+
   '<input id="tcPinOffIn" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" style="width:100%;font-size:20px;text-align:center;letter-spacing:5px;padding:9px;box-sizing:border-box">'+
   '<div id="tcPinOffErr" style="color:#a12d2d;font-size:13px;min-height:18px;margin:6px 0"></div>'+
   '<div class="actions"><button onclick="tcAcctSecOpen()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcPinOffGo()">'+E(B("Switch off","ഓഫാക്കുക"))+'</button></div>');
  setTimeout(function(){ var i=$("tcPinOffIn"); if(i) i.focus(); },50);
 };
 window.tcPinOffGo=function(){
  var tries=parseInt(sessionStorage.getItem("tc_pin_off_tries")||"0",10), err=$("tcPinOffErr");
  if(tries>=5){ if(err) err.textContent=B("Too many wrong PINs. Close and reopen the app to try again.","തെറ്റായ PIN പലതവണ. ആപ്പ് അടച്ച് വീണ്ടും തുറന്ന് ശ്രമിക്കുക."); return; }
  var v=(($("tcPinOffIn")||{}).value||"").trim();
  if(typeof tcPinHash!=="function") return;
  tcPinHash(v).then(function(h){
   if(h===LS.get("tc_pin_hash")){ sessionStorage.removeItem("tc_pin_off_tries"); setOff(true); say(B("App PIN switched off on this phone","ഈ ഫോണിൽ ആപ്പ് PIN ഓഫാക്കി")); window.tcAcctSecOpen(); }
   else { try{ sessionStorage.setItem("tc_pin_off_tries",String(tries+1)); }catch(e){} if(err) err.textContent=B("Wrong PIN","തെറ്റായ PIN"); var i=$("tcPinOffIn"); if(i) i.value=""; }
  });
 };

 /* ------------------------------------------------------------------ 7) fingerprint / face unlock (WebAuthn, this phone only) */
 /* A local unlock like the PIN (the PIN was never checked by the server either): the phone's own biometric prompt replaces typing the
    PIN. The answer is accepted only for our stored credential id and only with the "user verified" flag set. */
 function bioCheck(){
  if(bioAvail!==null) return Promise.resolve(bioAvail);
  try{
   if(!window.PublicKeyCredential||!PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable||!window.isSecureContext) return Promise.resolve(bioAvail=false);
   return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function(v){ return bioAvail=!!v; },function(){ return bioAvail=false; });
  }catch(e){ return Promise.resolve(bioAvail=false); }
 }
 function rnd(n){ var a=new Uint8Array(n); crypto.getRandomValues(a); return a; }
 function b64(buf){ var s="",a=new Uint8Array(buf); for(var i=0;i<a.length;i++) s+=String.fromCharCode(a[i]); return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
 function unb64(t){ t=t.replace(/-/g,"+").replace(/_/g,"/"); while(t.length%4) t+="="; var s=atob(t),a=new Uint8Array(s.length); for(var i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return a; }
 function bioRec(){ try{ var r=JSON.parse(localStorage.getItem("tc_bio")||"null"), u=user(); return r&&r.id&&u&&String(u.mobile)===String(r.m)?r:null; }catch(e){ return null; } }
 window.tcBioOn=function(){
  var u=user(); if(!u||!u.mobile) return;
  if(pinOff()||!hasHash()){ say(B("Switch on the App PIN first - the fingerprint opens the app instead of typing it.","ആദ്യം ആപ്പ് PIN ഓണാക്കുക - PIN അടിക്കുന്നതിന് പകരമാണ് ഫിംഗർപ്രിന്റ്.")); return; }
  if(bioAvail===false){ say(B("This phone has no fingerprint / face / screen lock that Chrome can use.","Chrome-ന് ഉപയോഗിക്കാവുന്ന ഫിംഗർപ്രിന്റ് / ഫേസ് / സ്ക്രീൻ ലോക്ക് ഈ ഫോണിൽ ഇല്ല.")); return; }
  /* called straight from the tap (no waiting first), so the phone's prompt is allowed to open */
  Promise.resolve().then(function(){
   return navigator.credentials.create({publicKey:{
    rp:{name:"Travel Connect",id:location.hostname},
    user:{id:rnd(16),name:String(u.mobile),displayName:String(u.name||u.mobile)},
    challenge:rnd(32),
    pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
    authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"discouraged",requireResidentKey:false},
    timeout:60000, attestation:"none"
   }}).then(function(c){
    if(!c||!c.rawId) throw new Error("none");
    LS.set("tc_bio",JSON.stringify({id:b64(c.rawId),m:String(u.mobile),at:new Date().toISOString().slice(0,10)}));
    say(B("Fingerprint unlock is on for this phone","ഈ ഫോണിൽ ഫിംഗർപ്രിന്റ് അൺലോക്ക് ഓണാക്കി"));
    window.tcAcctSecOpen();
   });
  }).catch(function(){ say(B("Fingerprint was not set - you can try again.","ഫിംഗർപ്രിന്റ് ഓണായില്ല - വീണ്ടും ശ്രമിക്കാം.")); });
 };
 bioCheck();
 window.tcBioOff=function(){ try{ localStorage.removeItem("tc_bio"); }catch(e){} say(B("Fingerprint unlock is off - the app asks for the PIN","ഫിംഗർപ്രിന്റ് അൺലോക്ക് ഓഫാക്കി - ആപ്പ് PIN ചോദിക്കും")); window.tcAcctSecOpen(); };
 /* opens the app if the phone confirms the person; false if cancelled / failed (the PIN box stays) */
 function bioUnlock(){
  var r=bioRec(); if(!r) return Promise.resolve(false);
  return navigator.credentials.get({publicKey:{challenge:rnd(32),rpId:location.hostname,allowCredentials:[{type:"public-key",id:unb64(r.id),transports:["internal"]}],userVerification:"required",timeout:60000}})
   .then(function(a){
    if(!a||b64(a.rawId)!==r.id) return false;
    var ad=new Uint8Array(a.response.authenticatorData||[]);
    if(ad.length<33||!(ad[32]&4)) return false;   /* UV flag: the phone really checked the person */
    try{ sessionStorage.setItem("tc_pin_unlocked","1"); }catch(e){}
    if(typeof tcHidePinOverlay==="function") tcHidePinOverlay(); else { var o=$("tcPinOverlay"); if(o) o.remove(); }
    return true;
   },function(){ return false; });
 }
 function bioOnPinScreen(btn){
  if(!bioRec()||$("tcBioBtn")) return;
  bioCheck().then(function(ok){
   if(!ok||$("tcBioBtn")||!btn.parentNode) return;
   var b=document.createElement("button"); b.id="tcBioBtn"; b.type="button";
   b.style.cssText="padding:11px 24px;border-radius:9px;border:2px solid #0b6b78;background:#fff;color:#0b6b78;font-weight:700;font-size:15px;width:100%;margin-bottom:10px";
   b.textContent="\ud83d\udd12 "+B("Open with fingerprint","ഫിംഗർപ്രിന്റ് കൊണ്ട് തുറക്കുക");
   b.onclick=function(){ bioUnlock(); };
   var e=$("tcPinEntry"); if(e&&e.parentNode) e.parentNode.insertBefore(b,e); else btn.parentNode.insertBefore(b,btn);
   if(!bioTried){ bioTried=true; setTimeout(bioUnlock,250); }   /* ask at once when the app opens; a cancel leaves the PIN box */
  });
 }
 function bioRow(){
  if(bioAvail===false) return "";
  if(bioAvail===null){ bioCheck().then(function(ok){ if(ok&&$("modalBody")&&!$("tcBioRow")&&$("secDevs")) window.tcAcctSecOpen(); }); return ""; }
  var on=!!bioRec(), can=!pinOff()&&hasHash();
  return '<div id="tcBioRow" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:2px 0 9px;margin:0 0 8px;border-bottom:1px solid #e5e8ee">'+
   '<span style="font-size:13.5px"><b>'+E(B("Fingerprint / face unlock","ഫിംഗർപ്രിന്റ് / ഫേസ് അൺലോക്ക്"))+'</b> · <b style="color:'+(on?'#2e8b57':'#6a7a87')+'">'+E(on?B("ON","ഓൺ"):B("OFF","ഓഫ്"))+'</b><br><span class="muted" style="font-size:11.5px">'+
   E(can?B("Uses the fingerprint already saved in this phone - nothing new to set up. The App PIN still works.","ഫോണിൽ ഇപ്പോൾ സേവ് ചെയ്ത ഫിംഗർപ്രിന്റ് തന്നെ - പുതുതായി ഒന്നും വെക്കേണ്ട. ആപ്പ് PIN-ഉം പ്രവർത്തിക്കും.")
        :B("Switch on the App PIN first.","ആദ്യം ആപ്പ് PIN ഓണാക്കുക."))+'</span></span>'+
   (can?'<button onclick="'+(on?'tcBioOff()':'tcBioOn()')+'" style="padding:6px 12px;flex-shrink:0">'+E(on?B("Switch off","ഓഫാക്കുക"):B("Switch on","ഓണാക്കുക"))+'</button>':'')+'</div>';
 }

 var om=window.tcOpenMenu;
 if(typeof om==="function") window.tcOpenMenu=function(){
  var r=om.apply(this,arguments);
  try{
   var u=user(), body=$("modalBody");
   if(u&&u.mobile&&body&&!body.querySelector("#tcAcctSecMenu")&&typeof tcMenuItem==="function"){
    var wrap=document.createElement("div"); wrap.id="tcAcctSecMenu";
    wrap.innerHTML=tcMenuItem('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M9 12l2 2 4-4"></path>',B("My account security","എന്റെ അക്കൗണ്ട് സുരക്ഷ"),"closeModal();tcAcctSecOpen()");
    var items=body.querySelectorAll('[onclick*="tcApplyUpdate"]'), at=items.length?items[0]:null;
    if(at&&at.parentNode) at.parentNode.insertBefore(wrap,at); else body.appendChild(wrap);
   }
  }catch(e){}
  return r;
 };
})();

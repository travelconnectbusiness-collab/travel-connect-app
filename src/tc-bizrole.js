/* ============================================================================
   tc-bizrole.js - START / CLOSE / REOPEN A BUSINESS ON THE SAME ACCOUNT (2026-12-04, loaded by tc-regdocs.js)
   Owner: "a customer who starts a business, a staff member who leaves and starts his own, an owner who stops his business and goes on
   as a customer - without deleting the app and without losing the old accounts".
   - Customer home: "Start my own business" -> the account becomes a business owner (server: auth.js set_role, same allowlist rule as
     login), then the business page opens: the registration form, or his closed business with "Reopen".
   - Business page: a small "Close this business" link. Closing (partners.js close_mine) hides the business from customers (directory,
     Active board, trip requests, new messages), switches it and its vehicles off and pauses its team / shop staff / office bearers.
     NOTHING is deleted - bills, accounts, books, plan and history stay on the phone and in the cloud. When it was his last open
     business he can go on as a customer (set_role customer).
   - A closed business shows a banner with "Reopen" (partners.js reopen_mine); the business picker marks closed ones.
   The X-TC device headers are added to every call by tc-devhdr.js; the server checks that only the business's own number can do this.
   ========================================================================== */
(function(){
"use strict";
if(window.__tcBizRole) return; window.__tcBizRole=1;
var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
var E=function(v){ return String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
var say=function(m){ try{ toast(m); }catch(e){ alert(m); } };
var $=function(id){ return document.getElementById(id); };
function user(){ try{ return JSON.parse(localStorage.getItem("tc_user")||"null"); }catch(e){ return null; } }
function post(url,body){
 return fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body||{})})
  .then(function(r){ return r.json().catch(function(){ return {ok:false,error:"bad_answer"}; }); },function(){ return {ok:false,error:"network"}; });
}
function errText(j){
 var e=j&&j.error;
 if(e==="network") return B("No internet - try again","ഇന്റർനെറ്റ് ഇല്ല - വീണ്ടും ശ്രമിക്കുക");
 if(e==="not_authorized") return B("This number is not allowed to run a business yet - please contact Travel Connect","ഈ നമ്പറിന് ബിസിനസ് തുടങ്ങാൻ ഇപ്പോൾ അനുമതിയില്ല - Travel Connect-നെ ബന്ധപ്പെടുക");
 if(e==="device_unverified") return B("Please log in again on this phone and try","ഈ ഫോണിൽ വീണ്ടും ലോഗിൻ ചെയ്ത് ശ്രമിക്കുക");
 return B("Could not do it - try again","ചെയ്യാൻ കഴിഞ്ഞില്ല - വീണ്ടും ശ്രമിക്കുക")+(e?" ("+e+")":"");
}
function setRole(to){
 return post("/api/auth",{action:"set_role",to:to}).then(function(j){
  if(j&&j.ok){ var u=user(); if(u){ u.role=to; try{ localStorage.setItem("tc_user",JSON.stringify(u)); }catch(e){} } }
  return j;
 });
}
function go(hash){
 if(!hash){ try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){} try{ render(); }catch(e){ location.reload(); } return; }   /* customer Home */
 try{ if(location.hash===hash){ if(typeof render==="function") render(); } else location.hash=hash; }catch(e){ location.reload(); }
}
function openList(){ return (window._myBusinesses||[]).filter(function(p){ return !p.closed_at; }); }
/* which of my businesses are closed - kept on the phone so Home (the taxi dashboard) can show the banner without asking every time */
function closedIds(){ try{ var c=JSON.parse(localStorage.getItem("tc_biz_closed")||"null"), u=user(); return c&&u&&String(c.m)===String(u.mobile)?c.ids||[]:[]; }catch(e){ return []; } }
function setClosed(pid,on){
 var u=user(); if(!u) return; var ids=closedIds().filter(function(x){ return String(x)!==String(pid); }); if(on) ids.push(String(pid));
 try{ localStorage.setItem("tc_biz_closed",JSON.stringify({m:String(u.mobile),ids:ids,t:Date.now()})); }catch(e){}
}
var asked=0;
function refreshClosed(){
 var u=user(); if(!u||u.role==="customer"||asked) return; asked=1;
 fetch("/api/partners?action=mine_list&mobile="+encodeURIComponent(u.mobile)).then(function(r){ return r.json(); }).then(function(j){
  if(!j||!j.ok||!Array.isArray(j.partners)) return;
  var ids=j.partners.filter(function(p){ return !!p.closed_at; }).map(function(p){ return String(p.id); });
  try{ localStorage.setItem("tc_biz_closed",JSON.stringify({m:String(u.mobile),ids:ids,t:Date.now()})); }catch(e){}
 }).catch(function(){});
}
function curPid(){ try{ return String((typeof db!=="undefined"&&db.settings&&db.settings.myPartnerId)||""); }catch(e){ return ""; } }

/* ---------- customer: start (or reopen) my business ---------- */
window.tcBizStartAsk=function(){
 modal('<h3 style="margin:0 0 6px">&#127978; '+E(B("Start my own business","സ്വന്തമായി ബിസിനസ് തുടങ്ങുക"))+'</h3>'+
  '<p style="margin:0 0 8px">'+E(B("This same account becomes a business owner account - same number, same login. Your own accounts (income-expense, loans, chitty, ceremony covers) stay as they are.",
   "ഇതേ അക്കൗണ്ട് തന്നെ ബിസിനസ് ഉടമയുടെ അക്കൗണ്ടാകും - അതേ നമ്പർ, അതേ ലോഗിൻ. നിങ്ങളുടെ സ്വന്തം കണക്കുകൾ (വരവ്-ചെലവ്, കടം, ചിട്ടി, ചടങ്ങ് കവർ) അതേപടി ഉണ്ടാകും."))+'</p>'+
  '<p class="muted" style="margin:0 0 10px">'+E(B("Next: fill in your business details. A business you closed earlier opens again with a Reopen button.",
   "അടുത്തത്: ബിസിനസ് വിവരങ്ങൾ നൽകുക. മുമ്പ് നിർത്തിവെച്ച ബിസിനസ് ഉണ്ടെങ്കിൽ \"വീണ്ടും തുടങ്ങുക\" ബട്ടണോടെ തുറക്കും."))+'</p>'+
  '<div class="actions"><button class="primary" id="tcBizStartGo" onclick="tcBizStartGo()">'+E(B("Continue","തുടരുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","വേണ്ട"))+'</button></div>');
};
window.tcBizStartGo=function(){
 var b=$("tcBizStartGo"); if(b) b.disabled=true;
 setRole("owner").then(function(j){
  if(b) b.disabled=false;
  if(!j||!j.ok){ say(errText(j)); return; }
  closeModal(); say(B("You are now a business owner on this account","ഈ അക്കൗണ്ട് ഇനി ബിസിനസ് ഉടമയുടേതാണ്"));
  go("#partner");
 });
};

/* ---------- owner: close / reopen ---------- */
window.tcBizCloseAsk=function(pid){
 var p=(window._myBusinesses||[]).filter(function(x){ return String(x.id)===String(pid); })[0]||window._myPartner||{};
 var last=openList().filter(function(x){ return String(x.id)!==String(pid); }).length===0;
 modal('<h3 style="margin:0 0 6px">'+E(B("Close this business?","ഈ ബിസിനസ് നിർത്തട്ടെ?"))+'</h3>'+
  '<p style="margin:0 0 6px"><b>'+E(p.business_name||"")+'</b></p>'+
  '<ul style="margin:0 0 8px;padding-left:18px;line-height:1.5">'+
   '<li>'+E(B("Customers will not see it any more (directory, Active board, trip requests, new messages). It and its vehicles are switched off.","കസ്റ്റമർമാർക്ക് ഇനി കാണില്ല (ഡയറക്ടറി, ആക്ടീവ് ബോർഡ്, ട്രിപ്പ് അഭ്യർത്ഥന, പുതിയ മെസ്സേജ്). ബിസിനസും വാഹനങ്ങളും ഓഫാകും."))+'</li>'+
   '<li>'+E(B("Staff, drivers and office bearers stop at once.","സ്റ്റാഫ്, ഡ്രൈവർമാർ, ഭാരവാഹികൾ എന്നിവരുടെ ആക്സസ് ഉടനെ നിൽക്കും."))+'</li>'+
   '<li>'+E(B("Nothing is deleted - bills, accounts, books and history stay, and you can reopen any time.","ഒന്നും ഡിലീറ്റ് ആകില്ല - ബില്ലുകൾ, കണക്കുകൾ, ബുക്കുകൾ, പഴയ വിവരങ്ങൾ എല്ലാം ഉണ്ടാകും. എപ്പോൾ വേണമെങ്കിലും വീണ്ടും തുടങ്ങാം."))+'</li>'+
   '<li>'+E(B("A paid plan keeps running out on its dates (no refund).","പണം അടച്ച പ്ലാൻ ഉണ്ടെങ്കിൽ അതിന്റെ കാലാവധി സാധാരണപോലെ കഴിയും (പണം തിരിച്ചുകിട്ടില്ല)."))+'</li>'+
  '</ul>'+
  (last?'<div style="display:flex;gap:8px;align-items:center;margin:0 0 10px"><input type="checkbox" id="tcBizToCust" checked style="width:20px;height:20px;margin:0;flex:none"><span onclick="var c=document.getElementById(\'tcBizToCust\');c.checked=!c.checked" style="cursor:pointer">'+E(B("Go on as a customer on this account","ഈ അക്കൗണ്ടിൽ കസ്റ്റമറായി തുടരുക"))+'</span></div>':'')+
  '<div class="actions"><button class="danger" id="tcBizCloseGo" onclick="tcBizCloseGo('+(+pid)+')">'+E(B("Close the business","ബിസിനസ് നിർത്തുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","വേണ്ട"))+'</button></div>');
};
window.tcBizCloseGo=function(pid){
 var b=$("tcBizCloseGo"); if(b) b.disabled=true;
 var cust=!!($("tcBizToCust")&&$("tcBizToCust").checked);
 post("/api/partners",{action:"close_mine",partner_id:pid}).then(function(j){
  if(!j||!j.ok){ if(b) b.disabled=false; say(errText(j)); return; }
  try{ (window._myBusinesses||[]).forEach(function(x){ if(String(x.id)===String(pid)) x.closed_at=new Date().toISOString(); }); if(window._myPartner&&String(window._myPartner.id)===String(pid)) window._myPartner.closed_at=new Date().toISOString(); }catch(e){}
  setClosed(pid,true);
  if(!cust){ closeModal(); say(B("Business closed - nothing was deleted","ബിസിനസ് നിർത്തി - ഒന്നും ഡിലീറ്റ് ആയിട്ടില്ല")); if(typeof partnerView==="function") partnerView(); return; }
  setRole("customer").then(function(r){
   closeModal();
   if(!r||!r.ok){ say(errText(r)); if(typeof partnerView==="function") partnerView(); return; }
   say(B("Business closed. You go on as a customer - nothing was deleted","ബിസിനസ് നിർത്തി. ഇനി കസ്റ്റമറായി തുടരാം - ഒന്നും ഡിലീറ്റ് ആയിട്ടില്ല"));
   go("");
  });
 });
};
window.tcBizReopen=function(pid){
 var b=$("tcBizReopenBtn"); if(b) b.disabled=true;
 var u=user(), first=(u&&u.role==="customer")?setRole("owner"):Promise.resolve({ok:true});
 first.then(function(r){
  if(!r||!r.ok){ if(b) b.disabled=false; say(errText(r)); return; }
  return post("/api/partners",{action:"reopen_mine",partner_id:pid}).then(function(j){
   if(b) b.disabled=false;
   if(!j||!j.ok){ say(errText(j)); return; }
   setClosed(pid,false); try{ if(window._myPartner&&String(window._myPartner.id)===String(pid)) window._myPartner.closed_at=null; }catch(e){}
   var hb=$("tcBizHomeBanner"); if(hb) hb.remove();
   say(B("Business reopened - switch your vehicles / Active on again when ready","ബിസിനസ് വീണ്ടും തുടങ്ങി - തയ്യാറാകുമ്പോൾ വാഹനങ്ങൾ / ആക്ടീവ് ഓണാക്കുക"));
   if(typeof partnerView==="function") partnerView();
  });
 });
};

/* ---------- business page: banner for a closed business, small close link for an open one ---------- */
function decorate(p){
 var box=$("partnerBox"); if(!box||!p) return;
 var old=$("tcBizRoleBox"); if(old) old.remove();
 var d=document.createElement("div"); d.id="tcBizRoleBox";
 if(p.closed_at){
  d.style.cssText="background:#fdecec;border:1px solid #f1b8b8;border-radius:14px;padding:10px 12px;margin:0 0 12px";
  d.innerHTML='<b>&#128274; '+E(B("This business is closed","ഈ ബിസിനസ് നിർത്തിവെച്ചിരിക്കുന്നു"))+'</b> <span class="muted">('+E(String(p.closed_at).slice(0,10))+')</span>'+
   '<div class="muted" style="margin:4px 0 8px">'+E(B("Customers can not see it; staff are paused. All old records are kept.","കസ്റ്റമർമാർക്ക് കാണില്ല; സ്റ്റാഫിന്റെ ആക്സസ് നിർത്തിയിരിക്കുന്നു. പഴയ കണക്കുകൾ എല്ലാം ഉണ്ട്."))+'</div>'+
   '<button class="primary" id="tcBizReopenBtn" onclick="tcBizReopen('+(+p.id)+')">'+E(B("Reopen the business","ബിസിനസ് വീണ്ടും തുടങ്ങുക"))+'</button>';
  box.insertBefore(d,box.firstChild); setClosed(p.id,true);
 }else{
  d.style.cssText="text-align:center;margin:14px 0 4px;font-size:12.5px";
  d.innerHTML=closeLink(p.id);
  box.appendChild(d); setClosed(p.id,false);
 }
}
function closeLink(pid){ return '<span onclick="tcBizCloseAsk('+(+pid)+')" style="color:#8a5a5a;text-decoration:underline;cursor:pointer">'+E(B("Close this business / go on as a customer","ഈ ബിസിനസ് നിർത്തുക / കസ്റ്റമറായി തുടരുക"))+'</span>'; }
/* the Edit Business Details window (opened from Home and from the business page): the same small close link at its foot */
function editLink(){
 var mb=$("modalBody"); if(!mb||!mb.querySelector("#peBizName")||mb.querySelector("#tcBizCloseInEdit")) return;
 var p=window._myPartner; if(!p||!p.id||p.closed_at) return;
 var d=document.createElement("div"); d.id="tcBizCloseInEdit"; d.style.cssText="text-align:center;margin:14px 0 2px;font-size:12.5px"; d.innerHTML=closeLink(p.id);
 mb.appendChild(d);
}
/* Home (the dashboard) of a closed business: the same banner on top */
function homeBanner(){
 var u=user(), hb=$("tcBizHomeBanner"), h=location.hash;
 var pid=curPid(), on=u&&u.role!=="customer"&&(h===""||h==="#"||h==="#dashboard")&&pid&&closedIds().indexOf(pid)>=0;
 var card=document.querySelector("#app .container>.card");
 if(!on||!card){ if(hb) hb.remove(); return; }
 if(!hb){
  hb=document.createElement("div"); hb.id="tcBizHomeBanner";
  hb.style.cssText="background:#fdecec;border:1px solid #f1b8b8;border-radius:14px;padding:10px 12px;margin:0 0 12px";
  hb.innerHTML='<b>&#128274; '+E(B("This business is closed","ഈ ബിസിനസ് നിർത്തിവെച്ചിരിക്കുന്നു"))+'</b>'+
   '<div class="muted" style="margin:4px 0 8px">'+E(B("Customers can not see it; staff are paused. All old records are kept.","കസ്റ്റമർമാർക്ക് കാണില്ല; സ്റ്റാഫിന്റെ ആക്സസ് നിർത്തിയിരിക്കുന്നു. പഴയ കണക്കുകൾ എല്ലാം ഉണ്ട്."))+'</div>'+
   '<button class="primary" id="tcBizReopenBtn" onclick="tcBizReopen('+(+pid)+')">'+E(B("Reopen the business","ബിസിനസ് വീണ്ടും തുടങ്ങുക"))+'</button>';
 }
 if(card.firstElementChild!==hb) card.insertBefore(hb,card.firstChild);
}
function wrap(){
 if(typeof window.renderPartnerDashboard==="function"&&!window.renderPartnerDashboard.__tcBr){
  var orig=window.renderPartnerDashboard;
  window.renderPartnerDashboard=function(p){ var r=orig.apply(this,arguments); try{ decorate(p); }catch(e){ if(window.console) console.error("tc-bizrole",e); } return r; };
  window.renderPartnerDashboard.__tcBr=1;
 }
 if(typeof window.tcRenderBusinessPicker==="function"&&!window.tcRenderBusinessPicker.__tcBr){
  var op=window.tcRenderBusinessPicker;
  window.tcRenderBusinessPicker=function(list){
   var r=op.apply(this,arguments);
   try{
    var items=document.querySelectorAll("#partnerBox .listitem");
    (list||[]).forEach(function(p,i){ if(p.closed_at&&items[i]&&!items[i].querySelector(".tcBrTag")){ var s=document.createElement("span"); s.className="tcBrTag"; s.style.cssText="color:#a12d2d;font-weight:700;margin-left:6px"; s.textContent="🔒 "+B("Closed","നിർത്തി"); var bb=items[i].querySelector("b"); if(bb) bb.after(s); } });
   }catch(e){}
   return r;
  };
  window.tcRenderBusinessPicker.__tcBr=1;
 }
}
wrap();

/* ---------- customer home: the start link (above the small links at the bottom) ---------- */
(function(){
 var tm=0;
 function place(){
  var u=user(), app=$("app"), c=$("tcBizStart"), card=app&&app.querySelector(".container>.card");
  try{ homeBanner(); editLink(); refreshClosed(); }catch(e){}
  if(!u||u.role!=="customer"||!card||!card.querySelector('button[onclick*="activeboard"]')){ if(c&&c.parentNode&&!(card&&card.contains(c))) c.remove(); return; }
  if(!c){
   c=document.createElement("div"); c.id="tcBizStart";
   c.style.cssText="text-align:center;margin:16px 0 0";
   c.innerHTML='<span onclick="tcBizStartAsk()" style="display:inline-block;padding:7px 14px;border:1px solid #0b4f5a;border-radius:20px;color:#0b4f5a;font-size:13.5px;cursor:pointer">&#127978; '+E(B("Start my own business","സ്വന്തമായി ബിസിനസ് തുടങ്ങുക"))+'</span>';
  }
  var del=$("tcDelLink");
  if(del&&del.parentNode===card){ if(c.nextElementSibling!==del) card.insertBefore(c,del); }
  else if(c.parentNode!==card) card.appendChild(c);
 }
 function later(){ clearTimeout(tm); tm=setTimeout(function(){ try{ wrap(); place(); }catch(e){ if(window.console) console.error("tc-bizrole home",e); } },250); }
 function start(){
  var app=$("app"); if(!app||!window.MutationObserver) return;
  new MutationObserver(later).observe(app,{childList:true,subtree:true}); later();
  var mb=$("modalBody"); if(mb) new MutationObserver(function(){ try{ editLink(); }catch(e){} }).observe(mb,{childList:true});
  setInterval(function(){ try{ wrap(); place(); }catch(e){} },1500);   /* the home page may keep changing (clock, counters): the debounced observer alone may never fire */
 }
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
})();
})();

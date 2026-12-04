/* ============================================================================
   tc-team.js  -  TEAM (office staff + drivers) for taxi / travel / auto / pickup businesses - OWNER side (2026-12-03, delivery 1)
   Menu > "Team - office staff & drivers" (only on a phone whose logged-in number has a vehicle business: tc_sos_veh from tc-regdocs.js).
   The owner adds a person (name + Office or Driver) and gets a one-time 6-digit join code (24 hours); "New code" makes another one
   (the old phone is unbound); a switch turns the person off / on at once; Remove takes the person out (his entries stay in the book).
   The plan decides how many: Premium 1 office + 4 drivers, Platinum 4 + 20 (admin can change; a bigger team is set by hand).
   Server: functions/api/team.js.
   STAFF SIDE (delivery 2, 2026-12-03): Menu > "Join a team" (and a link on the customer home - staff may be customer accounts): the owner's
   number + the 6-digit code. Then "Open team": Office - Enquiries / Bookings lists, + Enquiry, + Booking, money received; Driver - only
   his trips (the owner gives them, delivery 3): call the customer, start / end km, expenses, money collected; own entries can be changed
   for 15 minutes (the server checks). Every entry is kept in a queue on the phone (localStorage tc_team_q) until the server has it, so
   nothing typed is lost without internet; the book itself is cached (tc_team_book) and only new rows are fetched.
   Nothing of the owner's own bills, quotations, trips, profit or accounts is sent anywhere by this file.
   ========================================================================== */
(function(){
"use strict";
var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
var say=function(m){ try{ toast(m); }catch(e){ alert(m); } };
function user(){ try{ return JSON.parse(localStorage.getItem("tc_user")||"null"); }catch(e){ return null; } }
function isVehOwner(){
 var u=user(); if(!u||u.role!=="owner") return false;
 try{ var c=JSON.parse(localStorage.getItem("tc_sos_veh")||"null"); return !!(c&&String(c.m)===String(u.mobile)&&c.v===1); }catch(e){ return false; }
}
function api(action,body){
 return fetch("/api/team?action="+action,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body||{})})
  .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j||{}}; },function(){ return {s:r.status,j:{}}; }); },function(){ return {s:0,j:{ok:false,error:"network"}}; });
}
var ROLE=function(r){ return r==="driver"?B("Driver","ഡ്രൈവർ"):B("Office","ഓഫീസ്"); };
var ERR={
 team_limit:function(j){ return B("Your plan allows "+j.limit+" "+(j.role==="driver"?"driver(s)":"office staff")+". Switch someone off, or take Platinum / ask for a bigger team.","നിങ്ങളുടെ പ്ലാനിൽ "+j.limit+" "+(j.role==="driver"?"ഡ്രൈവർ":"ഓഫീസ് സ്റ്റാഫ്")+" വരെ. ഒരാളെ ഓഫാക്കുക, അല്ലെങ്കിൽ Platinum എടുക്കുക / വലിയ ടീമിനായി ബന്ധപ്പെടുക."); },
 not_vehicle:function(){ return B("The team is for taxi, travel, auto and pickup businesses.","ടീം ടാക്സി, ട്രാവൽസ്, ഓട്ടോ, പിക്കപ്പ് ബിസിനസ്സുകൾക്കുള്ളതാണ്."); },
 network:function(){ return B("No internet - try again","ഇന്റർനെറ്റ് ഇല്ല - വീണ്ടും ശ്രമിക്കുക"); }
};
function errText(x){ var f=ERR[x.j&&x.j.error]; return f?f(x.j):B("Could not save - try again","സേവ് ചെയ്യാൻ കഴിഞ്ഞില്ല - വീണ്ടും ശ്രമിക്കുക"); }

function codeBox(name,code,hours){
 var u=user()||{};
 var how=B("Ask "+name+" to log in to Travel Connect with his own number, open Menu → Join a team, and type your number "+u.mobile+" and this code. The code works once, for "+hours+" hours.",
  name+" സ്വന്തം നമ്പറിൽ Travel Connect-ൽ ലോഗിൻ ചെയ്ത് Menu → ടീമിൽ ചേരുക തുറന്ന് നിങ്ങളുടെ നമ്പർ "+u.mobile+"-ഉം ഈ കോഡും നൽകണം. കോഡ് ഒരു തവണ, "+hours+" മണിക്കൂർ മാത്രം.");
 var wa="https://wa.me/?text="+encodeURIComponent("Travel Connect team: open the app with your own number → Menu → Join a team → owner number "+u.mobile+", code "+code+" (valid "+hours+" h, one time).");
 return '<div style="margin:10px 0;padding:12px;border-radius:12px;background:#eef6f8;text-align:center">'+
  '<div style="font-size:12.5px;color:#455a69">'+E(B("Join code for ","ചേരാനുള്ള കോഡ്: "))+'<b>'+E(name)+'</b></div>'+
  '<div style="font-size:30px;font-weight:800;letter-spacing:6px;color:#0b6b78;margin:4px 0">'+E(code)+'</div>'+
  '<div style="font-size:12px;color:#5d6d7a;text-align:left">'+E(how)+'</div>'+
  '<a href="'+E(wa)+'" target="_blank" rel="noopener" style="display:inline-block;margin-top:8px;font-weight:700;color:#0b7a4b">'+E(B("Send on WhatsApp","WhatsApp-ൽ അയക്കുക"))+'</a></div>';
}

var lastCode="";
window.tcTeamOpen=function(){
 modal('<h3 style="margin:0 0 4px">'+E(B("Team - office staff & drivers","ടീം - ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും"))+'</h3><div class="muted" style="font-size:13px">'+E(B("Loading…","ലോഡ് ചെയ്യുന്നു…"))+'</div>');
 api("staff_list").then(function(x){
  if(!x.j.ok){ modal('<h3 style="margin:0 0 6px">'+E(B("Team","ടീം"))+'</h3><p>'+E(errText(x))+'</p><div class="actions"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>'); return; }
  var L=x.j.limits||{}, S=x.j.staff||[];
  var used={office:0,driver:0}; S.forEach(function(p){ if(p.active) used[p.role]=(used[p.role]||0)+1; });
  var row=function(p){
   var st=!p.active?'<span style="color:#6a7a87">'+E(B("off","ഓഫ്"))+'</span>':p.bound?'<span style="color:#2e8b57">✓ '+E(B("joined","ചേർന്നു"))+'</span>':p.pending?'<span style="color:#b26a00">'+E(B("waiting for the code","കോഡിനായി കാത്തിരിക്കുന്നു"))+'</span>':'<span style="color:#b26a00">'+E(B("not joined - make a new code","ചേർന്നിട്ടില്ല - പുതിയ കോഡ് ഉണ്ടാക്കുക"))+'</span>';
   return '<div style="display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid #e5e8ee">'+
    '<div style="flex:1;min-width:0"><b>'+E(p.name)+'</b> · <span style="font-size:12.5px">'+E(ROLE(p.role))+'</span><br><span style="font-size:12px">'+st+'</span></div>'+
    (p.active?'<button style="padding:5px 9px;font-size:12.5px" onclick="tcTeamCode(\''+E(p.sid)+'\')">'+E(B("New code","പുതിയ കോഡ്"))+'</button>':'')+
    '<label title="on / off" style="display:flex;flex-direction:row;align-items:center;margin:0;cursor:pointer"><input type="checkbox" style="width:20px;height:20px;padding:0;margin:0" '+(p.active?"checked":"")+' onchange="tcTeamOnOff(\''+E(p.sid)+'\',this.checked)"></label>'+
    '<button style="padding:5px 8px;font-size:12.5px;color:#a12d2d" onclick="tcTeamRemove(\''+E(p.sid)+'\')" aria-label="remove">✕</button></div>';
  };
  window.__tcTeamList=S;
  var limLine=(L.office||L.driver)?
   B("Your plan: "+L.office+" office staff + "+L.driver+" drivers"+(L.hand?" (set for you)":"")+" · in use: "+used.office+" + "+used.driver,
     "നിങ്ങളുടെ പ്ലാൻ: "+L.office+" ഓഫീസ് സ്റ്റാഫ് + "+L.driver+" ഡ്രൈവർ"+(L.hand?" (പ്രത്യേകം അനുവദിച്ചത്)":"")+" · ഉപയോഗത്തിൽ: "+used.office+" + "+used.driver)
   :B("A team comes with Premium (1 office + 4 drivers) and Platinum (4 + 20). Menu › Verification & Plan.","ടീം Premium (1 ഓഫീസ് + 4 ഡ്രൈവർ), Platinum (4 + 20) പ്ലാനുകളിൽ. Menu › Verification & Plan.");
  window.__tcTeamNames={}; S.forEach(function(p){ window.__tcTeamNames[p.sid]=p.name; });
  try{ localStorage.setItem("tc_team_people",JSON.stringify({m:(user()||{}).mobile,list:S.map(function(p){ return {sid:p.sid,name:p.name,role:p.role,active:p.active}; })})); }catch(e){}
  modal('<h3 style="margin:0 0 4px">'+E(B("Team - office staff & drivers","ടീം - ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും"))+'</h3>'+
   ownerTabs("people")+
   '<div style="font-size:12.5px;color:#455a69;margin-bottom:6px">'+E(limLine)+'</div>'+
   (lastCode||"")+
   (S.length?S.map(row).join(""):'<p class="muted" style="font-size:13px">'+E(B("No one yet.","ഇതുവരെ ആരുമില്ല."))+'</p>')+
   ((L.office||L.driver)?'<div style="display:flex;gap:6px;margin-top:10px;align-items:center">'+
    '<input id="tcTmName" maxlength="40" placeholder="'+E(B("Name","പേര്"))+'" style="flex:1;min-width:0">'+
    '<select id="tcTmRole" style="width:auto;padding:9px"><option value="driver">'+E(B("Driver","ഡ്രൈവർ"))+'</option><option value="office">'+E(B("Office","ഓഫീസ്"))+'</option></select>'+
    '<button class="primary" style="padding:9px 12px" onclick="tcTeamAdd()">+ '+E(B("Add","ചേർക്കുക"))+'</button></div>':'')+
   '<p class="muted" style="font-size:11.5px;margin:10px 0 0">'+E(B("Office: adds enquiries and bookings, sees amounts only on his own entries. Driver: sees only the trips you give him and adds km, expenses and money collected. Nobody in the team sees your profit, commission, partner rates or accounts. Switching a person off stops his access at once; his entries stay.","ഓഫീസ്: എൻക്വയറിയും ബുക്കിംഗും ചേർക്കാം, തുക സ്വന്തം എൻട്രികളിൽ മാത്രം കാണും. ഡ്രൈവർ: നിങ്ങൾ ഏൽപ്പിച്ച ട്രിപ്പുകൾ മാത്രം കാണും, KM, ചെലവ്, വാങ്ങിയ പണം ചേർക്കാം. നിങ്ങളുടെ ലാഭം, കമ്മീഷൻ, പാർട്ണർ റേറ്റ്, കണക്കുകൾ ടീമിൽ ആരും കാണില്ല. ഒരാളെ ഓഫാക്കിയാൽ ഉടനെ ആക്സസ് പോകും; അയാൾ ചേർത്തവ നിലനിൽക്കും."))+'</p>'+
   '<div class="actions" style="margin-top:10px"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>');
  lastCode="";
 });
};
window.tcTeamAdd=function(){
 var n=(document.getElementById("tcTmName")||{}).value||"", r=(document.getElementById("tcTmRole")||{}).value||"driver";
 n=n.trim(); if(!n){ say(B("Type the name","പേര് ടൈപ്പ് ചെയ്യുക")); return; }
 api("staff_save",{name:n,role:r}).then(function(x){
  if(!x.j.ok){ say(errText(x)); return; }
  lastCode=x.j.code?codeBox(n,x.j.code,x.j.hours||24):""; window.tcTeamOpen();
 });
};
function find(sid){ return (window.__tcTeamList||[]).filter(function(p){ return p.sid===sid; })[0]; }
window.tcTeamCode=function(sid){
 var p=find(sid); if(!p) return;
 if(p.bound&&!confirm(B("A new code takes "+p.name+"'s current phone out until he joins again with the new code. Go on?",p.name+"-ന്റെ ഇപ്പോഴത്തെ ഫോൺ പുതിയ കോഡ് കൊണ്ട് വീണ്ടും ചേരുന്നതുവരെ ടീമിൽ നിന്ന് പുറത്താകും. തുടരട്ടെ?"))) return;
 api("staff_save",{sid:sid,name:p.name,role:p.role,regen:1}).then(function(x){ if(!x.j.ok){ say(errText(x)); return; } lastCode=x.j.code?codeBox(p.name,x.j.code,x.j.hours||24):""; window.tcTeamOpen(); });
};
window.tcTeamOnOff=function(sid,on){
 var p=find(sid); if(!p) return;
 api("staff_save",{sid:sid,name:p.name,role:p.role,active:on?1:0}).then(function(x){
  if(!x.j.ok) say(errText(x)); else say(on?B(p.name+" is on again - make a new code for his phone",p.name+" വീണ്ടും ഓൺ - ഫോണിനായി പുതിയ കോഡ് ഉണ്ടാക്കുക"):B(p.name+" is off - no access from now",p.name+" ഓഫാക്കി - ഇനി ആക്സസ് ഇല്ല"));
  window.tcTeamOpen();
 });
};
window.tcTeamRemove=function(sid){
 var p=find(sid); if(!p) return;
 if(!confirm(B("Remove "+p.name+" from the team? His entries stay in your book.",p.name+"-നെ ടീമിൽ നിന്ന് നീക്കട്ടെ? അയാൾ ചേർത്തവ നിങ്ങളുടെ ബുക്കിൽ നിലനിൽക്കും."))) return;
 api("staff_remove",{sid:sid}).then(function(x){ if(!x.j.ok) say(errText(x)); window.tcTeamOpen(); });
};

/* =========================== OWNER: THE TEAM BOOK (delivery 3) ===========================
   Everything the team entered, with amounts and who entered it; the owner gives a booking to a driver (with an amount to collect),
   cancels (kept, marked), adds bookings himself, and copies a team booking / enquiry into his own Enquiries (his phone's book, so his
   quotation -> booking -> bill flow and his profit stay where they always were). Owner entries also wait in a queue (tc_team_oq)
   until the server has them. Cached: tc_team_obook. */
function ownerTabs(on){
 var b=function(k,t){ return '<button class="'+(on===k?"primary":"")+'" style="flex:1;padding:8px" onclick="'+(k==="people"?"tcTeamOpen()":"tcTeamBook()")+'">'+E(t)+'</button>'; };
 return '<div style="display:flex;gap:6px;margin:6px 0 8px">'+b("people",B("People","ആളുകൾ"))+b("book",B("Team book","ടീം ബുക്ക്"))+'</div>';
}
var OBK="tc_team_obook", OQK="tc_team_oq";
function me(){ var u=user(); return u?String(u.mobile):""; }
function obook(){ try{ var b=JSON.parse(localStorage.getItem(OBK)||"null"); return b&&b.m===me()?b:null; }catch(e){ return null; } }
function oqueue(){ try{ var q=JSON.parse(localStorage.getItem(OQK)||"[]"); return Array.isArray(q)?q.filter(function(r){ return r.m===me(); }):[]; }catch(e){ return []; } }
function setOq(q){ try{ var all=JSON.parse(localStorage.getItem(OQK)||"[]"); if(!Array.isArray(all)) all=[]; all=all.filter(function(r){ return r.m!==me(); }).concat(q); localStorage.setItem(OQK,JSON.stringify(all)); }catch(e){} }
function people(){ try{ var p=JSON.parse(localStorage.getItem("tc_team_people")||"null"); return p&&String(p.m)===me()?p.list:[]; }catch(e){ return []; } }
function pname(sid){ if(sid==="owner") return B("owner","ഉടമ"); var p=people().filter(function(x){ return x.sid===sid; })[0]; return p?p.name:""; }
function oadd(k,d,x){
 var r={id:rid(k),k:k,d:d||"",ts:new Date().toISOString(),x:x,m:me(),by:"owner",bn:"",at:Date.now(),seq:0};
 var q=oqueue(); q.push(r); setOq(q);
 return oflush().then(function(){ if(document.getElementById("tcTeamOTop")) window.tcTeamBook(true); });
}
var oflushing=false;
function oflush(){
 var q=oqueue(); if(!q.length||oflushing) return Promise.resolve();
 oflushing=true; var part=q.slice(0,80);
 return api("push",{records:part.map(function(r){ return {id:r.id,k:r.k,d:r.d,ts:r.ts,x:r.x}; })}).then(function(x){
  oflushing=false; if(!x.j.ok) return;
  var sent={}; part.forEach(function(r){ sent[r.id]=1; });
  var b=obook()||{m:me(),since:0,rows:[],seen:0}, inb={}; b.rows.forEach(function(r){ inb[r.id]=1; });
  part.forEach(function(r){ if(!inb[r.id]) b.rows.push(Object.assign({},r,{seq:0,sent:1})); });
  try{ localStorage.setItem(OBK,JSON.stringify(b)); }catch(e){}
  setOq(oqueue().filter(function(r){ return !sent[r.id]; }));
  return opull();
 },function(){ oflushing=false; });
}
function opull(){
 var b=obook()||{m:me(),since:0,rows:[],seen:0};
 return api("pull",{since:b.since}).then(function(x){
  if(!x.j.ok) return;
  var at={}; b.rows.forEach(function(r,i){ at[r.id]=i; });
  (x.j.rows||[]).forEach(function(r){ if(at[r.id]==null){ at[r.id]=b.rows.length; b.rows.push(r); } else if(!b.rows[at[r.id]].seq) b.rows[at[r.id]]=r; });
  b.since=x.j.next||b.since; try{ localStorage.setItem(OBK,JSON.stringify(b)); }catch(e){}
  if(x.j.more) return opull();
 });
}
function ostate(){ var b=obook(); return stateFrom((b?b.rows:[]).concat(oqueue())); }
function copied(){ try{ return JSON.parse(localStorage.getItem("tc_team_copied")||"{}")||{}; }catch(e){ return {}; } }
var otab="b";
function sum(kids,k,f){ return (kids||[]).filter(function(e){ return e.k===k; }).reduce(function(a,e){ var n=num(e.x[f]); return a+(n||0); },0); }
function ocard(r,kids,newSince){
 var x=r.x, cp=copied()[r.id];
 var route=[x.fr,x.to].filter(Boolean).join(" → ");
 var km=(kids||[]).filter(function(e){ return e.k==="k"; }), run="";
 km.forEach(function(e){ if(num(e.x.s)!=null&&num(e.x.e)!=null) run=(num(e.x.e)-num(e.x.s))+" km"; });
 var exp=sum(kids,"x","a"), col=sum(kids,"p","a");
 var isNew=(r.seq&&r.seq>newSince&&r.by!=="owner")||(kids||[]).some(function(e){ return e.seq>newSince&&e.by!=="owner"; });
 var drivers=people().filter(function(p){ return p.role==="driver"; });
 var h='<div style="border:1px solid '+(isNew?'#0b6b78':'#e3eef3')+';border-radius:12px;padding:10px;margin:8px 0;'+(r.cancel?'opacity:.55':'')+'">'+
  '<div style="display:flex;justify-content:space-between;gap:8px"><div><b>'+E(fmtD(r.d)||"")+(x.tm?" "+E(x.tm):"")+'</b> '+(isNew?'<span style="background:#0b6b78;color:#fff;border-radius:6px;padding:0 6px;font-size:11px">'+E(B("NEW","പുതിയത്"))+'</span> ':'')+(r.cancel?'<span style="color:#a12d2d;font-weight:700">'+E(B("CANCELLED","റദ്ദാക്കി"))+'</span>':'')+
  '<div style="font-weight:700">'+E(x.cn||"")+'</div>'+(route?'<div style="font-size:13px">'+E(route)+'</div>':'')+'<div style="font-size:12.5px;color:#5d6d7a">'+E([x.vh,x.pax?(x.pax+" "+B("people","പേർ")):""].filter(Boolean).join(" · "))+'</div></div>'+
  '<div style="text-align:right;font-size:13px">'+(x.amt!=null?'<div><b>'+E(money(x.amt))+'</b></div>':'')+(x.adv!=null?'<div>'+E(B("Adv ","അഡ്വ ")+money(x.adv))+'</div>':'')+(x.col!=null?'<div style="color:#0b7a4b">'+E(B("Collect ","വാങ്ങേണ്ടത് ")+money(x.col))+'</div>':'')+'</div></div>'+
  (x.cm?'<div style="margin-top:3px">'+telLink(x.cm)+'</div>':'')+(x.nt?'<div style="font-size:12.5px">'+E(x.nt)+'</div>':'')+
  '<div class="muted" style="font-size:11.5px">'+E(B("By ","ചേർത്തത്: ")+(r.by==="owner"?B("you","നിങ്ങൾ"):(r.bn||pname(r.by))))+(r.seq||r.sent?'':' · '+B("not sent yet","അയച്ചിട്ടില്ല"))+'</div>'+
  (kids||[]).map(function(e){ return kidLine(e); }).join("")+
  ((run||exp||col)?'<div style="font-size:12.5px;font-weight:700;margin-top:4px">'+E([run,exp?B("Expenses ","ചെലവ് ")+money(exp):"",col?B("Collected ","വാങ്ങിയത് ")+money(col):""].filter(Boolean).join(" · "))+'</div>':'');
 if(!r.cancel){
  h+='<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center">';
  if(r.k==="b") h+='<select style="width:auto;padding:6px;font-size:12.5px" onchange="tcTeamGive(\''+E(r.id)+'\',this.value)"><option value="">'+E(B("Driver: none","ഡ്രൈവർ: ഇല്ല"))+'</option>'+drivers.map(function(p){ return '<option value="'+E(p.sid)+'"'+(x.drv===p.sid?" selected":"")+'>'+E(B("Driver: ","ഡ്രൈവർ: ")+p.name)+(p.active?"":" (off)")+'</option>'; }).join("")+'</select>'+
   '<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamOEdit(\''+E(r.id)+'\')">'+E(B("Change","തിരുത്തുക"))+'</button>';
  h+='<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamCopy(\''+E(r.id)+'\')"'+(cp?' disabled':'')+'>'+E(cp?B("✓ In my enquiries","✓ എന്റെ എൻക്വയറിയിൽ"):B("Copy to my enquiries","എന്റെ എൻക്വയറിയിലേക്ക്"))+'</button>'+
   '<button style="padding:6px 10px;font-size:12.5px;color:#a12d2d" onclick="tcTeamCancel(\''+E(r.id)+'\')">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>';
 }
 return h+'</div>';
}
window.tcTeamBook=function(noFetch){
 var draw=function(){
  var b=obook()||{seen:0}, S=ostate(), list=S.list.filter(function(r){ return r.k===otab; }).sort(function(a,c){ return String(c.d||"").localeCompare(String(a.d||""))||(c.at||0)-(a.at||0); });
  var seen=b.seen||0, q=oqueue().length;
  modal('<h3 id="tcTeamOTop" style="margin:0 0 4px">'+E(B("Team - office staff & drivers","ടീം - ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും"))+'</h3>'+ownerTabs("book")+
   '<div style="display:flex;gap:6px;margin:0 0 6px"><button class="'+(otab==="b"?"primary":"")+'" style="flex:1;padding:7px;font-size:13px" onclick="tcTeamOTab(\'b\')">'+E(B("Bookings","ബുക്കിംഗുകൾ"))+'</button><button class="'+(otab==="q"?"primary":"")+'" style="flex:1;padding:7px;font-size:13px" onclick="tcTeamOTab(\'q\')">'+E(B("Enquiries","എൻക്വയറികൾ"))+'</button><button style="padding:7px 10px" onclick="tcTeamBook()">⟳</button></div>'+
   (q?'<div style="color:#b26a00;font-size:12.5px">'+E(B(q+" not sent yet",q+" അയക്കാനുണ്ട്"))+'</div>':'')+
   '<button class="primary" style="width:100%" onclick="tcTeamONew(\''+otab+'\')">+ '+E(otab==="b"?B("New booking (give to a driver)","പുതിയ ബുക്കിംഗ് (ഡ്രൈവർക്ക് ഏൽപ്പിക്കാൻ)"):B("New enquiry","പുതിയ എൻക്വയറി"))+'</button>'+
   (list.length?list.slice(0,80).map(function(r){ return ocard(r,S.kids[r.id],seen); }).join(""):'<p class="muted" style="font-size:13px">'+E(B("Nothing yet. What your office staff and drivers enter comes here.","ഇതുവരെ ഒന്നുമില്ല. ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും ചേർക്കുന്നവ ഇവിടെ വരും."))+'</p>')+
   '<div class="actions" style="margin-top:10px"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>');
  /* everything shown now counts as seen */
  var bb=obook(); if(bb){ var mx=0; bb.rows.forEach(function(r){ if(r.seq>mx) mx=r.seq; }); bb.seen=mx; try{ localStorage.setItem(OBK,JSON.stringify(bb)); }catch(e){} }
 };
 if(!people().length&&!noFetch){ api("staff_list").then(function(x){ if(x.j.ok) try{ localStorage.setItem("tc_team_people",JSON.stringify({m:me(),list:(x.j.staff||[]).map(function(p){ return {sid:p.sid,name:p.name,role:p.role,active:p.active}; })})); }catch(e){} }); }
 draw();
 if(!noFetch) oflush().then(opull).then(function(){ if(document.getElementById("tcTeamOTop")) draw(); });
};
window.tcTeamOTab=function(k){ otab=k; window.tcTeamBook(true); };
window.tcTeamGive=function(id,sid){ oadd("u","",{ref:id,f:{drv:sid||""}}); say(sid?B("Given to "+pname(sid),pname(sid)+"-ന് ഏൽപ്പിച്ചു"):B("No driver now","ഇപ്പോൾ ഡ്രൈവർ ഇല്ല")); };
window.tcTeamCancel=function(id){
 if(!confirm(B("Cancel this? It stays in the book, marked cancelled, and the driver sees it cancelled.","ഇത് റദ്ദാക്കട്ടേ? ബുക്കിൽ 'റദ്ദാക്കി' എന്ന അടയാളത്തോടെ നിലനിൽക്കും, ഡ്രൈവർക്കും അങ്ങനെ കാണും."))) return;
 oadd("c","",{ref:id});
};
/* into the owner's own Enquiries (his phone's book) - a normal new enquiry he can quote, book and bill as always */
window.tcTeamCopy=function(id){
 var r=ostate().list.filter(function(x){ return x.id===id; })[0]; if(!r) return;
 if(typeof db!=="object"||!db||!Array.isArray(db.enquiries)||typeof save!=="function"){ say(B("Open the app's Enquiries once, then try again","ആപ്പിലെ Enquiries ഒരിക്കൽ തുറന്ന ശേഷം വീണ്ടും ശ്രമിക്കുക")); return; }
 var x=r.x, c=copied(); if(c[id]){ say(B("Already in your enquiries","ഇതിനകം എൻക്വയറിയിൽ ഉണ്ട്")); return; }
 db.enquiries.unshift({id:(crypto.randomUUID?crypto.randomUUID():rid("e")),name:x.cn||"",mobile:x.cm||"",pickup:x.fr||"",dest:x.to||"",type:"local",date:r.d||"",entryDate:today(),status:"new",created:new Date().toISOString(),
  notes:[x.vh?("Vehicle: "+x.vh):"",x.pax?("People: "+x.pax):"",x.amt!=null?("Amount: "+x.amt):"",x.adv!=null?("Advance: "+x.adv):"",x.nt||"",(r.by!=="owner"?"From team: "+(r.bn||pname(r.by)):"")].filter(Boolean).join(" · "),teamRef:id});
 save(); c[id]=1; try{ localStorage.setItem("tc_team_copied",JSON.stringify(c)); }catch(e){}
 say(B("Added to your Enquiries","നിങ്ങളുടെ എൻക്വയറിയിൽ ചേർത്തു")); window.tcTeamBook(true);
};
window.tcTeamONew=function(k,edit){
 var r=edit||{x:{},d:k==="b"?today():""}, x=r.x, drivers=people().filter(function(p){ return p.role==="driver"&&p.active; });
 modal('<h3 style="margin:0 0 6px">'+E(edit?B("Change","തിരുത്തുക"):(k==="b"?B("New booking","പുതിയ ബുക്കിംഗ്"):B("New enquiry","പുതിയ എൻക്വയറി")))+'</h3>'+
  field("tfCn",B("Customer name","കസ്റ്റമറുടെ പേര്"),"text",x.cn,'maxlength="60"')+field("tfCm",B("Customer mobile","കസ്റ്റമറുടെ നമ്പർ"),"tel",x.cm,'inputmode="tel" maxlength="15"')+
  '<div style="display:flex;gap:8px">'+field("tfD",B("Date","തീയതി"),"date",r.d)+field("tfTm",B("Time","സമയം"),"time",x.tm)+'</div>'+
  '<div style="display:flex;gap:8px">'+field("tfFr",B("From","എവിടെ നിന്ന്"),"text",x.fr,'maxlength="60"')+field("tfTo",B("To","എവിടേക്ക്"),"text",x.to,'maxlength="60"')+'</div>'+
  '<div style="display:flex;gap:8px">'+field("tfVh",B("Vehicle","വാഹനം"),"text",x.vh,'maxlength="40"')+field("tfPax",B("People","ആളുകൾ"),"number",x.pax,'min="0"')+'</div>'+
  '<div style="display:flex;gap:8px">'+field("tfAmt",B("Amount (Rs)","തുക (രൂ)"),"number",x.amt,'min="0"')+(k==="b"?field("tfAdv",B("Advance (Rs)","അഡ്വാൻസ് (രൂ)"),"number",x.adv,'min="0"'):"")+'</div>'+
  (k==="b"?'<div style="display:flex;gap:8px">'+field("tfCol",B("Driver collects (Rs)","ഡ്രൈവർ വാങ്ങേണ്ടത് (രൂ)"),"number",x.col,'min="0"')+
   (edit?'':'<label style="margin-bottom:8px">'+E(B("Driver","ഡ്രൈവർ"))+'<select id="tfDrv"><option value="">'+E(B("later","പിന്നീട്"))+'</option>'+drivers.map(function(p){ return '<option value="'+E(p.sid)+'">'+E(p.name)+'</option>'; }).join("")+'</select></label>')+'</div>'+
   '<p class="muted" style="font-size:11.5px;margin:0 0 6px">'+E(B("The driver sees only 'Driver collects', never the amount or the advance.","ഡ്രൈവർ 'വാങ്ങേണ്ടത്' മാത്രമേ കാണൂ, തുകയോ അഡ്വാൻസോ കാണില്ല."))+'</p>':'')+
  field("tfNt",B("Note (the team sees it)","കുറിപ്പ് (ടീം കാണും)"),"text",x.nt,'maxlength="200"')+
  '<div class="actions"><button onclick="tcTeamBook(true)">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamONewGo(\''+k+'\''+(edit?',\''+E(edit.id)+'\'':'')+')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button></div>');
};
window.tcTeamONewGo=function(k,editId){
 var x={cn:v("tfCn"),cm:v("tfCm").replace(/[^0-9+]/g,""),tm:v("tfTm"),fr:v("tfFr"),to:v("tfTo"),vh:v("tfVh"),pax:num(v("tfPax")),amt:num(v("tfAmt")),nt:v("tfNt")};
 if(k==="b"){ x.adv=num(v("tfAdv")); x.col=num(v("tfCol")); if(!editId){ var dr=v("tfDrv"); if(dr) x.drv=dr; } }
 Object.keys(x).forEach(function(key){ if(x[key]===""||x[key]==null) delete x[key]; });
 if(!x.cn&&!x.cm){ say(B("Give the customer's name or number","കസ്റ്റമറുടെ പേരോ നമ്പറോ നൽകുക")); return; }
 var d=v("tfD"); if(d&&!/^\d{4}-\d{2}-\d{2}$/.test(d)) d="";
 otab=k;
 if(editId){ x.d=d; oadd("u","",{ref:editId,f:x}); } else oadd(k,d,x);
 say(B("Saved","സേവ് ചെയ്തു")); window.tcTeamBook(true);
};
window.tcTeamOEdit=function(id){ var r=ostate().list.filter(function(x){ return x.id===id; })[0]; if(r) window.tcTeamONew(r.k,r); };
/* owner with a team: once after the app opens, a short note when the team entered something new */
setTimeout(function(){
 try{
  if(!isVehOwner()||!people().length) return;
  var before=(obook()||{}).seen||0;
  oflush().then(opull).then(function(){
   var b=obook(); if(!b) return;
   var n=b.rows.filter(function(r){ return r.seq>before&&r.by!=="owner"; }).length;
   if(n) say(B("Team: "+n+" new entr"+(n>1?"ies":"y")+" - Menu → Team → Team book","ടീം: "+n+" പുതിയ എൻട്രി - Menu → ടീം → ടീം ബുക്ക്"));
  });
 }catch(e){}
},12000);

/* =========================== STAFF SIDE =========================== */
function T(){ try{ var t=JSON.parse(localStorage.getItem("tc_team")||"null"), u=user(); return t&&u&&String(t.me)===String(u.mobile)?t:null; }catch(e){ return null; } }
function sapi(action,body){   /* a staff call: the server finds the staff row from this phone + header X-TC-Team */
 var t=T(); if(!t) return Promise.resolve({s:0,j:{ok:false,error:"no_team"}});
 return fetch("/api/team?action="+action,{method:"POST",headers:{"content-type":"application/json","X-TC-Team":t.owner},body:JSON.stringify(body||{})})
  .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j||{}}; },function(){ return {s:r.status,j:{}}; }); },function(){ return {s:0,j:{ok:false,error:"network"}}; });
}
var BK="tc_team_book", QK="tc_team_q";
function book(){ try{ var b=JSON.parse(localStorage.getItem(BK)||"null"), t=T(); return b&&t&&b.owner===t.owner&&b.sid===t.sid?b:null; }catch(e){ return null; } }
function saveBook(b){ try{ localStorage.setItem(BK,JSON.stringify(b)); }catch(e){} }
function queue(){ try{ var q=JSON.parse(localStorage.getItem(QK)||"[]"); return Array.isArray(q)?q:[]; }catch(e){ return []; } }
function saveQueue(q){ try{ localStorage.setItem(QK,JSON.stringify(q)); }catch(e){} }
function rid(p){ var a=new Uint8Array(4); crypto.getRandomValues(a); return p+Date.now().toString(36)+[].map.call(a,function(b){ return ("0"+b.toString(16)).slice(-2); }).join(""); }
function today(){ var d=new Date(); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function num(v){ var n=parseFloat(String(v==null?"":v).replace(/[^0-9.]/g,"")); return isFinite(n)?n:null; }

/* new entry: into the queue first (kept on the phone until the server has it), then sent */
function addRec(k,d,x){
 var t=T(); if(!t) return;
 var r={id:rid(k),k:k,d:d||"",ts:new Date().toISOString(),x:x,owner:t.owner,sid:t.sid,by:t.sid,bn:t.name,mine:1,at:Date.now(),seq:0};
 var q=queue(); q.push(r); saveQueue(q);
 flush().then(function(){ var m=document.getElementById("modal"); if(document.getElementById("tcTeamTop")&&m&&!m.classList.contains("hidden")) window.tcTeamStaff(); });
 return r;
}
var flushing=false;
function flush(){
 var t=T(), q=queue().filter(function(r){ return t&&r.owner===t.owner&&r.sid===t.sid; });
 if(!q.length||flushing) return Promise.resolve();
 flushing=true;
 var part=q.slice(0,80);
 return sapi("push",{records:part.map(function(r){ return {id:r.id,k:r.k,d:r.d,ts:r.ts,x:r.x}; })}).then(function(x){
  flushing=false;
  if(!x.j.ok){ if(x.j.error==="plan_ended"||x.j.error==="staff_unknown") showGone(x.j.error); return; }
  /* sent: saved, already there, or refused for good (not allowed) - take them out of the queue; refused ones are told */
  if(x.j.rejected) say(B(x.j.rejected+" entry(ies) not accepted (time to change is over, or not allowed)",x.j.rejected+" എൻട്രി സ്വീകരിച്ചില്ല (തിരുത്താനുള്ള സമയം കഴിഞ്ഞു, അല്ലെങ്കിൽ അനുവാദമില്ല)"));
  var sent={}; part.forEach(function(r){ sent[r.id]=1; });
  /* the server has them: keep a local copy in the book (seq 0) until the next pull brings the server's row, so nothing disappears */
  var bk=book()||{owner:t.owner,sid:t.sid,since:0,rows:[]}, inb={}; bk.rows.forEach(function(r){ inb[r.id]=1; });
  part.forEach(function(r){ if(!inb[r.id]) bk.rows.push(Object.assign({},r,{seq:0,sent:1})); }); saveBook(bk);
  saveQueue(queue().filter(function(r){ return !sent[r.id]; }));
  return pull();
 },function(){ flushing=false; });
}
function pull(){
 var t=T(); if(!t) return Promise.resolve();
 var b=book()||{owner:t.owner,sid:t.sid,since:0,rows:[]};
 return sapi("pull",{since:b.since}).then(function(x){
  if(!x.j.ok){ if(x.j.error==="plan_ended"||x.j.error==="staff_unknown") showGone(x.j.error); return; }
  var at={}; b.rows.forEach(function(r,i){ at[r.id]=i; });
  (x.j.rows||[]).forEach(function(r){ if(at[r.id]==null){ at[r.id]=b.rows.length; b.rows.push(r); } else if(!b.rows[at[r.id]].seq) b.rows[at[r.id]]=r; });
  b.since=x.j.next||b.since; b.edit_min=x.j.edit_min||15; saveBook(b);
  if(x.j.more) return pull();
 });
}
function showGone(err){
 /* 2026-12-04 (owner): a person taken out of the team must not keep the owner's book on his phone - the cached copy (customers, bookings)
    and the team link are removed at once; entries he typed that never reached the server stay in the queue (sent if he is added again). */
 if(err==="staff_unknown"){ try{ localStorage.removeItem(BK); localStorage.removeItem("tc_team"); }catch(e){} }
 modal('<h3 style="margin:0 0 6px">'+E(B("Team","ടീം"))+'</h3><p>'+E(err==="plan_ended"?B("The team is paused - the owner's plan has ended. Everything you entered is kept.","ടീം താൽക്കാലികമായി നിർത്തി - ഉടമയുടെ പ്ലാൻ കഴിഞ്ഞു. നിങ്ങൾ ചേർത്തതെല്ലാം സുരക്ഷിതമാണ്."):B("This phone is no longer in the team (the owner switched it off or made a new code).","ഈ ഫോൺ ഇപ്പോൾ ടീമിൽ ഇല്ല (ഉടമ ഓഫാക്കി, അല്ലെങ്കിൽ പുതിയ കോഡ് ഉണ്ടാക്കി)."))+'</p><div class="actions"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>');
}
/* the records as they are now: changes (u) applied in order, cancels marked, entries of a trip grouped under it */
function state(){
 var b=book(); return stateFrom((b?b.rows:[]).concat(queue().filter(function(r){ var t=T(); return t&&r.owner===t.owner&&r.sid===t.sid; })));
}
function stateFrom(rows){
 rows=rows.slice();
 rows.sort(function(a,c){ return (a.seq||9e15)-(c.seq||9e15)||(a.at||0)-(c.at||0); });
 var by={}, kids={}, out=[];
 rows.forEach(function(r){
  if(r.k==="q"||r.k==="b"){ by[r.id]={id:r.id,k:r.k,d:r.d,x:Object.assign({},r.x),by:r.by,bn:r.bn,at:r.at,seq:r.seq,sent:r.sent,cancel:false}; out.push(by[r.id]); }
 });
 rows.forEach(function(r){
  var ref=r.x&&r.x.ref; if(!ref) return;
  if(r.k==="u"){ if(by[ref]){ var f=Object.assign({},r.x.f||{}); if(f.d){ by[ref].d=f.d; } delete f.d; Object.assign(by[ref].x,f); } else { /* change of a km / expense / money entry */ (kids[ref+"#u"]=kids[ref+"#u"]||[]).push(r); } }
  else if(r.k==="c"){ if(by[ref]) by[ref].cancel=true; }
  else { var e={id:r.id,k:r.k,x:Object.assign({},r.x),by:r.by,bn:r.bn,at:r.at,seq:r.seq,sent:r.sent}; (kids[ref]=kids[ref]||[]).push(e); }
 });
 Object.keys(kids).forEach(function(k){ if(k.indexOf("#u")<0) kids[k].forEach(function(e){ (kids[e.id+"#u"]||[]).forEach(function(u){ Object.assign(e.x,u.x.f||{}); }); }); });
 return {list:out,kids:kids};
}
function canEdit(rec){ var t=T(), b=book(); return t&&rec.by===t.sid&&(Date.now()-(rec.at||Date.now()))<((b&&b.edit_min)||15)*60000; }

var timer=null;
window.tcTeamJoin=function(){
 var t=T();
 if(t){ window.tcTeamStaff(); return; }
 modal('<h3 style="margin:0 0 6px">'+E(B("Join a team","ടീമിൽ ചേരുക"))+'</h3>'+
  '<p class="muted" style="font-size:13px">'+E(B("For office staff and drivers of a taxi / travel business. Ask the owner for a join code.","ടാക്സി / ട്രാവൽ ബിസിനസ്സിലെ ഓഫീസ് സ്റ്റാഫിനും ഡ്രൈവർമാർക്കും. ഉടമയോട് ജോയിൻ കോഡ് ചോദിക്കുക."))+'</p>'+
  '<label>'+E(B("Owner's mobile number","ഉടമയുടെ മൊബൈൽ നമ്പർ"))+'<input id="tcTjO" type="tel" inputmode="numeric" maxlength="13"></label>'+
  '<label>'+E(B("6-digit code","6 അക്ക കോഡ്"))+'<input id="tcTjC" type="tel" inputmode="numeric" maxlength="6" style="letter-spacing:4px;font-size:20px"></label>'+
  '<div id="tcTjErr" style="color:#a12d2d;font-size:13px;min-height:18px"></div>'+
  '<div class="actions"><button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamJoinGo()">'+E(B("Join","ചേരുക"))+'</button></div>');
};
window.tcTeamJoinGo=function(){
 var o=((document.getElementById("tcTjO")||{}).value||"").replace(/\D/g,"").slice(-10), c=((document.getElementById("tcTjC")||{}).value||"").replace(/\D/g,""), err=document.getElementById("tcTjErr");
 if(o.length!==10||c.length!==6){ err.textContent=B("Type the owner's 10-digit number and the 6-digit code","ഉടമയുടെ 10 അക്ക നമ്പറും 6 അക്ക കോഡും നൽകുക"); return; }
 err.textContent=B("Joining…","ചേരുന്നു…");
 api("join",{owner:o,code:c}).then(function(x){
  if(!x.j.ok){ err.textContent=x.j.error==="slow_down"?B("Too many tries - wait 15 minutes","പലതവണ ശ്രമിച്ചു - 15 മിനിറ്റ് കഴിഞ്ഞ് ശ്രമിക്കുക"):x.j.error==="plan_ended"?B("The owner's plan does not include a team now","ഉടമയുടെ പ്ലാനിൽ ഇപ്പോൾ ടീം ഇല്ല"):B("The number or the code is not right (a code works once, for 24 hours)","നമ്പറോ കോഡോ ശരിയല്ല (കോഡ് ഒരു തവണ, 24 മണിക്കൂർ മാത്രം)"); return; }
  var u=user()||{};
  try{ localStorage.setItem("tc_team",JSON.stringify({owner:x.j.owner,owner_name:x.j.owner_name||"",sid:x.j.sid,name:x.j.name,role:x.j.role,me:String(u.mobile)})); localStorage.removeItem(BK); }catch(e){}
  say(B("You are in the team as "+x.j.name,x.j.name+" ആയി ടീമിൽ ചേർന്നു"));
  pull().then(window.tcTeamStaff);
 });
};
window.tcTeamLeave=function(){
 var t=T(); if(!t) return;
 if(queue().length&&!confirm(B("Some entries are not sent yet (no internet). Leave anyway? They stay on this phone and are sent if you join again.","ചില എൻട്രികൾ ഇതുവരെ അയച്ചിട്ടില്ല (ഇന്റർനെറ്റ് ഇല്ല). എന്നാലും ഒഴിവാകട്ടെ? അവ ഈ ഫോണിൽ ഉണ്ടാകും, വീണ്ടും ചേർന്നാൽ അയക്കും."))) return;
 if(!confirm(B("Leave the team on this phone?","ഈ ഫോണിൽ ടീമിൽ നിന്ന് ഒഴിവാകട്ടെ?"))) return;
 try{ localStorage.removeItem("tc_team"); localStorage.removeItem(BK); }catch(e){}
 closeModal(); say(B("Left the team","ടീമിൽ നിന്ന് ഒഴിവായി"));
};

var tab="";
function fmtD(d){ if(!d) return ""; var p=d.split("-"); return p.length===3?p[2]+"-"+p[1]+"-"+p[0]:d; }
function money(v){ var n=num(v); return n==null?"":"₹"+n.toLocaleString("en-IN"); }
function telLink(m){ m=String(m||"").replace(/[^0-9+]/g,""); return m?'<a href="tel:'+E(m)+'" style="font-weight:700;color:#0b7a4b">📞 '+E(m)+'</a>':""; }
var XT={fuel:B("Fuel","ഇന്ധനം"),toll:B("Toll","ടോൾ"),parking:B("Parking","പാർക്കിംഗ്"),bata:B("Bata / food","ബാറ്റ / ഭക്ഷണം"),other:B("Other","മറ്റുള്ളവ")};
function kidLine(e){
 var x=e.x, t="";
 if(e.k==="k") t="🛣 "+B("Km","KM")+": "+(x.s!=null?x.s:"-")+" → "+(x.e!=null?x.e:"-")+(num(x.s)!=null&&num(x.e)!=null?" ("+(num(x.e)-num(x.s))+" km)":"");
 if(e.k==="x") t="⛽ "+(XT[x.t]||x.t||"")+" "+money(x.a)+(x.nt?" · "+x.nt:"");
 if(e.k==="p") t="💰 "+B("Collected","വാങ്ങിയത്")+" "+money(x.a)+" "+(x.m==="upi"?"UPI":B("cash","ക്യാഷ്"));
 var mine=canEdit(e);
 return '<div style="font-size:13px;padding:3px 0;display:flex;gap:6px;align-items:center"><span style="flex:1">'+E(t)+(e.bn?' <span class="muted" style="font-size:11.5px">· '+E(e.bn)+'</span>':'')+(e.seq||e.sent?'':' <span style="color:#b26a00;font-size:11px">('+E(B("not sent yet","അയച്ചിട്ടില്ല"))+')</span>')+'</span>'+
  (mine?'<button style="padding:3px 8px;font-size:12px" onclick="tcTeamEdit(\''+E(e.id)+'\')">'+E(B("Change","തിരുത്തുക"))+'</button>':'')+'</div>';
}
function card(r,kids){
 var x=r.x, t=T();
 var head='<b>'+E(fmtD(r.d)||"")+(x.tm?" "+E(x.tm):"")+'</b> '+(r.cancel?'<span style="color:#a12d2d;font-weight:700">'+E(B("CANCELLED","റദ്ദാക്കി"))+'</span>':'');
 var route=[x.fr,x.to].filter(Boolean).join(" → ");
 var h='<div style="border:1px solid #e3eef3;border-radius:12px;padding:10px;margin:8px 0;'+(r.cancel?'opacity:.55':'')+'">'+
  '<div style="display:flex;justify-content:space-between;gap:8px"><div>'+head+'<div style="font-weight:700">'+E(x.cn||B("(no name)","(പേരില്ല)"))+'</div>'+(route?'<div style="font-size:13px">'+E(route)+'</div>':'')+
  '<div style="font-size:12.5px;color:#5d6d7a">'+E([x.vh,x.pax?(x.pax+" "+B("people","പേർ")):""].filter(Boolean).join(" · "))+'</div></div>'+
  '<div style="text-align:right;font-size:13px">'+(x.amt!=null?'<div>'+E(money(x.amt))+'</div>':'')+(x.col!=null?'<div style="color:#0b7a4b;font-weight:700">'+E(B("Collect ","വാങ്ങേണ്ടത് ")+money(x.col))+'</div>':'')+'</div></div>'+
  (x.cm?'<div style="margin-top:4px">'+telLink(x.cm)+'</div>':'')+(x.nt?'<div style="font-size:12.5px;margin-top:3px">'+E(x.nt)+'</div>':'')+
  '<div class="muted" style="font-size:11.5px;margin-top:2px">'+E(B("By ","ചേർത്തത്: ")+(r.by==="owner"?B("owner","ഉടമ"):(r.bn||"")))+(r.seq||r.sent?'':' · <span style="color:#b26a00">'+E(B("not sent yet","അയച്ചിട്ടില്ല"))+'</span>')+'</div>'+
  (kids||[]).map(kidLine).join("");
 if(!r.cancel&&r.k==="b"){
  h+='<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">'+
   (t.role==="driver"?'<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamKm(\''+E(r.id)+'\')">🛣 '+E(B("Km","KM"))+'</button>':'')+
   '<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamExp(\''+E(r.id)+'\')">⛽ '+E(B("Expense","ചെലവ്"))+'</button>'+
   '<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamPay(\''+E(r.id)+'\')">💰 '+E(t.role==="driver"?B("Collected","വാങ്ങിയത്"):B("Money received","കിട്ടിയ പണം"))+'</button>'+
   (canEdit(r)?'<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamEdit(\''+E(r.id)+'\')">'+E(B("Change","തിരുത്തുക"))+'</button>':'')+'</div>';
 } else if(!r.cancel&&canEdit(r)) h+='<div style="margin-top:6px"><button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamEdit(\''+E(r.id)+'\')">'+E(B("Change","തിരുത്തുക"))+'</button></div>';
 return h+'</div>';
}
window.tcTeamStaff=function(){
 var t=T(); if(!t){ window.tcTeamJoin(); return; }
 var S=state(), list=S.list.slice().sort(function(a,c){ return String(c.d||"").localeCompare(String(a.d||""))||(c.at||0)-(a.at||0); });
 if(!tab) tab=t.role==="driver"?"b":"b";
 var shown=list.filter(function(r){ return r.k===tab; });
 var up=list.filter(function(r){ return r.k==="b"&&!r.cancel&&String(r.d||"")>=today(); }), old=shown.filter(function(r){ return !(r.k==="b"&&!r.cancel&&String(r.d||"")>=today()); });
 var q=queue().length;
 var body=t.role==="driver"?
  ((up.length?'<div style="font-weight:800;font-size:12px;color:#0b6b78;margin-top:6px">'+E(B("MY TRIPS - TODAY & COMING","എന്റെ ട്രിപ്പുകൾ - ഇന്നും വരുന്നവയും"))+'</div>'+up.reverse().map(function(r){ return card(r,S.kids[r.id]); }).join(""):'<p class="muted" style="font-size:13px">'+E(B("No trips given to you yet. The owner gives trips to drivers.","ഇതുവരെ ട്രിപ്പ് ഏൽപ്പിച്ചിട്ടില്ല. ഉടമയാണ് ഡ്രൈവർമാർക്ക് ട്രിപ്പ് ഏൽപ്പിക്കുന്നത്."))+'</p>')+
   (old.length?'<div style="font-weight:800;font-size:12px;color:#6a7a87;margin-top:10px">'+E(B("EARLIER","മുമ്പത്തേത്"))+'</div>'+old.slice(0,30).map(function(r){ return card(r,S.kids[r.id]); }).join(""):""))
  :('<div style="display:flex;gap:6px;margin:6px 0"><button class="'+(tab==="b"?"primary":"")+'" style="flex:1;padding:8px" onclick="tcTeamTab(\'b\')">'+E(B("Bookings","ബുക്കിംഗുകൾ"))+'</button><button class="'+(tab==="q"?"primary":"")+'" style="flex:1;padding:8px" onclick="tcTeamTab(\'q\')">'+E(B("Enquiries","എൻക്വയറികൾ"))+'</button></div>'+
   '<button class="primary" style="width:100%;margin-bottom:4px" onclick="tcTeamNew(\''+tab+'\')">+ '+E(tab==="b"?B("New booking","പുതിയ ബുക്കിംഗ്"):B("New enquiry","പുതിയ എൻക്വയറി"))+'</button>'+
   (shown.length?shown.slice(0,60).map(function(r){ return card(r,S.kids[r.id]); }).join(""):'<p class="muted" style="font-size:13px">'+E(B("Nothing yet.","ഇതുവരെ ഒന്നുമില്ല."))+'</p>'));
 modal('<div id="tcTeamTop" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div><h3 style="margin:0">'+E(t.owner_name||B("Team","ടീം"))+'</h3>'+
  '<div class="muted" style="font-size:12.5px">'+E(t.name+" · "+(t.role==="driver"?B("Driver","ഡ്രൈവർ"):B("Office","ഓഫീസ്")))+(q?' · <span style="color:#b26a00">'+E(B(q+" not sent yet",q+" അയക്കാനുണ്ട്"))+'</span>':'')+'</div></div>'+
  '<button style="padding:6px 10px;font-size:12.5px" onclick="tcTeamRefresh()">⟳</button></div>'+body+
  '<div class="actions" style="margin-top:10px"><button onclick="tcTeamLeave()" style="color:#a12d2d">'+E(B("Leave team","ടീം ഒഴിവാക്കുക"))+'</button><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>');
 clearInterval(timer);
 timer=setInterval(function(){   /* while the team screen is open: new entries every minute */
  var m=document.getElementById("modal"); if(!m||m.classList.contains("hidden")||!document.getElementById("tcTeamTop")){ clearInterval(timer); return; }
  flush().then(pull).then(function(){ if(document.getElementById("tcTeamTop")&&!document.getElementById("modal").classList.contains("hidden")) window.tcTeamStaff(); });
 },60000);
};
window.tcTeamTab=function(k){ tab=k; window.tcTeamStaff(); };
window.tcTeamRefresh=function(){ say(B("Updating…","പുതുക്കുന്നു…")); flush().then(pull).then(window.tcTeamStaff); };

/* forms */
function field(id,label,type,val,extra){ return '<label style="margin-bottom:8px">'+E(label)+'<input id="'+id+'" type="'+(type||"text")+'" value="'+E(val==null?"":val)+'" '+(extra||"")+'></label>'; }
function v(id){ return ((document.getElementById(id)||{}).value||"").trim(); }
window.tcTeamNew=function(k,edit){
 var r=edit||{x:{},d:k==="b"?today():""}, x=r.x;
 modal('<h3 style="margin:0 0 6px">'+E(edit?B("Change","തിരുത്തുക"):(k==="b"?B("New booking","പുതിയ ബുക്കിംഗ്"):B("New enquiry","പുതിയ എൻക്വയറി")))+'</h3>'+
  field("tfCn",B("Customer name","കസ്റ്റമറുടെ പേര്"),"text",x.cn,'maxlength="60"')+
  field("tfCm",B("Customer mobile","കസ്റ്റമറുടെ നമ്പർ"),"tel",x.cm,'inputmode="tel" maxlength="15"')+
  '<div style="display:flex;gap:8px">'+field("tfD",B("Date","തീയതി"),"date",r.d)+field("tfTm",B("Time","സമയം"),"time",x.tm)+'</div>'+
  '<div style="display:flex;gap:8px">'+field("tfFr",B("From","എവിടെ നിന്ന്"),"text",x.fr,'maxlength="60"')+field("tfTo",B("To","എവിടേക്ക്"),"text",x.to,'maxlength="60"')+'</div>'+
  '<div style="display:flex;gap:8px">'+field("tfVh",B("Vehicle","വാഹനം"),"text",x.vh,'maxlength="40"')+field("tfPax",B("People","ആളുകൾ"),"number",x.pax,'min="0"')+'</div>'+
  '<div style="display:flex;gap:8px">'+field("tfAmt",B("Amount (Rs)","തുക (രൂ)"),"number",x.amt,'min="0"')+(k==="b"?field("tfAdv",B("Advance (Rs)","അഡ്വാൻസ് (രൂ)"),"number",x.adv,'min="0"'):"")+'</div>'+
  field("tfNt",B("Note","കുറിപ്പ്"),"text",x.nt,'maxlength="200"')+
  '<div class="actions"><button onclick="tcTeamStaff()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamNewGo(\''+k+'\''+(edit?',\''+E(edit.id)+'\'':'')+')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button></div>');
};
window.tcTeamNewGo=function(k,editId){
 var x={cn:v("tfCn"),cm:v("tfCm").replace(/[^0-9+]/g,""),tm:v("tfTm"),fr:v("tfFr"),to:v("tfTo"),vh:v("tfVh"),pax:num(v("tfPax")),amt:num(v("tfAmt")),nt:v("tfNt")};
 if(k==="b") x.adv=num(v("tfAdv"));
 Object.keys(x).forEach(function(key){ if(x[key]===""||x[key]==null) delete x[key]; });
 if(!x.cn&&!x.cm){ say(B("Give the customer's name or number","കസ്റ്റമറുടെ പേരോ നമ്പറോ നൽകുക")); return; }
 var d=v("tfD"); if(d&&!/^\d{4}-\d{2}-\d{2}$/.test(d)) d="";
 if(editId){ x.d=d; addRec("u","",{ref:editId,f:x}); } else addRec(k,d,x);
 say(B("Saved","സേവ് ചെയ്തു")); tab=k; window.tcTeamStaff();
};
window.tcTeamKm=function(ref){
 modal('<h3 style="margin:0 0 6px">🛣 '+E(B("Trip km","ട്രിപ്പ് KM"))+'</h3>'+field("tfS",B("Start km (meter)","തുടക്കത്തിലെ KM (മീറ്റർ)"),"number","",'min="0" inputmode="numeric"')+field("tfE",B("End km (meter) - add later if not yet","അവസാനത്തെ KM (മീറ്റർ) - ഇപ്പോൾ ഇല്ലെങ്കിൽ പിന്നീട്"),"number","",'min="0" inputmode="numeric"')+
  '<div class="actions"><button onclick="tcTeamStaff()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamKmGo(\''+E(ref)+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button></div>');
};
window.tcTeamKmGo=function(ref){
 var s=num(v("tfS")), e=num(v("tfE"));
 if(s==null&&e==null){ say(B("Type the km","KM ടൈപ്പ് ചെയ്യുക")); return; }
 if(s!=null&&e!=null&&e<s){ say(B("End km is less than start km","അവസാന KM തുടക്കത്തേക്കാൾ കുറവാണ്")); return; }
 var x={ref:ref}; if(s!=null) x.s=s; if(e!=null) x.e=e;
 addRec("k","",x); say(B("Saved","സേവ് ചെയ്തു")); window.tcTeamStaff();
};
window.tcTeamExp=function(ref){
 modal('<h3 style="margin:0 0 6px">⛽ '+E(B("Expense","ചെലവ്"))+'</h3>'+
  '<label style="margin-bottom:8px">'+E(B("Type","തരം"))+'<select id="tfT">'+Object.keys(XT).map(function(k){ return '<option value="'+k+'">'+E(XT[k])+'</option>'; }).join("")+'</select></label>'+
  field("tfA",B("Amount (Rs)","തുക (രൂ)"),"number","",'min="0" inputmode="decimal"')+field("tfN",B("Note","കുറിപ്പ്"),"text","",'maxlength="100"')+
  '<div class="actions"><button onclick="tcTeamStaff()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamExpGo(\''+E(ref)+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button></div>');
};
window.tcTeamExpGo=function(ref){
 var a=num(v("tfA")); if(a==null||a<=0){ say(B("Type the amount","തുക ടൈപ്പ് ചെയ്യുക")); return; }
 var x={ref:ref,t:v("tfT")||"other",a:a}, n=v("tfN"); if(n) x.nt=n;
 addRec("x","",x); say(B("Saved","സേവ് ചെയ്തു")); window.tcTeamStaff();
};
window.tcTeamPay=function(ref){
 modal('<h3 style="margin:0 0 6px">💰 '+E(B("Money","പണം"))+'</h3>'+field("tfA",B("Amount (Rs)","തുക (രൂ)"),"number","",'min="0" inputmode="decimal"')+
  '<label style="margin-bottom:8px">'+E(B("How","എങ്ങനെ"))+'<select id="tfM"><option value="cash">'+E(B("Cash","ക്യാഷ്"))+'</option><option value="upi">UPI</option></select></label>'+
  '<div class="actions"><button onclick="tcTeamStaff()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamPayGo(\''+E(ref)+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button></div>');
};
window.tcTeamPayGo=function(ref){
 var a=num(v("tfA")); if(a==null||a<=0){ say(B("Type the amount","തുക ടൈപ്പ് ചെയ്യുക")); return; }
 addRec("p","",{ref:ref,a:a,m:v("tfM")||"cash"}); say(B("Saved","സേവ് ചെയ്തു")); window.tcTeamStaff();
};
/* change an own entry (15 minutes): a booking / enquiry opens its form; km / expense / money a small form */
window.tcTeamEdit=function(id){
 var S=state(), r=S.list.filter(function(x){ return x.id===id; })[0];
 if(r){ if(!canEdit(r)){ say(B("The 15 minutes to change are over - ask the owner","തിരുത്താനുള്ള 15 മിനിറ്റ് കഴിഞ്ഞു - ഉടമയോട് പറയുക")); return; } window.tcTeamNew(r.k,r); return; }
 var e=null; Object.keys(S.kids).forEach(function(k){ (S.kids[k]||[]).forEach(function(x){ if(x.id===id) e=x; }); });
 if(!e||!canEdit(e)){ say(B("The 15 minutes to change are over - ask the owner","തിരുത്താനുള്ള 15 മിനിറ്റ് കഴിഞ്ഞു - ഉടമയോട് പറയുക")); return; }
 var f=e.k==="k"?field("teS",B("Start km","തുടക്ക KM"),"number",e.x.s)+field("teE",B("End km","അവസാന KM"),"number",e.x.e):field("teA",B("Amount (Rs)","തുക (രൂ)"),"number",e.x.a);
 modal('<h3 style="margin:0 0 6px">'+E(B("Change","തിരുത്തുക"))+'</h3>'+f+'<div class="actions"><button onclick="tcTeamStaff()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="primary" onclick="tcTeamEditGo(\''+E(id)+'\',\''+e.k+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button></div>');
};
window.tcTeamEditGo=function(id,k){
 var f={};
 if(k==="k"){ var s=num(v("teS")), e=num(v("teE")); if(s!=null) f.s=s; if(e!=null) f.e=e; if(s!=null&&e!=null&&e<s){ say(B("End km is less than start km","അവസാന KM തുടക്കത്തേക്കാൾ കുറവാണ്")); return; } }
 else { var a=num(v("teA")); if(a==null||a<=0){ say(B("Type the amount","തുക ടൈപ്പ് ചെയ്യുക")); return; } f.a=a; }
 addRec("u","",{ref:id,f:f}); say(B("Saved","സേവ് ചെയ്തു")); window.tcTeamStaff();
};
/* send what is waiting when the internet comes back, and when the app opens */
window.addEventListener("online",function(){ if(T()) flush(); });
setTimeout(function(){ if(T()&&queue().length) flush(); },4000);

/* customer home (customers have no Menu): "Join a team" / "Open team" link above the bottom links */
(function(){
 function place(){
  var u=user(); if(!u||u.role==="owner") return;
  var del=document.getElementById("tcDelLink"); if(!del||!del.parentNode) return;
  var el=document.getElementById("tcTeamLink"), t=T(), txt=t?("👥 "+B("Open team","ടീം തുറക്കുക")+(t.owner_name?" - "+t.owner_name:"")):("👥 "+B("Driver / office staff of a travels? Join a team","ഒരു ട്രാവൽസിലെ ഡ്രൈവർ / ഓഫീസ് സ്റ്റാഫ് ആണോ? ടീമിൽ ചേരുക"));
  if(!el){ el=document.createElement("div"); el.id="tcTeamLink"; el.style.cssText="text-align:center;margin:18px 0 0;font-size:13px;font-weight:700;color:#0b6b78;cursor:pointer"; el.onclick=function(){ T()?window.tcTeamStaff():window.tcTeamJoin(); }; }
  if(el.textContent!==txt) el.textContent=txt;
  if(el.nextSibling!==del) del.parentNode.insertBefore(el,del);
 }
 var tm=null, go=function(){ clearTimeout(tm); tm=setTimeout(function(){ try{ place(); }catch(e){} },250); };
 var st=function(){ var a=document.getElementById("app"); if(a&&window.MutationObserver) new MutationObserver(go).observe(a,{childList:true,subtree:true}); go(); };
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",st); else st();
})();

/* Menu: owners of a vehicle business get "Team - office staff & drivers"; everybody gets "Join a team" / "Open team" + "Leave team" */
var om=window.tcOpenMenu;
if(typeof om==="function") window.tcOpenMenu=function(){
 var r=om.apply(this,arguments);
 try{
  var body=document.getElementById("modalBody");
  if(user()&&body&&!body.querySelector("#tcTeamMenu")&&typeof tcMenuItem==="function"){
   var wrap=document.createElement("div"); wrap.id="tcTeamMenu";
   var ic='<circle cx="8" cy="8" r="3"></circle><circle cx="17" cy="9" r="2.5"></circle><path d="M2 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5"></path><path d="M14.5 15c.8-.4 1.6-.6 2.5-.6 2.7 0 5 1.6 5 4.6"></path>', t=T();
   wrap.innerHTML=(isVehOwner()?tcMenuItem(ic,B("Team - office staff & drivers","ടീം - ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും"),"closeModal();setTimeout(tcTeamOpen,300)"):"")+
    (t?tcMenuItem(ic,B("Open team","ടീം തുറക്കുക")+(t.owner_name?" - "+t.owner_name:""),"closeModal();setTimeout(function(){tcTeamRefresh()},300)"):tcMenuItem(ic,B("Join a team (driver / office staff)","ടീമിൽ ചേരുക (ഡ്രൈവർ / ഓഫീസ് സ്റ്റാഫ്)"),"closeModal();setTimeout(tcTeamJoin,300)"));
   var items=body.querySelectorAll('[onclick*="tcApplyUpdate"]'), at=items.length?items[0]:null;
   if(at&&at.parentNode) at.parentNode.insertBefore(wrap,at); else body.appendChild(wrap);
  }
 }catch(e){}
 return r;
};
})();

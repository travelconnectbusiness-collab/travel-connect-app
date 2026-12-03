/* ============================================================================
   tc-team.js  -  TEAM (office staff + drivers) for taxi / travel / auto / pickup businesses - OWNER side (2026-12-03, delivery 1)
   Menu > "Team - office staff & drivers" (only on a phone whose logged-in number has a vehicle business: tc_sos_veh from tc-regdocs.js).
   The owner adds a person (name + Office or Driver) and gets a one-time 6-digit join code (24 hours); "New code" makes another one
   (the old phone is unbound); a switch turns the person off / on at once; Remove takes the person out (his entries stay in the book).
   The plan decides how many: Premium 1 office + 4 drivers, Platinum 4 + 20 (admin can change; a bigger team is set by hand).
   Server: functions/api/team.js. The staff side (join, enquiry / booking entry, driver's trips, km, expenses, money) is delivery 2.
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
  modal('<h3 style="margin:0 0 4px">'+E(B("Team - office staff & drivers","ടീം - ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും"))+'</h3>'+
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

/* Menu: "Team - office staff & drivers" for vehicle-business owners */
var om=window.tcOpenMenu;
if(typeof om==="function") window.tcOpenMenu=function(){
 var r=om.apply(this,arguments);
 try{
  var body=document.getElementById("modalBody");
  if(isVehOwner()&&body&&!body.querySelector("#tcTeamMenu")&&typeof tcMenuItem==="function"){
   var wrap=document.createElement("div"); wrap.id="tcTeamMenu";
   wrap.innerHTML=tcMenuItem('<circle cx="8" cy="8" r="3"></circle><circle cx="17" cy="9" r="2.5"></circle><path d="M2 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5"></path><path d="M14.5 15c.8-.4 1.6-.6 2.5-.6 2.7 0 5 1.6 5 4.6"></path>',B("Team - office staff & drivers","ടീം - ഓഫീസ് സ്റ്റാഫും ഡ്രൈവർമാരും"),"closeModal();setTimeout(tcTeamOpen,300)");
   var items=body.querySelectorAll('[onclick*="tcApplyUpdate"]'), at=items.length?items[0]:null;
   if(at&&at.parentNode) at.parentNode.insertBefore(wrap,at); else body.appendChild(wrap);
  }
 }catch(e){}
 return r;
};
})();

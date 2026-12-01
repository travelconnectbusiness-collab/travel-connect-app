/* Admin "Download backup", "Request deletion of my data", and no Message button on the person's own listing (tc-admindata.js, loaded by tc-regdocs.js before tc-menu.js).
   Owner's Part 3 items (2026-10-19 list, built 2026-10-29). Server: functions/api/deletion.js and functions/api/admin_backup.js (routes in worker.js).
   1) REQUEST DELETION OF MY DATA - every login (business owner and customer): Menu entry for owners; a small link at the bottom of the customer home page
      (customers have no Menu button). A sheet explains, asks an optional reason, and POSTs /api/deletion?action=request. The app owner sees the list
      in Admin > "Data deletion requests", deletes the data by hand and taps Done. NOTHING is deleted automatically.
   2) ADMIN > "Download backup": asks /api/admin_backup table by table, page by page (200 rows), and saves ONE .json file
      {app, at, tables:{name:[rows]}, skipped:[names]}. Login codes, devices, push subscriptions and every token / hash / key column are never included.
   3) MESSAGE BUTTON: directory.js already hides it when the mobile number is the business's; this adds the business id (db.settings.myPartnerId),
      wrapping tcMessageButtonHtml (directory.js itself is not edited).
   Both admin rows are added to the Admin pop-up (tc-menu.js tcAdminHub) by a MutationObserver on #modalBody. */
(function(){
 if(window.__tcAdminData) return;
 window.__tcAdminData=1;
 var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
 var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
 var $=function(id){ return document.getElementById(id); };
 var say=function(m){ try{ toast(m); }catch(e){ alert(m); } };
 function tok(){ try{ return adminToken(); }catch(e){ return ""; } }
 function post(url,body){
  return fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; },function(){ return {s:r.status,j:{}}; }); });
 }
 function sessionEnded(){ try{ sessionStorage.removeItem("tc_admin_token"); }catch(e){} try{ closeModal(); }catch(e){} say(B("Admin session ended - open Admin again","അഡ്മിൻ സെഷൻ കഴിഞ്ഞു - വീണ്ടും അഡ്മിൻ തുറക്കുക")); }

 /* ---------- 3) no Message button on my own business ---------- */
 var omb=window.tcMessageButtonHtml;
 if(typeof omb==="function") window.tcMessageButtonHtml=function(partnerId){
  try{
   var mine=(typeof db!=="undefined"&&db&&db.settings)?db.settings.myPartnerId:null;
   if(partnerId!=null&&mine!=null&&String(partnerId)===String(mine)) return "";
  }catch(e){}
  return omb.apply(this,arguments);
 };

 /* ---------- 1) request deletion of my data ---------- */
 window.tcDelAsk=function(){
  var h='<h3 style="margin:0 0 8px">'+E(B("Request deletion of my data","എന്റെ ഡാറ്റ ഡിലീറ്റ് ചെയ്യാൻ അപേക്ഷ"))+'</h3>'+
   '<p class="muted" style="font-size:14px">'+E(B("You ask the app owner to delete your account and the data kept on the server. The owner checks and deletes it by hand - it is not instant, and it cannot be brought back. Your own phone is not touched: take a backup file of My Accounts first if you want to keep it.","നിങ്ങളുടെ അക്കൗണ്ടും സെർവറിൽ സൂക്ഷിച്ച ഡാറ്റയും ഡിലീറ്റ് ചെയ്യാൻ ആപ്പ് ഉടമയോട് അപേക്ഷിക്കുകയാണ്. ഉടമ പരിശോധിച്ച് കൈകൊണ്ട് ഡിലീറ്റ് ചെയ്യും - ഉടൻ നടക്കില്ല, ഡിലീറ്റ് ചെയ്താൽ തിരിച്ചെടുക്കാനും പറ്റില്ല. നിങ്ങളുടെ ഫോണിലെ ഡാറ്റ മാറില്ല: 'എന്റെ കണക്കുകൾ' സൂക്ഷിക്കണമെങ്കിൽ ആദ്യം ബാക്കപ്പ് ഫയൽ എടുക്കുക."))+'</p>'+
   '<label style="display:block;font-size:13px;font-weight:700;margin-top:8px">'+E(B("Reason (optional)","കാരണം (വേണമെങ്കിൽ)"))+'<input id="tcDelWhy" maxlength="200" style="width:100%;margin-top:4px"></label>'+
   '<div class="actions" style="margin-top:12px"><button id="tcDelBtn" style="background:#b03a2e;color:#fff" onclick="tcDelSend()">'+E(B("Send request","അപേക്ഷ അയക്കുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","വേണ്ട"))+'</button></div>';
  if(typeof modal==="function") modal(h);
 };
 window.tcDelSend=function(){
  var u=null; try{ u=getCurrentUser(); }catch(e){}
  var why=$("tcDelWhy")?String($("tcDelWhy").value||"").trim():"", btn=$("tcDelBtn");
  if(btn){ btn.disabled=true; btn.textContent="..."; }
  post("/api/deletion?action=request",{reason:why,name:(u&&u.name)||"",role:(u&&u.role)||""}).then(function(x){
   if(x.j&&x.j.ok){ closeModal(); say(x.j.already?B("Your request is already with the owner","നിങ്ങളുടെ അപേക്ഷ നേരത്തേ ഉടമയുടെ പക്കൽ ഉണ്ട്"):B("Request sent to the app owner","അപേക്ഷ ആപ്പ് ഉടമയ്ക്ക് അയച്ചു")); return; }
   if(btn){ btn.disabled=false; btn.textContent=B("Send request","അപേക്ഷ അയക്കുക"); }
   say(x.s===429?B("Too many tries - try later","കൂടുതൽ ശ്രമങ്ങൾ - പിന്നീട് നോക്കുക"):B("Could not send - check the internet and try again","അയക്കാൻ കഴിഞ്ഞില്ല - ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക"));
  },function(){
   if(btn){ btn.disabled=false; btn.textContent=B("Send request","അപേക്ഷ അയക്കുക"); }
   say(B("Could not send - check the internet and try again","അയക്കാൻ കഴിഞ്ഞില്ല - ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക"));
  });
 };
 /* Menu entry (business owners) */
 var om=window.tcOpenMenu;
 if(typeof om==="function") window.tcOpenMenu=function(){
  var r=om.apply(this,arguments);
  try{
   var body=$("modalBody");
   if(body&&!body.querySelector("#tcDelMenu")&&typeof tcMenuItem==="function"){
    var wrap=document.createElement("div"); wrap.id="tcDelMenu";
    wrap.innerHTML=tcMenuItem('<path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M6 6l1 14h10l1-14"></path>',B("Request deletion of my data","എന്റെ ഡാറ്റ ഡിലീറ്റ് ചെയ്യാൻ അപേക്ഷ"),"closeModal();setTimeout(tcDelAsk,420)",true);
    var items=body.querySelectorAll('[onclick*="tcApplyUpdate"]'), at=items.length?items[0]:null;
    if(at&&at.parentNode) at.parentNode.insertBefore(wrap,at); else body.appendChild(wrap);
   }
  }catch(e){}
  return r;
 };

 /* ---------- 2) admin: download backup + deletion requests ---------- */
 function stamp(){ var d=new Date(), p=function(n){ return (n<10?"0":"")+n; }; return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate()); }
 function saveFile(name,text){
  var blob=new Blob([text],{type:"application/json"}), a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download=name; a.style.display="none"; document.body.appendChild(a); a.click();
  setTimeout(function(){ try{ URL.revokeObjectURL(a.href); a.remove(); }catch(e){} },4000);
 }
 window.__tcAdmBkBusy=0;
 window.tcAdmBackup=async function(){
  if(window.__tcAdmBkBusy) return;
  var t=tok(); if(!t){ sessionEnded(); return; }
  window.__tcAdmBkBusy=1;
  var stat=function(s){ var e=$("tcAdmBkStat"); if(e) e.textContent=s; };
  try{
   stat(B("Reading the table list...","ടേബിൾ ലിസ്റ്റ് വായിക്കുന്നു..."));
   var x=await post("/api/admin_backup",{token:t});
   if(x.s===401){ sessionEnded(); return; }
   if(!x.j||!x.j.ok) throw new Error("list");
   var out={app:"travelconnect-backup",v:1,at:new Date().toISOString(),tables:{},skipped:[]}, n=0;
   for(var i=0;i<x.j.tables.length;i++){
    var tb=x.j.tables[i];
    if(tb.skipped){ out.skipped.push(tb.name); continue; }
    var rows=[], off=0, guard=0;
    while(off!==null&&guard++<2000){
     stat(tb.name+" ("+(i+1)+"/"+x.j.tables.length+") "+rows.length+"/"+tb.rows);
     var p=await post("/api/admin_backup",{token:t,table:tb.name,offset:off});
     if(p.s===401){ sessionEnded(); return; }
     if(!p.j||!p.j.ok) throw new Error("page");
     rows=rows.concat(p.j.rows||[]); off=p.j.next==null?null:p.j.next;
    }
    out.tables[tb.name]=rows; n+=rows.length;
   }
   saveFile("travelconnect-backup-"+stamp()+".json",JSON.stringify(out));
   stat(B("Done - "+n+" rows in the file. Keep it safe: it has your users' details.","കഴിഞ്ഞു - ഫയലിൽ "+n+" വരികൾ. സൂക്ഷിച്ച് വയ്ക്കുക: ഉപയോക്താക്കളുടെ വിവരങ്ങൾ ഇതിലുണ്ട്."));
  }catch(e){
   stat(B("Could not finish - try again","പൂർത്തിയാക്കാൻ കഴിഞ്ഞില്ല - വീണ്ടും ശ്രമിക്കുക"));
  }finally{ window.__tcAdmBkBusy=0; }
 };
 window.tcAdmDel=function(){
  var t=tok(); if(!t){ sessionEnded(); return; }
  if(typeof modal==="function") modal('<h3 style="margin:0 0 6px">'+E(B("Data deletion requests","ഡാറ്റ ഡിലീറ്റ് അപേക്ഷകൾ"))+'</h3><p class="muted">...</p>');
  post("/api/deletion?action=list",{token:t}).then(function(x){
   if(x.s===401){ sessionEnded(); return; }
   var rows=(x.j&&x.j.rows)||[], pend=rows.filter(function(r){ return r.status==="pending"; }), done=rows.filter(function(r){ return r.status!=="pending"; });
   var one=function(r){
    return '<div style="border-bottom:1px solid #e3eef3;padding:9px 0"><b>'+E(r.name||"-")+'</b> · '+E(r.mobile)+' <span class="muted">('+E(r.role||"")+')</span>'+
     '<div class="muted" style="font-size:12.5px">'+E((r.requested_at||"").slice(0,10))+(r.reason?' · '+E(r.reason):"")+'</div>'+
     (r.status==="erased"?'<div style="font-size:12.5px;font-weight:800;color:#2e8b57">🗑 '+E(B("Erased","മായ്ച്ചു"))+' · '+E((r.done_at||"").slice(0,10))+'</div>':"")+
     (r.status==="done"?'<div style="font-size:12.5px;font-weight:800;color:#b26a00">✔ '+E(B("Marked Done","Done ആക്കി"))+' · '+E((r.done_at||"").slice(0,10))+'</div>'+
      '<div id="tcRem'+(+r.id)+'"><button style="margin-top:6px" onclick="tcAdmRemain('+(+r.id)+',\''+E(r.mobile)+'\')">🔍 '+E(B("Check data still on the server","സെർവറിൽ ഡാറ്റ ബാക്കിയുണ്ടോ എന്ന് നോക്കുക"))+'</button></div>':"")+
     (r.status==="pending"?'<button class="danger" style="margin-top:6px" onclick="tcAdmErase('+(+r.id)+',\''+E(r.mobile)+'\')">🗑 '+E(B("Erase all data now","എല്ലാ ഡാറ്റയും ഇപ്പോൾ മായ്ക്കുക"))+'</button> <button style="margin-top:6px" onclick="tcAdmDelDone('+(+r.id)+')">✔ '+E(B("Done without erasing","മായ്ക്കാതെ Done"))+'</button>':"")+'</div>';
   };
   modal('<h3 style="margin:0 0 6px">'+E(B("Data deletion requests","ഡാറ്റ ഡിലീറ്റ് അപേക്ഷകൾ"))+'</h3>'+
    '<p class="muted" style="font-size:13px">'+E(B("Erase all data now removes everything the server keeps for that number. Requests from the web page are NOT VERIFIED - call the number first.","ഇപ്പോൾ മായ്ക്കുക അമർത്തിയാൽ ആ നമ്പറിന്റെ സെർവറിലെ എല്ലാം പോകും. വെബ് പേജിൽ നിന്നുള്ള അപേക്ഷകൾ ഉറപ്പാക്കാത്തവയാണ് - ആദ്യം ആ നമ്പറിൽ വിളിക്കുക."))+'</p>'+
    (pend.length?pend.map(one).join(""):'<p class="muted">'+E(B("No pending requests","പുതിയ അപേക്ഷകൾ ഇല്ല"))+'</p>')+
    (done.length?'<div style="margin-top:12px;font-weight:800;font-size:12px;color:#0b6b78">'+E(B("DONE (last 50)","കഴിഞ്ഞവ (അവസാന 50)"))+'</div>'+done.map(one).join(""):"")+
    '<div class="actions" style="margin-top:12px"><button onclick="closeModal();tcAdminHub()">'+E(B("Back","പിന്നോട്ട്"))+'</button></div>');
  },function(){ say(B("Could not load","ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല")); });
 };
 /* 2026-11-30: erase everything the server keeps for the mobile (deletion.js eraseMobile). A request from the public page says NOT VERIFIED:
    call the number first. The mobile must be typed again so a wrong row is not erased by a slip of the finger. */
 /* 2026-12-01: a request marked Done earlier - does the server still keep data for that number? (deletion.js remaining) */
 window.tcAdmRemain=function(id,mobile){
  var t=tok(); if(!t){ sessionEnded(); return; }
  var box=document.getElementById("tcRem"+id); if(box) box.innerHTML='<div class="muted" style="font-size:12.5px">'+E(B("Checking…","നോക്കുന്നു…"))+'</div>';
  post("/api/deletion?action=remaining",{token:t,mobile:mobile}).then(function(x){
   if(x.s===401){ sessionEnded(); return; }
   if(!box) return;
   if(!x.j||!x.j.ok){ box.innerHTML='<div style="color:#a12d2d;font-size:12.5px">'+E(B("Could not check","നോക്കാൻ കഴിഞ്ഞില്ല"))+'</div>'; return; }
   var c=x.j.counts||{}, keys=Object.keys(c);
   if(!x.j.total){ box.innerHTML='<div style="font-size:12.5px;font-weight:800;color:#2e8b57">✓ '+E(B("Nothing left on the server for this number","ഈ നമ്പറിന്റെ ഒരു ഡാറ്റയും സെർവറിൽ ഇല്ല"))+'</div>'; return; }
   box.innerHTML='<div style="font-size:12.5px;color:#a12d2d;font-weight:700;margin-top:4px">'+E(B("Still on the server: ","ഇപ്പോഴും സെർവറിൽ: "))+E(keys.map(function(k){ return k+" "+c[k]; }).join(", "))+'</div>'+
    '<button class="danger" style="margin-top:6px" onclick="tcAdmErase('+(+id)+',\''+E(mobile)+'\')">🗑 '+E(B("Erase all data now","എല്ലാ ഡാറ്റയും ഇപ്പോൾ മായ്ക്കുക"))+'</button>';
  },function(){ if(box) box.innerHTML='<div style="color:#a12d2d;font-size:12.5px">'+E(B("Network error","നെറ്റ്‌വർക്ക് പ്രശ്നം"))+'</div>'; });
 };
 /* the confirmation is a box inside the app (not the browser's prompt, which some phones / the Play app may not show) */
 window.tcAdmErase=function(id,mobile){
  var t=tok(); if(!t){ sessionEnded(); return; }
  modal('<h3 style="margin:0 0 6px;color:#a12d2d">🗑 '+E(B("Erase all data of ","എല്ലാ ഡാറ്റയും മായ്ക്കുക: "))+E(mobile)+'</h3>'+
   '<p style="font-size:13.5px">'+E(B("This deletes ALL data of this number on the server (account, businesses, photos, documents, chats, trips, shop book, cloud backup). It cannot be undone. If the request came from the web page, call the number first.","ഇത് ഈ നമ്പറിന്റെ സെർവറിലെ എല്ലാ ഡാറ്റയും (അക്കൗണ്ട്, ബിസിനസ്, ഫോട്ടോ, രേഖകൾ, ചാറ്റ്, ട്രിപ്പ്, കടയുടെ കണക്ക്, ക്ലൗഡ് ബാക്കപ്പ്) മായ്ക്കും. തിരിച്ചെടുക്കാൻ കഴിയില്ല. വെബ് പേജിൽ നിന്നുള്ള അപേക്ഷയാണെങ്കിൽ ആദ്യം ആ നമ്പറിൽ വിളിക്കുക."))+'</p>'+
   '<label style="font-size:13px">'+E(B("Type the mobile number to confirm","ഉറപ്പാക്കാൻ മൊബൈൽ നമ്പർ ടൈപ്പ് ചെയ്യുക"))+'</label>'+
   '<input id="tcEraseIn" type="tel" inputmode="numeric" maxlength="15" autocomplete="off" style="width:100%;box-sizing:border-box;font-size:18px;padding:9px;margin:4px 0 4px">'+
   '<div id="tcEraseErr" style="color:#a12d2d;font-size:13px;min-height:18px"></div>'+
   '<div class="actions"><button onclick="tcAdmDel()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button><button class="danger" onclick="tcAdmEraseGo('+(+id)+',\''+E(mobile)+'\')">🗑 '+E(B("Erase","മായ്ക്കുക"))+'</button></div>');
  setTimeout(function(){ var i=document.getElementById("tcEraseIn"); if(i) i.focus(); },50);
 };
 window.tcAdmEraseGo=function(id,mobile){
  var t=tok(); if(!t){ sessionEnded(); return; }
  var typed=(document.getElementById("tcEraseIn")||{}).value||"", err=document.getElementById("tcEraseErr");
  if(String(typed).replace(/\D/g,"").slice(-10)!==String(mobile).replace(/\D/g,"").slice(-10)){ if(err) err.textContent=B("The number did not match - nothing was erased","നമ്പർ ശരിയായില്ല - ഒന്നും മായ്ച്ചില്ല"); return; }
  if(err) err.textContent=B("Erasing…","മായ്ക്കുന്നു…");
  eraseNow(id,mobile,t);
 };
 function eraseNow(id,mobile,t){
  post("/api/deletion?action=erase",{token:t,id:id,mobile:mobile}).then(function(x){
   if(x.s===401){ sessionEnded(); return; }
   if(!x.j||!x.j.ok){ say(B("Could not erase - try again","മായ്ക്കാൻ കഴിഞ്ഞില്ല - വീണ്ടും ശ്രമിക്കുക")); return; }
   var c=x.j.counts||{}, n=0; Object.keys(c).forEach(function(k){ if(k!=="files"&&k!=="files_error") n+=(+c[k]||0); });
   say(B("Erased: "+n+" records"+(c.files||0?", "+c.files+" files":"")+(c.files_error?" (files: try again)":""),"മായ്ച്ചു: "+n+" വരികൾ"+(c.files||0?", "+c.files+" ഫയലുകൾ":"")+(c.files_error?" (ഫയലുകൾ: വീണ്ടും ശ്രമിക്കുക)":"")));
   window.tcAdmDel();
  });
 };
 window.tcAdmDelDone=function(id){
  var t=tok(); if(!t){ sessionEnded(); return; }
  if(!confirm(B("Mark as Done WITHOUT erasing anything? Use this only if the request is not genuine or the data is already gone. To delete the data, use Erase all data now.","ഒന്നും മായ്ക്കാതെ Done ആക്കട്ടേ? അപേക്ഷ യഥാർത്ഥമല്ലെങ്കിലോ ഡാറ്റ ഇതിനകം ഇല്ലെങ്കിലോ മാത്രം ഇത് ഉപയോഗിക്കുക. ഡാറ്റ മായ്ക്കാൻ 'എല്ലാ ഡാറ്റയും ഇപ്പോൾ മായ്ക്കുക' അമർത്തുക."))) return;
  post("/api/deletion?action=done",{token:t,id:id}).then(function(x){ if(x.s===401){ sessionEnded(); return; } window.tcAdmDel(); });
 };
 /* 2026-11-30 COMPLAINTS to the Grievance Officer (deletion.js grievance / g_list / g_resolve). Each pending one shows the days left of the
    15 the law allows; the person already got a reference number (that was the acknowledgement). */
 window.tcAdmGrv=function(){
  var t=tok(); if(!t){ sessionEnded(); return; }
  post("/api/deletion?action=g_list",{token:t}).then(function(x){
   if(x.s===401){ sessionEnded(); return; }
   var rows=(x.j&&x.j.rows)||[], pend=rows.filter(function(r){ return r.status==="pending"; }), done=rows.filter(function(r){ return r.status!=="pending"; });
   var cats={privacy:B("Privacy / data","സ്വകാര്യത / ഡാറ്റ"),account:B("Account","അക്കൗണ്ട്"),content:B("Listing / content","ലിസ്റ്റിംഗ് / ഉള്ളടക്കം"),messages:B("Messages / trips","സന്ദേശം / ട്രിപ്പ്"),payment:B("Plan / payment","പ്ലാൻ / പണം"),other:B("Other","മറ്റുള്ളവ")};
   var one=function(r){
    var left=r.days_left, col=left==null?"#5d6d7a":left<=3?"#b42318":left<=7?"#b26a00":"#0b6b78";
    return '<div style="border-bottom:1px solid #e3eef3;padding:9px 0"><b>'+E(r.ref)+'</b> · '+E(r.name||"-")+' · '+E(r.mobile||r.contact||"")+(r.verified?' ✓':' <span class="muted">('+E(B("not verified","ഉറപ്പാക്കാത്തത്"))+')</span>')+
     '<div class="muted" style="font-size:12.5px">'+E((r.created_at||"").slice(0,10))+' · '+E(cats[r.category]||r.category||"")+(r.contact?' · '+E(r.contact):"")+'</div>'+
     '<div style="white-space:pre-wrap;font-size:14px;margin:4px 0">'+E(r.message||"")+'</div>'+
     (r.status==="pending"?'<div style="font-weight:800;color:'+col+'">'+E(B(left+" day(s) left of 15",left+" ദിവസം ബാക്കി (15-ൽ)"))+'</div><button style="margin-top:6px" onclick="tcAdmGrvDone('+(+r.id)+')">✔ '+E(B("Resolved","പരിഹരിച്ചു"))+'</button>'
      :'<div class="muted" style="font-size:12.5px">✓ '+E((r.resolved_at||"").slice(0,10))+(r.note?' · '+E(r.note):"")+'</div>')+'</div>';
   };
   modal('<h3 style="margin:0 0 6px">'+E(B("Complaints (Grievance Officer)","പരാതികൾ (Grievance Officer)"))+'</h3>'+
    '<p class="muted" style="font-size:13px">'+E(B("Resolve each within 15 days: reply to the person (call / WhatsApp / e-mail), fix the problem, then tap Resolved and write a short reply - the person sees it in My complaints.","ഓരോന്നും 15 ദിവസത്തിനുള്ളിൽ പരിഹരിക്കുക: ആ ആളെ ബന്ധപ്പെടുക (വിളി / WhatsApp / ഇമെയിൽ), പ്രശ്നം തീർക്കുക, 'പരിഹരിച്ചു' അമർത്തി ചെറിയ മറുപടി എഴുതുക - അത് ആ ആൾക്ക് 'എന്റെ പരാതികൾ'-ൽ കാണാം."))+'</p>'+
    (pend.length?pend.map(one).join(""):'<p class="muted">'+E(B("No pending complaints","പുതിയ പരാതികൾ ഇല്ല"))+'</p>')+
    (done.length?'<div style="margin-top:12px;font-weight:800;font-size:12px;color:#0b6b78">'+E(B("RESOLVED (last 50)","പരിഹരിച്ചവ (അവസാന 50)"))+'</div>'+done.map(one).join(""):"")+
    '<div class="actions" style="margin-top:12px"><button onclick="closeModal();tcAdminHub()">'+E(B("Back","പിന്നോട്ട്"))+'</button></div>');
  },function(){ say(B("Could not load","ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല")); });
 };
 window.tcAdmGrvDone=function(id){
  var t=tok(); if(!t){ sessionEnded(); return; }
  var note=prompt(B("Reply to the person - what was done? (they will see this in My complaints and get a notification)","ആ ആൾക്കുള്ള മറുപടി - എന്ത് ചെയ്തു? (അവർക്ക് 'എന്റെ പരാതികൾ'-ൽ കാണാം, നോട്ടിഫിക്കേഷനും പോകും)"),"");
  if(note==null) return;
  post("/api/deletion?action=g_resolve",{token:t,id:id,note:note}).then(function(x){ if(x.s===401){ sessionEnded(); return; } window.tcAdmGrv(); });
 };
 /* the app owner's own phone: a reminder when complaints or deletion requests wait (checked once, 10 s after the app opens) */
 (function(){
  function check(){
   try{
    var u=JSON.parse(localStorage.getItem("tc_user")||"null"); if(!u||!u.isAppOwner||navigator.onLine===false) return;
    fetch("/api/deletion?action=g_count").then(function(r){ return r.ok?r.json():null; }).then(function(j){
     if(!j||!j.ok) return;
     var parts=[];
     if(j.pending) parts.push(B(j.pending+" complaint(s), oldest "+j.oldest_days+" day(s) - resolve within 15 days",j.pending+" പരാതി, ഏറ്റവും പഴയത് "+j.oldest_days+" ദിവസം - 15 ദിവസത്തിനുള്ളിൽ പരിഹരിക്കുക"));
     if(j.deletions) parts.push(B(j.deletions+" deletion request(s), oldest "+j.deletion_oldest_days+" day(s) - complete within 30 days",j.deletions+" ഡിലീറ്റ് അപേക്ഷ, ഏറ്റവും പഴയത് "+j.deletion_oldest_days+" ദിവസം - 30 ദിവസത്തിനുള്ളിൽ"));
     if(parts.length) say("⚖ "+parts.join(" · ")+" · "+B("Admin → Data & privacy","Admin → ഡാറ്റ / സ്വകാര്യത"));
    }).catch(function(){});
   }catch(e){}
  }
  setTimeout(check,10000);
 })();
 /* rows inside the Admin pop-up */
 function hubRows(){
  var body=$("modalBody"); if(!body||body.querySelector("#tcAdmData")) return;
  var back=body.querySelector('[onclick*="closeModal();tcOpenMenu()"]');
  if(!back||!back.parentNode) return;
  var txt=body.textContent||"";
  if(txt.indexOf("Only for the app owner")<0&&txt.indexOf("ആപ്പ് ഉടമയ്ക്ക് മാത്രം")<0) return;
  if(typeof tcMenuItem!=="function") return;
  var w=document.createElement("div"); w.id="tcAdmData";
  w.innerHTML='<div style="margin:12px 2px 0;font-size:11.5px;font-weight:800;letter-spacing:.8px;color:#0b6b78;text-transform:uppercase">'+E(B("Data & privacy","ഡാറ്റ / സ്വകാര്യത"))+'</div>'+
   tcMenuItem('<path d="M12 3v12"></path><polyline points="7 10 12 15 17 10"></polyline><path d="M4 19h16"></path>',E(B("Download backup (all data, no secrets)","ബാക്കപ്പ് ഡൗൺലോഡ് (എല്ലാ ഡാറ്റയും, രഹസ്യ വിവരങ്ങൾ ഇല്ലാതെ)")),"tcAdmBackup()")+
   '<div id="tcAdmBkStat" class="muted" style="font-size:12.5px;padding:0 2px"></div>'+
   tcMenuItem('<path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M6 6l1 14h10l1-14"></path>',E(B("Data deletion requests","ഡാറ്റ ഡിലീറ്റ് അപേക്ഷകൾ")),"tcAdmDel()")+
   tcMenuItem('<path d="M12 3l9 4-9 4-9-4 9-4z"></path><path d="M3 12l9 4 9-4"></path>',E(B("Complaints (Grievance Officer)","പരാതികൾ (Grievance Officer)")),"tcAdmGrv()");
  back.parentNode.insertBefore(w,back);
 }
 (function(){
  var tm=0;
  function later(){ clearTimeout(tm); tm=setTimeout(function(){ try{ hubRows(); }catch(e){ if(window.console) console.error("tc-admindata",e); } },80); }
  function start(){ var b=$("modalBody"); if(!b||!window.MutationObserver) return; new MutationObserver(later).observe(b,{childList:true,subtree:true}); }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
 })();

 /* ---------- customer home: small link at the bottom ---------- */
 (function(){
  var tm=0;
  function place(){
   var u=null; try{ u=getCurrentUser(); }catch(e){}
   var app=$("app"), c=$("tcDelLink"), card=app&&app.querySelector(".container>.card");
   if(!u||(u.role!=="customer"&&location.hash!=="#previewcustomer")||!card||!card.querySelector('button[onclick*="activeboard"]')){ if(c&&c.parentNode&&!(card&&card.contains(c))) c.remove(); return; }
   if(!c){
    c=document.createElement("div"); c.id="tcDelLink";
    c.style.cssText="text-align:center;margin:22px 0 6px;font-size:12.5px;color:#6a7a87;line-height:2";
   }
   /* 2026-11-30: customers have no Menu, so the complaint form, Privacy Policy, Terms and (2026-12-01) Account security / App PIN are reached from here too */
   var lk=function(fn,t){ return '<span onclick="'+fn+'" style="text-decoration:underline;cursor:pointer;margin:0 7px;white-space:nowrap">'+E(t)+'</span>'; };
   var h=(typeof tcOpenLegal==="function"?lk("tcOpenLegal('grievance')",B("Complaint / Grievance","പരാതി"))+lk("tcOpenLegal('privacy')",B("Privacy Policy","സ്വകാര്യതാ നയം"))+lk("tcOpenLegal('terms')",B("Terms of Use","നിബന്ധനകൾ"))+"<br>":"")+
    (typeof tcAcctSecOpen==="function"?lk("tcAcctSecOpen()",B("Account security / App PIN","അക്കൗണ്ട് സുരക്ഷ / ആപ്പ് PIN")):"")+
    lk("tcDelAsk()",B("Request deletion of my data","എന്റെ ഡാറ്റ ഡിലീറ്റ് ചെയ്യാൻ അപേക്ഷ"));
   if(c.getAttribute("data-h")!==h){ c.innerHTML=h; c.setAttribute("data-h",h); }
   if(card.lastElementChild!==c) card.appendChild(c);
  }
  function later(){ clearTimeout(tm); tm=setTimeout(function(){ try{ place(); }catch(e){ if(window.console) console.error("tc-admindata link",e); } },200); }
  function start(){
   var app=$("app"); if(!app||!window.MutationObserver) return;
   new MutationObserver(later).observe(app,{childList:true,subtree:true}); later();
   setInterval(function(){ try{ place(); }catch(e){} },1500);   /* safety net: the page may be redrawn by other modules without a change this observer sees */
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
 })();
})();

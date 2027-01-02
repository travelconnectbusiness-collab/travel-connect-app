/* Trip & Accounts (tc-accbook.js, loaded by tc-regdocs.js).
   A vehicle-wise income / expense book for the taxi / travel owner. Replaces the old simple "Accounts" page
   (the menu entry now opens this book; the old expenses are copied into it once).
   DATA (inside the app's own saved data, written with save()):
     db.accVehicles  - the vehicle book: name, number, purchase date / price, down payment, loan, EMI
     db.accEntries   - every income (in) and expense (out): date, amount, category, vehicle, mode, note, litres
                       src = "manual" (typed), "bill" (made automatically from a bill payment / quotation advance),
                       "old" (copied once from the old Accounts page). Deleted entries stay as hidden records
                       (deleted:true) so an automatic entry is never made again and a backup restore never brings it back.
   AUTOMATIC ENTRIES: every payment recorded in Billing (db.trips[].payments) and every advance marked received on a
     Quotation becomes an income entry (key = bill payment). Undoing a payment removes the entry; an entry the owner
     has edited is kept. The owner can edit or delete any entry and add new ones.
   PLAN: Premium (and Owner Free) = unlimited. Everyone else: full use for 60 days from the first time the book is
     opened (db.settings.accStart, kept on the phone only), then view / export (CSV) only.
   Premium accounts: both lists are part of the automatic Cloud Backup (TC_BK_LISTS).
   2026-12-24 (owner typed a ₹3,500 'Trip payment' straight into + Income - the trip was missing from the Trips tab and its edit had no
   'Expense of this trip'): a typed Trip payment / Advance that is not on a bill is a QUICK TRIP of its own. Its id for linking is "ab:<entry id>":
   'Expense of this trip' on it, the 'Which trip' box of a new expense lists it, a same-day same-vehicle expense offers it, and tc-tripcards.js
   shows it as a trip card (and can turn it into a Quick Bill, the payment moving onto the bill without being counted twice). */
(function(){
 if(window.__tcAccBook) return;
 window.__tcAccBook=1;
 var TRIAL_DAYS=60;
 var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
 var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
 var say=function(m){ try{ toast(m); }catch(e){ alert(m); } };
 var $=function(id){ return document.getElementById(id); };
 var val=function(id){ var e=$(id); return e?String(e.value||"").trim():""; };
 var mny=function(n){   /* whole rupees as before; paise always with 2 digits (26,041.30 - not 26,041.3) */
  n=Math.round((+n||0)*100)/100;
  if(!Number.isInteger(n)) return (n<0?"-":"")+"\u20b9"+Math.abs(n).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  try{ return (n<0?"-":"")+money(Math.abs(n)); }catch(e){ return "Rs."+n; }
 };
 var origSave=(typeof window.save==="function")?window.save:null;
 function persist(){ try{ if(origSave) origSave(); else save(); }catch(e){} }
 function uid(){ try{ return crypto.randomUUID(); }catch(e){ return "ab"+Date.now()+Math.random().toString(16).slice(2); } }
 function p2(n){ return String(n).padStart(2,"0"); }
 function ymd(d){ return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
 function todayIso(){ return ymd(new Date()); }
 function localDate(iso){ var d=new Date(iso); return isNaN(d)?todayIso():ymd(d); }
 function nowIso(){ return new Date().toISOString(); }

 /* ---------- data ---------- */
 function VL(){ if(!Array.isArray(db.accVehicles)) db.accVehicles=[]; return db.accVehicles; }
 function EL(){ if(!Array.isArray(db.accEntries)) db.accEntries=[]; return db.accEntries; }
 function vehicles(){ return VL().filter(function(v){ return !v.deleted; }); }
 function entries(){ return EL().filter(function(e){ return !e.deleted; }); }
 function vById(id){ return id?vehicles().filter(function(v){ return v.id===id; })[0]||null:null; }
 function eById(id){ return EL().filter(function(e){ return e.id===id; })[0]||null; }
 function S0(){ if(!db.settings) db.settings={}; return db.settings; }

 var IN_CATS=[
  ["Trip income","ട്രിപ്പ് പേയ്മെന്റ്"],["Trip balance","ട്രിപ്പ് ബാലൻസ് വരവ്"],["Advance","അഡ്വാൻസ്"],["Tip","ടിപ്പ്"],["Tip (driver)","ടിപ്പ് (ഡ്രൈവർക്ക്)"],["Commission received","കമ്മീഷൻ കിട്ടിയത്"],
  ["Partner margin","പാർട്ണർ മാർജിൻ"],["Other income","മറ്റ് വരവ്"]
 ];
 var OUT_CATS=[
  ["Fuel","ഇന്ധനം"],["Driver wages / bata","ഡ്രൈവർ കൂലി / ബത്ത"],["Toll","ടോൾ"],["Parking","പാർക്കിംഗ്"],["Food / Stay","ഭക്ഷണം / താമസം"],
  ["Service / Repair","സർവീസ് / റിപ്പയർ"],["Tyre","ടയർ"],["EMI","EMI"],["Insurance","ഇൻഷുറൻസ്"],["Permit / Tax","പെർമിറ്റ് / ടാക്സ് / ഫിറ്റ്നസ്"],
  ["Washing","കഴുകൽ"],["Mobile / Internet","മൊബൈൽ / ഇന്റർനെറ്റ്"],["Commission paid","കമ്മീഷൻ കൊടുത്തത്"],["Other","മറ്റുള്ളവ"],
  ["Driver tip","ഡ്രൈവർ ടിപ്പ്"],["Fitness / PUC","ഫിറ്റ്നസ് / PUC"]   /* kept only so old entries keep their name - not offered any more */
 ];
 var IN_HIDE=["Trip balance","Advance","Tip (driver)"];   /* one "Trip payment" (key Trip income) and one "Tip" (with a "for the driver" tick) are offered; the others stay only for old / automatic entries */
 var CAT_EN={"Trip income":"Trip payment"};
 var OUT_HIDE=["Driver tip","Fitness / PUC"];   /* merged: driver tips have their own Tip flow; fitness / PUC goes under Permit / Tax */
 var CAT_ML={};
 IN_CATS.concat(OUT_CATS).forEach(function(c){ CAT_ML[c[0]]=c[1]; });
 function catLabel(c){ return CAT_ML[c]?B(CAT_EN[c]||c,CAT_ML[c]):String(c||""); }
 function customCats(type){ var s=S0(); if(!s.accCats) s.accCats={in:[],out:[]}; if(!Array.isArray(s.accCats[type])) s.accCats[type]=[]; return s.accCats[type]; }
 function catList(type){
  var base=(type==="in"?IN_CATS:OUT_CATS).map(function(c){ return c[0]; }).filter(function(c){ return (type==="in"?IN_HIDE:OUT_HIDE).indexOf(c)<0; });
  return base.concat(customCats(type).filter(function(c){ return base.indexOf(c)<0; }));
 }
 var MODES=["Cash","UPI","Bank","Credit"];
 var PRE=null;   /* details carried into a new expense made from a trip's income entry */

 /* ---------- plan: Premium unlimited, others 60 days from the first opening ---------- */
 function premium(){ try{ return typeof tcBkEligible==="function"&&!!tcBkEligible(); }catch(e){ return false; } }
 function plan(){
  if(premium()) return {mode:"premium",left:0};
  var st=S0().accStart;
  if(!st) return {mode:"trial",left:TRIAL_DAYS};
  var used=Math.floor((Date.now()-new Date(st).getTime())/86400000);
  var left=TRIAL_DAYS-(isNaN(used)?0:used);
  return left>0?{mode:"trial",left:left}:{mode:"expired",left:0};
 }
 function canWrite(){ return plan().mode!=="expired"; }
 function locked(){
  modal('<h2>&#127942; '+E(B("Keep going with Premium","Premium ഉപയോഗിച്ച് തുടരൂ"))+'</h2>'+
   '<p>'+E(B("You are managing your business like a pro! Continue adding entries without limits with Premium.","നിങ്ങൾ ബിസിനസ് ഒരു പ്രൊഫഷണലിനെപ്പോലെ നടത്തുന്നു! പരിധിയില്ലാതെ കണക്കുകൾ ചേർക്കാൻ Premium എടുക്കൂ."))+'</p>'+
   '<p class="muted" style="font-size:13px">'+E(B("Your records stay safe - you can always view them and export them as CSV.","നിങ്ങളുടെ കണക്കുകൾ സുരക്ഷിതമാണ് - എപ്പോഴും കാണാനും CSV ആയി എടുക്കാനും കഴിയും."))+'</p>'+
   '<div class="actions"><button class="primary" onclick="tcAbPremium()">'+E(B("Get Premium","Premium എടുക്കൂ"))+'</button><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>');
 }
 window.tcAbPremium=function(){
  try{ closeModal(); }catch(e){}
  if(typeof window.tcUpOpenUpgrade==="function") window.tcUpOpenUpgrade();
  else if(typeof tcShowUpgradePrompt==="function") tcShowUpgradePrompt("Premium");
 };

 /* ---------- vehicle matching ---------- */
 function nv(s){ return String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
 function matchVehicle(no,name){
  var list=vehicles(), i;
  if(nv(no)){ for(i=0;i<list.length;i++){ if(nv(list[i].no)===nv(no)) return list[i]; } }
  var n=String(name||"").trim().toLowerCase();
  if(n){ for(i=0;i<list.length;i++){ if(String(list[i].name||"").trim().toLowerCase()===n) return list[i]; } }
  return null;
 }
 function vehLabel(e){
  var v=vById(e.vehId);
  if(v) return v.name+(v.no?" ("+v.no+")":"");
  return e.vehNo||e.vehName||"";
 }

 /* ---------- automatic entries from bills ---------- */
 function routeOf(t,q){
  var p=t.pickup||q.pickup||"", d=t.dest||((q.destinations&&q.destinations.length)?q.destinations.join(", "):q.destination)||"";
  return [p,d].filter(Boolean).join(" → ");
 }
 function migrateOld(){
  var s=S0();
  if(s.accMigExp) return;
  s.accMigExp=1;
  (db.expenses||[]).forEach(function(x){
   if(!x) return;
   EL().push({id:uid(),type:"out",date:x.date||todayIso(),amount:+x.amount||0,cat:"Other",note:x.desc||"",src:"old",vehId:"",created:nowIso()});
  });
  persist();
 }
 function syncAuto(){
  if(!S0().accStart||!canWrite()) return false;
  var list=EL(), by={}, seen={}, changed=false, quotes={}, tripOfQuote={};
  list.forEach(function(e){ if(e.key) by[e.key]=e; });
  (db.quotes||[]).forEach(function(q){ if(q&&q.id) quotes[q.id]=q; });
  (db.trips||[]).forEach(function(t){ if(t&&t.quoteId) tripOfQuote[t.quoteId]=t; });
  function add(key,o){
   seen[key]=1;
   var old=by[key];
   if(old){
    if(old.removedBySource&&old.deleted){ old.deleted=false; old.removedBySource=false; changed=true; }
    /* an unedited automatic entry follows its payment: first payment = Trip income, later ones = Trip balance */
    if(!old.edited&&o.cat&&old.cat!==o.cat&&(old.cat==="Trip income"||old.cat==="Trip balance")&&(o.cat==="Trip income"||o.cat==="Trip balance")){ old.cat=o.cat; changed=true; }
    return;
   }
   var v=matchVehicle(o.vehNo,o.vehName);
   var rec={id:uid(),key:key,src:"bill",created:nowIso(),vehId:v?v.id:""};
   for(var k in o) rec[k]=o[k];
   list.push(rec); by[key]=rec; changed=true;
  }
  (db.trips||[]).forEach(function(t){
   if(!t) return;
   var q=quotes[t.quoteId]||{};
   var seq=(t.payments||[]).filter(function(p){ return p&&+p.amount>0&&p.method!=="Discount"; }).sort(function(a,b){ return String(a.at).localeCompare(String(b.at)); });
   seq.forEach(function(p,pi){
    if(!p||!(+p.amount>0)||p.method==="Discount") return;
    var isAdv=!!(q.advanceReceived&&q.advanceReceivedAt&&p.at===q.advanceReceivedAt);
    var key=isAdv?"adv:"+q.id:"pay:"+t.id+":"+p.at+":"+p.amount;
    add(key,{type:"in",date:localDate(p.at),amount:+p.amount,cat:(isAdv||p.method==="Advance")?"Advance":(pi>0?"Trip balance":"Trip income"),
     mode:(p.method==="Cash"||p.method==="UPI"||p.method==="Bank")?p.method:"",customer:t.customer||q.customer||"",route:routeOf(t,q),tripId:t.id,
     vehNo:q.vehicleNo||"",vehName:q.vehicle||""});
   });
  });
  (db.quotes||[]).forEach(function(q){
   if(!q||!q.advanceReceived||!(+q.advanceAmount>0)) return;
   var t=tripOfQuote[q.id];
   if(t){
    if((t.payments||[]).some(function(p){ return p&&p.at===q.advanceReceivedAt; })) return;
    if(!(new Date(q.advanceReceivedAt)>new Date(t.created))) return;
   }
   add("adv:"+q.id,{type:"in",date:localDate(q.advanceReceivedAt||q.created),amount:+q.advanceAmount,cat:"Advance",
    mode:(q.advanceMethod==="Cash"||q.advanceMethod==="UPI")?q.advanceMethod:"",customer:q.customer||"",route:routeOf({},q),
    vehNo:q.vehicleNo||"",vehName:q.vehicle||""});
  });
  list.forEach(function(e){
   if(e.src!=="bill"||!e.key||e.deleted) return;
   if(!seen[e.key]){
    if(e.edited){ e.src="manual"; e.key=""; e.note=(e.note?e.note+" · ":"")+B("bill payment was removed","ബിൽ പേയ്മെന്റ് നീക്കം ചെയ്തു"); }
    else { e.deleted=true; e.removedBySource=true; }
    changed=true;
   } else if(!vById(e.vehId)&&(e.vehNo||e.vehName)){
    var v=matchVehicle(e.vehNo,e.vehName);
    if(v){ e.vehId=v.id; changed=true; }
   }
  });
  if(changed) persist();
  return changed;
 }

 /* ---------- numbers ---------- */
 function periodRange(p){
  var n=new Date(), y=n.getFullYear(), m=n.getMonth();
  if(p==="month") return [y+"-"+p2(m+1)+"-01",y+"-"+p2(m+1)+"-31"];
  if(p==="last"){ var d=new Date(y,m-1,1); return [d.getFullYear()+"-"+p2(d.getMonth()+1)+"-01",d.getFullYear()+"-"+p2(d.getMonth()+1)+"-31"]; }
  if(p==="year") return [y+"-01-01",y+"-12-31"];
  return ["0000-00-00","9999-99-99"];
 }
 var ST={period:"month",veh:"all",tab:"entries",limit:40};
 function filtered(){
  var r=periodRange(ST.period);
  return entries().filter(function(e){
   if(e.date<r[0]||e.date>r[1]) return false;
   if(ST.veh==="all") return true;
   if(ST.veh==="none") return !e.vehId||!vById(e.vehId);
   return e.vehId===ST.veh;
  }).sort(function(a,b){ return (a.date<b.date?1:a.date>b.date?-1:String(b.created).localeCompare(String(a.created))); });
 }
 /* a tip given to the driver is the driver's money: shown, but not counted in income / profit */
 function isDrv(e){ return e.type==="in"&&e.cat==="Tip (driver)"; }
 function drvOwed(){ return entries().filter(function(e){ return isDrv(e)&&!e.drvPaid; }).reduce(function(a,e){ return a+(+e.amount||0); },0); }
 function sums(list){
  var i=0,o=0,d=0;
  list.forEach(function(e){ if(isDrv(e)){ d+=(+e.amount||0); return; } if(e.type==="in") i+=(+e.amount||0); else o+=(+e.amount||0); });
  return {inc:i,out:o,net:i-o,drv:d};
 }
 function vstats(v){
  var es=entries().filter(function(e){ return e.vehId===v.id; }), inc=0, out=0, lit=0, litAmt=0, first=null;
  es.forEach(function(e){
   if(isDrv(e)) return;
   if(e.type==="in") inc+=(+e.amount||0); else out+=(+e.amount||0);
   if(!first||e.date<first) first=e.date;
   if(e.cat==="Fuel"&&+e.litres>0){ lit+=(+e.litres); litAmt+=(+e.amount||0); }
  });
  var invested=(+v.loan>0)?(+v.down||0):(+v.price||0);
  var net=inc-out, start=v.purchaseDate||first||todayIso();
  var months=Math.max(1,(Date.now()-new Date(start+"T00:00:00").getTime())/(86400000*30.44));
  var remaining=invested-net, avg=net/months, left=null;
  if(remaining>0&&avg>0){ left=Math.ceil(remaining/avg); if(left>360) left=null; }
  return {inc:inc,out:out,net:net,invested:invested,remaining:remaining,left:left,lit:lit,perL:lit>0?litAmt/lit:0,count:es.length};
 }
 /* money still to be received on bills (balance = final bill - payments) */
 function pending(){
  var out=[];
  (db.trips||[]).slice(0,400).forEach(function(t){
   try{
    if(!t||!(t.status==="completed"||t.billNo)) return;
    var q=(db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0]; if(!q) return;
    var c=db.categories[q.categoryId]; if(!c) return;
    var fin=billFinalAmount(t,q,c).final;
    var paid=(t.payments||[]).reduce(function(a,p){ return a+(+p.amount||0); },0);
    var bal=Math.round((fin-paid)*100)/100;
    if(bal>0.5) out.push({id:t.id,customer:t.customer||q.customer||"",bal:bal,due:t.dueDate||""});
   }catch(e){}
  });
  return out;
 }

 /* ---------- the page ---------- */
 var sel=function(id,opts,cur,onch){
  return '<select id="'+id+'"'+(onch?' onchange="'+onch+'"':'')+'>'+opts.map(function(o){ return '<option value="'+E(o[0])+'"'+(String(o[0])===String(cur)?' selected':'')+'>'+E(o[1])+'</option>'; }).join("")+'</select>';
 };
 function bannerHtml(){
  var p=plan();
  if(p.mode==="premium") return '<div style="background:#eef7ee;border:1px solid #9fcba3;border-radius:10px;padding:7px 10px;font-size:12px;color:#1c5b27;margin-bottom:10px">&#9989; '+E(B("Premium: unlimited entries, saved in your Cloud Backup.","Premium: പരിധിയില്ലാത്ത എൻട്രികൾ, ക്ലൗഡ് ബാക്കപ്പിൽ സൂക്ഷിക്കുന്നു."))+'</div>';
  if(p.mode==="trial") return '<div style="background:#fff8e8;border:1px solid #d2b478;border-radius:10px;padding:7px 10px;font-size:12px;color:#7a5a1e;margin-bottom:10px">&#127942; '+E(B("Premium trial: "+p.left+" days left - enjoy all features. Saved on this phone only (Premium keeps a Cloud Backup).","Premium പരീക്ഷണം: "+p.left+" ദിവസം ബാക്കി - എല്ലാ സൗകര്യങ്ങളും ആസ്വദിക്കൂ. ഈ ഫോണിൽ മാത്രം സൂക്ഷിക്കുന്നു (Premium-ൽ ക്ലൗഡ് ബാക്കപ്പ് ഉണ്ട്)."))+'</div>';
  return '<div style="background:#fff3e6;border:2px solid #e0a526;border-radius:12px;padding:10px;margin-bottom:10px;font-size:13px"><b>&#127942; '+E(B("You are managing your business like a pro!","നിങ്ങൾ ബിസിനസ് ഒരു പ്രൊഫഷണലിനെപ്പോലെ നടത്തുന്നു!"))+'</b><br>'+E(B("Continue without limits with Premium. Your records stay safe - view and export them any time.","പരിധിയില്ലാതെ തുടരാൻ Premium എടുക്കൂ. നിങ്ങളുടെ കണക്കുകൾ സുരക്ഷിതമാണ് - എപ്പോഴും കാണാനും എടുക്കാനും കഴിയും."))+'<div class="actions" style="margin-top:6px"><button class="primary" onclick="tcAbPremium()">'+E(B("Get Premium","Premium എടുക്കൂ"))+'</button></div></div>';
 }
 function entryRowHtml(e){
  var isIn=e.type==="in", col=isIn?"#1c6b2c":"#a12d2d";
  var sub=[tcFormatDate(e.date)];
  var vl=vehLabel(e); if(vl) sub.push(vl);
  if(e.customer) sub.push(e.customer);
  if(e.route) sub.push(e.route.length>45?e.route.slice(0,45)+"…":e.route);
  if(e.note) sub.push(e.note);
  if(isDrv(e)){
   if(e.driver) sub.splice(1,0,B("Driver: ","ഡ്രൈവർ: ")+e.driver);
   sub.push(e.direct?B("✅ customer gave it to the driver directly (info only)","✅ കസ്റ്റമർ ഡ്രൈവർക്ക് നേരിട്ട് കൊടുത്തു (അറിയാൻ മാത്രം)"):e.drvPaid?B("✅ given to driver "+tcFormatDate(e.drvPaid),"✅ ഡ്രൈവർക്ക് കൊടുത്തു "+tcFormatDate(e.drvPaid)):B("🔴 to give to the driver","🔴 ഡ്രൈവർക്ക് കൊടുക്കാനുണ്ട്"));
  }
  var h='<div class="listitem" onclick="tcAbEdit(\''+e.id+'\')" style="cursor:pointer">'+
   '<div style="display:flex;justify-content:space-between;gap:8px"><b>'+E(catLabel(e.cat))+(e.src==="bill"?' <span class="muted" style="font-size:11px;font-weight:600">&#9889; '+E(B("from bill","ബില്ലിൽ നിന്ന്"))+'</span>':'')+'</b><b style="color:'+col+'">'+(isIn?"+":"-")+mny(e.amount)+'</b></div>'+
   '<div class="muted" style="font-size:12px">'+E(sub.join(" · "))+'</div>';
  var acts='';
  if(canWrite()) acts+='<button onclick="event.stopPropagation();tcAbEdit(\''+e.id+'\')" style="font-size:12px;padding:4px 10px">&#9998; '+E(B("Edit","തിരുത്തുക"))+'</button>';
  if(!vById(e.vehId)&&vehicles().length) acts+='<button onclick="event.stopPropagation();tcAbAssign(\''+e.id+'\')" style="font-size:12px;padding:4px 10px">'+E(B("Choose vehicle","വാഹനം തിരഞ്ഞെടുക്കുക"))+'</button>';
  if(e.type==="in"&&e.src==="bill") acts+='<button onclick="event.stopPropagation();tcAbTripExp(\''+e.id+'\')" style="font-size:12px;padding:4px 10px">- '+E(B("Expense of this trip","ഈ ട്രിപ്പിന്റെ ചെലവ്"))+'</button>';
  if(isDrv(e)&&!e.direct&&canWrite()) acts+='<button onclick="event.stopPropagation();tcAbDrvPaid(\''+e.id+'\')" style="font-size:12px;padding:4px 10px">'+E(e.drvPaid?B("Undo 'given'","'കൊടുത്തു' റദ്ദാക്കുക"):B("Given to driver","ഡ്രൈവർക്ക് കൊടുത്തു"))+'</button>';
  if(e.type==="in"&&e.src==="bill") acts+='<button onclick="event.stopPropagation();tcAbTip(\''+e.id+'\')" style="font-size:12px;padding:4px 10px">&#127873; '+E(B("+ Tip","+ ടിപ്പ്"))+'</button>';
  if(acts) h+='<div class="actions" style="margin-top:4px">'+acts+'</div>';
  return h+'</div>';
 }
 function vehCardHtml(v){
  var s=vstats(v);
  var h='<div class="listitem" onclick="tcAbVeh(\''+v.id+'\')" style="cursor:pointer"><div style="display:flex;justify-content:space-between;gap:8px"><b>&#128663; '+E(v.name)+'</b><span class="muted">'+E(v.no||"")+'</span></div>'+
   '<div style="font-size:13px;margin-top:3px">'+E(B("Income","വരവ്"))+' <b style="color:#1c6b2c">'+mny(s.inc)+'</b> &middot; '+E(B("Expense","ചെലവ്"))+' <b style="color:#a12d2d">'+mny(s.out)+'</b></div>'+
   '<div style="font-size:13px">'+E(B("Profit from running","ഓട്ടത്തിലെ ലാഭം"))+' <b style="color:'+(s.net>=0?'#1c6b2c':'#a12d2d')+'">'+mny(s.net)+'</b></div>';
  if(s.invested>0){
   h+='<div class="muted" style="font-size:12px">'+(s.remaining>0?E(B("Still to recover: ","ഇനി തിരിച്ചുകിട്ടാനുള്ളത്: "))+mny(s.remaining)+(s.left?" ("+E(B("about "+s.left+" months","ഏകദേശം "+s.left+" മാസം"))+")":""):'&#9989; '+E(B("Investment recovered","മുടക്ക് തിരിച്ചുകിട്ടി")))+'</div>';
  }
  return h+'</div>';
 }
 function pageHtml(){
  if(!ST._init){ ST._init=1; if(typeof window.tcDbHtml==="function") ST.tab="day"; }   /* the Day Book is the first thing seen */
  var list=filtered(), t=sums(list), vs=vehicles();
  var isDay=(ST.tab==="day"&&typeof window.tcDbHtml==="function");
  var vopts=[["all",B("All vehicles","എല്ലാ വാഹനങ്ങളും")]].concat(vs.map(function(v){ return [v.id,v.name+(v.no?" ("+v.no+")":"")]; }));
  if(entries().some(function(e){ return !vById(e.vehId); })) vopts.push(["none",B("No vehicle chosen","വാഹനം തിരഞ്ഞെടുത്തിട്ടില്ല")]);
  var popts=[["month",B("This month","ഈ മാസം")],["last",B("Last month","കഴിഞ്ഞ മാസം")],["year",B("This year","ഈ വർഷം")],["all",B("All time","എല്ലാ കാലവും")]];
  function tabsRow(){ return '<div class="tcAbTabs" style="display:flex;gap:4px;margin-top:10px;overflow-x:auto"><button style="flex:1 1 auto;padding:7px 4px;font-size:12px;white-space:nowrap" class="'+(ST.tab==="entries"?"primary":"")+'" onclick="tcAbSet(\'tab\',\'entries\')">'+E(B("Entries","എൻട്രികൾ"))+' ('+list.length+')</button>'+(typeof window.tcDbHtml==="function"?'<button style="flex:1 1 auto;padding:7px 4px;font-size:12px;white-space:nowrap" class="'+(ST.tab==="day"?"primary":"")+'" onclick="tcAbSet(\'tab\',\'day\')">&#128210; '+E(B("Day Book","ദിവസ ബുക്ക്"))+'</button>':'')+'<button style="flex:1 1 auto;padding:7px 4px;font-size:12px;white-space:nowrap" class="'+(ST.tab==="veh"?"primary":"")+'" onclick="tcAbSet(\'tab\',\'veh\')">&#128663; '+E(B("Vehicle Book","വാഹന ബുക്ക്"))+'</button>'+(typeof window.tcTrListHtml==="function"?'<button style="flex:1 1 auto;padding:7px 4px;font-size:12px;white-space:nowrap" class="'+(ST.tab==="trips"?"primary":"")+'" onclick="tcAbSet(\'tab\',\'trips\')">&#129523; '+E(B("Trips","ട്രിപ്പുകൾ"))+'</button>':'')+'</div>'; }
  var h=(isDay&&plan().mode==="premium")?"":bannerHtml();
  function pendHtml(){ var h='';
  var pend=pending();
  if(pend.length){
   var tot=pend.reduce(function(a,x){ return a+x.bal; },0);
   h+='<details'+(pend.length<=5?' open':'')+' style="margin:8px 0;border:1px solid #e3d3a5;border-radius:10px;padding:6px 10px;background:#fffaf0"><summary style="cursor:pointer;font-size:13px"><b>'+E(B("To receive on bills: ","ബില്ലുകളിൽ കിട്ടാനുള്ളത്: "))+mny(tot)+'</b> ('+pend.length+')</summary>'+
    pend.slice(0,30).map(function(x){ return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:13px"><span>'+E(x.customer)+(x.due?' <span class="muted" style="font-size:11px">'+(x.due<todayIso()?'&#128308; ':'')+E(B("promised ","തരാമെന്ന് പറഞ്ഞത് ")+tcFormatDate(x.due))+'</span>':'')+'</span><span><b>'+mny(x.bal)+'</b> <button onclick="tcAbReceive(\''+x.id+'\')" style="font-size:12px;padding:3px 8px">&#10004; '+E(B("Received","കിട്ടി"))+'</button> <button onclick="tcAbOpenBill(\''+x.id+'\')" style="font-size:12px;padding:3px 8px">'+E(B("Bill","ബിൽ"))+'</button></span></div>'; }).join("")+'</details>';
  }
  return h; }
  function actionsHtml(part){ var h='';
  if(part!=="more") h+='<div class="grid" style="margin-top:10px;grid-template-columns:1fr 1fr;gap:8px"><button class="primary" style="background:#1c6b2c;border-color:#1c6b2c;font-size:17px;padding:14px 8px" onclick="tcAbAdd(\'in\')">+ '+E(B("Income","വരവ്"))+'</button><button class="primary" style="background:#a12d2d;border-color:#a12d2d;font-size:17px;padding:14px 8px" onclick="tcAbAdd(\'out\')">- '+E(B("Expense","ചെലവ്"))+'</button></div>';
  if(part==="btn") return h;
  h+='<details id="abMore" style="margin-top:8px"><summary style="cursor:pointer;font-size:13px;padding:4px 0">&#8943; '+E(B("More: Tip, Drivers, Profit report, Excel, CSV","കൂടുതൽ: ടിപ്പ്, ഡ്രൈവർമാർ, ലാഭ റിപ്പോർട്ട്, Excel, CSV"))+'</summary>'+drvLineHtml()+'<div class="actions" style="margin-top:6px"><button onclick="tcAbTip()">&#127873; '+E(B("Tip","ടിപ്പ്"))+'</button>'+(entries().some(isDrv)?'<button onclick="tcAbDrvTips()">&#128100; '+E(B("Driver tips","ഡ്രൈവർ ടിപ്പ്"))+'</button>':'')+(typeof window.tcDrvList==="function"?'<button onclick="tcDrvList()">&#128101; '+E(B("Drivers","ഡ്രൈവർമാർ"))+'</button>':'')+(typeof window.tcPrOpen==="function"?'<button onclick="tcPrOpen()">&#128200; '+E(B("Profit report","ലാഭ റിപ്പോർട്ട്"))+'</button>':'')+'<button class="primary" style="background:#1d6f42;border-color:#1d6f42" onclick="tcAbXlsx()">&#128202; Excel ('+E(popts.filter(function(o){ return o[0]===ST.period; })[0][1])+')</button><button onclick="tcAbCsv()">&#128190; '+E(B("CSV for other software","CSV (മറ്റ് സോഫ്റ്റ്‌വെയറിന്)"))+'</button></div></details>';
  return h; }
  function hintsHtml(){ var h='';
  var un=entries().filter(function(e){ return !vById(e.vehId); }).length;
  if(!vs.length&&un) h+='<div class="muted" style="font-size:12px;margin-top:6px">&#128663; '+E(B("Add your vehicles (Vehicle Book tab, or choose one when editing an entry) to see profit vehicle-wise.","വാഹനം തിരിച്ചുള്ള ലാഭം കാണാൻ നിങ്ങളുടെ വാഹനങ്ങൾ ചേർക്കൂ (വാഹന ബുക്ക് ടാബിൽ, അല്ലെങ്കിൽ എൻട്രി തിരുത്തുമ്പോൾ വാഹനം തിരഞ്ഞെടുത്ത്)."))+'</div>';
  if(vs.length&&un) h+='<div class="muted" style="font-size:12px;margin-top:6px">'+E(B(un+" entries have no vehicle chosen - tap 'Choose vehicle' on them.",un+" എൻട്രികൾക്ക് വാഹനം തിരഞ്ഞെടുത്തിട്ടില്ല - അവയിലെ 'വാഹനം തിരഞ്ഞെടുക്കുക' അമർത്തുക."))+'</div>';
  return h; }
  function drvLineHtml(){ var h='', owed=drvOwed();
  if(t.drv>0||owed>0) h+='<div class="muted" style="font-size:12px;margin-top:6px">&#127873; '+E(B("Driver tips (not counted in income): ","ഡ്രൈവർ ടിപ്പ് (വരവിൽ കൂട്ടിയിട്ടില്ല): "))+(t.drv>0?E(B("this period ","ഈ കാലയളവിൽ "))+'<b>'+mny(t.drv)+'</b> ':'')+(owed>0?'&middot; <b style="color:#b3261e">'+E(B("still to give the driver: ","ഡ്രൈവർക്ക് കൊടുക്കാനുള്ളത്: "))+mny(owed)+'</b>':'')+'</div>';
  return h; }
  if(!isDay) h+='<div class="grid tcAbSum" style="grid-template-columns:repeat(3,1fr);gap:6px"><div class="metric" onclick="tcAbDrill(\'in\')" style="cursor:pointer">'+E(B("Income","വരവ്"))+'<b style="color:#1c6b2c">'+mny(t.inc)+'</b></div><div class="metric" onclick="tcAbDrill(\'out\')" style="cursor:pointer">'+E(B("Expense","ചെലവ്"))+'<b style="color:#a12d2d">'+mny(t.out)+'</b></div><div class="metric" onclick="tcAbDrill(\'net\')" style="cursor:pointer">'+E(B("Profit","ലാഭം"))+'<b style="color:'+(t.net>=0?'#1c6b2c':'#a12d2d')+'">'+mny(t.net)+'</b></div></div>';
  if(!isDay) h+='<div class="muted" style="font-size:11.5px;margin-top:2px">'+E(popts.filter(function(o){ return o[0]===ST.period; })[0][1])+'</div>';
  h+=actionsHtml(isDay?"btn":"");
  h+=tabsRow();
  if(ST.tab==="day"&&typeof window.tcDbHtml==="function"){
   /* Day Book: only the vehicle choice stays on top ('abPeriod' is kept hidden so the page can refresh itself) */
   h+='<select id="abPeriod" style="display:none"><option value=""></option></select><label style="display:'+(vs.length>1||ST.veh!=="all"?"block":"none")+';margin-top:6px">'+E(B("Vehicle","വാഹനം"))+sel("abVehF",vopts,ST.veh,"tcAbSet('veh',this.value)")+'</label>';
  }else{
  h+='<div class="grid" style="margin-top:8px"><label>'+E(B("Period","കാലയളവ്"))+sel("abPeriod",popts,ST.period,"tcAbSet('period',this.value)")+'</label><label>'+E(B("Vehicle","വാഹനം"))+sel("abVehF",vopts,ST.veh,"tcAbSet('veh',this.value)")+'</label></div>';
  }
  if(ST.tab==="entries") h+='<div class="muted" style="font-size:11.5px;margin-top:4px">&#128073; '+E(B("Tap Income, Expense or Profit to see where it came from, with dates.","വരവ്, ചെലവ്, ലാഭം എന്നിവയിൽ തൊട്ടാൽ എവിടെ നിന്നാണെന്ന് തീയതി സഹിതം കാണാം."))+'</div>';
  h+=pendHtml();
  h+=hintsHtml();
  if(ST.tab==="day"&&typeof window.tcDbHtml==="function"){
   h+=window.tcDbHtml()+actionsHtml("more");
  }else if(ST.tab==="trips"&&typeof window.tcTrListHtml==="function"){
   h+=window.tcTrListHtml();
  }else if(ST.tab==="veh"){
   h+='<div class="actions"><button class="primary" onclick="tcAbVehForm(\'\')">+ '+E(B("Add vehicle","വാഹനം ചേർക്കുക"))+'</button>'+((db.vehicles||[]).length?'<button onclick="tcAbImportVeh()">'+E(B("Add from my vehicles","എന്റെ വാഹനങ്ങളിൽ നിന്ന് ചേർക്കുക"))+'</button>':'')+'</div>';
   h+=vs.map(vehCardHtml).join("")||'<p class="muted">'+E(B("No vehicle in the book yet. Add each vehicle with its purchase details - every income and expense of that vehicle is then counted under it.","വാഹന ബുക്കിൽ ഇതുവരെ വാഹനമില്ല. ഓരോ വാഹനവും വാങ്ങിയ വിവരങ്ങളോടെ ചേർക്കൂ - ആ വാഹനത്തിന്റെ എല്ലാ വരവും ചെലവും അതിന്റെ കീഴിൽ കണക്കാകും."))+'</p>';
  }else{
   if(list.length&&canWrite()) h+='<p class="muted" style="font-size:12px;margin:6px 0">'+E(B("Tap an entry or its Edit button to change or delete it.","എൻട്രിയിൽ അല്ലെങ്കിൽ അതിലെ 'തിരുത്തുക' ബട്ടണിൽ അമർത്തിയാൽ തിരുത്താം / ഇല്ലാതാക്കാം."))+'</p>';
   h+=list.slice(0,ST.limit).map(entryRowHtml).join("")||'<p class="muted">'+E(B("No entries for this selection. Payments you record in Billing appear here by themselves.","ഈ തിരഞ്ഞെടുപ്പിൽ എൻട്രികളില്ല. ബില്ലിംഗിൽ രേഖപ്പെടുത്തുന്ന പേയ്മെന്റുകൾ ഇവിടെ സ്വയം വരും."))+'</p>';
   if(list.length>ST.limit) h+='<div class="actions"><button onclick="tcAbMore()">'+E(B("Show more","കൂടുതൽ കാണിക്കുക"))+'</button></div>';
  }
  return h;
 }
 function renderBook(){
  var s=S0();
  if(!s.accStart){ s.accStart=nowIso(); persist(); }
  migrateOld();
  try{ tidyCats(); }catch(e){}
  syncAuto();
  app().innerHTML=card(B("Trip & Accounts","ട്രിപ്പ് & അക്കൗണ്ട്സ്"),pageHtml());
 }
 window.accounts=function(){ try{ renderBook(); }catch(e){ app().innerHTML=card("Trip & Accounts","<p class='muted'>Could not open: "+E(e&&e.message)+"</p>"); } };
 window.tcAbSet=function(k,v){ ST[k]=v; if(k!=="tab"&&k!=="limit") ST.limit=40; renderBook(); };
 window.tcAbMore=function(){ ST.limit+=40; renderBook(); };
 /* money received later for a bill: added to the bill's own payments, so Billing and the book always agree */
 window.tcAbReceive=function(tripId){
  if(typeof window.tcBlRecv==="function"){ window.tcBlRecv(tripId); return; }   /* the shared 'Money received' screen (tc-bills.js) */
  var row=pending().filter(function(x){ return x.id===tripId; })[0]; if(!row) return;
  if(!canWrite()){ locked(); return; }
  modal('<h2>'+E(B("Money received","പണം കിട്ടി"))+'</h2><p class="muted" style="font-size:13px">'+E(row.customer)+' &middot; '+E(B("Balance due","ബാക്കി"))+' <b>'+mny(row.bal)+'</b></p>'+
   '<div class="grid"><label>'+E(B("Amount received","കിട്ടിയ തുക"))+'<input id="abRecAmt" type="number" inputmode="decimal" min="0" value="'+(Math.round(row.bal*100)/100)+'"></label>'+
   '<label>'+E(B("Paid by","പേയ്മെന്റ് രീതി"))+sel("abRecMode",[["UPI","UPI"],["Cash","Cash"],["Other","Other"]],"UPI")+'</label></div>'+
   '<p class="muted" style="font-size:12px">'+E(B("This is also recorded as a payment on the bill.","ഇത് ബില്ലിലും പേയ്മെന്റായി രേഖപ്പെടുത്തും."))+'</p>'+
   '<div class="actions"><button class="primary" onclick="tcAbReceiveSave(\''+tripId+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>');
 };
 window.tcAbReceiveSave=function(tripId){
  var row=pending().filter(function(x){ return x.id===tripId; })[0];
  var t=(db.trips||[]).filter(function(x){ return x.id===tripId; })[0];
  var amt=parseFloat(val("abRecAmt"));
  if(!row||!t) return;
  if(!(amt>0)){ say(B("Enter the amount","തുക നൽകുക")); return; }
  if(amt>row.bal+0.5){ say(B("More than the balance due ("+mny(row.bal)+")","ബാക്കി തുകയേക്കാൾ കൂടുതൽ ("+mny(row.bal)+")")); return; }
  t.payments=t.payments||[];
  t.payments.push({amount:amt,method:val("abRecMode")||"UPI",at:nowIso()});
  persist(); syncAuto(); closeModal(); say(B("Saved - added to the bill and the book","സേവ് ചെയ്തു - ബില്ലിലും ബുക്കിലും ചേർത്തു")); renderBook();
 };
window.tcAbRefresh=function(){ try{ if($("abPeriod")) renderBook(); }catch(e){} };
 /* a tip made while marking money received on a bill (called from tc-bills.js); false when the book is not writable */
 window.tcAbAddTip=function(o){
  if(!canWrite()||!o||!(+o.amount>0)) return false;
  var t=(db.trips||[]).filter(function(x){ return x.id===o.tripId; })[0]; if(!t) return false;
  var q=(db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0]||{};
  var v=matchVehicle(q.vehicleNo,q.vehicle);
  var ne={id:uid(),type:"in",src:"manual",created:nowIso(),date:o.date||todayIso(),amount:Math.round(+o.amount*100)/100,cat:(o.forDriver||o.direct)?"Tip (driver)":"Tip",
   vehId:v?v.id:"",vehNo:q.vehicleNo||"",vehName:q.vehicle||"",mode:o.mode||"",note:o.note||"",customer:t.customer||q.customer||"",route:routeOf(t,q),tripId:t.id,driver:t.driverName||""};
  if(o.direct){ ne.direct=true; ne.drvPaid=ne.date; }
  EL().push(ne);
  persist(); return true;
 };
 window.tcAbDrvPaid=function(id){
  var e=eById(id); if(!e) return;
  if(!canWrite()){ locked(); return; }
  if(e.drvPaid){ if(!confirm(B("Mark this tip as NOT given to the driver yet?","ഈ ടിപ്പ് ഡ്രൈവർക്ക് ഇതുവരെ കൊടുത്തിട്ടില്ല എന്ന് മാറ്റട്ടേ?"))) return; e.drvPaid=""; }
  else e.drvPaid=todayIso();
  persist(); renderBook();
 };

 /* ---------- driver tips: by driver, this week / this month / all (direct tips are info only) ---------- */
 var DT={per:"month"};
 function driverNames(){
  var m={};
  entries().forEach(function(e){ if(isDrv(e)&&e.driver) m[e.driver]=1; });
  (db.trips||[]).forEach(function(t){ if(t&&t.driverName) m[t.driverName]=1; });
  return Object.keys(m).sort();
 }
 function weekStartIso(){ var d=new Date(); d.setDate(d.getDate()-((d.getDay()+6)%7)); return ymd(d); }
 function dtFrom(){
  if(DT.per==="week") return weekStartIso();
  if(DT.per==="month") return todayIso().slice(0,8)+"01";
  return "";
 }
 window.tcAbDrvTips=function(per){
  if(per) DT.per=per;
  var from=dtFrom(), by={};
  entries().filter(function(e){ return isDrv(e)&&(!from||e.date>=from); }).forEach(function(e){
   var n=e.driver||"";
   var r=by[n]||(by[n]={name:n,toGive:0,given:0,direct:0,list:[]});
   var a=+e.amount||0;
   if(e.direct) r.direct+=a; else if(e.drvPaid) r.given+=a; else r.toGive+=a;
   r.list.push(e);
  });
  var rows=Object.keys(by).map(function(k){ return by[k]; }).sort(function(a,b){ return b.toGive-a.toGive||(b.given+b.direct)-(a.given+a.direct); });
  var T={toGive:0,given:0,direct:0};
  rows.forEach(function(r){ T.toGive+=r.toGive; T.given+=r.given; T.direct+=r.direct; });
  var pers=[["week",B("This week","ഈ ആഴ്ച")],["month",B("This month","ഈ മാസം")],["all",B("All time","എല്ലാ കാലവും")]];
  var h='<h2>&#128100; '+E(B("Driver tips","ഡ്രൈവർ ടിപ്പ്"))+'</h2>'+
   '<div class="actions" style="margin-bottom:6px">'+pers.map(function(p){ return '<button class="'+(DT.per===p[0]?'primary':'')+'" onclick="tcAbDrvTips(\''+p[0]+'\')">'+E(p[1])+'</button>'; }).join("")+'</div>'+
   '<div style="font-size:13px;margin-bottom:6px">'+E(B("To give: ","കൊടുക്കാനുള്ളത്: "))+'<b style="color:'+(T.toGive>0?'#b3261e':'#1c6b2c')+'">'+mny(T.toGive)+'</b> &middot; '+E(B("Given by me: ","ഞാൻ കൊടുത്തത്: "))+'<b>'+mny(T.given)+'</b> &middot; '+E(B("Customer gave directly: ","കസ്റ്റമർ നേരിട്ട് കൊടുത്തത്: "))+'<b>'+mny(T.direct)+'</b></div>'+
   '<p class="muted" style="font-size:11.5px;margin:0 0 6px">'+E(B("Driver tips are not part of your income or profit.","ഡ്രൈവർ ടിപ്പ് നിങ്ങളുടെ വരവിലോ ലാഭത്തിലോ ഉൾപ്പെടില്ല."))+'</p>';
  if(!rows.length) h+='<p class="muted">'+E(B("No driver tips in this period.","ഈ കാലയളവിൽ ഡ്രൈവർ ടിപ്പ് ഇല്ല."))+'</p>';
  rows.forEach(function(r){
   h+='<details style="border:1px solid #d6dfe6;border-radius:10px;padding:6px 10px;margin:6px 0"'+(r.toGive>0?' open':'')+'><summary style="cursor:pointer;font-size:13.5px"><b>'+E(r.name||B("Driver not named","ഡ്രൈവറുടെ പേര് ഇല്ല"))+'</b> &middot; '+E(B("to give ","കൊടുക്കാനുള്ളത് "))+'<b style="color:'+(r.toGive>0?'#b3261e':'#1c6b2c')+'">'+mny(r.toGive)+'</b></summary>'+
    '<div class="muted" style="font-size:12px;margin:3px 0">'+E(B("Given by me ","ഞാൻ കൊടുത്തത് "))+mny(r.given)+' &middot; '+E(B("direct from customer ","കസ്റ്റമർ നേരിട്ട് "))+mny(r.direct)+'</div>'+
    r.list.sort(function(a,b){ return a.date<b.date?1:-1; }).map(function(e){
     var st=e.direct?B("direct","നേരിട്ട്"):e.drvPaid?B("given "+tcFormatDate(e.drvPaid),"കൊടുത്തു "+tcFormatDate(e.drvPaid)):B("to give","കൊടുക്കണം");
     return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:3px 0;font-size:12.5px"><span>'+E(tcFormatDate(e.date)+(e.customer?" · "+e.customer:""))+' <span class="muted">('+E(st)+')</span></span><span><b>'+mny(e.amount)+'</b>'+(!e.direct&&canWrite()?' <button style="font-size:11px;padding:2px 8px" onclick="tcAbDrvTipFlip(\''+e.id+'\')">'+E(e.drvPaid?B("Undo","റദ്ദാക്കുക"):B("Given","കൊടുത്തു"))+'</button>':'')+'</span></div>';
    }).join("")+
    (r.toGive>0&&canWrite()?'<div class="actions" style="margin-top:4px"><button class="primary" style="font-size:12px" onclick="tcAbDrvAllGiven('+JSON.stringify(r.name).replace(/"/g,"&quot;")+')">'+E(B("All given to him","എല്ലാം കൊടുത്തു"))+'</button></div>':'')+
    '</details>';
  });
  h+='<div class="actions"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>';
  modal(h);
 };
 window.tcAbDrvTipFlip=function(id){
  var e=eById(id); if(!e||e.direct) return;
  if(!canWrite()){ locked(); return; }
  e.drvPaid=e.drvPaid?"":todayIso(); persist(); renderBook(); window.tcAbDrvTips();
 };
 window.tcAbDrvAllGiven=function(name){
  if(!canWrite()){ locked(); return; }
  var from=dtFrom(), n=0, tot=0;
  entries().forEach(function(e){ if(isDrv(e)&&!e.direct&&!e.drvPaid&&(e.driver||"")===(name||"")&&(!from||e.date>=from)){ n++; tot+=(+e.amount||0); } });
  if(!n) return;
  if(!confirm(B("Mark "+n+" tip(s), "+mny(tot)+", as given to "+(name||"the driver")+"?","ഡ്രൈവർക്ക് "+n+" ടിപ്പ് ("+mny(tot)+") കൊടുത്തു എന്ന് രേഖപ്പെടുത്തട്ടേ?"))) return;
  var t=todayIso();
  entries().forEach(function(e){ if(isDrv(e)&&!e.direct&&!e.drvPaid&&(e.driver||"")===(name||"")&&(!from||e.date>=from)) e.drvPaid=t; });
  persist(); renderBook(); window.tcAbDrvTips();
 };
 /* a new expense that belongs to a trip (used by the trip report in tc-tripcards.js) */
 window.tcAbTripExpFor=function(tripId){
  if(!canWrite()){ locked(); return; }
  var t=(db.trips||[]).filter(function(x){ return x.id===tripId; })[0]; if(!t) return;
  var q=(db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0]||{};
  var v=matchVehicle(q.vehicleNo,q.vehicle);
  PRE={customer:t.customer||q.customer||"",route:routeOf(t,q),tripId:t.id,date:(t.startDate||q.startDate||todayIso()),cat:"Fuel"};
  entryForm(null,"out",v?v.id:"-");
 };
 /* read-only helpers for tc-tripcards.js */
 /* a typed trip payment that is not on a bill = a quick trip of its own (2026-12-24) */
 function quickTrip(e){ return !!(e&&e.type==="in"&&!e.deleted&&!e.tripId&&e.src!=="bill"&&(e.cat==="Trip income"||e.cat==="Trip balance"||e.cat==="Advance")); }
 function quickOn(d){ return entries().filter(function(e){ return quickTrip(e)&&e.date===d; }); }
 function quickLabel(e){ return [e.customer,e.note].filter(Boolean).join(" · ")||B("Trip payment","ട്രിപ്പ് പേയ്മെന്റ്"); }
 window.__tcAbApi={quickTrip:quickTrip,quickLabel:quickLabel,eById:eById,mny:mny,filtered:filtered,sums:sums,popts:function(){ return [["month",B("This month","ഈ മാസം")],["last",B("Last month","കഴിഞ്ഞ മാസം")],["year",B("This year","ഈ വർഷം")],["all",B("All time","എല്ലാ കാലവും")]]; },entries:entries,ST:ST,periodRange:periodRange,vById:vById,matchVehicle:matchVehicle,isDrv:isDrv,catLabel:catLabel,canWrite:canWrite,routeOf:routeOf,todayIso:todayIso};
 /* new entry for a chosen day (used by the Day Book) */
 window.tcAbAddOn=function(type,day){ if(!canWrite()){ locked(); return; } PRE={date:day||todayIso()}; entryForm(null,type); };
 window.tcAbOpenBill=function(tripId){
  view("billing");
  setTimeout(function(){ var bt=document.querySelector("#billTrip"); if(bt){ bt.value=tripId; try{ loadBill(); }catch(e){} } },0);
 };


 /* ---------- tap Income / Expense / Profit: where it came from, with dates ---------- */
 function drvShort(r){ r=String(r||""); return r.length>40?r.slice(0,40)+"…":r; }
 function groupsOf(list){
  var m={}, a=[];
  list.forEach(function(e){ var g=m[e.cat]; if(!g){ g=m[e.cat]={cat:e.cat,sum:0,items:[]}; a.push(g); } g.sum+=(+e.amount||0); g.items.push(e); });
  return a.sort(function(x,y){ return y.sum-x.sum; });
 }
 function drillGroupsHtml(groups,total,col){
  if(!groups.length) return '<p class="muted" style="font-size:13px">'+E(B("Nothing in this period.","ഈ കാലയളവിൽ ഒന്നുമില്ല."))+'</p>';
  return groups.map(function(g){
   var rows=g.items.slice().sort(function(a,b){ return a.date<b.date?1:a.date>b.date?-1:0; }).map(function(e){
    var who=[e.customer,vehLabel(e),drvShort(e.route)].filter(Boolean).join(" · ");
    return '<div onclick="closeModal();tcAbEdit(\''+e.id+'\')" style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid #eee;font-size:12.5px;cursor:pointer"><span><b>'+E(tcFormatDate(e.date))+'</b>'+(who?' &middot; '+E(who):'')+(e.mode?' &middot; '+E(e.mode):'')+(e.note?'<br><span class="muted">'+E(e.note)+'</span>':'')+'</span><b style="color:'+col+';white-space:nowrap">'+mny(e.amount)+'</b></div>';
   }).join("");
   return '<details style="border:1px solid #e1e1e1;border-radius:10px;padding:6px 10px;margin:6px 0"><summary style="cursor:pointer;display:flex;justify-content:space-between;gap:8px;font-size:14px"><span><b>'+E(catLabel(g.cat))+'</b> <span class="muted">('+g.items.length+')</span></span><span><b style="color:'+col+'">'+mny(g.sum)+'</b> <span class="muted" style="font-size:12px">'+(total>0?Math.round(g.sum*100/total):0)+'%</span></span></summary>'+rows+'</details>';
  }).join("");
 }
 /* Day Book: the month of the viewed day, small, under the day's balance (this month's IN / OUT / Profit, same vehicle choice) */
 window.tcAbMonthStrip=function(day){
  var pre=String(day||todayIso()).slice(0,7);
  var l=entries().filter(function(e){
   if(String(e.date).slice(0,7)!==pre) return false;
   if(ST.veh==="all") return true;
   if(ST.veh==="none") return !e.vehId||!vById(e.vehId);
   return e.vehId===ST.veh;
  }), t=sums(l), isNow=(pre===todayIso().slice(0,7));
  var name=isNow?B("This month","ഈ മാസം"):pre.slice(5,7)+"-"+pre.slice(0,4);
  var cell=function(lb,v,c){ return '<div style="flex:1;text-align:center"><div style="font-size:11.5px;color:#4a5a63">'+E(lb)+'</div><div style="font-size:16px;font-weight:800;color:'+c+'">'+mny(v)+'</div></div>'; };
  return '<div id="abMonthStrip" onclick="tcAbMonthDays(\''+pre+'\')" style="cursor:pointer;border:1px solid #cfd8de;border-radius:12px;padding:8px 6px;margin-top:8px;background:#fff"><div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin:0 6px 2px"><span>&#128197; '+E(name)+'</span><span style="font-weight:600;color:#0b6b78">'+E(B("day by day","ദിവസം തോറും"))+' &#9656;</span></div><div style="display:flex;gap:4px">'+
   cell(B("Income","വരവ്"),t.inc,"#1c6b2c")+cell(B("Expense","ചെലവ്"),t.out,"#a12d2d")+cell(B("Profit","ലാഭം"),t.net,t.net<0?"#a12d2d":"#1c6b2c")+'</div></div>';
 };
 /* tap on the month strip: every day of that month with its IN / OUT / difference; tap a day to open it in the Day Book */
 window.tcAbMonthDays=function(pre){
  var l=entries().filter(function(e){
   if(String(e.date).slice(0,7)!==pre) return false;
   if(ST.veh==="all") return true;
   if(ST.veh==="none") return !e.vehId||!vById(e.vehId);
   return e.vehId===ST.veh;
  }), by={};
  l.forEach(function(e){ if(isDrv(e)) return; var d=by[e.date]||(by[e.date]={i:0,o:0,n:0}); if(e.type==="in") d.i+=(+e.amount||0); else d.o+=(+e.amount||0); d.n++; });
  var days=Object.keys(by).sort().reverse(), t=sums(l);
  var fd=function(x){ try{ return tcFormatDate(x); }catch(e){ return x; } };
  var name=(pre===todayIso().slice(0,7))?B("This month","ഈ മാസം"):pre.slice(5,7)+"-"+pre.slice(0,4);
  var h='<h2>&#128197; '+E(name)+'</h2>'+
   '<div style="display:flex;gap:4px;margin-bottom:8px"><div style="flex:1;text-align:center"><div style="font-size:11.5px">'+E(B("Income","വരവ്"))+'</div><b style="font-size:17px;color:#1c6b2c">'+mny(t.inc)+'</b></div><div style="flex:1;text-align:center"><div style="font-size:11.5px">'+E(B("Expense","ചെലവ്"))+'</div><b style="font-size:17px;color:#a12d2d">'+mny(t.out)+'</b></div><div style="flex:1;text-align:center"><div style="font-size:11.5px">'+E(B("Profit","ലാഭം"))+'</div><b style="font-size:17px;color:'+(t.net<0?"#a12d2d":"#1c6b2c")+'">'+mny(t.net)+'</b></div></div>'+
   (ST.veh!=="all"?'<p class="muted" style="font-size:12px;margin:0 0 6px">'+E(ST.veh==="none"?B("No vehicle chosen","വാഹനം തിരഞ്ഞെടുത്തിട്ടില്ല"):((vById(ST.veh)||{}).no||(vById(ST.veh)||{}).name||""))+'</p>':'')+
   '<div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;padding:4px 4px;border-bottom:2px solid #cfd8de"><span style="flex:1.3">'+E(B("Day","ദിവസം"))+'</span><span style="flex:1;text-align:right;color:#1c6b2c">'+E(B("IN","വരവ്"))+'</span><span style="flex:1;text-align:right;color:#a12d2d">'+E(B("OUT","ചെലവ്"))+'</span><span style="flex:1;text-align:right">'+E(B("Diff","വ്യത്യാസം"))+'</span></div>';
  if(!days.length) h+='<p class="muted">'+E(B("No entries in this month.","ഈ മാസത്തിൽ എൻട്രികൾ ഇല്ല."))+'</p>';
  days.forEach(function(d){
   var x=by[d], net=x.i-x.o;
   h+='<div onclick="tcAbOpenDay(\''+d+'\')" style="display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:8px 4px;border-bottom:1px solid #e3eef0;cursor:pointer"><span style="flex:1.3">'+E(fd(d))+'<br><span class="muted" style="font-size:11px">'+x.n+' '+E(B("entries","എൻട്രി"))+'</span></span><span style="flex:1;text-align:right;color:#1c6b2c">'+(x.i?mny(x.i):'-')+'</span><span style="flex:1;text-align:right;color:#a12d2d">'+(x.o?mny(x.o):'-')+'</span><b style="flex:1;text-align:right;color:'+(net<0?"#a12d2d":"#1c6b2c")+'">'+mny(net)+'</b></div>';
  });
  h+='<p class="muted" style="font-size:11.5px;margin-top:8px">'+E(B("Tap a day to open it in the Day Book.","ഒരു ദിവസത്തിൽ തൊട്ടാൽ അത് Day Book-ൽ തുറക്കും."))+'</p><div class="actions"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>';
  modal(h);
 };
 /* 2027-01-02 (owner: day and month could be seen, not the year): a YEAR strip under the month strip (Day Book); tap -> the 12 months of that
    year with IN / OUT / profit (◀ ▶ for other years); tap a month -> its days (tcAbMonthDays). Same vehicle filter; driver tips not counted. */
 function vehPass(e){ if(ST.veh==="all") return true; if(ST.veh==="none") return !e.vehId||!vById(e.vehId); return e.vehId===ST.veh; }
 window.tcAbYearStrip=function(day){
  var y=String(day||todayIso()).slice(0,4), l=entries().filter(function(e){ return String(e.date).slice(0,4)===y&&vehPass(e); }), t=sums(l);
  var name=(y===todayIso().slice(0,4))?B("This year","ഈ വർഷം")+" ("+y+")":y;
  var cell=function(lb,v,c){ return '<div style="flex:1;text-align:center"><div style="font-size:11.5px;color:#4a5a63">'+E(lb)+'</div><div style="font-size:15px;font-weight:800;color:'+c+'">'+mny(v)+'</div></div>'; };
  return '<div id="abYearStrip" onclick="tcAbYearMonths(\''+y+'\')" style="cursor:pointer;border:1px solid #cfd8de;border-radius:12px;padding:8px 6px;margin-top:8px;background:#fff"><div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin:0 6px 2px"><span>&#128198; '+E(name)+'</span><span style="color:#2f6f7d">'+E(B("Months ›","മാസം തിരിച്ച് ›"))+'</span></div><div style="display:flex;gap:4px">'+
   cell(B("Income","വരവ്"),t.inc,"#1c6b2c")+cell(B("Expense","ചെലവ്"),t.out,"#a12d2d")+cell(B("Profit","ലാഭം"),t.net,t.net<0?"#a12d2d":"#1c6b2c")+'</div></div>';
 };
 window.tcAbYearMonths=function(y){
  y=String(y||todayIso().slice(0,4));
  var l=entries().filter(function(e){ return String(e.date).slice(0,4)===y&&vehPass(e); }), by={}, t=sums(l);
  l.forEach(function(e){ if(isDrv(e)) return; var m=String(e.date).slice(0,7), d=by[m]||(by[m]={i:0,o:0,n:0}); if(e.type==="in") d.i+=(+e.amount||0); else d.o+=(+e.amount||0); d.n++; });
  var MN=[B("January","ജനുവരി"),B("February","ഫെബ്രുവരി"),B("March","മാർച്ച്"),B("April","ഏപ്രിൽ"),B("May","മെയ്"),B("June","ജൂൺ"),B("July","ജൂലൈ"),B("August","ഓഗസ്റ്റ്"),B("September","സെപ്റ്റംബർ"),B("October","ഒക്ടോബർ"),B("November","നവംബർ"),B("December","ഡിസംബർ")];
  var nowY=todayIso().slice(0,4);
  var h='<div style="display:flex;align-items:center;gap:8px"><button onclick="tcAbYearMonths(\''+(+y-1)+'\')" style="padding:6px 12px">&#9664;</button><h2 style="flex:1;text-align:center;margin:0">&#128198; '+E(y)+'</h2>'+(y<nowY?'<button onclick="tcAbYearMonths(\''+(+y+1)+'\')" style="padding:6px 12px">&#9654;</button>':'<span style="width:44px"></span>')+'</div>'+
   '<div style="display:flex;gap:4px;margin:8px 0"><div style="flex:1;text-align:center"><div style="font-size:11.5px">'+E(B("Income","വരവ്"))+'</div><b style="font-size:16px;color:#1c6b2c">'+mny(t.inc)+'</b></div><div style="flex:1;text-align:center"><div style="font-size:11.5px">'+E(B("Expense","ചെലവ്"))+'</div><b style="font-size:16px;color:#a12d2d">'+mny(t.out)+'</b></div><div style="flex:1;text-align:center"><div style="font-size:11.5px">'+E(B("Profit","ലാഭം"))+'</div><b style="font-size:16px;color:'+(t.net<0?'#a12d2d':'#1c6b2c')+'">'+mny(t.net)+'</b></div></div>'+
   (ST.veh!=="all"?'<p class="muted" style="font-size:12px;margin:0 0 6px">'+E(ST.veh==="none"?B("No vehicle chosen","വാഹനം തിരഞ്ഞെടുത്തിട്ടില്ല"):((vById(ST.veh)||{}).no||(vById(ST.veh)||{}).name||""))+'</p>':'')+
   '<div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;padding:4px;border-bottom:2px solid #cfd8de"><span style="flex:1.3">'+E(B("Month","മാസം"))+'</span><span style="flex:1;text-align:right;color:#1c6b2c">'+E(B("IN","വരവ്"))+'</span><span style="flex:1;text-align:right;color:#a12d2d">'+E(B("OUT","ചെലവ്"))+'</span><span style="flex:1;text-align:right">'+E(B("Profit","ലാഭം"))+'</span></div>';
  var ms=Object.keys(by).sort().reverse();
  if(!ms.length) h+='<p class="muted">'+E(B("No entries in this year.","ഈ വർഷം എൻട്രികൾ ഇല്ല."))+'</p>';
  ms.forEach(function(m){ var x=by[m], net=x.i-x.o;
   h+='<div onclick="tcAbMonthDays(\''+m+'\')" style="display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:8px 4px;border-bottom:1px solid #e3eef0;cursor:pointer"><span style="flex:1.3">'+E(MN[+m.slice(5,7)-1])+'<br><span class="muted" style="font-size:11px">'+x.n+' '+E(B("entries","എൻട്രി"))+'</span></span><span style="flex:1;text-align:right;color:#1c6b2c">'+mny(x.i)+'</span><span style="flex:1;text-align:right;color:#a12d2d">'+mny(x.o)+'</span><b style="flex:1;text-align:right;color:'+(net<0?'#a12d2d':'#1c6b2c')+'">'+mny(net)+'</b></div>';
  });
  h+='<p class="muted" style="font-size:11.5px;margin-top:8px">'+E(B("Tap a month to see its days.","ഒരു മാസത്തിൽ തൊട്ടാൽ അതിലെ ദിവസങ്ങൾ കാണാം."))+'</p><div class="actions"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>';
  modal(h);
 };
 /* 2027-01-02 (owner: years of accounts before the app are in Khata Book - the real balance is a big minus): "Previous balance" (മുൻ ബാലൻസ്)
    for the Day Book - db.accOpening = [{id, amount (+ had / - short), date (the balance BEFORE this day), vehId ("" = the whole book), note}].
    It only moves the Day Book's opening / closing balance from that day on; it is NOT income, expense or profit anywhere (other screens never read it).
    Part of the Cloud Backup like the book. */
 function openings(){ if(!Array.isArray(db.accOpening)) db.accOpening=[]; return db.accOpening; }
 function obPass(o){ if(ST.veh==="all") return true; if(ST.veh==="none") return !o.vehId||!vById(o.vehId); return o.vehId===ST.veh; }
 window.tcAbOpeningFor=function(day){   /* sum of the previous balances that count on this day (their date <= day), for the chosen vehicle filter */
  var s=0, L=[]; openings().forEach(function(o){ if(o&&!o.deleted&&o.date<=day&&obPass(o)){ s+=(+o.amount||0); L.push(o); } });
  return {sum:Math.round(s*100)/100,list:L};
 };
 window.tcAbOpeningList=function(){ return openings().filter(function(o){ return o&&!o.deleted; }); };
 window.tcAbOpeningForm=function(id){
  if(!canWrite()){ say(B("Only the owner can change this.","ഉടമയ്ക്ക് മാത്രമേ മാറ്റാൻ കഴിയൂ.")); return; }
  var o=id?openings().filter(function(x){ return x.id===id; })[0]:null, neg=o?(+o.amount<0):true, amt=o?Math.abs(+o.amount||0):"";
  var first=entries().map(function(e){ return e.date; }).filter(Boolean).sort()[0]||todayIso();
  var vs=(db.accVehicles||[]).filter(function(v){ return !v.deleted; });
  var h='<h2>'+E(B("Previous balance","മുൻ ബാലൻസ്"))+'</h2>'+
   '<p class="muted" style="font-size:12.5px;margin:0 0 6px">'+E(B("The balance from before you started this app (e.g. from Khata Book). It is added to the Day Book's opening balance from the date below - it is not income, expense or profit.","ഈ ആപ്പ് തുടങ്ങുന്നതിന് മുമ്പുള്ള ബാലൻസ് (ഉദാ: ഖാത്ത ബുക്കിലേത്). താഴെയുള്ള തീയതി മുതൽ Day Book-ലെ തുടക്ക ബാലൻസിൽ ചേരും - വരവോ ചെലവോ ലാഭമോ ആയി കൂട്ടില്ല."))+'</p>'+
   '<div id="obSign" style="display:flex;gap:6px;margin:6px 0"><button type="button" data-v="-" onclick="tcAbObSign(\'-\')" style="flex:1'+(neg?';background:#fdeeee;border:2px solid #a12d2d;font-weight:800':'')+'">&#10134; '+E(B("Minus (short / owed)","മൈനസ് (കുറവ് / കടം)"))+'</button><button type="button" data-v="+" onclick="tcAbObSign(\'+\')" style="flex:1'+(!neg?';background:#eaf6ec;border:2px solid #1c6b2c;font-weight:800':'')+'">&#10133; '+E(B("Plus (in hand)","പ്ലസ് (കയ്യിൽ)"))+'</button></div>'+
   '<input type="hidden" id="obNeg" value="'+(neg?"1":"0")+'">'+
   '<label>'+E(B("Amount","തുക"))+'<input id="obAmt" type="number" inputmode="decimal" value="'+E(amt)+'"></label>'+
   '<label>'+E(B("Balance before this date","ഈ തീയതിക്ക് മുമ്പുള്ള ബാലൻസ്"))+'<input id="obDate" type="date" value="'+E(o?o.date:first)+'"></label>'+
   (vs.length>1?'<label>'+E(B("For","ഏതിന്"))+'<select id="obVeh"><option value="">'+E(B("The whole book","മുഴുവൻ ബുക്കിനും"))+'</option>'+vs.map(function(v){ return '<option value="'+E(v.id)+'"'+(o&&o.vehId===v.id?' selected':'')+'>'+E([v.name,v.no].filter(Boolean).join(" · "))+'</option>'; }).join("")+'</select></label>':'')+
   '<label>'+E(B("Note (optional)","കുറിപ്പ് (ഓപ്ഷണൽ)"))+'<input id="obNote" maxlength="80" value="'+E(o&&o.note||"")+'" placeholder="'+E(B("e.g. Khata Book balance","ഉദാ: ഖാത്ത ബുക്കിലെ ബാലൻസ്"))+'"></label>'+
   '<div class="actions"><button class="primary" onclick="tcAbObSave(\''+E(id||"")+'\')">'+E(B("Save","സേവ്"))+'</button>'+(o?'<button onclick="tcAbObDel(\''+E(o.id)+'\')" style="color:#a12d2d">'+E(B("Delete","ഡിലീറ്റ്"))+'</button>':'')+'<button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>';
  modal(h);
 };
 window.tcAbObSign=function(v){
  var n=document.getElementById("obNeg"); if(n) n.value=(v==="-")?"1":"0";
  var bs=document.querySelectorAll("#obSign button");
  Array.prototype.forEach.call(bs,function(b){ var on=b.getAttribute("data-v")===v; b.style.fontWeight=on?"800":""; b.style.border=on?("2px solid "+(v==="-"?"#a12d2d":"#1c6b2c")):""; b.style.background=on?(v==="-"?"#fdeeee":"#eaf6ec"):""; });
 };
 window.tcAbObSave=function(id){
  var a=parseFloat((document.getElementById("obAmt")||{}).value), d=(document.getElementById("obDate")||{}).value||"";
  if(!(a>0)){ say(B("Enter the amount","തുക നൽകുക")); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){ say(B("Choose the date","തീയതി തിരഞ്ഞെടുക്കുക")); return; }
  var neg=(document.getElementById("obNeg")||{}).value==="1", ve=document.getElementById("obVeh"), note=((document.getElementById("obNote")||{}).value||"").replace(/\s+/g," ").trim().slice(0,80);
  var L=openings(), o=id?L.filter(function(x){ return x.id===id; })[0]:null;
  if(!o){ o={id:(typeof uid==="function"?uid():("ob"+Date.now())),created:new Date().toISOString()}; L.push(o); }
  o.amount=Math.round((neg?-a:a)*100)/100; o.date=d; o.vehId=ve?ve.value:""; o.note=note; o.updated=new Date().toISOString();
  try{ save(); }catch(e){}
  try{ closeModal(); }catch(e){}
  say(B("Previous balance saved","മുൻ ബാലൻസ് സേവ് ചെയ്തു")); renderBook();
 };
 window.tcAbObDel=function(id){
  if(!confirm(B("Delete this previous balance?","ഈ മുൻ ബാലൻസ് ഡിലീറ്റ് ചെയ്യട്ടേ?"))) return;
  var o=openings().filter(function(x){ return x.id===id; })[0]; if(o){ o.deleted=true; o.updated=new Date().toISOString(); }
  try{ save(); }catch(e){}
  try{ closeModal(); }catch(e){}
  renderBook();
 };
 window.tcAbOpenDay=function(d){ try{ closeModal(); }catch(e){} ST.tab="day"; if(typeof window.tcDbSet==="function") window.tcDbSet(d); else renderBook(); };
 window.tcAbDrill=function(kind){
  var list=filtered().filter(function(e){ return !isDrv(e); });
  var ins=list.filter(function(e){ return e.type==="in"; }), outs=list.filter(function(e){ return e.type!=="in"; });
  var ti=sums(list), perLabel=({month:B("This month","ഈ മാസം"),last:B("Last month","കഴിഞ്ഞ മാസം"),year:B("This year","ഈ വർഷം"),all:B("All time","എല്ലാ കാലവും")})[ST.period];
  var head=function(t){ return '<h2>'+t+'</h2><p class="muted" style="font-size:12px;margin:0 0 6px">'+E(perLabel)+(ST.veh!=="all"?' &middot; '+E(ST.veh==="none"?B("No vehicle chosen","വാഹനം തിരഞ്ഞെടുത്തിട്ടില്ല"):(vById(ST.veh)?vById(ST.veh).name:"")):'')+' &middot; '+E(B("Tap a line to edit it.","ഒരു വരിയിൽ തൊട്ടാൽ തിരുത്താം."))+'</p>'; };
  var h;
  if(kind==="in") h=head(E(B("Income","വരവ്"))+': <span style="color:#1c6b2c">'+mny(ti.inc)+'</span>')+drillGroupsHtml(groupsOf(ins),ti.inc,"#1c6b2c");
  else if(kind==="out") h=head(E(B("Expense","ചെലവ്"))+': <span style="color:#a12d2d">'+mny(ti.out)+'</span>')+drillGroupsHtml(groupsOf(outs),ti.out,"#a12d2d");
  else{
   h=head(E(B("Profit","ലാഭം"))+': <span style="color:'+(ti.net>=0?'#1c6b2c':'#a12d2d')+'">'+mny(ti.net)+'</span>')+
    '<h3 style="margin:8px 0 2px;font-size:15px">'+E(B("Income","വരവ്"))+' '+mny(ti.inc)+'</h3>'+drillGroupsHtml(groupsOf(ins),ti.inc,"#1c6b2c")+
    '<h3 style="margin:10px 0 2px;font-size:15px">'+E(B("Expense","ചെലവ്"))+' '+mny(ti.out)+'</h3>'+drillGroupsHtml(groupsOf(outs),ti.out,"#a12d2d")+
    '<div style="margin-top:10px;font-size:15px"><b>'+E(B("Profit","ലാഭം"))+' = '+mny(ti.inc)+' - '+mny(ti.out)+' = <span style="color:'+(ti.net>=0?'#1c6b2c':'#a12d2d')+'">'+mny(ti.net)+'</span></b></div>';
   if(ST.veh==="all"&&vehicles().length>1){
    h+='<h3 style="margin:10px 0 2px;font-size:15px">'+E(B("By vehicle","വാഹനം തിരിച്ച്"))+'</h3>'+vehicles().map(function(v){
     var s2=sums(list.filter(function(e){ return e.vehId===v.id; }));
     return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:3px 0"><span>'+E(v.name+(v.no?" ("+v.no+")":""))+'</span><b style="color:'+(s2.net>=0?'#1c6b2c':'#a12d2d')+'">'+mny(s2.net)+'</b></div>';
    }).join("");
   }
   var pd=pending(); if(pd.length) h+='<p class="muted" style="font-size:12px;margin-top:8px">'+E(B("Not counted yet: still to receive on bills ","ഇതിൽ കൂട്ടിയിട്ടില്ല: ബില്ലുകളിൽ കിട്ടാനുള്ളത് "))+'<b>'+mny(pd.reduce(function(a,x){ return a+x.bal; },0))+'</b></p>';
  }
  modal(h+'<div class="actions"><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>');
 };

 /* ---------- add / edit an entry ---------- */
 function catSelectHtml(type,cur){
  var opts=catList(type).map(function(c){ return [c,catLabel(c)]; });
  if(cur&&catList(type).indexOf(cur)<0) opts.push([cur,catLabel(cur)]);
  opts.push(["__new__","+ "+B("New category","പുതിയ വിഭാഗം")]);
  return sel("abCat",opts,cur||opts[0][0],"tcAbCatChange('"+type+"')");
 }
/* a typed "new category" that is really a note (e.g. "left tyre air filling at mobile") is matched to the closest existing category */
 var CAT_RULES={
  out:[[/tyre|tire|puncture|air fill|nitrogen|ടയർ/i,"Tyre"],[/fuel|diesel|petrol|ഡീസൽ|ഇന്ധനം/i,"Fuel"],[/toll|ടോൾ/i,"Toll"],[/parking|പാർക്കിംഗ്/i,"Parking"],
   [/puc|pollution|fitness|ഫിറ്റ്നസ്/i,"Permit / Tax"],[/insur|ഇൻഷുറൻസ്/i,"Insurance"],[/permit|tax|പെർമിറ്റ്/i,"Permit / Tax"],[/\bemi\b|loan/i,"EMI"],
   [/service|repair|garage|workshop|oil|സർവീസ്|റിപ്പയർ/i,"Service / Repair"],[/wash|കഴുക/i,"Washing"],[/bata|wage|salary|ബത്ത|കൂലി/i,"Driver wages / bata"],[/food|meal|lunch|dinner|breakfast|hotel|lodge|stay|room|ഭക്ഷണം|ചായ|താമസം/i,"Food / Stay"],
   [/recharge|internet|mobile bill/i,"Mobile / Internet"],[/commission|കമ്മീഷൻ/i,"Commission paid"]],
  in:[[/tip|ടിപ്പ്/i,"Tip"],[/advance|അഡ്വാൻസ്/i,"Trip income"],[/commission|കമ്മീഷൻ/i,"Commission received"],[/trip|ട്രിപ്പ്/i,"Trip income"]]
 };
 function lev(a,b){
  var m=a.length,n=b.length,d=[],i,j; for(i=0;i<=m;i++){ d[i]=[i]; } for(j=0;j<=n;j++) d[0][j]=j;
  for(i=1;i<=m;i++) for(j=1;j<=n;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a.charAt(i-1)===b.charAt(j-1)?0:1));
  return d[m][n];
 }
 function catNear(low,list){
  low=low.replace(/[^a-z0-9\u0d00-\u0d7f]/g,""); if(low.length<4) return "";
  var best="",bd=9;
  list.forEach(function(c){
   var w=c.toLowerCase().replace(/[^a-z0-9\u0d00-\u0d7f]/g,""); if(w.length<4) return;
   var dist=lev(low,w), lim=w.length>=7?2:1;
   if(dist<=lim&&dist<bd){ bd=dist; best=c; }
   else if(bd>1&&(w.indexOf(low)===0||low.indexOf(w)===0)&&Math.abs(w.length-low.length)<=2){ bd=1; best=c; }
  });
  return best;
 }
 function catGuess(type,text){
  var low=text.toLowerCase(), list=catList(type), i;
  for(i=0;i<list.length;i++){ if(list[i].toLowerCase()===low||catLabel(list[i]).toLowerCase()===low) return {cat:list[i],note:""}; }
  var rules=CAT_RULES[type]||[];
  for(i=0;i<rules.length;i++){
   if(rules[i][0].test(text)&&list.indexOf(rules[i][1])>=0){
    var c=rules[i][1];
    if(confirm(B('"'+text+'" looks like the category "'+c+'". OK = use "'+c+'" (your words go into the Note). Cancel = make it a new category.','"'+text+'" എന്നത് "'+catLabel(c)+'" വിഭാഗമാണോ? OK = "'+catLabel(c)+'" ഉപയോഗിക്കും (നിങ്ങൾ എഴുതിയത് കുറിപ്പിൽ വരും). Cancel = പുതിയ വിഭാഗമായി ചേർക്കും.')))
     return {cat:c,note:text};
    return null;
   }
  }
  /* a typo or a near copy of an existing category (e.g. "Tyres", "Parkng", "Fuell") -> offer the existing one */
  var near=catNear(low,list);
  if(near){
   if(confirm(B('Did you mean the existing category "'+near+'"? OK = use "'+near+'". Cancel = make "'+text+'" a new category.','നിലവിലുള്ള "'+catLabel(near)+'" വിഭാഗമാണോ ഉദ്ദേശിച്ചത്? OK = "'+catLabel(near)+'" ഉപയോഗിക്കുക. Cancel = "'+text+'" പുതിയ വിഭാഗമാക്കുക.')))
    return {cat:near,note:""};
   return null;
  }
  if(text.length>24){
   var o=type==="in"?"Other income":"Other";
   if(confirm(B('That looks like a note, not a category name. OK = category "'+o+'" and your words in the Note. Cancel = keep it as a new category.','ഇത് വിഭാഗത്തിന്റെ പേരിനേക്കാൾ ഒരു കുറിപ്പാണെന്ന് തോന്നുന്നു. OK = വിഭാഗം "'+catLabel(o)+'", നിങ്ങൾ എഴുതിയത് കുറിപ്പിൽ. Cancel = പുതിയ വിഭാഗമായി നിലനിർത്തും.'))) return {cat:o,note:text};
  }
  return null;
 }
 window.tcAbCatChange=function(type){
  var s=$("abCat"); if(!s) return;
  if(s.value==="__new__"){
   var n=(prompt(B("Name of the new category","പുതിയ വിഭാഗത്തിന്റെ പേര്"))||"").trim().slice(0,100), noteAdd="";
   if(n){ var gs=catGuess(type,n); if(gs){ n=gs.cat; noteAdd=gs.note; } }
   n=n.slice(0,40);
   if(n){ var l=customCats(type); if(l.indexOf(n)<0&&catList(type).indexOf(n)<0){ l.push(n); persist(); } }
   var cur=n||catList(type)[0];
   var host=s.parentNode; if(host){ host.innerHTML=E(B("Category","വിഭാഗം"))+catSelectHtml(type,cur); }
   if(noteAdd){ var nt=$("abNote"); if(nt&&!nt.value) nt.value=noteAdd; }
  }
  litToggle();
 };
 /* a "category" that is really a sentence (e.g. "Marazzo left tyre air filling at mobile") is turned back into a note: its entries go to the closest real category, the words move into the Note */
 function tidyCats(){
  var s=S0(), ch=false;
  ["in","out"].forEach(function(type){
   var L=customCats(type);
   L.slice().forEach(function(c){
    if(!(c.length>24||c.trim().split(/\s+/).length>3)) return;
    var to=(type==="in"?"Other income":"Other");
    (CAT_RULES[type]||[]).some(function(r){ if(r[0].test(c)&&catList(type).indexOf(r[1])>=0){ to=r[1]; return true; } return false; });
    EL().forEach(function(e){ if(e.type===type&&e.cat===c){ e.cat=to; e.note=e.note?(e.note.indexOf(c)<0?e.note+" · "+c:e.note):c; e.edited=true; } });
    L.splice(L.indexOf(c),1); ch=true;
   });
  });
  if(ch) persist();
 }
 function litToggle(){
  var s=$("abCat"), r=$("abLitRow"); if(r&&s) r.style.display=(s.value==="Fuel")?"":"none";
  var tr=$("abTipDrvRow"); if(tr&&s) tr.style.display=(s.value==="Tip")?"flex":"none";
 }
 /* vehicles to offer: the book's own, plus the ones seen in bills / in "my vehicles" that are not in the book yet
    (choosing one of those adds it to the book when the entry is saved) */
 var SUG=[];
 function suggestions(){
  var out=[], seen={};
  function add(no,name){
   name=String(name||"").trim(); no=String(no||"").trim();
   if(!name&&!no) return;
   if(matchVehicle(no,name)) return;
   var k=nv(no)||name.toLowerCase(); if(seen[k]) return; seen[k]=1;
   out.push({name:name||no,no:no.toUpperCase()});
  }
  (db.vehicles||[]).forEach(function(x){ if(x) add(x.no,x.name); });
  entries().forEach(function(e){ if(!vById(e.vehId)) add(e.vehNo,e.vehName); });
  return out.slice(0,12);
 }
 function vehSelectHtml(cur){
  SUG=suggestions();
  var opts=[["",B("- not chosen -","- തിരഞ്ഞെടുത്തിട്ടില്ല -")]].concat(vehicles().map(function(v){ return [v.id,v.name+(v.no?" ("+v.no+")":"")]; }));
  SUG.forEach(function(x,i){ opts.push(["sug:"+i,"+ "+x.name+(x.no?" ("+x.no+")":"")+" - "+B("add to book","ബുക്കിൽ ചേർക്കുക")]); });
  opts.push(["__new__","+ "+B("New vehicle (type name / number)","പുതിയ വാഹനം (പേര് / നമ്പർ ടൈപ്പ് ചെയ്യുക)")]);
  return sel("abVeh",opts,cur||"","tcAbVehChange()");
 }
 window.tcAbVehChange=function(){
  var s=$("abVeh"); if(!s||s.value!=="__new__") return;
  var nm=(prompt(B("Vehicle name (e.g. Innova Crysta)","വാഹനത്തിന്റെ പേര് (ഉദാ: Innova Crysta)"))||"").trim().slice(0,40);
  var no=(prompt(B("Vehicle number (e.g. KL 18 X 1234)","വാഹന നമ്പർ (ഉദാ: KL 18 X 1234)"))||"").trim().slice(0,20);
  var id="";
  if(nm||no){
   var ex=matchVehicle(no,nm);
   if(ex) id=ex.id; else { id=uid(); VL().push({id:id,name:nm||no,no:no.toUpperCase(),purchaseDate:"",price:"",down:"",loan:"",emi:"",emiDay:"",loanEnd:"",note:"",created:nowIso()}); persist(); }
  }
  var host=s.parentNode; if(host) host.innerHTML=E(B("Vehicle","വാഹനം"))+vehSelectHtml(id);
 };
 /* the chosen vehicle's id; a suggested vehicle is added to the book now */
 function vehVal(){
  var v=val("abVeh");
  if(v==="__new__") return "";
  if(v.indexOf("sug:")===0){
   var x=SUG[+v.slice(4)]; if(!x) return "";
   var ex=matchVehicle(x.no,x.name); if(ex) return ex.id;
   var id=uid(); VL().push({id:id,name:x.name,no:x.no,purchaseDate:"",price:"",down:"",loan:"",emi:"",emiDay:"",loanEnd:"",note:"",created:nowIso()});
   return id;
  }
  return v;
 }
 /* optional "For trip" box on an expense: pick the trip this expense belongs to, so it shows in that trip's report (owner 2026-11-02: a Rs.300 driver wage typed in the book was not in the trip's Expenses) */
 function tripSelHtml(cur,simple){
  var L=(db.trips||[]).map(function(t){
   var q=(db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0]; if(!q) return null;
   return {id:t.id,d:String(t.startDate||q.startDate||t.created||"").slice(0,10),nm:t.customer||q.customer||"",r:routeOf(t,q)};
  }).filter(Boolean);
  entries().forEach(function(e){ if(quickTrip(e)) L.push({id:"ab:"+e.id,d:e.date,nm:quickLabel(e),r:mny(e.amount)+" "+B("(no bill)","(ബിൽ ഇല്ല)")}); });
  L.sort(function(a,b){ return a.d<b.d?1:a.d>b.d?-1:0; });
  var shown=L.slice(0,40); if(cur&&!shown.some(function(x){ return x.id===cur; })){ var c=L.filter(function(x){ return x.id===cur; })[0]; if(c) shown.push(c); }
  if(!shown.length) return "";
  var opts=[["",B("- not for a trip -","- ട്രിപ്പിന് വേണ്ടിയല്ല -")]].concat(shown.map(function(x){ return [x.id,[x.d?tcFormatDate(x.d):"",x.nm,x.r].filter(Boolean).join(" · ")]; }));
  if(simple) return '<label id="abTripRow">'+E(B("Which trip","ഏത് ട്രിപ്പ്"))+sel("abTrip",opts,cur||"","tcAbTripChange()")+'</label>';
  return '<label>'+E(B("For trip (optional)","ഏത് ട്രിപ്പിന് (ഓപ്ഷണൽ)"))+sel("abTrip",opts,cur||"")+'</label>';
 }

 /* ---------- simple new-expense form (owner 2026-11-09): amount first, "Trip expense | Vehicle expense", small category buttons ---------- */
 var KIND="";
 var TRIP_CH=["Fuel","Driver wages / bata","Toll","Parking","Food / Stay"], VEH_CH=["Fuel","EMI","Insurance","Permit / Tax","Service / Repair","Tyre"];
 function tripQ(t){ return (db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0]||null; }
 function tripsOn(d){   /* trips running on this date, newest first */
  return (db.trips||[]).filter(function(t){
   var q=tripQ(t); if(!q) return false;
   var d0=String(t.startDate||q.startDate||"").slice(0,10); if(!d0) return false;
   var n=Math.max(1,parseInt(t.days||q.days||1,10)||1), d1=new Date(d0+"T12:00:00"); d1.setDate(d1.getDate()+n-1);
   return d>=d0&&d<=ymd(d1);
  }).sort(function(a,b){ var x=String(a.startDate||""), y=String(b.startDate||""); return x<y?1:x>y?-1:0; });
 }
 function tripVehId(tid){ if(String(tid||"").indexOf("ab:")===0){ var qe=eById(String(tid).slice(3)); return qe&&qe.vehId&&vById(qe.vehId)?qe.vehId:""; } var t=(db.trips||[]).filter(function(x){ return x.id===tid; })[0], q=t?tripQ(t):null, v=q?matchVehicle(q.vehicleNo,q.vehicle):null; return v?v.id:""; }
 function chipsHtml(kind,cur){
  return (kind==="veh"?VEH_CH:TRIP_CH).map(function(c){
   return '<button type="button" class="'+(c===cur?"primary":"")+'" data-cat="'+E(c)+'" onclick="tcAbPick(this.getAttribute(\'data-cat\'))" style="font-size:13px;padding:6px 10px">'+E(catLabel(c))+'</button>';
  }).join("")+'<button type="button" onclick="tcAbMoreForm()" style="font-size:13px;padding:6px 10px">'+E(B("Other…","മറ്റുള്ളവ…"))+'</button>';
 }
 window.tcAbPick=function(c){
  var s=$("abCat"); if(!s) return;
  if(!Array.prototype.some.call(s.options,function(o){ return o.value===c; })){ var o=document.createElement("option"); o.value=c; o.textContent=catLabel(c); s.insertBefore(o,s.firstChild); }
  s.value=c; litToggle();
  try{ s.dispatchEvent(new Event("change",{bubbles:true})); }catch(e){}
  var box=$("abChips"); if(box) Array.prototype.forEach.call(box.querySelectorAll("button[data-cat]"),function(b){ b.className=(b.getAttribute("data-cat")===c)?"primary":""; });
 };
 window.tcAbMoreForm=function(){
  var m=$("abMoreBox"); if(!m) return;
  var open=m.style.display==="none"; m.style.display=open?"":"none";
  var b=$("abMoreBtn"); if(b) b.innerHTML=E(open?B("▲ Less","▲ കുറയ്ക്കുക"):B("▼ More (other category, paid by, litres, note)","▼ കൂടുതൽ (മറ്റ് വിഭാഗം, പേയ്മെന്റ് രീതി, ലിറ്റർ, കുറിപ്പ്)"));
  if(open) litToggle();
 };
 window.tcAbKind=function(k){
  KIND=k;
  ["trip","veh"].forEach(function(x){ var b=$("abK_"+x); if(b) b.className=(x===k)?"primary":""; });
  var tr=$("abTripRow"), vr=$("abVehRow"), tsel=$("abTrip");
  if(k==="veh"){ if(tsel) tsel.value=""; if(tr) tr.style.display="none"; if(vr) vr.style.display=""; }
  else{
   if(tr) tr.style.display="";
   if(tsel&&!tsel.value&&tsel.getAttribute("data-def")) tsel.value=tsel.getAttribute("data-def");
   tcAbTripChange();
  }
  var cur=val("abCat"), list=(k==="veh"?VEH_CH:TRIP_CH), other=(k==="veh"?TRIP_CH:VEH_CH);
  if(list.indexOf(cur)<0&&other.indexOf(cur)>=0) cur=list[0];
  var box=$("abChips"); if(box) box.innerHTML=chipsHtml(k,cur);
  tcAbPick(cur);
 };
 window.tcAbTripChange=function(){   /* the vehicle comes from the trip; ask for it only if the trip has none */
  var tsel=$("abTrip"), vr=$("abVehRow"), vs=$("abVeh"); if(KIND==="veh"){ return; }
  var v=tsel?tsel.value:"", vid=v?tripVehId(v):"";
  if(vid&&vs){ vs.value=vid; if(vr) vr.style.display="none"; }
  else if(vr) vr.style.display="";
 };
 function simpleOutForm(cur,vehId){
  var fixed=!!(PRE&&PRE.tripId), d=(PRE&&PRE.date)||todayIso();
  var on=fixed?[]:tripsOn(d), qo=fixed?[]:quickOn(d), defTrip=fixed?"":(on[0]?on[0].id:(qo[0]?"ab:"+qo[0].id:""));
  var kind=fixed?"trip":((PRE&&PRE.cat&&VEH_CH.indexOf(PRE.cat)>0&&TRIP_CH.indexOf(PRE.cat)<0)?"veh":(defTrip?"trip":"veh"));
  KIND=kind;
  if((kind==="veh"?VEH_CH:TRIP_CH).indexOf(cur)<0&&!(PRE&&PRE.cat)) cur="Fuel";
  var ts=fixed?"":tripSelHtml(kind==="trip"?defTrip:"",true);
  if(ts&&defTrip) ts=ts.replace('<select id="abTrip"','<select id="abTrip" data-def="'+E(defTrip)+'"');
  var vid=vehId||(ST.veh!=="all"&&ST.veh!=="none"?ST.veh:(vehicles().length===1?vehicles()[0].id:""));
  if(kind==="trip"&&defTrip&&tripVehId(defTrip)) vid=tripVehId(defTrip);
  var vhide=(kind==="trip"&&((fixed&&vehId&&vehId!=="-"&&vById(vehId))||(defTrip&&tripVehId(defTrip))));
  return '<label>'+E(B("Amount","തുക"))+'<input id="abAmt" type="number" inputmode="decimal" min="0" value="" style="font-size:22px;font-weight:700"></label>'+
   '<div class="actions" style="margin:8px 0"><button type="button" id="abK_trip" class="'+(kind==="trip"?"primary":"")+'" onclick="tcAbKind(\'trip\')">&#129523; '+E(B("Trip expense","ട്രിപ്പ് ചെലവ്"))+'</button><button type="button" id="abK_veh" class="'+(kind==="veh"?"primary":"")+'" onclick="tcAbKind(\'veh\')">&#128663; '+E(B("Vehicle expense","വാഹന ചെലവ്"))+'</button></div>'+
   '<div class="actions" id="abChips" style="margin:6px 0">'+chipsHtml(kind,cur)+'</div>'+
   '<div class="grid">'+
   '<label>'+E(B("Date","തീയതി"))+tcDateInputHtml("abDate",d)+'</label>'+
   (ts?ts.replace('<label id="abTripRow"','<label id="abTripRow" style="display:'+(kind==="trip"?"":"none")+'"'):"")+
   '<label id="abVehRow" style="display:'+(vhide?"none":"")+'">'+E(B("Vehicle","വാഹനം"))+vehSelectHtml(vid)+'</label></div>'+
   '<div class="actions" style="margin-top:6px"><button type="button" id="abMoreBtn" onclick="tcAbMoreForm()" style="font-size:13px">'+E(B("▼ More (other category, paid by, litres, note)","▼ കൂടുതൽ (മറ്റ് വിഭാഗം, പേയ്മെന്റ് രീതി, ലിറ്റർ, കുറിപ്പ്)"))+'</button></div>'+
   '<div id="abMoreBox" style="display:none"><div class="grid">'+
   '<label>'+E(B("Category","വിഭാഗം"))+catSelectHtml("out",cur)+'</label>'+
   '<label>'+E(B("Paid by","പേയ്മെന്റ് രീതി"))+sel("abMode",[["",B("- not noted -","- രേഖപ്പെടുത്തിയിട്ടില്ല -")]].concat(MODES.map(function(m){ return [m,m]; })),"")+'</label>'+
   '<label id="abLitRow" style="display:'+(cur==="Fuel"?"":"none")+'">'+E(B("Fuel litres (optional)","ഇന്ധനം ലിറ്റർ (ഓപ്ഷണൽ)"))+'<input id="abLit" type="number" inputmode="decimal" min="0" value=""></label>'+
   '<label>'+E(B("Note","കുറിപ്പ്"))+'<input id="abNote" value=""></label></div></div>';
 }
 function entryForm(e,type,vehId){
  var isNew=!e, t=e?e.type:type, cur=e?e.cat:((PRE&&PRE.cat)||catList(t)[0]);
  var tipDrv=(t==="in"&&cur==="Tip (driver)"); if(tipDrv) cur="Tip";
  var h='<h2>'+(isNew?(t==="in"?E(B("Add income","വരവ് ചേർക്കുക")):E(B("Add expense","ചെലവ് ചേർക്കുക"))):E(B("Edit entry","എൻട്രി തിരുത്തുക")))+'</h2>';
  if(e&&e.src==="bill") h+='<p class="muted" style="font-size:12px">&#9889; '+E(B("Made automatically from a bill. You can still change it.","ബില്ലിൽ നിന്ന് സ്വയം ഉണ്ടായത്. നിങ്ങൾക്ക് തിരുത്താം."))+'</p>';
  var info=e?e:(PRE||null);
  KIND="";
  if(info&&(info.customer||info.route)) h+='<p class="muted" style="font-size:12.5px">'+(isNew?E(B("Expense of the trip: ","ട്രിപ്പിന്റെ ചെലവ്: ")):'')+E([info.customer,info.route].filter(Boolean).join(" · "))+'</p>';
  if(isNew&&t==="out"){
   h+=simpleOutForm(cur,vehId)+'<div class="actions"><button class="primary" onclick="tcAbSave(\'\',\'out\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>';
   modal(h); litToggle(); return;
  }
  h+='<div class="grid">'+
   '<label>'+E(B("Date","തീയതി"))+tcDateInputHtml("abDate",e?e.date:((PRE&&PRE.date)||todayIso()))+'</label>'+
   '<label>'+E(B("Amount","തുക"))+'<input id="abAmt" type="number" inputmode="decimal" min="0" value="'+E(e?e.amount:"")+'"></label>'+
   '<label>'+E(B("Category","വിഭാഗം"))+catSelectHtml(t,cur)+'</label>'+
   (t==="in"?'<label id="abTipDrvRow" style="display:none;flex-direction:row;align-items:center;gap:8px"><input id="abTipDrv2" type="checkbox" style="width:auto;flex:none"'+(tipDrv?' checked':'')+'> <span>'+E(B("This tip is for the driver (not my income)","ഈ ടിപ്പ് ഡ്രൈവർക്കുള്ളതാണ് (എന്റെ വരവല്ല)"))+'</span></label>':'')+
   '<label>'+E(B("Vehicle","വാഹനം"))+vehSelectHtml(e?(vById(e.vehId)?e.vehId:((matchVehicle(e.vehNo,e.vehName)||{}).id||"")):(vehId||(ST.veh!=="all"&&ST.veh!=="none"?ST.veh:(vehicles().length===1?vehicles()[0].id:""))))+'</label>'+
   '<label>'+E(B("Paid by","പേയ്മെന്റ് രീതി"))+sel("abMode",[["",B("- not noted -","- രേഖപ്പെടുത്തിയിട്ടില്ല -")]].concat(MODES.map(function(m){ return [m,m]; })),e?e.mode:"")+'</label>'+
   '<label id="abLitRow" style="display:'+(cur==="Fuel"?"":"none")+'">'+E(B("Fuel litres (optional)","ഇന്ധനം ലിറ്റർ (ഓപ്ഷണൽ)"))+'<input id="abLit" type="number" inputmode="decimal" min="0" value="'+E(e&&e.litres?e.litres:"")+'"></label>'+
   (t==="out"&&!(e&&e.src==="bill")&&!(isNew&&PRE&&PRE.tripId)?tripSelHtml(e?e.tripId:""):"")+
   '<label>'+E(B("Note","കുറിപ്പ്"))+'<input id="abNote" value="'+E(e?e.note:"")+'"></label></div>'+
   '<div class="actions"><button class="primary" onclick="tcAbSave(\''+(e?e.id:"")+'\',\''+t+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button>'+(e&&e.type==="in"&&(e.src==="bill"||quickTrip(e))?'<button onclick="tcAbTripExp(\''+e.id+'\')">- '+E(B("Expense of this trip","ഈ ട്രിപ്പിന്റെ ചെലവ്"))+'</button>':'')+
    (e&&quickTrip(e)&&typeof window.tcTrMakeBill==="function"?'<button onclick="tcTrMakeBill(\''+e.id+'\')">&#129534; '+E(B("Make a bill","ബില്ല് ഉണ്ടാക്കുക"))+'</button>':'')+(e?'<button class="danger" onclick="tcAbDel(\''+e.id+'\')">'+E(B("Delete","ഇല്ലാതാക്കുക"))+'</button>':'')+'<button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>';
  modal(h); litToggle();
 }
 window.tcAbAdd=function(type,vehId){ if(!canWrite()){ locked(); return; } PRE=(ST.tab==="day"&&typeof window.tcDbDay==="function")?{date:window.tcDbDay()}:null; entryForm(null,type,vehId); };   /* in the Day Book a new entry is for the day being looked at */
 window.tcAbTripExp=function(id){
  var e=eById(id); if(!e) return;
  if(!canWrite()){ locked(); return; }
  PRE={customer:e.customer||"",route:e.route||"",tripId:e.tripId||(quickTrip(e)?"ab:"+e.id:""),date:e.date,cat:"Fuel"};
  entryForm(null,"out",e.vehId||"-");   /* "-" = the trip's vehicle is not chosen: leave it empty (do not guess) */
 };

 /* ---------- tip: extra money a customer gives for the vehicle (owner's income) or for the driver ---------- */
 var TIPSRC=null;
 /* Live Trip (tc-ltextra.js): a toll / parking / food ... added while the trip runs can also be written here as the vehicle's expense (ltKey ties it to that charge, so removing the charge removes it) */
 var LIVE_CAT={toll:"Toll",parking:"Parking",driverFood:"Food / Stay",driverStay:"Food / Stay",permit:"Permit / Tax",stateTax:"Permit / Tax"};
 window.tcAbReady=function(){ try{ return !!S0().accStart&&canWrite(); }catch(e){ return false; } };
 window.tcAbLiveExp=function(t,ex){
  if(!window.tcAbReady()||!t||!ex||!(+ex.a>0)) return false;
  var key="lt:"+ex.id; if(EL().some(function(e){ return e.ltKey===key&&!e.deleted; })) return true;
  var v=matchVehicle(t.vehicleNo,t.vehicle), last=(t.stops||[]).length?(t.stops[t.stops.length-1].place||""):"";
  EL().push({id:uid(),type:"out",src:"live",ltKey:key,liveTripId:t.id,created:nowIso(),date:localDate(ex.at||nowIso()),amount:Math.round(+ex.a*100)/100,
   cat:LIVE_CAT[ex.k]||"Other",vehId:v?v.id:"",vehNo:t.vehicleNo||"",vehName:t.vehicle||"",mode:"",note:ex.n||"",customer:t.customer||"",route:[t.startPlace,last].filter(Boolean).join(" → ")});
  persist(); return true;
 };
 window.tcAbLiveDel=function(exId){
  var key="lt:"+exId, ch=false;
  EL().forEach(function(e){ if(e.ltKey===key&&!e.deleted){ e.deleted=true; ch=true; } });
  if(ch) persist(); return ch;
 };
 window.tcAbTip=function(fromId){
  if(!canWrite()){ locked(); return; }
  var e=fromId?eById(fromId):null;
  TIPSRC=e?{amt:+e.amount||0,driver:((db.trips||[]).filter(function(x){ return x.id===e.tripId; })[0]||{}).driverName||"",customer:e.customer||"",route:e.route||"",tripId:e.tripId||"",date:e.date,vehId:e.vehId||"",vehNo:e.vehNo||"",vehName:e.vehName||""}:null;
  var vid=e?e.vehId:(ST.veh!=="all"&&ST.veh!=="none"?ST.veh:(vehicles().length===1?vehicles()[0].id:""));
  modal('<h2>&#127873; '+E(B("Tip received","ടിപ്പ് കിട്ടി"))+'</h2>'+
   (e?'<p class="muted" style="font-size:12.5px">'+E([e.customer,e.route&&e.route.length>70?e.route.slice(0,70)+"…":e.route].filter(Boolean).join(" · "))+'</p>':'')+
   '<p class="muted" style="font-size:12px">'+E(B("Extra money the customer gave over the bill. It is NOT added to the bill.","ബില്ലിനേക്കാൾ കൂടുതലായി കസ്റ്റമർ തന്ന പണം. ഇത് ബില്ലിൽ ചേർക്കില്ല."))+'</p>'+
   '<div class="grid">'+
   '<label>'+E(B("Date","തീയതി"))+tcDateInputHtml("abTipDate",e?e.date:todayIso())+'</label>'+
   '<label>'+E(B("Tip amount - only the EXTRA money (e.g. 200)","ടിപ്പ് തുക - കൂടുതൽ തന്ന തുക മാത്രം (ഉദാ: 200)"))+'<input id="abTipAmt" type="number" inputmode="decimal" min="0"></label>'+
   '<label>'+E(B("Tip is for","ടിപ്പ് ആർക്ക്"))+sel("abTipFor",[["veh",B("The vehicle (my income)","വാഹനത്തിന് (എന്റെ വരവ്)")],["drv",B("The driver - given to me, I give it to him","ഡ്രൈവർക്ക് - എനിക്ക് തന്നു, ഞാൻ കൊടുക്കണം")],["drvd",B("The driver - customer gave him directly (info only)","ഡ്രൈവർക്ക് - കസ്റ്റമർ നേരിട്ട് കൊടുത്തു (അറിയാൻ മാത്രം)")]],"veh")+'</label>'+
   '<label>'+E(B("Driver name (for driver tips)","ഡ്രൈവറുടെ പേര് (ഡ്രൈവർ ടിപ്പിന്)"))+'<input id="abTipDrv" list="abDrvNames" value="'+E(e?(TIPSRC&&TIPSRC.driver)||"":"")+'"><datalist id="abDrvNames">'+driverNames().map(function(n){ return '<option value="'+E(n)+'">'; }).join("")+'</datalist></label>'+
   '<label>'+E(B("Vehicle","വാഹനം"))+vehSelectHtml(vid||"")+'</label>'+
   '<label>'+E(B("Received by","എങ്ങനെ കിട്ടി"))+sel("abMode",[["",B("- not noted -","- രേഖപ്പെടുത്തിയിട്ടില്ല -")]].concat(MODES.map(function(m){ return [m,m]; })),"")+'</label>'+
   '<label>'+E(B("Note","കുറിപ്പ്"))+'<input id="abNote"></label></div>'+
   '<p class="muted" style="font-size:12px">'+E(B("Driver tips are shown separately and are not counted in your income or profit.","ഡ്രൈവർക്കുള്ള ടിപ്പ് പ്രത്യേകം കാണിക്കും; നിങ്ങളുടെ വരവിലോ ലാഭത്തിലോ കൂട്ടില്ല."))+'</p>'+
   '<div class="actions"><button class="primary" onclick="tcAbTipSave()">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>');
 };
 window.tcAbTipSave=function(){
  if(!canWrite()){ locked(); return; }
  var amt=parseFloat(val("abTipAmt"));
  if(!(amt>0)){ say(B("Enter the tip amount","ടിപ്പ് തുക നൽകുക")); return; }
  var d=tcReadDateInput("abTipDate");
  if(d===null){ say(B("Enter the date as DD-MM-YYYY","തീയതി DD-MM-YYYY ആയി നൽകുക")); return; }
  if(!d) d=todayIso();
  if(TIPSRC&&TIPSRC.amt>0&&amt>=TIPSRC.amt){
   if(!confirm(B("This tip ("+mny(amt)+") is as big as the trip payment ("+mny(TIPSRC.amt)+"). The trip payment is already in the book - enter ONLY the extra money given over the bill. Save anyway?","ഈ ടിപ്പ് ("+mny(amt)+") ട്രിപ്പ് തുകയ്ക്ക് ("+mny(TIPSRC.amt)+") തുല്യമോ കൂടുതലോ ആണ്. ട്രിപ്പ് തുക ബുക്കിൽ ഇതിനകം ഉണ്ട് - ബില്ലിന് പുറമെ കൂടുതൽ തന്ന തുക മാത്രം നൽകുക. എന്നാലും സേവ് ചെയ്യട്ടേ?"))) return;
  }
  var tf=val("abTipFor");
  var o={id:uid(),type:"in",src:"manual",created:nowIso(),date:d,amount:Math.round(amt*100)/100,cat:(tf==="drv"||tf==="drvd")?"Tip (driver)":"Tip",
   vehId:vehVal(),mode:val("abMode"),note:val("abNote")};
  if(tf==="drvd"){ o.direct=true; o.drvPaid=d; }
  if(TIPSRC){ o.customer=TIPSRC.customer; o.route=TIPSRC.route; o.tripId=TIPSRC.tripId; if(TIPSRC.driver) o.driver=TIPSRC.driver; if(!o.vehId){ o.vehNo=TIPSRC.vehNo; o.vehName=TIPSRC.vehName; } }
  var dn=String(val("abTipDrv")||"").trim(); if(dn&&(tf==="drv"||tf==="drvd")) o.driver=dn;
  EL().push(o); TIPSRC=null; persist(); closeModal(); say(B("Tip saved","ടിപ്പ് സേവ് ചെയ്തു")); renderBook();
 };
 window.tcAbEdit=function(id){
  var e=eById(id); if(!e) return;
  if(!canWrite()){ locked(); return; }
  entryForm(e,e.type);
 };
 /* A typed entry on a day when this vehicle had a trip: ask once whether it belongs to that trip (so it shows in the trip report) */
 function tripAsk(o){
  try{
   var hits=(db.trips||[]).filter(function(t){
    var q=(db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0]; if(!q) return false;
    var v=matchVehicle(q.vehicleNo,q.vehicle); if(!v||v.id!==o.vehId) return false;
    var d0=String(t.startDate||q.startDate||"").slice(0,10); if(!d0) return false;
    var n=Math.max(1,parseInt(t.days||q.days||1,10)||1), d1=new Date(d0+"T12:00:00"); d1.setDate(d1.getDate()+n-1);
    var e1=d1.getFullYear()+"-"+String(d1.getMonth()+1).padStart(2,"0")+"-"+String(d1.getDate()).padStart(2,"0");
    return o.date>=d0&&o.date<=e1;
   });
   for(var i=0;i<hits.length&&i<2;i++){
    var t=hits[i], q=(db.quotes||[]).filter(function(x){ return x.id===t.quoteId; })[0], nm=t.customer||q.customer||"";
    if(confirm(B("Add this to the trip of "+nm+" ("+routeOf(t,q)+")?\nOK = add to that trip, Cancel = keep it separate.","ഇത് "+nm+" ന്റെ ട്രിപ്പിൽ ("+routeOf(t,q)+") ചേർക്കട്ടേ?\nOK = ആ ട്രിപ്പിൽ ചേർക്കുക, Cancel = വേറെ ആയി നിൽക്കട്ടെ."))){
     o.tripId=t.id; o.customer=nm; o.route=routeOf(t,q); return;
    }
   }
   if(!hits.length){   /* a typed trip payment of the same day and vehicle (no bill) */
    var qh=quickOn(o.date).filter(function(x){ return x.vehId&&x.vehId===o.vehId; })[0];
    if(qh&&confirm(B("Add this to the trip '"+quickLabel(qh)+"' ("+mny(qh.amount)+")?\nOK = add to that trip, Cancel = keep it separate.","ഇത് '"+quickLabel(qh)+"' ട്രിപ്പിൽ ("+mny(qh.amount)+") ചേർക്കട്ടേ?\nOK = ആ ട്രിപ്പിൽ ചേർക്കുക, Cancel = വേറെ വെക്കുക."))){ o.tripId="ab:"+qh.id; o.customer=qh.customer||""; o.route=qh.route||""; }
   }
  }catch(e){}
 }
 window.tcAbSave=function(id,type){
  if(!canWrite()){ locked(); return; }
  var amt=parseFloat(val("abAmt"));
  if(!(amt>0)){ say(B("Enter the amount","തുക നൽകുക")); return; }
  var d=tcReadDateInput("abDate");
  if(d===null){ say(B("Enter the date as DD-MM-YYYY","തീയതി DD-MM-YYYY ആയി നൽകുക")); return; }
  if(!d) d=todayIso();
  var cat=val("abCat"); if(!cat||cat==="__new__") cat=catList(type)[0];
  if(cat==="Tip"&&$("abTipDrv2")) cat=$("abTipDrv2").checked?"Tip (driver)":"Tip";
  var lit=parseFloat(val("abLit"));
  var o={date:d,amount:Math.round(amt*100)/100,cat:cat,vehId:vehVal()||((id&&eById(id)&&matchVehicle(eById(id).vehNo,eById(id).vehName))||{}).id||"",mode:val("abMode"),note:val("abNote"),litres:(cat==="Fuel"&&lit>0)?lit:""};
  var e=id?eById(id):null, others=0, key="";
  if($("abTrip")){   /* the "For trip" box: set or clear the link to a trip */
   var tv=val("abTrip"), tt=(db.trips||[]).filter(function(x){ return x.id===tv; })[0], tq=tt?(db.quotes||[]).filter(function(x){ return x.id===tt.quoteId; })[0]:null;
   var qe=tv.indexOf("ab:")===0?eById(tv.slice(3)):null;
   if(tt&&tq){ o.tripId=tt.id; o.customer=tt.customer||tq.customer||""; o.route=routeOf(tt,tq); }
   else if(qe&&quickTrip(qe)){ o.tripId=tv; o.customer=qe.customer||""; o.route=qe.route||""; }
   else if(e&&e.tripId){ o.tripId=""; o.customer=""; o.route=""; }
  }
  if(e){
   key=e.vehNo||e.vehName||"";
   var changedVeh=o.vehId&&o.vehId!==e.vehId;
   for(var k in o) e[k]=o[k];
   if(e.src==="bill"||e.key) e.edited=true;
   if(changedVeh&&key){
    others=entries().filter(function(x){ return x.id!==e.id&&!x.vehId&&(x.vehNo||x.vehName)===key; }).length;
    if(others&&confirm(B("Use this vehicle for the other "+others+" entries with the same vehicle name too?","ഇതേ വാഹനപ്പേരുള്ള മറ്റ് "+others+" എൻട്രികൾക്കും ഈ വാഹനം നൽകട്ടേ?"))){
     entries().forEach(function(x){ if(x.id!==e.id&&!x.vehId&&(x.vehNo||x.vehName)===key) x.vehId=o.vehId; });
    }
   }
  }else{
   o.id=uid(); o.type=type; o.src="manual"; o.created=nowIso();
   if(PRE){ o.customer=PRE.customer; o.route=PRE.route; o.tripId=PRE.tripId; }
   if(!o.tripId&&o.vehId&&KIND!=="veh") tripAsk(o);   /* same day + same vehicle as a trip -> offer to add it to that trip */
   EL().push(o);
  }
  PRE=null; KIND=""; persist(); closeModal(); say(B("Saved","സേവ് ചെയ്തു")); renderBook();
 };
 window.tcAbDel=function(id){
  var e=eById(id); if(!e) return;
  if(!canWrite()){ locked(); return; }
  if(!confirm(B("Delete this entry?","ഈ എൻട്രി ഇല്ലാതാക്കട്ടേ?")+(e.src==="bill"?"\n"+B("(The payment stays in the bill - only this book entry is removed.)","(പേയ്മെന്റ് ബില്ലിൽ തന്നെ ഉണ്ടാകും - ഈ ബുക്ക് എൻട്രി മാത്രം നീക്കുന്നു.)"):""))) return;
  e.deleted=true; e.edited=true; persist(); closeModal(); renderBook();
 };
 window.tcAbAssign=function(id){
  var e=eById(id); if(!e) return;
  if(!canWrite()){ locked(); return; }
  var h='<h2>'+E(B("Choose vehicle","വാഹനം തിരഞ്ഞെടുക്കുക"))+'</h2><p class="muted" style="font-size:12.5px">'+E(vehLabel(e)||[e.customer,e.route].filter(Boolean).join(" · "))+'</p>'+
   '<label>'+E(B("Vehicle","വാഹനം"))+vehSelectHtml("")+'</label>'+
   '<div class="actions"><button class="primary" onclick="tcAbAssignSave(\''+id+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>';
  modal(h);
 };
 window.tcAbAssignSave=function(id){
  var e=eById(id), v=vehVal(); if(!e||!v){ say(B("Choose a vehicle","വാഹനം തിരഞ്ഞെടുക്കുക")); return; }
  var key=e.vehNo||e.vehName||"";
  e.vehId=v; if(e.src==="bill") e.edited=true;
  var others=key?entries().filter(function(x){ return x.id!==e.id&&!x.vehId&&(x.vehNo||x.vehName)===key; }):[];
  if(others.length&&confirm(B("Use this vehicle for the other "+others.length+" entries with the same vehicle name too?","ഇതേ വാഹനപ്പേരുള്ള മറ്റ് "+others.length+" എൻട്രികൾക്കും ഈ വാഹനം നൽകട്ടേ?"))) others.forEach(function(x){ x.vehId=v; });
  persist(); closeModal(); renderBook();
 };

 /* ---------- vehicle book ---------- */
 function vf(id,label,type,v,extra){ return '<label>'+E(label)+'<input id="'+id+'" type="'+(type||"text")+'" '+(type==="number"?'inputmode="decimal" min="0" ':'')+'value="'+E(v==null?"":v)+'"'+(extra||"")+'></label>'; }
 window.tcAbVehForm=function(id){
  if(!canWrite()){ locked(); return; }
  var v=id?vById(id):null;
  var h='<h2>'+E(v?B("Edit vehicle","വാഹനം തിരുത്തുക"):B("Add vehicle","വാഹനം ചേർക്കുക"))+'</h2><div class="grid">'+
   vf("avName",B("Vehicle name","വാഹനത്തിന്റെ പേര്"),"text",v&&v.name)+
   vf("avNo",B("Registration number","രജിസ്ട്രേഷൻ നമ്പർ"),"text",v&&v.no)+
   '<label>'+E(B("Purchase date","വാങ്ങിയ തീയതി"))+tcDateInputHtml("avDate",v&&v.purchaseDate||"")+'</label>'+
   vf("avPrice",B("Purchase price","വാങ്ങിയ വില"),"number",v&&v.price)+
   vf("avDown",B("Down payment (if loan)","ഡൗൺ പേയ്മെന്റ് (ലോൺ ഉണ്ടെങ്കിൽ)"),"number",v&&v.down)+
   vf("avLoan",B("Loan amount","ലോൺ തുക"),"number",v&&v.loan)+
   vf("avEmi",B("EMI amount","EMI തുക"),"number",v&&v.emi)+
   vf("avEmiDay",B("EMI day of month","EMI തീയതി (മാസത്തിൽ)"),"number",v&&v.emiDay)+
   '<label>'+E(B("Loan end date","ലോൺ അവസാനിക്കുന്ന തീയതി"))+tcDateInputHtml("avLoanEnd",v&&v.loanEnd||"")+'</label>'+
   vf("avNote",B("Note","കുറിപ്പ്"),"text",v&&v.note)+'</div>'+
   '<p class="muted" style="font-size:12px">'+E(B("With a loan, the money put in is the down payment and the EMI is entered as an expense. Without a loan, the whole price counts as the money put in.","ലോൺ ഉണ്ടെങ്കിൽ മുടക്ക് ഡൗൺ പേയ്മെന്റ് ആണ്, EMI ചെലവായി ചേർക്കണം. ലോൺ ഇല്ലെങ്കിൽ മുഴുവൻ വിലയും മുടക്കായി കണക്കാക്കും."))+'</p>'+
   '<div class="actions"><button class="primary" onclick="tcAbVehSave(\''+(v?v.id:"")+'\')">'+E(B("Save","സേവ് ചെയ്യുക"))+'</button><button onclick="closeModal()">'+E(B("Cancel","റദ്ദാക്കുക"))+'</button></div>';
  modal(h);
 };
 window.tcAbVehSave=function(id){
  if(!canWrite()){ locked(); return; }
  var name=val("avName"); if(!name){ say(B("Enter the vehicle name","വാഹനത്തിന്റെ പേര് നൽകുക")); return; }
  var pd=tcReadDateInput("avDate"), le=tcReadDateInput("avLoanEnd");
  if(pd===null||le===null){ say(B("Enter the date as DD-MM-YYYY","തീയതി DD-MM-YYYY ആയി നൽകുക")); return; }
  var n=function(i){ var x=parseFloat(val(i)); return x>0?x:""; };
  var o={name:name,no:val("avNo").toUpperCase(),purchaseDate:pd,price:n("avPrice"),down:n("avDown"),loan:n("avLoan"),emi:n("avEmi"),emiDay:n("avEmiDay"),loanEnd:le,note:val("avNote")};
  var v=id?vById(id):null;
  if(v) for(var k in o) v[k]=o[k];
  else { o.id=uid(); o.created=nowIso(); VL().push(o); v=o; }
  syncAuto();
  persist(); closeModal(); say(B("Saved","സേവ് ചെയ്തു")); ST.tab="veh"; renderBook();
 };
 window.tcAbImportVeh=function(){
  if(!canWrite()){ locked(); return; }
  var added=0;
  (db.vehicles||[]).forEach(function(x){
   if(!x||!x.name) return;
   if(matchVehicle(x.no,x.name)) return;
   VL().push({id:uid(),name:x.name,no:String(x.no||"").toUpperCase(),purchaseDate:"",price:"",down:"",loan:"",emi:"",emiDay:"",loanEnd:"",note:"",created:nowIso()});
   added++;
  });
  syncAuto(); persist();
  say(added?B(added+" vehicle(s) added - open each to add purchase details",added+" വാഹനം ചേർത്തു - ഓരോന്നും തുറന്ന് വാങ്ങിയ വിവരങ്ങൾ ചേർക്കൂ"):B("All your vehicles are already in the book","നിങ്ങളുടെ എല്ലാ വാഹനങ്ങളും ബുക്കിൽ ഉണ്ട്"));
  ST.tab="veh"; renderBook();
 };
 window.tcAbVeh=function(id){
  var v=vById(id); if(!v) return;
  var s=vstats(v), es=entries().filter(function(e){ return e.vehId===id; }).sort(function(a,b){ return a.date<b.date?1:-1; });
  var row=function(l,x,c){ return '<div style="display:flex;justify-content:space-between;gap:8px;padding:2px 0"><span>'+E(l)+'</span><b'+(c?' style="color:'+c+'"':'')+'>'+x+'</b></div>'; };
  var h='<h2>&#128663; '+E(v.name)+'</h2><div class="muted" style="font-size:12.5px;margin-bottom:6px">'+E([v.no,v.purchaseDate?B("Bought ","വാങ്ങിയത് ")+tcFormatDate(v.purchaseDate):"",v.note].filter(Boolean).join(" · "))+'</div>'+
   '<div class="ratebox" style="font-size:13.5px">'+
   (v.price?row(B("Purchase price","വാങ്ങിയ വില"),mny(v.price)):"")+
   (+v.loan>0?row(B("Loan","ലോൺ"),mny(v.loan)+(v.emi?" / EMI "+mny(v.emi):"")):"")+
   row(B("Money put in","ആകെ മുടക്ക്"),mny(s.invested))+
   row(B("Income","വരവ്"),mny(s.inc),"#1c6b2c")+
   row(B("Expense","ചെലവ്"),mny(s.out),"#a12d2d")+
   row(B("Profit from running","ഓട്ടത്തിലെ ലാഭം"),mny(s.net),s.net>=0?"#1c6b2c":"#a12d2d")+
   (s.invested>0?row(s.remaining>0?B("Still to recover","ഇനി തിരിച്ചുകിട്ടാനുള്ളത്"):B("Recovered, extra profit","മുടക്ക് തിരിച്ചുകിട്ടി, അധിക ലാഭം"),mny(Math.abs(s.remaining)),s.remaining>0?"#a12d2d":"#1c6b2c"):"")+
   (s.left?row(B("Estimated time to recover","തിരിച്ചുകിട്ടാൻ ഏകദേശം"),s.left+" "+B("months","മാസം")):"")+
   (s.lit>0?row(B("Fuel bought","ഇന്ധനം"),Math.round(s.lit*10)/10+" L ("+mny(Math.round(s.perL*10)/10)+"/L)"):"")+
   '</div>'+
   '<div class="actions" style="margin-top:8px"><button class="primary" style="background:#1c6b2c;border-color:#1c6b2c" onclick="tcAbAdd(\'in\',\''+id+'\')">+ '+E(B("Income","വരവ്"))+'</button><button class="primary" style="background:#a12d2d;border-color:#a12d2d" onclick="tcAbAdd(\'out\',\''+id+'\')">- '+E(B("Expense","ചെലവ്"))+'</button></div>'+
   '<div class="actions"><button onclick="tcAbVehForm(\''+id+'\')">'+E(B("Edit vehicle","തിരുത്തുക"))+'</button><button class="danger" onclick="tcAbVehDel(\''+id+'\')">'+E(B("Remove from book","ബുക്കിൽ നിന്ന് നീക്കുക"))+'</button><button onclick="closeModal()">'+E(B("Close","അടയ്ക്കുക"))+'</button></div>'+
   '<h3 style="font-size:14px;margin:10px 0 4px">'+E(B("Latest entries","പുതിയ എൻട്രികൾ"))+'</h3>'+
   (es.slice(0,15).map(function(e){ return '<div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px;padding:3px 0;border-bottom:1px solid #eee"><span>'+E(tcFormatDate(e.date)+" · "+catLabel(e.cat))+'</span><b style="color:'+(e.type==="in"?"#1c6b2c":"#a12d2d")+'">'+(e.type==="in"?"+":"-")+mny(e.amount)+'</b></div>'; }).join("")||'<p class="muted" style="font-size:12.5px">'+E(B("No entries yet.","എൻട്രികൾ ഇല്ല."))+'</p>');
  modal(h);
 };
 window.tcAbVehDel=function(id){
  var v=vById(id); if(!v) return;
  if(!canWrite()){ locked(); return; }
  var n=entries().filter(function(e){ return e.vehId===id; }).length;
  if(!confirm(B("Remove this vehicle from the book? Its "+n+" entries stay, with no vehicle chosen.","ഈ വാഹനം ബുക്കിൽ നിന്ന് നീക്കട്ടേ? അതിന്റെ "+n+" എൻട്രികൾ വാഹനം തിരഞ്ഞെടുക്കാതെ നിലനിൽക്കും."))) return;
  entries().forEach(function(e){ if(e.vehId===id){ e.vehNo=e.vehNo||v.no; e.vehName=e.vehName||v.name; e.vehId=""; } });
  v.deleted=true; if(ST.veh===id) ST.veh="all";
  persist(); closeModal(); renderBook();
 };

 /* ---------- CSV (always allowed, also after the free period) ---------- */
 function csvCell(x){ var s=String(x==null?"":x); return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; }
 window.tcAbCsv=async function(){
  var list=filtered().slice().sort(function(a,b){ return a.date<b.date?-1:a.date>b.date?1:0; });
  if(!list.length){ say(B("Nothing to export for this selection","ഈ തിരഞ്ഞെടുപ്പിൽ എക്സ്പോർട്ട് ചെയ്യാൻ ഒന്നുമില്ല")); return; }
  var rows=[["Date","Type","Category","Amount","Vehicle","Vehicle No","Customer","Route","Paid by","Fuel litres","Note","Source"]];
  list.forEach(function(e){
   var v=vById(e.vehId);
   rows.push([e.date,e.type==="in"?"Income":"Expense",e.cat,e.amount,v?v.name:(e.vehName||""),v?v.no:(e.vehNo||""),e.customer||"",e.route||"",e.mode||"",e.litres||"",e.note||"",e.src==="bill"?"Bill":e.src==="old"?"Old Accounts":"Typed"]);
  });
  /* data rows only (no totals rows) so other software can read it as a clean table; totals are in the Excel file */
  var text="﻿"+rows.map(function(r){ return r.map(csvCell).join(","); }).join("\r\n");
  var name="TravelConnect_Accounts_"+todayIso()+".csv";
  try{
   var file=new File([text],name,{type:"text/csv"});
   if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:name}); return; }
  }catch(e){ if(e&&e.name==="AbortError") return; }
  try{
   var url=URL.createObjectURL(new Blob([text],{type:"text/csv;charset=utf-8"}));
   var a=document.createElement("a"); a.href=url; a.download=name; document.body.appendChild(a); a.click();
   setTimeout(function(){ try{ document.body.removeChild(a); URL.revokeObjectURL(url); }catch(e){} },1500);
   say(B("CSV saved to your downloads","CSV ഡൗൺലോഡ്സിൽ സേവ് ചെയ്തു"));
  }catch(e){ say(B("Could not export","എക്സ്പോർട്ട് ചെയ്യാൻ കഴിഞ്ഞില്ല")); }
 };

 /* ---------- dashboard card + menu name ---------- */
 function cardHtml(){
  var h='<h3 style="margin:0 0 6px;font-size:15px;color:#0b4f5a">&#128210; '+E(B("Trip & Accounts","ട്രിപ്പ് & അക്കൗണ്ട്സ്"))+'</h3>';
  if(S0().accStart){
   var r=periodRange("month"), t=sums(entries().filter(function(e){ return e.date>=r[0]&&e.date<=r[1]; }));
   h+='<div style="font-size:13px">'+E(B("This month","ഈ മാസം"))+': '+E(B("Income","വരവ്"))+' <b style="color:#1c6b2c">'+mny(t.inc)+'</b> &middot; '+E(B("Expense","ചെലവ്"))+' <b style="color:#a12d2d">'+mny(t.out)+'</b> &middot; '+E(B("Profit","ലാഭം"))+' <b>'+mny(t.net)+'</b></div>';
  }else{
   h+='<div class="muted" style="font-size:12.5px">'+E(B("Vehicle-wise income and expense book. Bills fill it automatically. Try it free for 2 months.","വാഹനം തിരിച്ചുള്ള വരവ്-ചെലവ് ബുക്ക്. ബില്ലുകൾ ഇതിൽ സ്വയം വരും. 2 മാസം സൗജന്യമായി പരീക്ഷിക്കൂ."))+'</div>';
  }
  h+='<div class="actions" style="margin-top:6px"><button class="primary" onclick="view(\'accounts\')">'+E(B("Open","തുറക്കുക"))+'</button></div>';
  return h;
 }
 function arrange(){
  var a=$("app"); if(!a) return;
  var h2=a.querySelector(".card>h2");
  if(!h2||!/Travel Connect Dashboard|ഡാഷ്ബോർഡ്/i.test(h2.textContent)) return;
  var c=$("tcAbCard");
  if(!c){
   c=document.createElement("div"); c.className="card"; c.id="tcAbCard";
   c.style.cssText="border:2px solid #3b7bbf;padding:10px 12px;margin:0 0 12px";
   c.innerHTML=cardHtml();
  }
  var live=$("tcLiveCard");
  if(live){
   /* tc-home.js may put the phone-backup reminder (#tcFbCard) between the Live Trip Log and this card: stay behind it, or the two flip every second */
   var anchor=live, fb=$("tcFbCard");
   if(fb&&fb.parentNode===live.parentNode&&fb.previousElementSibling===live) anchor=fb;
   if(anchor.nextElementSibling!==c) anchor.parentNode.insertBefore(c,anchor.nextSibling);
  }
  else if(!c.parentNode) h2.parentNode.insertBefore(c,h2.nextSibling);
 }
 var t0=null;
 function later(){ clearTimeout(t0); t0=setTimeout(function(){ try{ arrange(); }catch(e){} },140); }
 function start(){
  var a=$("app"); if(!a||!window.MutationObserver) return;
  new MutationObserver(later).observe(a,{childList:true,subtree:true});
  later();
 }
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
 try{ if(typeof TC_STRINGS!=="undefined"&&TC_STRINGS.menu_accounts) TC_STRINGS.menu_accounts={en:"Trip & Accounts",ml:"ട്രിപ്പ് & അക്കൗണ്ട്സ്"}; }catch(e){}

 /* ---------- bills fill the book by themselves: after every save, once things settle ---------- */
 var tsync=null;
 try{
  var prevSave=window.save;
  if(typeof prevSave==="function"){
   window.save=function(){
    var r=prevSave.apply(this,arguments);
    try{
     if(S0().accStart){ clearTimeout(tsync); tsync=setTimeout(function(){ try{ syncAuto(); }catch(e){} },1200); }
    }catch(e){}
    return r;
   };
  }
 }catch(e){}

 /* ---------- Premium cloud backup includes the book ---------- */
 try{
  ["accVehicles","accEntries","accOpening"].forEach(function(k){
   if(typeof TC_BK_LISTS!=="undefined"&&TC_BK_LISTS.indexOf(k)<0) TC_BK_LISTS.push(k);
  });
 }catch(e){}
})();

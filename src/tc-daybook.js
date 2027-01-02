/* Day Book (tc-daybook.js, loaded by tc-regdocs.js).
   A "Day Book" tab inside Trip & Accounts, laid out like a cash book: pick a day, see at one glance
     OPENING balance (everything before that day) -> that day's IN and OUT -> CLOSING balance,
     the closing balance split into Cash / Online / mode not noted,
     and every entry of the day in two columns (OUT red, IN green) with what it is for.
   Balance = money received - expenses of the chosen vehicle (or all vehicles) up to that day.
   Driver tips (the driver's money) are shown greyed and are NOT in the balance.
   Reads the book through window.__tcAbApi (tc-accbook.js); stores nothing.
   2026-12-20: "Today's balance" (the day's IN - OUT, + or -) under the IN / OUT boxes.
   2027-01-02: the Previous balance (മുൻ ബാലൻസ്, tc-accbook.js db.accOpening - money from before the app, e.g. Khata Book) is added to the
   opening balance from its date on (as "mode not noted"), with a line to add / change it; a YEAR strip (tcAbYearStrip) under the month strip. */
(function(){
 if(window.__tcDayBook) return;
 window.__tcDayBook=1;
 var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
 var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
 var mny=function(n){
  n=Math.round((+n||0)*100)/100;
  if(Number.isInteger(n)) { try{ return (n<0?"-":"")+money(Math.abs(n)); }catch(e){ return "Rs."+n; } }
  return (n<0?"-":"")+"₹"+Math.abs(n).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
 };
 var A=function(){ return window.__tcAbApi||null; };
 var D={day:""};
 function p2(n){ return String(n).padStart(2,"0"); }
 function iso(d){ return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
 function today(){ return iso(new Date()); }
 function shift(day,n){ var d=new Date(day+"T12:00:00"); d.setDate(d.getDate()+n); return iso(d); }
 function dFull(day){ try{ return tcFormatDate(day); }catch(e){ return day; } }
 function bucket(m){ return m==="Cash"?"cash":(m==="UPI"||m==="Bank")?"online":"unk"; }
 function short(s,n){ s=String(s||""); return s.length>n?s.slice(0,n)+"…":s; }

 function vehOk(e,a){
  var v=a.ST.veh;
  if(v==="all") return true;
  if(v==="none") return !e.vehId||!a.vById(e.vehId);
  return e.vehId===v;
 }
 function data(){
  var a=A(), day=D.day||today();
  var op={net:0,cash:0,online:0,unk:0}, dayIn=0, dayOut=0, rows=[], drv=[], dates={};
  a.entries().forEach(function(e){
   if(!vehOk(e,a)) return;
   var x=+e.amount||0;
   if(a.isDrv(e)){ if(e.date===day) drv.push(e); return; }
   dates[e.date]=1;
   var s=e.type==="in"?x:-x, b=bucket(e.mode);
   if(e.date<day){ op.net+=s; op[b]+=s; }
   else if(e.date===day){ if(e.type==="in") dayIn+=x; else dayOut+=x; rows.push(e); }
  });
  var ob={sum:0,list:[]}; try{ if(typeof window.tcAbOpeningFor==="function") ob=window.tcAbOpeningFor(day); }catch(e){}
  op.net+=ob.sum; op.unk+=ob.sum;
  rows.sort(function(p,q){ return String(p.created||"").localeCompare(String(q.created||"")); });
  var cl={net:op.net+dayIn-dayOut,cash:op.cash,online:op.online,unk:op.unk};
  rows.forEach(function(e){ var s=e.type==="in"?+e.amount||0:-(+e.amount||0); cl[bucket(e.mode)]+=s; });
  return {day:day,op:op,ob:ob,cl:cl,dayIn:dayIn,dayOut:dayOut,rows:rows,drv:drv,dates:Object.keys(dates).sort().reverse()};
 }

 function rowHtml(e,a){
  var isIn=e.type==="in";
  var title=a.catLabel(e.cat)+(e.note?" – "+short(e.note,40):"");
  var sub=[];
  if(e.customer) sub.push(e.customer);
  if(e.route) sub.push(short(e.route,34));
  var v=a.vById(e.vehId); var vl=v?v.name:(e.vehName||"");
  if(vl) sub.push(vl);
  if(e.mode) sub.push(e.mode);
  if(e.src==="bill") sub.push("⚡"+B("bill","ബിൽ"));
  var tripBtn=(e.tripId&&typeof window.tcTrOpen==="function")?' <button onclick="event.stopPropagation();tcTrOpen(\''+e.tripId+'\')" style="font-size:11px;padding:1px 8px;margin-left:4px">&#129523; '+E(B("Trip","ട്രിപ്പ്"))+'</button>':'';
  return '<div onclick="tcAbEdit(\''+e.id+'\')" style="display:grid;grid-template-columns:1fr 74px 74px;border:1px solid #e1e6ea;border-radius:8px;margin:5px 0;overflow:hidden;background:#fff;cursor:pointer">'+
   '<div style="padding:7px 8px;min-width:0"><div style="font-weight:700;font-size:13.5px;word-break:break-word">'+E(title)+'</div>'+
   '<div class="muted" style="font-size:11.5px;word-break:break-word">'+E(sub.join(" · "))+tripBtn+'</div></div>'+
   '<div style="background:#fdf1f3;color:#a12d2d;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:flex-end;padding:0 6px">'+(isIn?'':mny(e.amount))+'</div>'+
   '<div style="background:#f0f8f1;color:#1c6b2c;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:flex-end;padding:0 6px">'+(isIn?mny(e.amount):'')+'</div></div>';
 }
 function neg(n){ return n<0?'#a12d2d':'#1c6b2c'; }

 /* the previous balance line under "Opening balance": what is counted (tap to change), or a small link to add one */
 function obHtml(d){
  if(typeof window.tcAbOpeningForm!=="function") return "";
  var all=[]; try{ all=window.tcAbOpeningList(); }catch(e){}
  var st='font-size:12px;margin:0 0 6px;padding:5px 8px;border-radius:8px;cursor:pointer;';
  if(d.ob.list.length) return d.ob.list.map(function(o){ return '<div onclick="tcAbOpeningForm(\''+E(o.id)+'\')" style="'+st+'background:#fff7e8;border:1px dashed #d9a441;display:flex;justify-content:space-between"><span>&#128214; '+E(B("Of this, previous balance","ഇതിൽ മുൻ ബാലൻസ്"))+(o.note?' <span class="muted">('+E(o.note)+')</span>':'')+' &#9998;</span><b style="color:'+neg(+o.amount)+'">'+mny(+o.amount)+'</b></div>'; }).join("");
  var later=all.filter(function(o){ return o.date>d.day; }).length;
  return '<div onclick="tcAbOpeningForm()" style="'+st+'color:#2f6f7d;border:1px dashed #9cc3cc">&#10133; '+E(later?B("A previous balance counts from a later date - tap to add another","ഒരു മുൻ ബാലൻസ് പിന്നീടുള്ള തീയതി മുതലാണ് - മറ്റൊന്ന് ചേർക്കാൻ തൊടുക"):B("Add the previous balance (from before this app, e.g. Khata Book)","മുൻ ബാലൻസ് ചേർക്കുക (ഈ ആപ്പിന് മുമ്പുള്ളത്, ഉദാ: ഖാത്ത ബുക്ക്)"))+'</div>';
 }
 window.tcDbHtml=function(){
  var a=A(); if(!a) return "";
  if(!D.day) D.day=today();
  var d=data(), h="";
  h+='<div style="display:flex;gap:6px;align-items:center;margin:8px 0">'+
   '<button onclick="tcDbSet(\''+shift(d.day,-1)+'\')" style="padding:8px 14px;font-size:16px">&#9664;</button>'+
   '<input type="date" id="dbDay" value="'+E(d.day)+'" onchange="tcDbSet(this.value)" style="flex:1;min-width:0;font-size:15px;font-weight:700;text-align:center">'+
   '<button onclick="tcDbSet(\''+shift(d.day,1)+'\')" style="padding:8px 14px;font-size:16px">&#9654;</button>'+
   (d.day!==today()?'<button onclick="tcDbSet(\''+today()+'\')" style="padding:8px 10px;font-size:12px">'+E(B("Today","ഇന്ന്"))+'</button>':'')+'</div>';
  /* the day's own money first, big and plain */
  var isT=(d.day===today());
  var lblIn=isT?B("Today's IN","ഇന്നത്തെ വരവ്"):B("This day's IN","ഈ ദിവസത്തെ വരവ്"), lblOut=isT?B("Today's OUT","ഇന്നത്തെ ചെലവ്"):B("This day's OUT","ഈ ദിവസത്തെ ചെലവ്");
  h+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
   '<div style="background:#eaf6ec;border:1px solid #9fcba3;border-radius:12px;padding:10px 8px;text-align:center"><div style="font-size:13px;color:#1c5b27;font-weight:700">&#10133; '+E(lblIn)+'</div><div style="font-size:26px;font-weight:800;color:#1c6b2c;line-height:1.2">'+mny(d.dayIn)+'</div></div>'+
   '<div style="background:#fdeeee;border:1px solid #e0a3a3;border-radius:12px;padding:10px 8px;text-align:center"><div style="font-size:13px;color:#8a2323;font-weight:700">&#10134; '+E(lblOut)+'</div><div style="font-size:26px;font-weight:800;color:#a12d2d;line-height:1.2">'+mny(d.dayOut)+'</div></div></div>';
  /* 2026-12-20 (owner): the day's own balance = that day's IN - OUT, plus or minus, right under the two boxes */
  var dBal=Math.round((d.dayIn-d.dayOut)*100)/100, lblBal=isT?B("Today's balance","ഇന്നത്തെ ബാലൻസ്"):B("This day's balance","ഈ ദിവസത്തെ ബാലൻസ്");
  h+='<div id="dbDayBal" style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;border:1px solid '+(dBal<0?'#e0a3a3':'#9fcba3')+';background:'+(dBal<0?'#fdeeee':'#eaf6ec')+';border-radius:12px;padding:8px 12px">'+
   '<span style="font-size:13.5px;font-weight:700">= '+E(lblBal)+' <span class="muted" style="font-weight:400;font-size:11.5px">('+E(B("IN - OUT","വരവ് - ചെലവ്"))+')</span></span>'+
   '<span style="font-size:22px;font-weight:800;white-space:nowrap;margin-left:8px;color:'+neg(dBal)+'">'+(dBal>0?'+':'')+mny(dBal)+'</span></div>';
  /* then how the total balance comes about */
  var big='font-size:22px;font-weight:800;white-space:nowrap;margin-left:8px';
  h+='<div style="border:1px solid #cfd8de;border-radius:12px;padding:10px;background:#f7fafc;margin-top:8px">'+
   '<div style="display:flex;justify-content:space-between;font-size:13.5px"><span>'+E(B("Opening balance","തുടക്കത്തിലെ ബാലൻസ്"))+'</span><b style="color:'+neg(d.op.net)+'">'+mny(d.op.net)+'</b></div>'+
   '<div class="muted" style="font-size:11.5px;margin:1px 0 4px">'+E(isT?B("= all income - all expenses entered up to yesterday","= ഇന്നലെ വരെ ചേർത്ത എല്ലാ വരവും - എല്ലാ ചെലവും"):B("= all income - all expenses entered before this day","= ഈ ദിവസത്തിന് മുൻപ് വരെ ചേർത്ത എല്ലാ വരവും - എല്ലാ ചെലവും"))+(d.ob.list.length?E(B(" + previous balance"," + മുൻ ബാലൻസ്")):'')+'</div>'+
   obHtml(d)+
   '<div style="display:flex;justify-content:space-between;font-size:13.5px"><span>+ '+E(lblIn)+'</span><b style="color:#1c6b2c">'+mny(d.dayIn)+'</b></div>'+
   '<div style="display:flex;justify-content:space-between;font-size:13.5px"><span>- '+E(lblOut)+'</span><b style="color:#a12d2d">'+mny(d.dayOut)+'</b></div>'+
   '<div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #cfd8de;margin-top:6px;padding-top:6px"><span style="font-weight:800">= '+E(isT?B("Closing balance (now)","ഇപ്പോഴത്തെ ബാലൻസ് (Closing balance)"):B("Closing balance","ദിവസാവസാന ബാലൻസ്"))+'</span><span style="'+big+';color:'+neg(d.cl.net)+'">'+mny(d.cl.net)+'</span></div>'+
   '<div class="muted" style="font-size:12px;margin-top:4px">'+E(B("Cash ","ക്യാഷ് "))+'<b>'+mny(d.cl.cash)+'</b> &middot; '+E(B("Online (UPI/Bank) ","ഓൺലൈൻ (UPI/ബാങ്ക്) "))+'<b>'+mny(d.cl.online)+'</b>'+(Math.abs(d.cl.unk)>0.5?' &middot; '+E(B("Mode not noted ","രീതി രേഖപ്പെടുത്തിയിട്ടില്ല "))+'<b>'+mny(d.cl.unk)+'</b>':'')+'</div></div>';
  if(typeof window.tcAbMonthStrip==="function") try{ h+=window.tcAbMonthStrip(d.day); }catch(e){}
  if(typeof window.tcAbYearStrip==="function") try{ h+=window.tcAbYearStrip(d.day); }catch(e){}
  if(d.dates.length){
   h+='<select onchange="if(this.value)tcDbSet(this.value)" style="width:100%;font-size:12.5px;margin:8px 0 2px"><option value="">'+E(B("Jump to a day that has entries...","എൻട്രികളുള്ള ദിവസത്തിലേക്ക് പോവുക..."))+'</option>'+
    d.dates.slice(0,45).map(function(x){ return '<option value="'+x+'">'+E(dFull(x))+'</option>'; }).join("")+'</select>';
  }
  /* the day's entries */
  h+='<div style="display:grid;grid-template-columns:1fr 74px 74px;margin-top:10px;font-size:11.5px;color:#666;font-weight:700"><div>'+dFull(d.day)+' &middot; '+d.rows.length+' '+E(B("entries","എൻട്രികൾ"))+'</div><div style="text-align:right;padding-right:6px">OUT</div><div style="text-align:right;padding-right:6px">IN</div></div>';
  h+=d.rows.map(function(e){ return rowHtml(e,a); }).join("")||'<p class="muted" style="margin:8px 0">'+E(B("No entries on this day.","ഈ ദിവസം എൻട്രികളില്ല."))+'</p>';
  if(d.drv.length){
   h+='<div class="muted" style="font-size:12px;margin-top:6px">&#127873; '+E(B("Driver tips this day (the driver's money - not in the balance): ","ഈ ദിവസത്തെ ഡ്രൈവർ ടിപ്പ് (ഡ്രൈവറുടെ പണം - ബാലൻസിൽ ഇല്ല): "))+d.drv.map(function(e){ return E((e.driver?e.driver+" ":"")+mny(e.amount)+(e.direct?" ("+B("direct","നേരിട്ട്")+")":"")); }).join(", ")+'</div>';
  }
  h+='<p class="muted" style="font-size:11.5px;margin-top:6px">'+E(B("Balance = money received - expenses, for the vehicle chosen above (all vehicles by default). Tap an entry to edit it.","ബാലൻസ് = കിട്ടിയ പണം - ചെലവ്, മുകളിൽ തിരഞ്ഞെടുത്ത വാഹനത്തിന് (സാധാരണ എല്ലാ വാഹനങ്ങളും). എൻട്രിയിൽ അമർത്തിയാൽ തിരുത്താം."))+'</p>';
  return h;
 };
 window.tcDbDay=function(){ return D.day||today(); };
 window.tcDbSet=function(day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(day||""))) return;
  D.day=day;
  try{ tcAbRefresh(); }catch(e){}
 };
})();

/* Shop book - screens, part 2 (tc-shoprep.js, loaded by tc-regdocs.js after tc-shopui.js).
   Stock (fish / items / running low, tap an item for price, cost, history, "correct the count"), Expenses, and "Today's account"
   (day and month: sales, cash / UPI, profit, expenses, dead-fish cost, net, the wage (optional, the shop's own rate per full Rs.100 sold),
   Excel of the whole book). Data and sums from window.__tcShop; screens are added to window.__tcShopUi.
   "Hide profit" (home screen) hides cost, profit and stock value on this phone - for the shop's phone.
   2027-01-02 (owner: day and month could be seen, not the year): the Account screen has Day / Month / YEAR; a year shows the same sums for
   Jan-Dec (◀ ▶ years), expenses by kind, sales MONTH by month (tap a month -> that month), wages due / paid for the year (no 'Wage paid'
   button there - pay from a day or month).
   2027-01-02 (owner: the shop's old accounts are in Khata Book - money he put in from his pocket and an old minus balance): "Shop balance"
   card (owner phone, not 'Hide profit') = Previous balance (records k 'o' t 'ob', a signed, n - the balance BEFORE that day) + money that
   came in (sales except credit, credit received, owner's own money put in) - money that went out (purchases paid now, supplier payments,
   expenses incl. wages, owner's money taken back), up to the end of the chosen day / month / year. Previous balance is not sales, expense or profit. */
(function(){
 if(window.__tcShopRep) return;
 var SH=window.__tcShop, UI=window.__tcShopUi; if(!SH||!UI) return;
 window.__tcShopRep=1;
 var H=SH.H, money=H.money, qty=H.qty, T=UI.T, E=UI.E, say=UI.say, num=UI.num, $=function(id){ return document.getElementById(id); };
 var ML=function(){ return UI.lang()==="ml"; };
 var V={tab:"f",q:"",rep:null};

 /* ================= STOCK ================= */
 UI.screen("stock",function(){
  UI.body().innerHTML=
   '<div class="tsC"><div>'+tabs()+'</div><input id="stQ" placeholder="'+E(T("തിരയുക...","Search..."))+'" oninput="tsStQ(this.value)" value="'+E(V.q)+'" style="margin-top:8px">'+
   '<button class="tsBtn g s" onclick="tsStNew()">➕ '+E(T("പുതിയ ഇനം","New item"))+'</button></div><div class="tsC" id="stList"></div>';
  stList();
 },function(){ return "📦 "+T("സ്റ്റോക്ക്","Stock"); });
 function isAq(){ return SH.kind()==="aquarium"; }
 function tabs(){
  if(!isAq()&&V.tab==="f") V.tab="i";
  var L=(isAq()?[["f",T("🐟 മീൻ","🐟 Fish")]]:[]).concat([["i",T("📦 സാധനങ്ങൾ","📦 Items")],["l",T("⚠ തീരാറായവ","⚠ Low")],["h",T("🙈 മറച്ചവ","🙈 Hidden")]]);
  return L.map(function(t){ return '<span class="tsChip'+(V.tab===t[0]?" on":"")+'" onclick="tsStTab(\''+t[0]+'\')">'+E(t[1])+'</span>'; }).join("");
 }
 window.tsStTab=function(t){ V.tab=t; UI.render(); };
 window.tsStQ=function(v){ V.q=v; stList(); };
 window.tsStNew=function(){ UI.prodSheet(null,{t:V.tab==="f"?"f":"i"},function(){ UI.render(); }); };
 function stList(){
  var simple=UI.simple(), L=SH.search(V.q,{t:V.tab==="l"||V.tab==="h"?"":V.tab,all:V.tab==="h"});
  if(V.tab==="l") L=L.filter(function(p){ return p.low; });
  if(V.tab==="h") L=L.filter(function(p){ return p.off; });
  var tot=0; L.forEach(function(p){ tot+=p.value; });
  $("stList").innerHTML=!L.length?'<div class="tsM" style="text-align:center">'+E(T("ഒന്നുമില്ല","Nothing here"))+'</div>':
   L.map(function(p){
    return '<div class="tsRow" onclick="tsStOpen(\''+p.id+'\')"><div><b>'+E(p.n)+'</b>'+(p.low?' <span class="tsLow">LOW</span>':'')+'<div class="tsM">'+E(SH.catName(p.c,ML()))+(p.pr>0?' · '+money(p.pr):'')+'</div></div>'+
     '<div style="text-align:right;font-size:20px;font-weight:800">'+(p.comp?(p.can==null?"—":qty(p.can))+'<div class="tsM" style="font-weight:600">'+E(T("ഉണ്ടാക്കാം","can make"))+'</div>':(p.stock==null?"—"+(p.nt?'<div class="tsM" style="font-weight:600">'+E(T("എണ്ണുന്നില്ല","not counted"))+'</div>':""):qty(p.stock)+(p.u?'<small> '+E(p.u)+'</small>':""))+(simple||p.stock==null?'':'<div class="tsM" style="font-weight:600">'+money(p.value)+'</div>'))+'</div></div>';
   }).join("")+(simple?'':'<div class="tsRow"><b>'+E(T("സ്റ്റോക്ക് വില","Stock value"))+'</b><b>'+money(tot)+'</b></div>');
 }
 window.tsStOpen=function(id){
  var p=SH.prod(id); if(!p) return;
  var simple=UI.simple(), M=SH.calc();
  var last=""; if(p.last) last=UI.dmy(p.last);
  UI.sheet('<h3 style="margin:0">'+E(p.n)+'</h3><div class="tsM">'+E(SH.catName(p.c,ML()))+'</div>'+
   (p.comp?'<div class="tsRow"><span>'+E(T("ഉണ്ടാക്കാൻ പറ്റുന്നത്","Can make"))+'</span><b style="font-size:24px">'+(p.can==null?"—":qty(p.can))+'</b></div><div class="tsM">= '+E((p.rc||[]).map(function(c){ var q=SH.prod(c.i); return qty(+c.q||0)+(q&&q.u?" "+q.u:"")+" "+(q?q.n:"?"); }).join(" + "))+'</div>':'<div class="tsRow"><span>'+E(T("സ്റ്റോക്ക്","In stock"))+'</span><b style="font-size:24px">'+(p.stock==null?"—":qty(p.stock))+'</b></div>')+
   '<div class="tsRow"><span>'+E(T("വിൽപ്പന വില","Selling price"))+'</span><b>'+(p.pr>0?money(p.pr):"—")+'</b></div>'+
   (simple?'':'<div class="tsRow"><span>'+E(T("വാങ്ങിയ വില (ശരാശരി)","Average cost"))+'</span><b>'+(p.avg>0?"₹"+p.avg.toFixed(2):"—")+'</b></div>'+
    '<div class="tsRow"><span>'+E(T("നിർദേശിക്കുന്ന വില","Suggested price"))+' ('+p.mg+'%)</span><b>'+(p.sugg>0?money(p.sugg):"—")+'</b></div>')+
   '<div class="tsRow"><span>'+E(T("അവസാനം വിറ്റത്","Last sold"))+'</span><b>'+E(last||"—")+'</b></div>'+
   (p.comp||p.nt?'':'<button class="tsBtn" onclick="tsStAdj(\''+id+'\')">🔢 '+E(T("എണ്ണം ശരിയാക്കുക","Correct the count"))+'</button>')+
   '<button class="tsBtn g" onclick="tsCloseSheet();tsStEdit(\''+id+'\')">✏ '+E(T("പേര്, വില, വിവരങ്ങൾ തിരുത്തുക","Edit name / price / details"))+'</button>'+
   '<button class="tsBtn g" onclick="tsStHist(\''+id+'\')">📜 '+E(T("ചരിത്രം","History"))+'</button>'+
   '<button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("അടയ്ക്കുക","Close"))+'</button>');
 };
 window.tsStEdit=function(id){ UI.prodSheet(id,null,function(){ UI.render(); }); };
 window.tsStAdj=function(id){
  var p=SH.prod(id); if(!p) return;
  UI.sheet('<h3 style="margin:0">'+E(p.n)+'</h3><div class="tsM">'+E(T("ഇപ്പോൾ ആപ്പിൽ ","In the app now: "))+qty(p.stock)+'</div>'+
   '<label>'+E(T("കടയിൽ ശരിക്കും എത്ര ഉണ്ട്? (എണ്ണിനോക്കിയത്)","How many are really there? (counted)"))+'</label><input id="adQ" type="number" inputmode="decimal">'+
   '<button class="tsBtn" onclick="tsStAdjSave(\''+id+'\')">'+E(T("സേവ് ചെയ്യുക","Save"))+'</button><button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("റദ്ദാക്കുക","Cancel"))+'</button>');
  var q=$("adQ"); if(q) q.focus();
 };
 window.tsStAdjSave=function(id){
  var p=SH.prod(id), e=$("adQ"); if(!p||!e||e.value==="") { say(T("എണ്ണം നൽകുക","Enter the count")); return; }
  var real=parseFloat(e.value), d=Math.round((real-p.stock)*1000)/1000;
  if(d!==0) SH.add("a",{p:id,q:d,r:"count"});
  say(T("ശരിയാക്കി","Corrected")); UI.render();
 };
 window.tsStHist=function(id){
  var M=SH.calc(), rows=M.live.filter(function(r){ return r.x&&r.x.p===id&&(r.k==="b"||r.k==="s"||r.k==="m"||r.k==="a"); }).sort(function(a,b){ return a.d<b.d?1:a.d>b.d?-1:(a.ts<b.ts?1:-1); }).slice(0,25);
  var nm={b:T("വാങ്ങി","Bought"),s:T("വിറ്റു","Sold"),m:T("നഷ്ടം","Loss"),a:T("തിരുത്തൽ","Correction")};
  UI.sheet('<h3 style="margin:0">'+E(T("ചരിത്രം","History"))+'</h3>'+(rows.length?rows.map(function(r){
   var q=r.x.q; return '<div class="tsRow"><div>'+E(nm[r.k])+' <b>'+qty(q)+'</b><div class="tsM">'+E(UI.dmy(r.d))+(r.k==="s"?' · '+UI.rt(r.x.rp||r.x.pr):'')+(r.k==="b"?' · ₹'+(+r.x.rt).toFixed(2):'')+'</div></div><div><button class="tsX" onclick="tsCancel(\''+r.id+'\')">✕</button></div></div>';
  }).join(""):'<div class="tsM">'+E(T("ഒന്നുമില്ല","Nothing"))+'</div>')+'<button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("അടയ്ക്കുക","Close"))+'</button>');
 };

 /* ================= EXPENSES ================= */
 var EC=[["Rent","വാടക","Rent"],["Electricity","വൈദ്യുതി","Electricity"],["Wage","കൂലി","Wage"],["Packing","പാക്കിംഗ്","Packing"],["Loan EMI","ലോൺ EMI","Loan EMI"],["Miscellaneous","മറ്റ്","Other"]];
 function ecName(k){ for(var i=0;i<EC.length;i++) if(EC[i][0]===k) return T(EC[i][1],EC[i][2]); return k; }
 var X={c:"Miscellaneous"};
 /* 2026-12-14 (owner: "in Expenses I can not see last month - I could not find the rent I paid, thought it was missing and entered it twice
    more; I need to see this month, last month, last year, all expenses"): the list below the form has its own period - month (◀ ▶),
    year (◀ ▶) or everything - and a "for what" filter, shows EVERY entry of that period (newest first, not only 15) with the total, and
    marks entries that look entered twice (same kind, same amount, same month) so the extra one can be removed with ✕. */
 X.p=X.p||{mode:"m",m:H.today().slice(0,7),y:H.today().slice(0,4)}; X.f=X.f||"";
 function exRange(){
  var P=X.p, t=H.today();
  if(P.mode==="y") return [P.y+"-01-01",P.y+"-12-31",P.y];
  if(P.mode==="all") return ["2000-01-01",t,T("എല്ലാ ചെലവുകളും","All expenses")];
  return [P.m+"-01",monthEnd(P.m),mname(P.m)];
 }
 UI.screen("expense",function(){
  var t=H.today(), rg=exRange(), R=SH.report(rg[0],rg[1]), P=X.p;
  var all=R.expList.slice().sort(function(a,b){ return a.d<b.d?1:a.d>b.d?-1:(String(a.ts||"")<String(b.ts||"")?1:-1); });
  var list=X.f?all.filter(function(r){ return r.x.c===X.f; }):all, tot=list.reduce(function(s,r){ return s+(+r.x.a||0); },0);
  var cnt={}; all.forEach(function(r){ var k=r.x.c+"|"+(+r.x.a)+"|"+String(r.d).slice(0,7); cnt[k]=(cnt[k]||0)+1; });
  var nav=P.mode==="all"?'<b style="font-size:17px">'+E(rg[2])+'</b>':
   '<span class="tsChip" onclick="tsExNav(-1)">◀</span><b style="font-size:17px"> '+E(rg[2])+' </b><span class="tsChip" onclick="tsExNav(1)">▶</span>';
  var used={}; all.forEach(function(r){ used[r.x.c]=1; });
  var fil='<span class="tsChip'+(!X.f?" on":"")+'" onclick="tsExF(\'\')">'+E(T("എല്ലാം","All"))+'</span>'+
   EC.concat(Object.keys(used).filter(function(k){ return !EC.some(function(c){ return c[0]===k; }); }).map(function(k){ return [k,k,k]; }))
    .filter(function(c){ return used[c[0]]; }).map(function(c){ return '<span class="tsChip'+(X.f===c[0]?" on":"")+'" onclick="tsExF(\''+E(c[0])+'\')">'+E(ecName(c[0]))+'</span>'; }).join("");
  UI.body().innerHTML=UI.stkBox()+
   '<div class="tsC"><label style="margin-top:0">'+E(T("എന്തിന്?","For what?"))+'</label><div id="exC">'+EC.map(function(c){ return '<span class="tsChip'+(X.c===c[0]?" on":"")+'" onclick="tsExC(\''+c[0]+'\')">'+E(T(c[1],c[2]))+'</span>'; }).join("")+'</div>'+
   '<label>'+E(T("തുക","Amount"))+'</label><input id="exA" type="number" inputmode="decimal">'+
   '<label>'+E(T("കുറിപ്പ് (വേണമെങ്കിൽ)","Note (optional)"))+'</label><input id="exN">'+UI.dateRow("exD",t)+
   '<button class="tsBtn" onclick="tsExSave()">✔ '+E(T("സേവ് ചെയ്യുക","Save"))+'</button></div>'+
   '<div class="tsC" id="exList"><div style="text-align:center">'+
    '<span class="tsChip'+(P.mode==="m"?" on":"")+'" onclick="tsExMode(\'m\')">'+E(T("മാസം","Month"))+'</span>'+
    '<span class="tsChip'+(P.mode==="y"?" on":"")+'" onclick="tsExMode(\'y\')">'+E(T("വർഷം","Year"))+'</span>'+
    '<span class="tsChip'+(P.mode==="all"?" on":"")+'" onclick="tsExMode(\'all\')">'+E(T("എല്ലാം","All"))+'</span>'+
    '<div style="margin-top:6px">'+nav+'</div></div>'+
   (all.length?'<div style="margin-top:6px">'+fil+'</div>':'')+
   '<div class="tsRow" style="margin-top:4px"><b>'+E((X.f?ecName(X.f)+" - ":"")+T("ആകെ ചെലവ്","Total expenses"))+' <span class="tsM">('+list.length+')</span></b><span class="tsTot">'+money(tot)+'</span></div>'+
   (list.length?list.map(function(r){
     var dup=cnt[r.x.c+"|"+(+r.x.a)+"|"+String(r.d).slice(0,7)]>1;
     return '<div class="tsRow" onclick="if(window.tsDyExp)tsDyExp(\''+r.id+'\')"><div>'+E(ecName(r.x.c))+
      (dup?' <span style="color:#a15c00;font-size:12px;font-weight:700">⚠ '+E(T("ഒരേ തുക ഈ മാസം വീണ്ടും","same amount again this month"))+'</span>':'')+
      '<div class="tsM">'+E(UI.dmy(r.d))+(r.x.t?' · '+E(r.x.t):'')+'</div></div><div><b>'+money(r.x.a)+'</b> ✏ <button class="tsX" onclick="event.stopPropagation();tsCancel(\''+r.id+'\')">✕</button></div></div>'; }).join("")
    :'<div class="tsM" style="text-align:center;margin-top:8px">'+E(T("ഈ കാലയളവിൽ ചെലവ് ഇല്ല","No expenses in this period"))+'</div>')+
   '</div>';
  },function(){ return "🧾 "+T("ചെലവ്","Expenses"); });
 window.tsExMode=function(m){ X.p.mode=m; UI.render(); var l=$("exList"); if(l&&l.scrollIntoView) l.scrollIntoView({block:"start"}); };
 window.tsExNav=function(n){ var P=X.p; if(P.mode==="y") P.y=String(+P.y+n); else if(P.mode==="m") P.m=addMonth(P.m,n); UI.render(); var l=$("exList"); if(l&&l.scrollIntoView) l.scrollIntoView({block:"start"}); };
 window.tsExF=function(c){ X.f=c; UI.render(); var l=$("exList"); if(l&&l.scrollIntoView) l.scrollIntoView({block:"start"}); };
 window.tsExC=function(c){ X.c=c; var ch=document.querySelectorAll("#exC .tsChip"); for(var i=0;i<ch.length;i++) ch[i].classList.toggle("on",EC[i][0]===c); };
 window.tsExSave=function(){
  var a=num("exA"); if(!(a>0)){ say(T("തുക നൽകുക","Enter the amount")); return; }
  SH.add("e",{c:X.c,a:a,t:($("exN").value||"").trim()},UI.dateVal("exD"));
  say(T("സേവ് ചെയ്തു","Saved")); UI.render();
 };

 /* ================= TODAY'S ACCOUNT ================= */
 function mname(m){ var N=ML()?["ജനുവരി","ഫെബ്രുവരി","മാർച്ച്","ഏപ്രിൽ","മേയ്","ജൂൺ","ജൂലൈ","ഓഗസ്റ്റ്","സെപ്റ്റംബർ","ഒക്ടോബർ","നവംബർ","ഡിസംബർ"]:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]; return N[+m.slice(5,7)-1]+" "+m.slice(0,4); }
 function addMonth(m,n){ var y=+m.slice(0,4), k=+m.slice(5,7)-1+n; y+=Math.floor(k/12); k=((k%12)+12)%12; return y+"-"+H.pad(k+1); }
 function monthEnd(m){ var y=+m.slice(0,4), k=+m.slice(5,7); return m+"-"+H.pad(new Date(y,k,0).getDate()); }
 UI.screen("report",function(){
  var r=V.rep=V.rep||{mode:"day",d:H.today(),m:H.today().slice(0,7)}; if(!r.y) r.y=H.today().slice(0,4);
  var simple=UI.simple(), isDay=r.mode==="day", isYr=r.mode==="year", d1=isDay?r.d:isYr?r.y+"-01-01":r.m+"-01", d2=isDay?r.d:isYr?(r.y===H.today().slice(0,4)?H.today():r.y+"-12-31"):monthEnd(r.m), R=SH.report(d1,d2);
  var nav=isDay?'<span class="tsChip" onclick="tsRpD(-1)">◀</span><b style="font-size:19px"> '+E(UI.dmy(r.d))+' </b><span class="tsChip" onclick="tsRpD(1)">▶</span>'
   :isYr?'<span class="tsChip" onclick="tsRpY(-1)">◀</span><b style="font-size:19px"> '+E(r.y)+' </b><span class="tsChip" onclick="tsRpY(1)">▶</span>'
   :'<span class="tsChip" onclick="tsRpM(-1)">◀</span><b style="font-size:19px"> '+E(mname(r.m))+' </b><span class="tsChip" onclick="tsRpM(1)">▶</span>';
  var h='<div class="tsC" style="text-align:center"><div><span class="tsChip'+(isDay?" on":"")+'" onclick="tsRpMode(\'day\')">'+E(T("ദിവസം","Day"))+'</span><span class="tsChip'+(r.mode==="month"?" on":"")+'" onclick="tsRpMode(\'month\')">'+E(T("മാസം","Month"))+'</span><span class="tsChip'+(isYr?" on":"")+'" onclick="tsRpMode(\'year\')">'+E(T("വർഷം","Year"))+'</span></div><div style="margin-top:8px">'+nav+'</div></div>';
  h+='<div class="tsC"><div class="tsRow"><span>'+E(T("വിൽപ്പന","Sales"))+'</span><span class="tsTot">'+money(R.sales)+'</span></div>'+
   '<div class="tsRow"><span>💵 '+E(T("പണം","Cash"))+'</span><b>'+money(R.cash)+'</b></div><div class="tsRow"><span>📱 UPI</span><b>'+money(R.upi)+'</b></div>'+
   (R.card>0?'<div class="tsRow"><span>💳 '+E(T("കാർഡ്","Card"))+'</span><b>'+money(R.card)+'</b></div>':'')+(R.bank>0?'<div class="tsRow"><span>🏦 '+E(T("ബാങ്ക് ട്രാൻസ്ഫർ","Bank transfer"))+'</span><b>'+money(R.bank)+'</b></div>':'')+
   (R.credit>0?'<div class="tsRow"><span>📒 '+E(T("കടം (കിട്ടാനുണ്ട്)","On credit"))+'</span><b>'+money(R.credit)+'</b></div>':'')+
   (R.recv>0?'<div class="tsRow"><span>💰 '+E(T("കടം തിരിച്ചു കിട്ടിയത്","Credit money received"))+'</span><b>'+money(R.recv)+'</b></div>':'')+
   (R.supPaid>0?'<div class="tsRow"><span>💸 '+E(T("സപ്ലയർക്ക് കൊടുത്തത്","Paid to suppliers"))+'</span><b>'+money(R.supPaid)+'</b></div>':'');
  if(!simple){
   h+='<div class="tsRow"><span>'+E((R.gstOut>0?T("ലാഭം (GST ഒഴികെ)","Gross profit (without GST)"):T("ലാഭം (വിൽപ്പനയിൽ)","Gross profit")))+'</span><b>'+money(R.profit)+'</b></div>'+
    '<div class="tsRow"><span>'+E(T("ചെലവ്","Expenses"))+'</span><b>'+money(R.exp)+'</b></div>'+
    '<div class="tsRow"><span>'+E(isAq()?T("ചത്ത മീൻ / നഷ്ടം","Dead fish / loss"):T("നഷ്ടം / കേടായത്","Loss / damaged"))+(R.deadQty?' ('+qty(R.deadQty)+')':'')+'</span><b>'+money(R.dead)+'</b></div>'+
    '<div class="tsRow"><span><b>'+E(R.net>=0?T("അറ്റ ലാഭം","Net profit"):T("അറ്റ നഷ്ടം","Net loss"))+'</b></span><b style="font-size:24px;color:'+(R.net>=0?'#177044':'#a12d2d')+'">'+money(R.net)+'</b></div>';
  }
  h+='</div>';
  if(typeof window.tsCashCard==="function") h+=window.tsCashCard(d1,d2,isDay,R);   /* tc-shopcash.js: count the drawer cash, difference */
  if(SH.cfg("gst","0")==="1"){
   var gr=Object.keys(R.gst).map(function(k){ return R.gst[k]; }).sort(function(a,b){ return a.rate-b.rate; });
   h+='<div class="tsC"><b>GST</b> <span class="tsM">'+E(T("(ലാഭത്തിൽ GST ഉൾപ്പെടുത്തിയിട്ടില്ല)","(profit is shown without GST)"))+'</span>'+
    '<div class="tsRow"><span>'+E(T("വിൽപ്പനയിലെ GST","GST on sales"))+'</span><b>'+money(R.gstOut)+'</b></div>'+
    '<div class="tsRow"><span>'+E(T("വാങ്ങലിലെ GST","GST on purchases"))+'</span><b>'+money(R.gstIn)+'</b></div>'+
    '<div class="tsRow"><span><b>'+E(R.gstOut-R.gstIn>=0?T("അടയ്ക്കേണ്ടത്","To pay"):T("തിരിച്ചു കിട്ടാനുള്ളത്","To claim back"))+'</b></span><b style="font-size:22px">'+money(Math.abs(R.gstOut-R.gstIn))+'</b></div>'+
    gr.map(function(g){ return '<div class="tsM" style="margin-top:4px">'+g.rate+'% · '+E(T("വിൽപ്പന ","sales "))+money(g.outBase)+' + '+money(g.outTax)+' · '+E(T("വാങ്ങൽ ","bought "))+money(g.inBase)+' + '+money(g.inTax)+'</div>'; }).join("")+'</div>';
  }
  if(SH.wageOn()){
   var wdef=T("കൂലി","Wage"), SF=R.staff, multi=SF.length>1;
   SF.forEach(function(p){
    h+='<div class="tsC"><b>'+E(p.n||wdef)+'</b>'+
     (p.sal>0?'<div class="tsRow"><span>'+E(isDay?T("മാസശമ്പളം (ഈ ദിവസത്തെ പങ്ക്)","Monthly salary (share of the day)"):isYr?T("ശമ്പളം (ഈ വർഷം)","Salary (this year)"):T("മാസശമ്പളം","Monthly salary"))+'</span><b>'+money(p.sal)+'</b></div>':'')+
     (p.own>0?'<div class="tsRow"><span>'+E(p.m==="pf"?T("ഇദ്ദേഹം വിറ്റതിലെ ലാഭം (GST ഒഴികെ)","Profit on what this person sold (without GST)"):T("ഇദ്ദേഹം വിറ്റത് (GST ഒഴികെ)","Sold by this person (without GST)"))+'</span><b>'+money(p.own)+'</b></div>':'')+
     (p.pc>0?'<div class="tsRow"><span>'+E(T("വിൽപ്പനയിൽ നിന്ന് (100 രൂപയ്ക്ക് "+p.pc+(p.m==="pf"?(p.b==="own"?", ഇദ്ദേഹം വിറ്റതിലെ ലാഭത്തിന്":", ഷോപ്പിന്റെ ആകെ ലാഭത്തിന്"):(p.b==="own"?", ഇദ്ദേഹം വിറ്റതിന്":", ഷോപ്പിന്റെ ആകെ വിൽപ്പനയ്ക്ക്"))+", GST ഒഴികെ)","Commission ("+p.pc+" per 100 of "+(p.m==="pf"?(p.b==="own"?"the profit on what this person sold":"all the shop's profit"):(p.b==="own"?"what this person sold":"all the shop's sales"))+", without GST)"))+'</span><b>'+money(p.pct)+'</b></div>':'')+
     (p.cdays>0?'<div class="tsM">🧮 '+E(isDay?T("ഇന്നത്തേത് കടയിൽ എണ്ണിയ പണത്തിന്റെ കണക്കിൽ കൊടുത്തു: "+money(p.camt),"Today's was paid on the counted cash: "+money(p.camt)):T(p.cdays+" ദിവസം കടയിൽ എണ്ണിയ പണത്തിന്റെ കണക്കിൽ കൊടുത്തു: "+money(p.camt)+" (ആ ദിവസങ്ങൾ വീണ്ടും കണക്കാക്കില്ല)",p.cdays+" day(s) paid on the counted cash: "+money(p.camt)+" (those days are not worked out again)"))+'</div>':'')+
     '<div class="tsRow"><span>'+E(isDay?T("ഇന്നത്തെ കൂലി","Wage for the day"):isYr?T("ഈ വർഷത്തെ കൂലി","Wage for the year"):T("ഈ മാസത്തെ കൂലി","Wage for the month"))+'</span><b>'+money(p.due)+'</b></div>'+
     (p.paid?'<div class="tsRow"><span>'+E(T("കൊടുത്തത്","Paid"))+'</span><b>'+money(p.paid)+'</b></div>':'')+
     (isYr?(p.left>0?'<div class="tsRow"><span>'+E(T("ബാക്കി","Still to pay"))+'</span><b>'+money(p.left)+'</b></div>':'')+'</div>':'<button class="tsBtn" onclick="tsRpWage('+p.left+',\''+String(p.id).replace(/[^\w-]/g,"")+'\')">'+E(T("കൂലി കൊടുത്തു","Wage paid"))+(p.left>0?' · '+money(p.left):'')+'</button></div>');
   });
   if(!SF.length||R.wageOther>0){
    h+='<div class="tsC"><b>'+E(SF.length?T("മറ്റ് കൂലി (ആർക്കെന്ന് അടയാളപ്പെടുത്താത്തത്)","Other wages (not marked for a person)"):wdef)+'</b>'+
     (R.wageOther>0?'<div class="tsRow"><span>'+E(T("കൊടുത്തത്","Paid"))+'</span><b>'+money(R.wageOther)+'</b></div>':'')+
     (!SF.length&&!isYr?'<div class="tsM">'+E(T("ജോലിക്കാരെ ചേർക്കാൻ: Settings › കൂലി","Add people: Settings > Wage"))+'</div><button class="tsBtn" onclick="tsRpWage(0,\'\')">'+E(T("കൂലി കൊടുത്തു","Wage paid"))+'</button>':'')+'</div>';
   }
   if(multi) h+='<div class="tsC"><div class="tsRow"><span><b>'+E(isDay?T("ആകെ ഇന്നത്തെ കൂലി","Total wage for the day"):isYr?T("ആകെ ഈ വർഷത്തെ കൂലി","Total wage for the year"):T("ആകെ ഈ മാസത്തെ കൂലി","Total wage for the month"))+'</b></span><b>'+money(R.wage)+'</b></div><div class="tsRow"><span>'+E(T("കൊടുത്തത്","Paid"))+'</span><b>'+money(R.wagePaid)+'</b></div></div>';
  }
  if(isDay){
   var by={}; R.lines.forEach(function(l){ var k=l.r.x.p; (by[k]=by[k]||{n:l.p?l.p.n:"?",q:0,t:0}); by[k].q+=+l.r.x.q||0; by[k].t+=l.tot; });
   var items=Object.keys(by).map(function(k){ return by[k]; }).sort(function(a,b){ return b.t-a.t; });
   /* every sale on its own line, in the order it was made (time, items, customer, how it was paid) - tap a line to see / change it or give the bill; the totals per item are folded below */
   var BG={}, bord=[];
   R.lines.forEach(function(l){ var k=l.r.x.g||l.r.id; if(!BG[k]){ BG[k]={k:k,ls:[],tot:0,ts:l.r.ts}; bord.push(BG[k]); } BG[k].ls.push(l); BG[k].tot+=l.tot; if(l.r.ts<BG[k].ts) BG[k].ts=l.r.ts; });
   bord.sort(function(a,b){ return a.ts<b.ts?-1:a.ts>b.ts?1:0; });
   function hm(ts){ var x=new Date(ts); return isNaN(x)?"":H.pad(x.getHours())+":"+H.pad(x.getMinutes()); }
   if(bord.length) h+='<div class="tsC"><b>'+E(T("വിൽപ്പനകൾ","Sales"))+' ('+bord.length+')</b><div class="tsM">'+E(T("ഒരു വരിയിൽ അമർത്തി വിവരം / ബില്ല് കാണുക","Tap a line for details / the bill"))+'</div>'+bord.map(function(g){ var x=g.ls[0].r.x;
    return '<div class="tsRow" onclick="if(window.tsEntry)tsEntry(\''+UI.enc(g.k)+'\')"><div><span class="tsM">'+E(hm(g.ts))+'</span>'+g.ls.map(function(l){ var y=l.r.x, u=l.p&&l.p.u?" "+l.p.u:""; return '<div>'+E(l.p?l.p.n:"?")+' <span class="tsM">'+qty(y.q)+E(u)+' × '+UI.rt(y.rp||y.pr)+'</span></div>'; }).join("")+
     ((x.pm&&x.pm!=="C")||x.sp?'<div class="tsM">'+E(UI.pmTxt(x))+'</div>':'')+(x.cn||x.cm?'<div class="tsM">👤 '+E(x.cn||"")+(x.cn&&x.cm?" · ":"")+E(x.cm||"")+'</div>':'')+'</div><div style="white-space:nowrap"><b>'+money(g.tot)+'</b>'+((typeof window.tsBillSheet==="function"&&!x.dk)?' <button class="tsX" style="width:auto;padding:0 8px" onclick="event.stopPropagation();tsBillSheet(\''+UI.enc(g.k)+'\')">🧾</button>':'')+'</div></div>'; }).join("")+'</div>';
   if(items.length) h+='<div class="tsC"><details><summary style="font-weight:700;font-size:15px;color:#35566a">'+E(T("ഇനം തിരിച്ച് ആകെ","Total per item"))+'</summary>'+items.map(function(i){ return '<div class="tsRow"><span>'+E(i.n)+' <span class="tsM">× '+qty(i.q)+'</span></span><b>'+money(i.t)+'</b></div>'; }).join("")+'</details></div>';
   if(R.expList.length) h+='<div class="tsC"><b>'+E(T("ചെലവുകൾ","Expenses"))+'</b>'+R.expList.map(function(e){ return '<div class="tsRow"><span>'+E(ecName(e.x.c))+(e.x.t?' <span class="tsM">'+E(e.x.t)+'</span>':'')+'</span><b>'+money(e.x.a)+'</b></div>'; }).join("")+'</div>';
  }else{
   var cats=Object.keys(R.expBy);
   if(cats.length) h+='<div class="tsC"><b>'+E(T("ചെലവ് വിവരം","Expenses by kind"))+'</b>'+cats.map(function(c){ return '<div class="tsRow"><span>'+E(ecName(c))+'</span><b>'+money(R.expBy[c])+'</b></div>'; }).join("")+'</div>';
   var days=Object.keys(R.days).sort();
   if(isYr){   /* a year: sales month by month (tap -> that month) */
    var byM={}; days.forEach(function(d){ var m=d.slice(0,7); byM[m]=(byM[m]||0)+R.days[d]; });
    var ms=Object.keys(byM).sort();
    if(ms.length) h+='<div class="tsC"><b>'+E(T("മാസം തോറും വിൽപ്പന","Sales by month"))+'</b><div class="tsM">'+E(T("ഒരു മാസത്തിൽ തൊട്ടാൽ ആ മാസം തുറക്കും","Tap a month to open it"))+'</div>'+ms.map(function(m){ return '<div class="tsRow" onclick="tsRpGoM(\''+m+'\')"><span>'+E(mname(m))+'</span><b>'+money(byM[m])+' ›</b></div>'; }).join("")+'</div>';
   }else if(days.length) h+='<div class="tsC"><b>'+E(T("ദിവസം തോറും വിൽപ്പന","Sales by day"))+'</b>'+days.map(function(d){ return '<div class="tsRow"><span>'+E(UI.dmy(d))+'</span><b>'+money(R.days[d])+'</b></div>'; }).join("")+'</div>';
   h+='<div class="tsC"><div class="tsRow"><span>'+E(isYr?T("ഈ വർഷം വാങ്ങിയത്","Bought this year"):T("ഈ മാസം വാങ്ങിയത്","Bought this month"))+'</span><b>'+money(R.bought)+'</b></div>'+(simple?'':'<div class="tsRow"><span>'+E(T("ഇപ്പോഴത്തെ സ്റ്റോക്ക് വില","Stock value now"))+'</span><b>'+money(SH.stockValue())+'</b></div>')+'</div>';
  }
  h+='<button class="tsBtn g" onclick="tsRpXlsx()">📤 '+E(T("Excel (എല്ലാ കണക്കും)","Excel (the whole book)"))+'</button>';
  if(!simple) h+=balCard(d2);
  if(!isDay&&!isYr&&!simple&&typeof window.tcCaPack==="function") h+='<button class="tsBtn g" onclick="tcCaPack(\''+r.m+'\')">🧾 '+E(T("CA പാക്ക് (ഈ മാസം, GST + ലാഭ-നഷ്ടം + കടം)","CA pack (this month: GST + profit-loss + dues)"))+'</button>';
  UI.body().innerHTML=h;
 },function(){ return "📊 "+T("കണക്ക്","Account"); });
 window.tsRpMode=function(m){ V.rep.mode=m; UI.render(); };
 window.tsRpD=function(n){ var r=V.rep, d=H.addDays(r.d,n); if(d>H.today()) return; r.d=d; UI.render(); };
 /* ---------- shop balance (cash-book style) up to a day ---------- */
 function shopBal(day){
  var o={ob:0,inn:0,out:0,obs:[],all:0};
  SH.calc().live.forEach(function(r){
   var x=r.x||{}; if(r.k==="o"&&x.t==="ob"){ o.all++; if(r.d<=day){ o.ob+=(+x.a||0); o.obs.push(r); } return; }
   if(r.d>day) return;
   if(r.k==="s"){ var tot=(+x.q||0)*(+x.pr||0); o.inn+=tot-(SH.pay(x,tot).K||0); }
   else if(r.k==="b") o.out+=SH.bAmt(x)-(+x.cr||0);
   else if(r.k==="e") o.out+=(+x.a||0);
   else if(r.k==="o"&&x.t==="rc") o.inn+=(+x.a||0);
   else if(r.k==="o"&&x.t==="sp") o.out+=(+x.a||0);
   else if(r.k==="o"&&x.t==="ow"){ if(+x.dir<0) o.out+=(+x.a||0); else o.inn+=(+x.a||0); }
  });
  o.bal=H.r2?H.r2(o.ob+o.inn-o.out):Math.round((o.ob+o.inn-o.out)*100)/100; return o;
 }
 function balCard(day){
  var b=shopBal(day), isNow=day>=H.today();
  var h='<div class="tsC"><div class="tsRow"><span><b>🏪 '+E(isNow?T("കടയിലെ ആകെ ബാക്കി (ഇതുവരെ)","Shop balance (till now)"):T("കടയിലെ ആകെ ബാക്കി ("+UI.dmy(day)+" വരെ)","Shop balance (till "+UI.dmy(day)+")"))+'</b></span><b style="font-size:18px;color:'+(b.bal<0?'#a12d2d':'#1c6b2c')+'">'+money(b.bal)+'</b></div>'+
   (b.obs.length?b.obs.map(function(r){ return '<div class="tsRow" onclick="tsObOpen(\''+r.id+'\')" style="background:#fff7e8;border:1px dashed #d9a441;border-radius:8px;padding:5px 8px"><span>📖 '+E(T("മുൻ ബാലൻസ്","Previous balance"))+(r.x.n?' <span class="tsM">('+E(r.x.n)+')</span>':'')+' ✏</span><b style="color:'+(+r.x.a<0?'#a12d2d':'#1c6b2c')+'">'+money(+r.x.a)+'</b></div>'; }).join("")
    :'<div onclick="tsObOpen(\'\')" style="cursor:pointer;color:#2f6f7d;border:1px dashed #9cc3cc;border-radius:8px;padding:5px 8px;font-size:13px">➕ '+E(b.all?T("ഒരു മുൻ ബാലൻസ് പിന്നീടുള്ള തീയതി മുതലാണ് - മറ്റൊന്ന് ചേർക്കാൻ തൊടുക","A previous balance counts from a later date - tap to add another"):T("മുൻ ബാലൻസ് ചേർക്കുക (ഈ ആപ്പിന് മുമ്പുള്ളത്, ഉദാ: ഖാത്ത ബുക്ക്)","Add the previous balance (from before this app, e.g. Khata Book)"))+'</div>')+
   '<div class="tsRow"><span>+ '+E(T("പണമായി വന്നത്","Money came in"))+'</span><b style="color:#1c6b2c">'+money(b.inn)+'</b></div>'+
   '<div class="tsRow"><span>− '+E(T("പണമായി പോയത്","Money went out"))+'</span><b style="color:#a12d2d">'+money(b.out)+'</b></div>'+
   '<div class="tsM">'+E(T("വന്നത് = വിൽപ്പന (കടം ഒഴികെ) + കടം തിരികെ കിട്ടിയത് + ഉടമ ഇട്ട പണം. പോയത് = വാങ്ങിയതിന് കൊടുത്തത് + സപ്ലയർക്ക് കൊടുത്തത് + ചെലവുകൾ (കൂലി ഉൾപ്പെടെ) + ഉടമ തിരികെ എടുത്തത്.","Came in = sales (not credit) + credit received + owner's money put in. Went out = paid for purchases + paid to suppliers + expenses (wages too) + owner's money taken back."))+'</div></div>';
  return h;
 }
 window.tsObOpen=function(id){
  var r=null; if(id) SH.calc().live.forEach(function(x){ if(x.id===id) r=x; });
  var neg=r?(+r.x.a<0):true, first=H.today(); SH.calc().live.forEach(function(x){ if(x.k!=="p"&&x.d&&x.d<first&&!(x.k==="o"&&x.x&&x.x.t==="ob")) first=x.d; });
  UI.sheet('<h3 style="margin:0">'+E(T("മുൻ ബാലൻസ്","Previous balance"))+'</h3><div class="tsM" style="margin:4px 0 8px">'+E(T("ഈ ആപ്പ് തുടങ്ങുന്നതിന് മുമ്പുള്ള കടയിലെ ബാലൻസ് (ഉദാ: ഖാത്ത ബുക്കിലേത്). താഴെയുള്ള തീയതി മുതൽ 'കടയിലെ ആകെ ബാക്കി'യിൽ ചേരും - വിൽപ്പനയോ ചെലവോ ലാഭമോ ആയി കൂട്ടില്ല.","The shop's balance from before this app (e.g. from Khata Book). It is added to the Shop balance from the date below - it is not sales, expense or profit."))+'</div>'+
   '<div id="obSg"><span class="tsChip'+(neg?" on":"")+'" onclick="tsObSign(\'-\')">➖ '+E(T("മൈനസ് (കുറവ് / കടം)","Minus (short / owed)"))+'</span><span class="tsChip'+(!neg?" on":"")+'" onclick="tsObSign(\'+\')">➕ '+E(T("പ്ലസ് (കയ്യിൽ)","Plus (in hand)"))+'</span></div><input type="hidden" id="obNeg" value="'+(neg?"1":"0")+'">'+
   '<label>'+E(T("തുക","Amount"))+'</label><input id="obA" type="number" inputmode="decimal" value="'+(r?Math.abs(+r.x.a):"")+'">'+
   '<label>'+E(T("ഈ തീയതിക്ക് മുമ്പുള്ള ബാലൻസ്","Balance before this date"))+'</label><input id="obD" type="date" value="'+E(r?r.d:first)+'">'+
   '<label>'+E(T("കുറിപ്പ് (ഓപ്ഷണൽ)","Note (optional)"))+'</label><input id="obN" maxlength="80" value="'+E(r&&r.x.n||"")+'" placeholder="'+E(T("ഉദാ: ഖാത്ത ബുക്കിലെ ബാലൻസ്","e.g. Khata Book balance"))+'">'+
   '<button class="tsBtn" onclick="tsObSave(\''+(r?r.id:"")+'\')">'+E(T("സേവ് ചെയ്യുക","Save"))+'</button>'+
   (r?'<button class="tsBtn g" style="color:#a12d2d" onclick="tsObDel(\''+r.id+'\')">'+E(T("ഡിലീറ്റ്","Delete"))+'</button>':'')+
   '<button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("വേണ്ട","Cancel"))+'</button>');
 };
 window.tsObSign=function(v){ var n=document.getElementById("obNeg"); if(n) n.value=v==="-"?"1":"0"; var cs=document.querySelectorAll("#obSg .tsChip"); if(cs.length===2){ cs[0].classList.toggle("on",v==="-"); cs[1].classList.toggle("on",v!=="-"); } };
 window.tsObSave=function(id){
  var a=parseFloat((document.getElementById("obA")||{}).value), d=(document.getElementById("obD")||{}).value||"", n=String((document.getElementById("obN")||{}).value||"").replace(/\s+/g," ").trim().slice(0,80), neg=(document.getElementById("obNeg")||{}).value==="1";
  if(!(a>0)||a>=1e9){ say(T("തുക നൽകുക","Enter the amount")); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>H.today()){ say(T("തീയതി നോക്കുക","Check the date")); return; }
  var x={t:"ob",a:Math.round((neg?-a:a)*100)/100}; if(n) x.n=n;
  if(!SH.add("o",x,d)) return;   /* the new one first, then the old one goes (append + cancel) */
  if(id) SH.cancel(id);
  tsCloseSheet(); say(T("മുൻ ബാലൻസ് സേവ് ചെയ്തു","Previous balance saved")); UI.render();
 };
 window.tsObDel=function(id){
  if(!confirm(T("ഈ മുൻ ബാലൻസ് ഡിലീറ്റ് ചെയ്യട്ടേ?","Delete this previous balance?"))) return;
  SH.cancel(id); tsCloseSheet(); UI.render();
 };
 window.tsRpY=function(n){ var r=V.rep, y=String(+(r.y||H.today().slice(0,4))+n); if(y>H.today().slice(0,4)) return; r.y=y; UI.render(); };
 window.tsRpGoM=function(m){ var r=V.rep; r.mode="month"; r.m=m; UI.render(); };
 window.tsRpM=function(n){ var r=V.rep, m=addMonth(r.m,n); if(m>H.today().slice(0,7)) return; r.m=m; UI.render(); };
 /* Wage paid. "On the counted cash" (owner 2026-11-28): many shops give the share-of-sales wage on the cash counted in the drawer, which is a little
    more or less than the book; with the switch on, the amount (worked out from the counted cash, can be changed) is saved with st:1 and IS that person's
    share for the day (tc-shop.js report) - the month then shows nothing "still to pay" for that day. Only for a share of the WHOLE shop's sales
    (not "what this person sold", not "profit"), only on a day's account. The switch is remembered per person on this phone. */
 var WG={sid:"",n:"",pc:0,sal:0,on:false,can:false,left:0,cc:""};
 function wgKey(){ return "tc_wgcc_"+(WG.sid||"w"); }
 function wgSheet(amt){
  UI.sheet('<h3 style="margin:0">'+E(T("കൂലി കൊടുത്തു","Wage paid"))+(WG.n?' · '+E(WG.n):'')+'</h3>'+
   (WG.can?'<div style="margin-top:8px"><span class="tsChip'+(WG.on?" on":"")+'" onclick="tsRpWgOn()">🧮 '+E(T("കടയിൽ എണ്ണിയ പണത്തിന്റെ കണക്കിൽ","On the cash counted in the shop"))+'</span></div>'+
    (WG.on?'<label>'+E(T("കടയിൽ എണ്ണിയ പണം (₹)","Cash counted in the shop (₹)"))+'</label><input id="wgC" type="number" inputmode="decimal" value="'+E(WG.cc)+'" oninput="tsRpWgC(this.value)" style="font-size:24px">'+
     '<div class="tsM" id="wgCH" style="margin-top:4px">'+E(T("100 രൂപയ്ക്ക് "+WG.pc+" വീതം.","Rs. "+WG.pc+" per full Rs. 100."))+(WG.sal>0?' '+E(T("മാസശമ്പളം ഇതിൽ ഇല്ല.","The monthly salary is not in this.")):'')+'</div>'+
     '<div class="tsM">'+E(T("ഈ തുക ആ ദിവസത്തെ മുഴുവൻ കൂലിയായി എടുക്കും - ആപ്പിലെ വിൽപ്പനയുമായുള്ള വ്യത്യാസം ബാക്കിയായി കാണിക്കില്ല.","This amount is taken as the whole share for the day - the difference from the sales in the app is not shown as due."))+'</div>':''):'')+
   '<label>'+E(T("തുക","Amount"))+'</label><input id="wgA" type="number" inputmode="decimal" value="'+E(amt)+'">'+
   '<button class="tsBtn" onclick="tsRpWageSave()">✔ '+E(T("സേവ് ചെയ്യുക","Save"))+'</button><button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("റദ്ദാക്കുക","Cancel"))+'</button>');
  var f=$(WG.on?"wgC":"wgA"); if(f) f.focus();
 }
 window.tsRpWage=function(left,sid){
  var pp=null; try{ SH.staff().forEach(function(p){ if(p.id===sid) pp=p; }); }catch(e){}
  var can=!!pp&&+pp.pc>0&&pp.b!=="own"&&pp.m!=="pf"&&V.rep.mode==="day", on=false;
  WG={sid:sid||"",n:pp?pp.n:"",pc:pp?+pp.pc||0:0,sal:pp?+pp.sal||0:0,can:can,on:false,left:left,cc:""};
  try{ on=can&&localStorage.getItem(wgKey())==="1"; }catch(e){}
  WG.on=on;
  wgSheet(on?"":(left>0?left:""));
 };
 window.tsRpWgOn=function(){
  WG.on=!WG.on; try{ localStorage.setItem(wgKey(),WG.on?"1":"0"); }catch(e){}
  var a=$("wgA"), cur=a?a.value:"";
  wgSheet(WG.on?(WG.cc?Math.floor((+WG.cc||0)/100)*WG.pc:""):(WG.left>0?WG.left:cur));
 };
 window.tsRpWgC=function(v){
  WG.cc=v; var c=Math.max(0,parseFloat(v)||0), a=$("wgA"), h=$("wgCH"), w=Math.floor(c/100)*WG.pc;
  if(a) a.value=c>0?w:"";
  if(h) h.textContent=c>0?T(money(c)+" → "+Math.floor(c/100)+" × "+WG.pc+" = "+money(w),money(c)+" → "+Math.floor(c/100)+" × "+WG.pc+" = "+money(w)):T("100 രൂപയ്ക്ക് "+WG.pc+" വീതം.","Rs. "+WG.pc+" per full Rs. 100.");
 };
 window.tsRpWageSave=function(){
  var a=num("wgA"); if(!(a>0)) return;
  var x=Object.assign({c:"Wage",a:a,t:WG.n||T("കൂലി","Wage")},WG.sid?{w:WG.sid}:{});
  if(WG.can&&WG.on&&WG.sid){ x.st=1; var c=parseFloat(WG.cc); if(c>0) x.cc=Math.round(c*100)/100; }
  SH.add("e",x,V.rep.mode==="day"?V.rep.d:(V.rep.m===H.today().slice(0,7)?H.today():monthEnd(V.rep.m))); UI.render(); say(T("സേവ് ചെയ്തു","Saved"));
 };

 /* ================= EXCEL ================= */
 var HD={b:true,bg:"0B5D7A",color:"FFFFFF",border:1,wrap:true}, MON="₹#,##0.00;[Red]-₹#,##0.00";
 function hdr(L){ return L.map(function(t){ return {v:t,s:HD}; }); }
 function c(v,o){ return {v:v==null?"":v,s:Object.assign({border:1},o||{})}; }
 function m(v){ return c(Math.round((+v||0)*100)/100,{fmt:MON}); }
 window.tsRpXlsx=async function(){
  var wb=window.__tcXlsxWorkbook; if(typeof wb!=="function"){ say(T("Excel തയ്യാറായിട്ടില്ല","Excel is not ready")); return; }
  var M=SH.calc(), P=M.P, out=[];
  /* monthly */
  var months={}; M.live.forEach(function(r){ if(r.d&&(r.k==="s"||r.k==="e"||r.k==="m"||r.k==="b")) months[r.d.slice(0,7)]=1; });
  var ml=Object.keys(months).sort(), rows=[hdr(["Month / മാസം","Sales / വിൽപ്പന","Gross profit / ലാഭം","Expenses / ചെലവ്","Dead fish cost / നഷ്ടം","Net / അറ്റം","Bought / വാങ്ങിയത്"])];
  var tot=[0,0,0,0,0,0];
  ml.forEach(function(k){ var R=SH.report(k+"-01",monthEnd(k)); var v=[R.sales,R.profit,R.exp,R.dead,R.net,R.bought]; v.forEach(function(x,i){ tot[i]+=x; }); rows.push([c(k)].concat(v.map(m))); });
  rows.push([c("Total",{b:true})].concat(tot.map(function(x){ return m(x); })));
  out.push({name:"Monthly",rows:rows,widths:[14,16,16,16,18,16,16],freeze:"B2"});
  /* sales */
  rows=[hdr(["Date","Item","Qty","Price","Total","Paid by","Cost / unit","Profit","Customer","Mobile","Note","Sold by"])];
  M.live.filter(function(r){ return r.k==="s"; }).sort(function(a,b){ return a.d<b.d?-1:a.d>b.d?1:0; }).forEach(function(r){ var p=P[r.x.p], q=+r.x.q||0, pr=+r.x.pr||0, av=SH.unitCost(r.x,P);
   rows.push([c(UI.dmy(r.d)),c(p?p.n:"?"),c(q),m(pr),m(q*pr),c(UI.pmTxt(r.x,true)),m(av),m(q*pr-q*av),c(r.x.cn||""),c(r.x.cm||""),c(r.x.no||""),c(UI.sellerName(r.x))]); });
  out.push({name:"Sales",rows:rows,widths:[12,34,8,10,12,22,11,11,18,14,24,16],freeze:"A2",filter:"A1:L"+rows.length});
  /* purchases */
  rows=[hdr(["Date","Supplier","Bill no.","Item","Qty (units)","Rate / unit","Transport share","Discount share","Landing / unit","Total"])];
  M.live.filter(function(r){ return r.k==="b"; }).sort(function(a,b){ return a.d<b.d?-1:a.d>b.d?1:0; }).forEach(function(r){ var p=P[r.x.p], q=+r.x.q||0, rt=+r.x.rt||0, tr=+r.x.tr||0, ds=+r.x.ds||0;
   rows.push([c(UI.dmy(r.d)),c(r.x.su||""),c(r.x.bn||""),c(p?p.n:"?"),c(q),m(rt),m(tr),m(ds),m(q>0?(q*rt+tr-ds)/q:0),m(q*rt+tr-ds)]); });
  out.push({name:"Purchases",rows:rows,widths:[12,24,10,34,10,11,11,11,12,12],freeze:"A2",filter:"A1:J"+rows.length});
  /* expenses */
  rows=[hdr(["Date","Kind","Note","Amount"])];
  M.live.filter(function(r){ return r.k==="e"; }).sort(function(a,b){ return a.d<b.d?-1:a.d>b.d?1:0; }).forEach(function(r){ rows.push([c(UI.dmy(r.d)),c(r.x.c||""),c(r.x.t||""),m(r.x.a)]); });
  out.push({name:"Expenses",rows:rows,widths:[12,16,40,12],freeze:"A2",filter:"A1:D"+rows.length});
  /* dead */
  rows=[hdr(["Date","Item","Qty","Reason","Cost"])];
  M.live.filter(function(r){ return r.k==="m"; }).sort(function(a,b){ return a.d<b.d?-1:a.d>b.d?1:0; }).forEach(function(r){ var p=P[r.x.p], q=+r.x.q||0; rows.push([c(UI.dmy(r.d)),c(p?p.n:"?"),c(q),c(r.x.r||""),m(q*(p?p.avg:0))]); });
  out.push({name:"Dead-Loss",rows:rows,widths:[12,34,8,14,12],freeze:"A2",filter:"A1:E"+rows.length});
  /* stock */
  rows=[hdr(["Item","Kind","Category","Stock","Avg cost","Stock value","Selling price","Low?"])];
  SH.products().forEach(function(p){ rows.push([c(p.n),c(p.t==="f"?"Fish":"Item"),c(p.c),c(p.comp?(p.can==null?"":"can make "+p.can):p.stock==null?"":Math.round(p.stock*1000)/1000),m(p.avg),m(p.value),m(p.pr),c(p.low?"LOW":"")]); });
  if(SH.ledger){
   var Lg=SH.ledger(), r1=[hdr(["Customer","Still to get"])], r2=[hdr(["Supplier","Still to pay"])];
   Lg.cust.forEach(function(e){ if(e.owed>0.004) r1.push([c(e.n),m(e.owed)]); });
   Lg.sup.forEach(function(e){ if(e.owed>0.004) r2.push([c(e.n),m(e.owed)]); });
   out.push({name:"Credit customers",rows:r1,widths:[28,14],freeze:"A2"});
   out.push({name:"Supplier dues",rows:r2,widths:[28,14],freeze:"A2"});
  }
  if(SH.cfg("gst","0")==="1"){
   var gr2=[hdr(["Month","GST %","Sales (without GST)","GST on sales","Purchases (without GST)","GST on purchases"])];
   ml.forEach(function(k){ var Rg=SH.report(k+"-01",monthEnd(k)); Object.keys(Rg.gst).map(function(z){ return Rg.gst[z]; }).sort(function(a,b){ return a.rate-b.rate; }).forEach(function(g){ gr2.push([c(k),c(g.rate),m(g.outBase),m(g.outTax),m(g.inBase),m(g.inTax)]); }); });
   out.push({name:"GST",rows:gr2,widths:[12,8,20,14,22,16],freeze:"A2"});
  }
  out.push({name:"Stock",rows:rows,widths:[34,8,14,9,11,12,12,8],freeze:"A2",filter:"A1:H"+rows.length});
  var bytes;
  try{ bytes=wb(out); }catch(e){ if(window.console) console.error(e); say(T("Excel ഉണ്ടാക്കാൻ കഴിഞ്ഞില്ല","Could not make the Excel")); return; }
  var name="Shop_Book_"+H.today()+".xlsx", type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  window.__tcShopLastXlsx={name:name,bytes:bytes};
  try{
   var file=new File([bytes],name,{type:type});
   if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:name}); return; }
  }catch(e){ if(e&&e.name==="AbortError") return; }
  try{
   var url=URL.createObjectURL(new Blob([bytes],{type:type})), l=document.createElement("a"); l.href=url; l.download=name; document.body.appendChild(l); l.click();
   setTimeout(function(){ try{ document.body.removeChild(l); URL.revokeObjectURL(url); }catch(e){} },1500);
   say(T("Excel ഡൗൺലോഡ്സിൽ സേവ് ചെയ്തു","Excel saved to downloads"));
  }catch(e){ say(T("എക്സ്പോർട്ട് ചെയ്യാൻ കഴിഞ്ഞില്ല","Could not export")); }
 };
})();

/* Shop book - PURCHASE BILLS (tc-shoppur.js, loaded by tc-regdocs.js after tc-shopcr.js). Needs tc-shop.js + tc-shopui.js (+ tc-shopcr.js for the dues).
   Owner's problem (2026-10-28): after a purchase was saved there was nowhere to SEE it, the "paid to the supplier" box was hidden on the second page, and a payment
   made on a LATER day (bought on the 25th, paid on the 27th) could not be dated. This adds:
   1) Home > "Purchase bills": every purchase bill (newest first; search by supplier / bill no. / item; "unpaid only"): date, supplier, bill no., items, total, paid / balance.
      Tap a bill: items with rate and amount, transport, bill total, what was paid (with the dates) and the balance, and the buttons
        "Add payment" (amount, Cash/UPI, any date -> a 'money paid' record of that supplier, tagged with the bill: {t:'sp',su,a,pm,bg:bill id}),
        "Change payment" (re-do the payment of this bill: amount + date; a payment dated AFTER the bill keeps the bill fully "due" on its day and records the payment on its own day),
        "Edit details" (date / supplier / bill no.), "Delete bill" (stock goes back).
      2026-11-13 (owner: "I saved a purchase but cannot edit it to add the transport charge"): "Edit transport / rate / quantity" in the same sheet - see tsPbItems below.
   2) The Purchase form shows the payment choice on the FIRST page, below the items: Paid in full / Part paid / Not paid yet (due) + the day it was paid (+ Cash / UPI) and a live
      line "Bill total - Paid - Balance". Saving takes you straight to the Purchase bills list. (The old single "Paid now" box on page 2 is replaced by the same block.)
   Records are the ordinary shop-book records (kind b with cr = still due when the bill was made, kind o t:'sp' for payments) - the Credit & dues "To pay" list, Today's account
   and the Excel export need no change. A bill saved with a later payment date is stored as: b records with cr = full amount + one sp record dated the payment day.
   Nothing in tc-shop.js is edited; tc-shopui.js only exports pur() (the purchase being typed).
   2026-11-28 (owner: "the supplier billed 3010 and took 2950 - there is no place for his discount"): a purchase line may carry ds = its share of the supplier's discount
   (line amount = q x rate + transport share - discount share; SH.bAmt). The Purchase form and "Edit transport / rate / quantity" have a discount box; the bill sheet
   shows the discount on its own line.
   2026-12-23 (owner, buying at two shops of one owner and bringing many bills home in one vehicle):
   3) "➕ Add more items" on a bill: the Purchase form opens on that bill (tsPuStart in tc-shopui.js) - the new items join the same bill id;
      after saving, the bill opens again.
   4) "🚚 One vehicle, several bills" on the list: pick a day, tick its bills, type the vehicle charge once -> it is shared over the ticked bills
      by their item value (or equally, a switch), and inside each bill over its items by value, added to their transport (x.tr; x.vs keeps the
      shared-vehicle part). The supplier's due (x.cr) does not change - the vehicle is not paid to the supplier.
   5) Edit transport / discount / rate / quantity: when the bill goes UP, the extra is 'Already paid' by default (a chip can make it 'Still to pay the
      supplier'); before, the extra always became balance to pay (owner: ₹3,385 showed as due on a bill paid in full).
   6) "👤 Owner's own money": what the owner paid for the shop from his own pocket (records k 'o', x.t 'ow', a = amount, dir 1) and what he took back
      from the shop (dir -1); the list shows 'the shop owes the owner ₹X'. Not a sale, purchase or expense - it does not change profit. */
(function(){
 var SH=window.__tcShop, UI=window.__tcShopUi;
 if(!SH||!UI||!UI.pur||window.__tcShopPur) return;
 window.__tcShopPur=1;
 var H=SH.H, money=H.money, qty=H.qty, r2=H.r2, T=UI.T, E=UI.E, say=UI.say, num=UI.num, dmy=UI.dmy, $=function(id){ return document.getElementById(id); };
 var V={q:"",unpaid:false,pm:"C"};
 function enc(k){ return encodeURIComponent(k).replace(/'/g,"%27"); }
 /* the money of one purchase line (q x rate + transport share - discount share) */
 function lam(x){ return SH.bAmt?SH.bAmt(x):(+x.q||0)*(+x.rt||0)+(+x.tr||0)-(+x.ds||0); }

 /* ---------- bills from the book ---------- */
 function bills(){
  var M=SH.calc(), G={};
  M.live.forEach(function(r){
   var x=r.x||{}; if(r.k!=="b") return;
   var key=x.g||("n|"+H.nm(x.su)+"|"+(x.bn||"")+"|"+r.d);
   var b=G[key]||(G[key]={key:key,hasG:!!x.g,d:r.d,su:"",bn:"",recs:[],pays:[],total:0,cr:0,ds:0,ts:""});
   b.recs.push(r); if(x.su) b.su=x.su; if(x.bn) b.bn=x.bn; if(r.d<b.d) b.d=r.d; if(r.ts>b.ts) b.ts=r.ts;
   b.total+=lam(x); b.cr+=(+x.cr||0); b.ds+=(+x.ds||0);
  });
  M.live.forEach(function(r){ var x=r.x||{}; if(r.k==="o"&&x.t==="sp"&&x.bg&&G[x.bg]) G[x.bg].pays.push(r); });
  return Object.keys(G).map(function(k){
   var b=G[k], pd=0; b.total=r2(b.total); b.cr=r2(b.cr); b.ds=r2(b.ds);
   b.pays.sort(function(a,c){ return a.d<c.d?-1:a.d>c.d?1:(a.ts<c.ts?-1:1); });
   b.pays.forEach(function(r){ pd+=+r.x.a||0; });
   b.due=r2(Math.max(0,b.cr-pd)); b.paid=r2(b.total-b.due); b.atBill=r2(Math.max(0,b.total-b.cr)); b.P=M.P;
   return b;
  });
 }
 function find(key){ var A=bills(); for(var i=0;i<A.length;i++) if(A[i].key===key) return A[i]; return null; }
 function pname(P,id){ var p=P&&P[id]; return p?p.n:"?"; }

 /* ---------- the list ---------- */
 UI.screen("purchases",function(){
  UI.body().innerHTML=
   '<div class="tsC"><input id="pbQ" placeholder="'+E(T("തിരയുക: കടയുടെ പേര് / ബിൽ നമ്പർ / സാധനം","Search: supplier / bill no. / item"))+'" value="'+E(V.q)+'" oninput="tsPbQ(this.value)">'+
   '<div style="margin-top:6px"><span class="tsChip'+(V.unpaid?" on":"")+'" onclick="tsPbUnpaid()">⏳ '+E(T("ബാക്കി ഉള്ളവ മാത്രം","Unpaid only"))+'</span></div>'+
   '<div class="tsM" id="pbSum" style="margin-top:6px"></div></div><div class="tsC" id="pbList"></div>'+
   '<button class="tsBtn" onclick="tsOpen(\'purchase\')">📥 '+E(T("പുതിയ വാങ്ങൽ ചേർക്കുക","Add a new purchase"))+'</button>'+
   '<button class="tsBtn g" onclick="tsPbVeh()">🚚 '+E(T("ഒരു വണ്ടി, പല ബില്ലുകൾ - വണ്ടി ചാർജ് വീതിക്കുക","One vehicle, several bills - share the vehicle charge"))+'</button>'+
   '<button class="tsBtn g" onclick="tsOwOpen()">👤 '+E(T("ഉടമയുടെ സ്വന്തം പണം","Owner's own money"))+(owBal()>0.004?' · '+E(T("തിരികെ കിട്ടാൻ ","to get back "))+money(owBal()):'')+'</button>';
  draw();
 },function(){ return "🧾 "+T("വാങ്ങിയ ബില്ലുകൾ","Purchase bills"); });
 function draw(){
  var l=$("pbList"); if(!l) return;
  var q=H.nm(V.q), A=bills().filter(function(b){
   if(V.unpaid&&b.due<=0.5) return false;
   if(!q) return true;
   if(H.nm(b.su).indexOf(q)>=0||H.nm(b.bn).indexOf(q)>=0) return true;
   return b.recs.some(function(r){ return H.nm(pname(b.P,r.x.p)).indexOf(q)>=0; });
  }).sort(function(a,c){ return a.d<c.d?1:a.d>c.d?-1:(a.ts<c.ts?1:-1); });
  var tot=0,due=0; A.forEach(function(b){ tot+=b.total; due+=b.due; });
  var s=$("pbSum"); if(s) s.textContent=A.length+" "+T("ബിൽ","bills")+" · "+T("ആകെ ","total ")+money(tot)+" · "+T("ബാക്കി കൊടുക്കാൻ ","still to pay ")+money(due);
  l.innerHTML=!A.length?'<div class="tsM" style="text-align:center">'+E(T("വാങ്ങിയ ബില്ലുകൾ ഒന്നുമില്ല","No purchase bills"))+'</div>':
   A.slice(0,100).map(function(b){
    var n=b.recs.length;
    return '<div class="tsRow" onclick="tsPbOpen(\''+enc(b.key)+'\')"><div><b style="font-size:17px">'+E(b.su||"—")+'</b><div class="tsM">'+E(dmy(b.d))+(b.bn?" · "+E(T("ബിൽ ","Bill "))+E(b.bn):"")+" · "+n+" "+E(T("ഇനം","item(s)"))+'</div></div>'+
     '<div style="text-align:right"><b style="font-size:18px">'+money(b.total)+'</b><div class="tsM" style="color:'+(b.due>0.5?'#a12d2d':'#177044')+';font-weight:700">'+(b.due>0.5?E(T("ബാക്കി ","Due "))+money(b.due):"✔ "+E(T("കൊടുത്തു","Paid")))+'</div></div></div>';
   }).join("")+(A.length>100?'<div class="tsM" style="text-align:center">'+E(T("ആദ്യത്തെ 100 മാത്രം - തിരയുക","First 100 only - use search"))+'</div>':"");
 }
 window.tsPbQ=function(v){ V.q=v||""; draw(); };
 window.tsPbUnpaid=function(){ V.unpaid=!V.unpaid; UI.render(); };

 /* ---------- one bill ---------- */
 function again(key){ UI.render(); setTimeout(function(){ if(find(key)) window.tsPbOpen(enc(key)); },30); }
 window.tsPbOpen=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b){ UI.closeSheet(); return; }
  var lines=evRecs(b).map(function(r){
   var x=r.x, t=(+x.q||0)*(+x.rt||0), tr=+x.tr||0;
   return '<div class="tsRow"><div>'+E(pname(b.P,x.p))+'<div class="tsM">'+qty(x.q)+' × '+(+x.rt||0).toFixed(2)+(tr>0?' + '+E(T("ട്രാൻസ്പോർട്ട് ","transport "))+money(tr):'')+'</div></div><b>'+money(t+tr)+'</b></div>';
  }).join("");
  var pays=b.pays.map(function(r){
   return '<div class="tsRow"><div>'+E(T("പണം കൊടുത്തു","Paid"))+(r.x.pm&&r.x.pm!=="C"?" · "+E(UI.pmTxt(r.x)):"")+'<div class="tsM">'+E(dmy(r.d))+'</div></div><div><b style="color:#177044">'+money(r.x.a)+'</b> <button class="tsX" onclick="tsPbPayCancel(\''+r.id+'\',\''+enc(key)+'\')">✕</button></div></div>';
  }).join("");
  UI.sheet('<h3 style="margin:0">'+E(b.su||"—")+'</h3><div class="tsM">'+E(dmy(b.d))+(b.bn?" · "+E(T("ബിൽ ","Bill "))+E(b.bn):"")+'</div>'+
   '<div style="margin-top:8px">'+lines+'</div>'+
   (b.ds>0.004?'<div class="tsRow"><span>'+E(T("സപ്ലൈയർ തന്ന ഡിസ്കൗണ്ട്","Discount from the supplier"))+'</span><b style="color:#177044">− '+money(b.ds)+'</b></div>':'')+
   (vsOf(b)>0.004?'<div class="tsM">🚚 '+E(T("ഇതിൽ പല ബില്ലുകൾക്കുള്ള വണ്ടിയുടെ പങ്ക് ","Of the transport, share of a vehicle for several bills "))+money(vsOf(b))+'</div>':'')+
   '<div class="tsRow"><span><b>'+E(T("ബില്ലിന്റെ ആകെ തുക","Bill total"))+'</b></span><b style="font-size:20px">'+money(b.total)+'</b></div>'+
   (b.atBill>0.5?'<div class="tsRow"><div>'+E(T("ബിൽ ദിവസം കൊടുത്തത്","Paid with the bill"))+'<div class="tsM">'+E(dmy(b.d))+'</div></div><b style="color:#177044">'+money(b.atBill)+'</b></div>':"")+pays+
   '<div class="tsRow"><span><b>'+E(b.due>0.5?T("ബാക്കി കൊടുക്കാനുള്ളത്","Balance to pay"):T("ബാക്കി ഇല്ല - മുഴുവനും കൊടുത്തു","Nothing due - fully paid"))+'</b></span><b style="font-size:20px;color:'+(b.due>0.5?'#a12d2d':'#177044')+'">'+money(b.due)+'</b></div>'+
   (b.due>0.5?'<button class="tsBtn" style="background:#1a8f4a" onclick="tsPbPay(\''+enc(key)+'\')">💸 '+E(T("പണം കൊടുത്തു (ചേർക്കുക)","Add a payment"))+'</button>':"")+
   '<button class="tsBtn g" onclick="tsPbChg(\''+enc(key)+'\')">✏ '+E(T("പണം കൊടുത്തത് മാറ്റുക (തുക / തീയതി)","Change payment (amount / date)"))+'</button>'+
   '<button class="tsBtn" style="background:#8a4b00" onclick="tsPbMore(\''+enc(key)+'\')">➕ '+E(T("ഈ ബില്ലിൽ കൂടുതൽ സാധനങ്ങൾ ചേർക്കുക","Add more items to this bill"))+'</button>'+
   '<button class="tsBtn g" onclick="tsPbItems(\''+enc(key)+'\')">✏ '+E(T("ട്രാൻസ്പോർട്ട് / ഡിസ്കൗണ്ട് / വില / എണ്ണം മാറ്റുക","Edit transport / discount / rate / quantity"))+'</button>'+
   '<button class="tsBtn g" onclick="tsPbEdit(\''+enc(key)+'\')">✏ '+E(T("തീയതി / കട / ബിൽ നമ്പർ മാറ്റുക","Edit date / supplier / bill no."))+'</button>'+
   '<button class="tsBtn g" style="color:#a12d2d" onclick="tsPbDel(\''+enc(key)+'\')">🗑 '+E(T("ഈ ബിൽ ഒഴിവാക്കുക","Delete this bill"))+'</button>'+
   '<button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("അടയ്ക്കുക","Close"))+'</button>');
 };
 window.tsPbPayCancel=function(id,k){
  if(!confirm(T("ഈ പണം കൊടുത്ത എൻട്രി റദ്ദാക്കട്ടേ?","Cancel this payment entry?"))) return;
  SH.cancel(id); say(T("റദ്ദാക്കി","Cancelled")); again(decodeURIComponent(k));
 };
 /* a bill from an older version has no bill id: give it one (re-making its records) before payments are tagged to it */
 function remake(b,patch,newD){
  var g=b.hasG?b.key:H.uid();
  b.recs.forEach(function(r){ SH.cancel(r.id); });
  b.recs.forEach(function(r){ var x=Object.assign({},r.x,{g:g},patch&&patch(r)||{}); Object.keys(x).forEach(function(k){ if(x[k]===undefined) delete x[k]; }); SH.add("b",x,newD||r.d); });
  return g;
 }
 function chips(id,on){ return UI.mchips(id,UI.mchipOk(on),"tsPbPm"); }
 window.tsPbPm=function(m){ V.pm=m; UI.mchipSet("pbPm",m); };
 window.tsPbPay=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return; V.pm="C";
  UI.sheet('<h3 style="margin:0">'+E(b.su||"—")+'</h3><div class="tsM">'+E(T("ബാക്കി ","Balance "))+money(b.due)+'</div>'+
   (b.su?'':'<label>'+E(T("കടയുടെ പേര് (സപ്ലൈയർ)","Supplier"))+'</label><input id="pbSu">')+
   '<label>'+E(T("കൊടുത്ത തുക","Amount paid"))+'</label><input id="pbA" type="number" inputmode="decimal" value="'+E(b.due>0?b.due:"")+'" style="font-size:26px">'+chips("pbPm","C")+
   UI.dateRow("pbD",H.today())+
   '<button class="tsBtn" style="background:#1a8f4a" onclick="tsPbPaySave(\''+enc(key)+'\')">✔ '+E(T("സേവ് ചെയ്യുക","Save"))+'</button><button class="tsBtn g" onclick="tsPbOpen(\''+enc(key)+'\')">← '+E(T("പിന്നോട്ട്","Back"))+'</button>');
  var a=$("pbA"); if(a){ a.focus(); a.select(); }
 };
 window.tsPbPaySave=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  var a=num("pbA"), su=b.su||($("pbSu")&&$("pbSu").value.trim())||"";
  if(!(a>0)){ say(T("തുക നൽകുക","Enter the amount")); return; }
  if(!su){ say(T("കടയുടെ പേര് നൽകുക","Enter the supplier's name")); return; }
  var led=SH.ledger().sup.filter(function(e){ return e.k===H.nm(su); })[0], owed=led?Math.max(0,led.owed):0;
  if(a>owed+0.5&&!confirm(T("ഈ കടയ്ക്ക് ഇപ്പോൾ ആകെ കൊടുക്കാനുള്ളത് "+money(owed)+" മാത്രമാണ്. നേരത്തെ ഇതേ പണം മറ്റൊരിടത്ത് (കടം / കിട്ടാനുള്ളത് > കൊടുത്തു) ചേർത്തിട്ടുണ്ടോ? എങ്കിലും സേവ് ചെയ്യട്ടേ?","This supplier is owed only "+money(owed)+" in total. Was the same payment already entered elsewhere (Credit & dues > Paid)? Save anyway?"))) return;
  var g=key; if(!b.hasG||!b.su) g=remake(b,function(){ return {su:su}; });
  SH.add("o",{t:"sp",su:su,a:a,pm:V.pm,bg:g},UI.dateVal("pbD"));
  say(T("സേവ് ചെയ്തു · ","Saved · ")+money(a)); again(g);
 };
 window.tsPbChg=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return; V.pm=(b.pays.length&&b.pays[b.pays.length-1].x.pm)||"C";
  var last=b.pays.length?b.pays[b.pays.length-1].d:b.d;
  UI.sheet('<h3 style="margin:0">'+E(b.su||"—")+'</h3><div class="tsM">'+E(T("ബില്ലിന്റെ ആകെ ","Bill total "))+money(b.total)+'</div>'+
   '<div class="tsM" style="margin:6px 0">'+E(T("ഇത് ഈ ബില്ലിലെ പണം കൊടുത്തത് മുഴുവൻ മാറ്റി പുതിയത് രേഖപ്പെടുത്തും. കൊടുത്തിട്ടില്ലെങ്കിൽ 0 നൽകുക.","This replaces everything paid on this bill. Enter 0 if nothing was paid."))+'</div>'+
   (b.su?'':'<label>'+E(T("കടയുടെ പേര് (സപ്ലൈയർ)","Supplier"))+'</label><input id="pbSu">')+
   '<label>'+E(T("ആകെ കൊടുത്ത തുക","Total paid"))+'</label><input id="pbA" type="number" inputmode="decimal" value="'+E(b.paid)+'" style="font-size:26px">'+chips("pbPm",V.pm)+
   UI.dateRow("pbD",last)+
   '<button class="tsBtn" style="background:#1a8f4a" onclick="tsPbChgSave(\''+enc(key)+'\')">✔ '+E(T("സേവ് ചെയ്യുക","Save"))+'</button><button class="tsBtn g" onclick="tsPbOpen(\''+enc(key)+'\')">← '+E(T("പിന്നോട്ട്","Back"))+'</button>');
 };
 /* the records of one bill for a given total paid A on day D */
 function applyPay(b,A,D,pm,su){
  var T0=b.total, later=A>0&&D>b.d, g=b.hasG?b.key:H.uid();
  A=Math.min(Math.max(0,A),T0);
  var crs=b.recs.map(function(r){ var lt=lam(r.x); return later||A<=0?lt:(T0>0?lt*(T0-A)/T0:0); }).map(r2);
  var want=later||A<=0?T0:r2(T0-A), got=r2(crs.reduce(function(s,v){ return s+v; },0));
  if(crs.length&&want>0&&Math.abs(got-want)>0.004) crs[crs.length-1]=r2(crs[crs.length-1]+want-got);
  b.recs.forEach(function(r){ SH.cancel(r.id); }); b.pays.forEach(function(r){ SH.cancel(r.id); });
  b.recs.forEach(function(r,i){
   var x=Object.assign({},r.x,{g:g}); if(su) x.su=su;
   if(crs[i]>0.004) x.cr=crs[i]; else delete x.cr;
   SH.add("b",x,r.d);
  });
  if(later) SH.add("o",{t:"sp",su:su||b.su,a:r2(A),pm:pm,bg:g},D);
  return g;
 }
 window.tsPbChgSave=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  var a=num("pbA"), D=UI.dateVal("pbD"), su=b.su||($("pbSu")&&$("pbSu").value.trim())||"";
  if(a<0||isNaN(a)){ say(T("തുക ശരിയല്ല","The amount is not valid")); return; }
  if(a>b.total+0.5){ say(T("ബില്ലിനേക്കാൾ കൂടുതൽ തുക കൊടുക്കാൻ പറ്റില്ല","The amount is more than the bill")); return; }
  if(a<b.total-0.5||D>b.d){ if(!su){ say(T("കടയുടെ പേര് (സപ്ലൈയർ) നൽകുക","Enter the supplier's name")); return; } }
  var g=applyPay(b,a,D,V.pm,su);
  say(T("സേവ് ചെയ്തു","Saved")); again(g);
 };
 window.tsPbEdit=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  UI.sheet('<h3 style="margin:0">'+E(T("ബിൽ വിവരങ്ങൾ","Bill details"))+'</h3>'+
   '<label>'+E(T("കടയുടെ പേര് (സപ്ലൈയർ)","Supplier"))+'</label><input id="pbSu" list="pbSuL" value="'+E(b.su)+'"><datalist id="pbSuL">'+SH.suppliers().map(function(s){ return '<option value="'+E(s)+'">'; }).join("")+'</datalist>'+
   '<label>'+E(T("ബിൽ നമ്പർ","Bill no."))+'</label><input id="pbBn" value="'+E(b.bn)+'">'+UI.dateRow("pbD",b.d)+
   '<div class="tsM">'+E(T("തീയതി മാറ്റിയാൽ ആ ദിവസത്തെ കണക്കിലേക്ക് മാറും.","Changing the date moves the bill to that day."))+'</div>'+
   '<button class="tsBtn" onclick="tsPbEditSave(\''+enc(key)+'\')">✔ '+E(T("സേവ് ചെയ്യുക","Save"))+'</button><button class="tsBtn g" onclick="tsPbOpen(\''+enc(key)+'\')">← '+E(T("പിന്നോട്ട്","Back"))+'</button>');
 };
 window.tsPbEditSave=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  var su=($("pbSu").value||"").trim(), bn=($("pbBn").value||"").trim(), D=UI.dateVal("pbD");
  if(!su&&b.due>0.5){ say(T("ബാക്കി ഉള്ളതുകൊണ്ട് കടയുടെ പേര് വേണം","A supplier name is needed while something is due")); return; }
  var pays=b.pays.slice(), g=remake(b,function(){ return {su:su||undefined,bn:bn||undefined}; },D);
  pays.forEach(function(r){ SH.cancel(r.id); SH.add("o",Object.assign({},r.x,{su:su,bg:g}),r.d); });
  say(T("സേവ് ചെയ്തു","Saved")); again(g);
 };
 /* ---------- change the transport / quantity / rate of a saved bill ----------
    The records of the bill are made again with the new quantity, rate and transport (shared over the items by value, like the Purchase form does), so the stock and the
    average cost follow. Payments stay as they are: the part of the bill that was still due (cr) grows or shrinks by the change in the bill total - a bigger bill shows the
    extra as "Due" (press "Add a payment" if it was paid), a smaller one takes it off the due first. A quantity of 0 removes that item (its stock goes back). */
 function evRecs(b){ return b.recs.slice().sort(function(a,c){ if(a.x.ln!=null&&c.x.ln!=null&&a.x.ln!==c.x.ln) return a.x.ln-c.x.ln; return a.ts<c.ts?-1:a.ts>c.ts?1:(a.id<c.id?-1:1); }); }   /* ln = the line's place in the bill (records made in the same millisecond have no other stable order) */
 window.tsPbItems=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return; EXD=false;
  var trs=0, dss=0; b.recs.forEach(function(r){ trs+=+r.x.tr||0; dss+=+r.x.ds||0; });
  var rows=evRecs(b).map(function(r,i){
   var p=b.P&&b.P[r.x.p], u=p&&p.u?" ("+p.u+")":"";
   return '<div class="tsC" style="margin:8px 0"><b>'+E(pname(b.P,r.x.p))+'</b><div class="tsG"><div><label>'+E(T("എണ്ണം","Quantity"))+E(u)+'</label><input id="pbEq'+i+'" type="number" inputmode="decimal" value="'+E(qty(r.x.q))+'" oninput="tsPbEv()"></div>'+
    '<div><label>'+E(T("ഒന്നിന്റെ വില","Rate each"))+'</label><input id="pbEr'+i+'" type="number" inputmode="decimal" value="'+E(+r.x.rt||0)+'" oninput="tsPbEv()"></div></div><div class="tsM" id="pbEa'+i+'" style="text-align:right"></div></div>';
  }).join("");
  UI.sheet('<h3 style="margin:0">'+E(b.su||"—")+'</h3><div class="tsM">'+E(dmy(b.d))+(b.bn?" · "+E(T("ബിൽ ","Bill "))+E(b.bn):"")+'</div>'+rows+
   '<label>'+E(T("കൊണ്ടുവരാനുള്ള ചെലവ് - ട്രാൻസ്പോർട്ട് (ബില്ലിൽ ഒരു തവണ)","Transport for the whole bill (once)"))+'</label><input id="pbEt" type="number" inputmode="decimal" value="'+E(trs>0?r2(trs):"")+'" oninput="tsPbEv()">'+
   '<label>'+E(T("സപ്ലൈയർ തന്ന ഡിസ്കൗണ്ട് (₹) - ബില്ലിൽ നിന്ന് കുറച്ചത്","Discount from the supplier (₹) - taken off the bill"))+'</label><input id="pbEd" type="number" inputmode="decimal" value="'+E(dss>0?r2(dss):"")+'" oninput="tsPbEv()">'+
   '<div class="tsM" id="pbEs" style="margin-top:8px;white-space:pre-line;font-weight:700"></div>'+
   '<div style="margin:8px 0 4px;font-weight:700">'+E(T("ബില്ലിന്റെ തുക കൂടിയാൽ കൂടിയ തുക:","If the bill goes up, the extra amount is:"))+'</div>'+
   '<div id="pbEx"><span class="tsChip on" onclick="tsPbExtra(0)">✔ '+E(T("കൊടുത്തുകഴിഞ്ഞു (ഉദാ: വണ്ടിക്കാരന്)","Already paid (e.g. to the vehicle)"))+'</span><span class="tsChip" onclick="tsPbExtra(1)">⏳ '+E(T("സപ്ലൈയർക്ക് ഇനി കൊടുക്കാനുണ്ട്","Still to pay the supplier"))+'</span></div>'+
   '<div class="tsM" style="margin:6px 0">'+E(T("എണ്ണം 0 ആക്കിയാൽ ആ സാധനം ബില്ലിൽ നിന്ന് പോകും.","Quantity 0 removes that item from the bill."))+'</div>'+
   '<button class="tsBtn" onclick="tsPbItemsSave(\''+enc(key)+'\')">✔ '+E(T("സേവ് ചെയ്യുക","Save"))+'</button><button class="tsBtn g" onclick="tsPbOpen(\''+enc(key)+'\')">← '+E(T("പിന്നോട്ട്","Back"))+'</button>');
  window.tsPbEv();
 };
 var EXD=false;   /* the extra of a bill that went up: false = already paid (default), true = still to pay the supplier */
 window.tsPbExtra=function(v){ EXD=!!v; var c=document.querySelectorAll("#pbEx .tsChip"); if(c.length>1){ c[0].classList.toggle("on",!EXD); c[1].classList.toggle("on",EXD); } };
 window.tsPbEv=function(){
  var s=$("pbEs"); if(!s) return;
  var it=0, i=0, a; while((a=$("pbEq"+i))){ var q=Math.max(0,parseFloat(a.value)||0), rt=Math.max(0,parseFloat($("pbEr"+i).value)||0), e=$("pbEa"+i); if(e) e.textContent=q>0?qty(q)+" × "+rt+" = "+money(q*rt):T("ബില്ലിൽ നിന്ന് ഒഴിവാക്കും","Will be removed"); it+=q*rt; i++; }
  var tr=Math.max(0,parseFloat(($("pbEt")||{}).value)||0), ds=Math.max(0,parseFloat(($("pbEd")||{}).value)||0);
  s.textContent=T("സാധനങ്ങൾ ","Items ")+money(it)+(tr?" · "+T("ട്രാൻസ്പോർട്ട് ","Transport ")+money(tr):"")+(ds?" · "+T("ഡിസ്കൗണ്ട് − ","Discount − ")+money(ds):"")+"\n"+T("ആകെ ","Total ")+money(it+tr-ds);
 };
 window.tsPbItemsSave=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  var recs=evRecs(b), L=[], i;
  for(i=0;i<recs.length;i++){
   var q=parseFloat(($("pbEq"+i)||{}).value), rt=parseFloat(($("pbEr"+i)||{}).value);
   if(isNaN(q)||q<0||isNaN(rt)||rt<0){ say(T("എണ്ണവും വിലയും ശരിയല്ല","Quantity or rate is not valid")); return; }
   if(q===0) continue;
   if(!(rt>0)){ say(T(pname(b.P,recs[i].x.p)+": വില നൽകുക",pname(b.P,recs[i].x.p)+": enter the rate")); return; }
   L.push({r:recs[i],q:q,rt:rt});
  }
  if(!L.length){ say(T("ഒരു സാധനമെങ്കിലും വേണം. മുഴുവൻ ഒഴിവാക്കാൻ 'ഈ ബിൽ ഒഴിവാക്കുക' ഉപയോഗിക്കുക.","At least one item is needed. To remove the whole bill use 'Delete this bill'.")); return; }
  var tr=Math.max(0,parseFloat(($("pbEt")||{}).value)||0), ds=Math.max(0,parseFloat(($("pbEd")||{}).value)||0), items=0; L.forEach(function(z){ items+=z.q*z.rt; });
  if(ds>0&&ds>=items+tr){ say(T("ഡിസ്കൗണ്ട് ബില്ലിന്റെ തുകയേക്കാൾ കൂടുതലാണ്","The discount is more than the bill")); return; }
  /* 2026-12-23: a bill that went up no longer adds the extra to the supplier's balance by itself - only when 'Still to pay the supplier' is picked (a lower bill still lowers the balance) */
  var T1=r2(items+tr-ds), cr1=Math.min(T1,Math.max(0,r2(b.cr+(T1>b.total&&!EXD?0:T1-b.total))));
  if(cr1>0.5&&!b.su){ say(T("ബാക്കി ഉള്ളതുകൊണ്ട് കടയുടെ പേര് വേണം: 'തീയതി / കട / ബിൽ നമ്പർ മാറ്റുക' ൽ ചേർക്കുക","A supplier name is needed while something is due: add it under 'Edit date / supplier / bill no.'")); return; }
  var trs=L.map(function(z){ return items>0?r2(tr*(z.q*z.rt)/items):0; }), gt=r2(trs.reduce(function(a,v){ return a+v; },0));
  if(trs.length&&tr>0&&Math.abs(gt-r2(tr))>0.004) trs[trs.length-1]=r2(trs[trs.length-1]+r2(tr)-gt);
  var dsh=L.map(function(z){ return items>0?r2(ds*(z.q*z.rt)/items):0; }), gd=r2(dsh.reduce(function(a,v){ return a+v; },0));
  if(dsh.length&&ds>0&&Math.abs(gd-r2(ds))>0.004) dsh[dsh.length-1]=r2(dsh[dsh.length-1]+r2(ds)-gd);
  var lts=L.map(function(z,j){ return z.q*z.rt+trs[j]-dsh[j]; }), crs=lts.map(function(v){ return T1>0?r2(v*cr1/T1):0; }), cg=r2(crs.reduce(function(a,v){ return a+v; },0));
  if(crs.length&&cr1>0&&Math.abs(cg-cr1)>0.004) crs[crs.length-1]=r2(crs[crs.length-1]+cr1-cg);
  var g=b.hasG?b.key:H.uid(), pays=b.pays.slice(), made=[], ok=true;
  L.forEach(function(z,j){
   if(!ok) return;
   var x=Object.assign({},z.r.x,{g:g,q:z.q,rt:z.rt,tr:trs[j],ln:j}); if(dsh[j]>0.004) x.ds=dsh[j]; else delete x.ds;
   if(crs[j]>0.004) x.cr=crs[j]; else delete x.cr;
   var rec=SH.add("b",x,z.r.d); if(rec) made.push(rec); else ok=false;
  });
  if(!ok){ made.forEach(function(r){ SH.cancel(r.id); }); return; }   /* refused (view-only plan): nothing changes */
  b.recs.forEach(function(r){ SH.cancel(r.id); });
  if(!b.hasG) pays.forEach(function(r){ SH.cancel(r.id); SH.add("o",Object.assign({},r.x,{bg:g}),r.d); });
  say(T("സേവ് ചെയ്തു · ആകെ ","Saved · total ")+money(T1)); again(g);
 };
 /* ---------- 3) more items for a saved bill ---------- */
 function vsOf(b){ var v=0; b.recs.forEach(function(r){ v+=+r.x.vs||0; }); return r2(v); }
 window.tsPbMore=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  if(typeof window.tsPuStart!=="function") return;
  var g=b.hasG?b.key:remake(b);   /* an old bill without an id gets one first */
  if(!b.hasG){ b.pays.forEach(function(r){ SH.cancel(r.id); SH.add("o",Object.assign({},r.x,{bg:g}),r.d); }); }
  UI.closeSheet();
  window.tsPuStart({g:g,sup:b.su,bn:b.bn,date:b.d});
 };
 /* ---------- 4) one vehicle, several bills ---------- */
 var VH={d:"",amt:"",eq:false,off:{}};
 function dayBills(d){ return bills().filter(function(b){ return b.d===d; }).sort(function(a,c){ return a.ts<c.ts?-1:1; }); }
 function itemsVal(b){ var v=0; b.recs.forEach(function(r){ v+=(+r.x.q||0)*(+r.x.rt||0); }); return v; }
 /* the shares of amount a over the ticked bills: by their item value, or equal; rounded to paise, the last one takes what is left */
 function shares(L,a){
  var tot=0; L.forEach(function(b){ tot+=itemsVal(b); });
  var sh=L.map(function(b){ return VH.eq||!(tot>0)?r2(a/L.length):r2(a*itemsVal(b)/tot); }), g=r2(sh.reduce(function(x,v){ return x+v; },0));
  if(sh.length&&Math.abs(g-r2(a))>0.004) sh[sh.length-1]=r2(sh[sh.length-1]+r2(a)-g);
  return sh;
 }
 window.tsPbVeh=function(){
  if(!VH.d){ var A=bills().sort(function(a,c){ return a.d<c.d?1:-1; }); VH.d=A.length?A[0].d:H.today(); }
  UI.sheet('<h3 style="margin:0">🚚 '+E(T("ഒരു വണ്ടി, പല ബില്ലുകൾ","One vehicle, several bills"))+'</h3>'+
   '<div class="tsM">'+E(T("ഒരു ദിവസം പല കടകളിൽ നിന്ന് വാങ്ങിയ സാധനങ്ങൾ ഒരു വണ്ടിയിൽ കൊണ്ടുവന്നാൽ: ബില്ലുകൾ ടിക്ക് ചെയ്ത് വണ്ടി ചാർജ് ഒരിക്കൽ നൽകുക. ബില്ലിന്റെ തുകയുടെ അനുപാതത്തിൽ വീതിച്ച് ഓരോ സാധനത്തിന്റെയും ചെലവിൽ ചേർക്കും.","Goods from several shops in one vehicle: tick the bills and type the vehicle charge once. It is shared by bill value and added to the cost of each item."))+'</div>'+
   '<label>'+E(T("ബില്ലുകളുടെ ദിവസം","Day of the bills"))+'</label><input id="pvD" type="date" value="'+E(VH.d)+'" max="'+H.today()+'" onchange="tsPbVehDay(this.value)">'+
   '<div id="pvList"></div>'+
   '<label>'+E(T("വണ്ടി ചാർജ് (ആകെ)","Vehicle charge (total)"))+'</label><input id="pvA" type="number" inputmode="decimal" value="'+E(VH.amt)+'" style="font-size:24px" oninput="tsPbVehIn()">'+
   '<div style="margin-top:6px"><span class="tsChip'+(VH.eq?"":" on")+'" onclick="tsPbVehEq(0)">'+E(T("ബില്ലിന്റെ തുക അനുസരിച്ച്","By bill value"))+'</span><span class="tsChip'+(VH.eq?" on":"")+'" onclick="tsPbVehEq(1)">'+E(T("എല്ലാ ബില്ലിനും ഒരേ തുക","Same for every bill"))+'</span></div>'+
   '<div class="tsM" id="pvSum" style="margin-top:6px;white-space:pre-line;font-weight:700"></div>'+
   '<button class="tsBtn" onclick="tsPbVehSave()">✔ '+E(T("വീതിച്ച് ചേർക്കുക","Share and save"))+'</button><button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("റദ്ദാക്കുക","Cancel"))+'</button>');
  vehList();
 };
 function vehList(){
  var l=$("pvList"); if(!l) return; var L=dayBills(VH.d);
  l.innerHTML=!L.length?'<div class="tsM" style="margin:8px 0">'+E(T("ഈ ദിവസം വാങ്ങിയ ബില്ലുകൾ ഇല്ല","No purchase bills on this day"))+'</div>':
   L.map(function(b,i){ var on=!VH.off[b.key];
    return '<div class="tsRow" style="cursor:pointer" onclick="tsPbVehTick('+i+')"><div style="display:flex;gap:10px;align-items:center"><span style="font-size:24px;color:'+(on?'#177044':'#9aa')+'">'+(on?'☑':'☐')+'</span><div><b>'+E(b.su||"—")+'</b>'+(b.bn?' <span class="tsM">'+E(T("ബിൽ ","Bill "))+E(b.bn)+'</span>':'')+'<div class="tsM">'+E(T("സാധനങ്ങൾ ","Items "))+money(itemsVal(b))+'</div></div></div><b id="pvS'+i+'" style="color:#8a4b00;white-space:nowrap"></b></div>';
   }).join("");
  window.tsPbVehIn();
 }
 function vehPicked(){ return dayBills(VH.d).filter(function(b){ return !VH.off[b.key]; }); }
 window.tsPbVehDay=function(v){ if(/^\d{4}-\d{2}-\d{2}$/.test(v||"")){ VH.d=v; VH.off={}; vehList(); } };
 window.tsPbVehTick=function(i){ var b=dayBills(VH.d)[i]; if(!b) return; var a=$("pvA"); if(a) VH.amt=a.value; if(VH.off[b.key]) delete VH.off[b.key]; else VH.off[b.key]=1; vehList(); };
 window.tsPbVehEq=function(e){ var a=$("pvA"); if(a) VH.amt=a.value; VH.eq=!!e; window.tsPbVeh(); };
 window.tsPbVehIn=function(){
  var a=$("pvA"); if(a) VH.amt=a.value; var amt=Math.max(0,parseFloat(VH.amt)||0), L=vehPicked(), sh=amt>0&&L.length?shares(L,amt):[];
  var A=dayBills(VH.d), keys=L.map(function(b){ return b.key; });
  A.forEach(function(b,j){ var e=$("pvS"+j); if(e){ var i=keys.indexOf(b.key); e.textContent=i>=0&&sh.length?"+ "+money(sh[i]):""; } });
  var s=$("pvSum"); if(s) s.textContent=!L.length?T("ബിൽ ഒന്നും ടിക്ക് ചെയ്തിട്ടില്ല","No bill ticked"):L.length+" "+T("ബിൽ","bills")+(amt>0?" · "+T("വണ്ടി ","vehicle ")+money(amt):"");
 };
 window.tsPbVehSave=function(){
  var amt=r2(Math.max(0,parseFloat(VH.amt)||0)), L=vehPicked();
  if(!(amt>0)){ say(T("വണ്ടി ചാർജ് നൽകുക","Enter the vehicle charge")); return; }
  if(!L.length){ say(T("ബില്ലുകൾ ടിക്ക് ചെയ്യുക","Tick the bills")); return; }
  var sh=shares(L,amt), done=0;
  L.forEach(function(b,bi){
   var recs=evRecs(b), it=itemsVal(b), a=sh[bi];
   var ls=recs.map(function(r){ var v=(+r.x.q||0)*(+r.x.rt||0); return it>0?r2(a*v/it):r2(a/recs.length); }), g0=r2(ls.reduce(function(x,v){ return x+v; },0));
   if(ls.length&&Math.abs(g0-a)>0.004) ls[ls.length-1]=r2(ls[ls.length-1]+a-g0);
   var g=b.hasG?b.key:H.uid(), made=[], ok=true;
   recs.forEach(function(r,j){
    if(!ok) return;
    var x=Object.assign({},r.x,{g:g,tr:r2((+r.x.tr||0)+ls[j]),vs:r2((+r.x.vs||0)+ls[j]),ln:j});
    var rec=SH.add("b",x,r.d); if(rec) made.push(rec); else ok=false;
   });
   if(!ok){ made.forEach(function(r){ SH.cancel(r.id); }); return; }   /* refused (view-only plan): this bill stays as it was */
   b.recs.forEach(function(r){ SH.cancel(r.id); });
   if(!b.hasG) b.pays.forEach(function(r){ SH.cancel(r.id); SH.add("o",Object.assign({},r.x,{bg:g}),r.d); });
   done++;
  });
  if(!done) return;
  VH.amt=""; VH.off={};
  say(T("വണ്ടി ചാർജ് ","Vehicle charge ")+money(amt)+T(" "+done+" ബില്ലുകളിലേക്ക് വീതിച്ചു"," shared over "+done+" bills"));
  UI.closeSheet(); UI.render();
 };
 /* ---------- 6) owner's own money ---------- */
 function owRecs(){ return SH.calc().live.filter(function(r){ return r.k==="o"&&r.x&&r.x.t==="ow"; }).sort(function(a,c){ return a.d<c.d?1:a.d>c.d?-1:(a.ts<c.ts?1:-1); }); }
 function owBal(){ var v=0; owRecs().forEach(function(r){ v+=(+r.x.dir<0?-1:1)*(+r.x.a||0); }); return r2(v); }
 window.tsOwOpen=function(){
  var L=owRecs(), bal=owBal();
  UI.sheet('<h3 style="margin:0">👤 '+E(T("ഉടമയുടെ സ്വന്തം പണം","Owner's own money"))+'</h3>'+
   '<div class="tsM">'+E(T("ഷോപ്പിന് വേണ്ടി സ്വന്തം കൈയിൽ നിന്ന് കൊടുത്തതും (വണ്ടി ചാർജ്, സപ്ലൈയർക്ക് കൊടുത്തത്...) ഷോപ്പിൽ നിന്ന് തിരികെ എടുത്തതും. ലാഭക്കണക്കിനെ ബാധിക്കില്ല.","What you paid for the shop from your own pocket (vehicle, a supplier...) and what you took back from the shop. It does not change the profit."))+'</div>'+
   '<div class="tsRow" style="font-size:18px"><b>'+E(bal>=0?T("ഷോപ്പ് ഉടമയ്ക്ക് തിരികെ തരാനുള്ളത്","The shop owes the owner"):T("ഉടമ ഷോപ്പിന് തിരികെ കൊടുക്കാനുള്ളത്","The owner owes the shop"))+'</b><b style="color:'+(Math.abs(bal)>0.004?'#8a4b00':'#177044')+'">'+money(Math.abs(bal))+'</b></div>'+
   '<div class="tsG"><div><label>'+E(T("തുക","Amount"))+'</label><input id="owA" type="number" inputmode="decimal" style="font-size:22px"></div><div><label>'+E(T("തീയതി","Date"))+'</label><input id="owD" type="date" value="'+H.today()+'" max="'+H.today()+'"></div></div>'+
   '<label>'+E(T("എന്തിന് (ഉദാ: കോഴിക്കോട് വണ്ടി ചാർജ്)","What for (e.g. vehicle from Kozhikode)"))+'</label><input id="owN" maxlength="80">'+
   '<button class="tsBtn" style="background:#8a4b00" onclick="tsOwSave(1)">➕ '+E(T("ഞാൻ ഷോപ്പിന് വേണ്ടി കൊടുത്തു","I paid for the shop"))+'</button>'+
   '<button class="tsBtn" style="background:#177044" onclick="tsOwSave(-1)">↩ '+E(T("ഷോപ്പിൽ നിന്ന് തിരികെ എടുത്തു","I took it back from the shop"))+'</button>'+
   (L.length?'<div class="tsC" style="margin-top:10px">'+L.slice(0,40).map(function(r){ var o=+r.x.dir<0;
     return '<div class="tsRow"><div>'+E(o?T("തിരികെ എടുത്തത്","Taken back"):T("ഉടമ കൊടുത്തത്","Owner paid"))+(r.x.n?' · '+E(r.x.n):'')+'<div class="tsM">'+E(dmy(r.d))+'</div></div><div style="white-space:nowrap"><b style="color:'+(o?'#177044':'#8a4b00')+'">'+(o?'− ':'+ ')+money(+r.x.a||0)+'</b> <button class="tsX" onclick="tsOwDel(\''+r.id+'\')">✕</button></div></div>';
    }).join("")+'</div>':'')+
   '<button class="tsBtn g" onclick="tsCloseSheet()">'+E(T("അടയ്ക്കുക","Close"))+'</button>');
 };
 window.tsOwSave=function(dir){
  var a=r2(Math.max(0,parseFloat(($("owA")||{}).value)||0)), d=($("owD")||{}).value||H.today(), n=String(($("owN")||{}).value||"").trim().slice(0,80);
  if(!(a>0)){ say(T("തുക നൽകുക","Enter the amount")); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>H.today()) d=H.today();
  var x={t:"ow",a:a,dir:dir<0?-1:1}; if(n) x.n=n;
  if(!SH.add("o",x,d)) return;
  say(dir<0?T("തിരികെ എടുത്തത് ചേർത്തു","Taken back - saved"):T("ഉടമ കൊടുത്തത് ചേർത്തു","Owner paid - saved"));
  UI.render(); window.tsOwOpen();
 };
 window.tsOwDel=function(id){ if(!confirm(T("ഈ വരി മായ്ക്കട്ടെ?","Remove this line?"))) return; SH.cancel(id); UI.render(); window.tsOwOpen(); };
 window.tsPbDel=function(k){
  var key=decodeURIComponent(k), b=find(key); if(!b) return;
  if(!confirm(T("ഈ ബിൽ ഒഴിവാക്കട്ടേ? സ്റ്റോക്കിൽ നിന്ന് ഈ സാധനങ്ങൾ കുറയും, പണം കൊടുത്ത എൻട്രികളും റദ്ദാകും.","Delete this bill? The stock it added is removed and its payments are cancelled."))) return;
  b.recs.forEach(function(r){ SH.cancel(r.id); }); b.pays.forEach(function(r){ SH.cancel(r.id); });
  say(T("ഒഴിവാക്കി","Deleted")); UI.closeSheet(); UI.render();
 };

 /* ---------- the payment block on the Purchase form ---------- */
 var P={mode:"full",amt:"",on:"",pm:"C",ref:null};
 function purDate(s){ var e=$("puD"); return (e&&/^\d{4}-\d{2}-\d{2}$/.test(e.value)&&e.value)||s.date||H.today(); }
 function billSum(s){
  var tot=0; s.lines.forEach(function(l){ tot+=l.total; });
  var te=$("puT"), tr=Math.max(0,parseFloat(te?te.value:s.tr)||0), de=$("puDs"), ds=Math.max(0,parseFloat(de?de.value:s.ds)||0);
  return Math.max(0,tot+tr-ds);
 }
 function paidAmt(s){ var b=billSum(s); return P.mode==="full"?b:P.mode==="part"?Math.min(b,Math.max(0,parseFloat(P.amt)||0)):0; }
 function sumTxt(s){
  var b=billSum(s), p=paidAmt(s), d=purDate(s), on=P.on&&P.on>d?P.on:d;
  var t=T("ബില്ലിന്റെ ആകെ ","Bill total ")+money(b)+" · "+T("കൊടുത്തത് ","Paid ")+money(p)+" · "+T("ബാക്കി (കടം) ","Balance (due) ")+money(Math.max(0,b-p));
  if(p>0&&on>d) t+="\n"+T("പണം കൊടുത്ത ദിവസം ബില്ലിന്റെ ദിവസത്തിനു ശേഷമായതിനാൽ ബിൽ ദിവസം കടമായും, പണം കൊടുത്ത ദിവസം 'കൊടുത്തത്' ആയും രേഖപ്പെടുത്തും.","The payment is after the bill day, so the bill is kept as due and the payment is recorded on its own day.");
  if(b-p>0.5&&!(($("puS")&&$("puS").value.trim())||s.sup)) t+="\n⚠ "+T("ബാക്കി ഉള്ളതുകൊണ്ട് മുകളിൽ കടയുടെ പേര് (സപ്ലൈയർ) നൽകണം.","A supplier name is needed above while something is due.");
  return t;
 }
 function payHtml(s){
  var d=purDate(s), ch=function(m,ic,ml,en){ return '<span class="tsChip'+(P.mode===m?" on":"")+'" onclick="tsPayMode(\''+m+'\')">'+ic+" "+E(T(ml,en))+'</span>'; };
  return '<b>💸 '+E(T("സപ്ലൈയർക്ക് പണം കൊടുത്തത്","Paid to the supplier"))+'</b>'+
   '<div style="margin-top:6px">'+ch("full","✔","മുഴുവനും കൊടുത്തു","Paid in full")+ch("part","◐","കുറച്ച് കൊടുത്തു","Part paid")+ch("none","⏳","കൊടുത്തിട്ടില്ല (കടം)","Not paid yet (due)")+'</div>'+
   (P.mode==="part"?'<label>'+E(T("ഇതുവരെ കൊടുത്ത തുക","Amount paid"))+'</label><input id="tsPayA" type="number" inputmode="decimal" value="'+E(P.amt)+'" oninput="tsPayIn()">':"")+
   (P.mode!=="none"?'<label>'+E(T("പണം കൊടുത്ത തീയതി","Paid on"))+'</label><input id="tsPayD" type="date" value="'+E(P.on||d)+'" max="'+H.today()+'" onchange="tsPayIn()">'+
    UI.mchips("tsPayPm",P.pm,"tsPayPm"):"")+
   '<div class="tsM" id="tsPaySum" style="margin-top:6px;white-space:pre-line;font-weight:700"></div>';
 }
 function paint(){
  var s=UI.pur(), box=$("tsPay"); if(!s||!box) return;
  box.innerHTML=payHtml(s); refresh();
 }
 function refresh(){ var s=UI.pur(), e=$("tsPaySum"); if(!s||!e) return; var t=sumTxt(s); if(e.textContent!==t) e.textContent=t; }
 window.tsPayMode=function(m){ P.mode=m; paint(); };
 window.tsPayIn=function(){ var a=$("tsPayA"), d=$("tsPayD"); if(a) P.amt=a.value; if(d) P.on=d.value; refresh(); };
 window.tsPayPm=function(m){ P.pm=m; UI.mchipSet("tsPayPm",m); };
 function purchaseForm(bd){
  var s=UI.pur(); if(!s) return;
  if(P.ref!==s){ P.ref=s; P.mode="full"; P.amt=""; P.on=""; P.pm="C"; }
  if($("puS")&&!$("tsPbLink")){
   bd.insertAdjacentHTML("afterbegin",'<div class="tsC" id="tsPbLink" style="padding:8px 12px"><button class="tsBtn g s" style="margin:0" onclick="tsOpen(\'purchases\')">📋 '+E(T("വാങ്ങിയ ബില്ലുകൾ കാണുക","See purchase bills"))+'</button></div>');
  }
  var box=$("tsPay");
  if(s.stage===2){
   var pe=$("puPaid"); if(!pe){ return; }
   if(box&&box.parentNode&&box.parentNode.contains(pe)) return;
   var c=pe.parentNode; pe.style.display="none"; if(pe.previousElementSibling) pe.previousElementSibling.style.display="none";
   if(box) box.remove();
   box=document.createElement("div"); box.id="tsPay"; box.style.cssText="margin-top:8px"; c.appendChild(box); paint();
   return;
  }
  var pl=$("puLines"); if(!pl||!s.lines.length){ if(box) box.remove(); return; }
  if(box&&pl.contains(box)){ refresh(); return; }
  var nx=pl.querySelector('button[onclick="tsPuNext()"]'); if(!nx) return;
  box=document.createElement("div"); box.id="tsPay"; box.className="tsC"; box.style.cssText="border:2px solid #c9740c;margin:10px 0 0";
  pl.insertBefore(box,nx); paint();
  var te=$("puT"); if(te&&!te.dataset.pw){ te.dataset.pw="1"; te.addEventListener("input",refresh); }
  var dz=$("puDs"); if(dz&&!dz.dataset.pw){ dz.dataset.pw="1"; dz.addEventListener("input",refresh); }
  var de=$("puD"); if(de&&!de.dataset.pw){ de.dataset.pw="1"; de.addEventListener("change",function(){ paint(); }); }
 }
 var oSave=window.tsPuSave;
 if(typeof oSave==="function") window.tsPuSave=function(){
  var s=UI.pur();
  if(!s||!s.lines||!s.lines.length) return oSave.apply(this,arguments);
  var bill=0; s.lines.forEach(function(l){ bill+=l.total+(l.tr||0)-(l.ds||0); });
  var d=s.date||H.today(), on=P.on&&P.on>d?P.on:d, paid=P.mode==="full"?bill:P.mode==="part"?Math.min(bill,Math.max(0,parseFloat(P.amt)||0)):0;
  if(P.mode==="part"&&!(paid>0)){ say(T("കൊടുത്ത തുക നൽകുക","Enter the amount paid")); return; }
  var later=paid>0&&on>d;
  if(P.mode==="full"&&!later) s.paid=null; else s.paid=later?0:paid;
  var pe=$("puPaid"); if(pe) pe.remove();   /* the old single box must not overwrite this */
  var before={}; SH.calc().live.forEach(function(r){ if(r.k==="b") before[r.id]=1; });
  var r=oSave.apply(this,arguments);
  try{
   var fresh=SH.calc().live.filter(function(x){ return x.k==="b"&&!before[x.id]; });
   if(!fresh.length) return r;      /* refused (e.g. supplier name missing): nothing saved, stay on the form */
   if(later) SH.add("o",{t:"sp",su:s.sup,a:r2(paid),pm:P.pm,bg:fresh[0].x.g},on);
   P.ref=null;
   if(s.g&&!window.__tcDayFrom){ var gk=s.g; UI.go("purchases"); setTimeout(function(){ if(find(gk)) window.tsPbOpen(enc(gk)); },60); return r; }   /* more items for a saved bill: show that bill again */
   UI.go(window.__tcDayFrom?"day":"purchases");
  }catch(e){}
  return r;
 };

 /* ---------- Home button ---------- */
 function homeBtn(bd){
  if($("tsPurBtn")) return;
  var g=bd.querySelector(".tsG"); if(!g) return;
  var b=document.createElement("button"); b.id="tsPurBtn"; b.className="tsBig"; b.style.background="#8a4b00"; b.setAttribute("onclick","tsOpen('purchases')");
  b.textContent="🧾 "+T("വാങ്ങിയ ബില്ലുകൾ","Purchase bills");
  /* the new Home look (tc-shopui.js tile): white tile with a line icon, like the other tiles */
  try{ if(UI.tile){ var t=document.createElement("div"); t.innerHTML=UI.tile("#8a4b00","🧾","വാങ്ങിയ ബില്ലുകൾ","Purchase bills","tsOpen('purchases')"); b=t.firstChild; b.id="tsPurBtn"; } }catch(e){}
  g.appendChild(b);
 }
 var tm=null;
 function later(){ clearTimeout(tm); tm=setTimeout(function(){
  try{
   var bd=UI.body(); if(!bd||!UI.isOpen()) return;
   var sc=UI.screenName();
   if(sc==="purchase") purchaseForm(bd); else if(sc==="home") homeBtn(bd);
  }catch(e){ if(window.console) console.error("tc-shoppur",e); }
 },40); }
 function boot(){
  var b=document.body; if(!b||!window.MutationObserver) return;
  new MutationObserver(later).observe(b,{childList:true,subtree:true});
 }
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",boot); else boot();
 window.__tcShopPurApi={bills:bills,find:find,billSum:billSum};
})();

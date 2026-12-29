/* Tip on the trip bill (tc-tipbill.js, loaded by tc-regdocs.js).
   Owner's case (2026-12-29): a drop bill of Rs.1,865; the customer sent Rs.2,000. The extra Rs.135 was saved as a vehicle tip
   (Money received -> "Vehicle tip - my income", tc-bills.js -> Trip & Accounts), but the bill given to the customer showed only
   "Total Paid Rs.1,865". Now, when a bill has a tip the customer paid to the owner (Trip & Accounts entries of this trip with
   category "Tip" or "Tip (driver)", not deleted, not "customer gave it to the driver directly"), two more lines follow "Total Paid":
       Tip received                      Rs.135
       Total received from customer      Rs.2,000
   on the printed bill and the bill image (printContent), the bill PDF (pdfRow) and the bill on the Billing page (loadBill).
   The bill amount, the balance and the book are NOT changed; a bill with no tip looks exactly as before.
   business.js is not edited: printBill / downloadBillPDF / loadBill are wrapped and only add the lines. */
(function(){
 if(window.__tcTipBill) return;
 window.__tcTipBill=1;
 var E=function(v){ return typeof esc==="function"?esc(v):String(v==null?"":v).replace(/[&<>"']/g,function(m){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]; }); };
 var mny=function(n){ try{ return money(n); }catch(e){ return "Rs."+n; } };
 var pmny=function(n){ try{ return pdfMoney(n); }catch(e){ return mny(n); } };
 var CUR=null;   /* the trip whose bill is being printed / made into a PDF */

 /* tip money the customer gave the owner for this trip (vehicle tip + driver tip kept to hand over); a tip paid to the driver directly is not in */
 function tipOf(tripId){
  try{
   if(!tripId||!Array.isArray(db.accEntries)) return 0;
   var s=0;
   db.accEntries.forEach(function(e){
    if(!e||e.deleted||e.tripId!==tripId||e.type!=="in"||e.direct) return;
    if(e.cat==="Tip"||e.cat==="Tip (driver)") s+=(+e.amount||0);
   });
   return Math.round(s*100)/100;
  }catch(e){ return 0; }
 }
 function paidOf(tripId){
  try{ var t=(db.trips||[]).filter(function(x){ return x.id===tripId; })[0]; return t?(t.payments||[]).reduce(function(a,p){ return a+(+p.amount||0); },0):0; }catch(e){ return 0; }
 }
 window.tcTipOfTrip=tipOf;

 /* ---- printed bill + bill image: add two rows after the "Total Paid" row ---- */
 var oPrint=window.printBill;
 if(typeof oPrint==="function") window.printBill=function(tripId){
  var old=CUR; CUR=tripId;
  try{ return oPrint.apply(this,arguments); } finally{ CUR=old; }
 };
 var oPC=window.printContent;
 if(typeof oPC==="function") window.printContent=function(title,html,asImage){
  try{
   var tip=CUR?tipOf(CUR):0;
   if(tip>0&&typeof html==="string"){
    var k=html.indexOf(">Total Paid</td>");
    var end=k>=0?html.indexOf("</tr>",k):-1;
    if(end>=0){
     var td='style="padding:5px 0;color:#444;font-weight:600;font-size:15.5px"', tv='style="padding:5px 0;text-align:right;font-weight:700;font-size:15.5px"',
         tb='style="padding:5px 0;color:#111;font-weight:800;font-size:17px"', tbv='style="padding:5px 0;text-align:right;font-weight:800;font-size:17px"';
     var add='<tr class="tcTipRow"><td '+td+'>Tip received</td><td '+tv+'>'+E(mny(tip))+'</td></tr>'+
             '<tr class="tcTipRow"><td '+tb+'>Total received from customer</td><td '+tbv+'>'+E(mny(paidOf(CUR)+tip))+'</td></tr>';
     html=html.slice(0,end+5)+add+html.slice(end+5);
    }
   }
  }catch(e){}
  return oPC.call(this,title,html,asImage);
 };

 /* ---- bill PDF: two more rows after "Total Paid" ---- */
 var oPdf=window.downloadBillPDF;
 if(typeof oPdf==="function") window.downloadBillPDF=function(tripId){
  var old=CUR, done=function(){ CUR=old; }; CUR=tripId;
  var r;
  try{ r=oPdf.apply(this,arguments); }catch(e){ done(); throw e; }
  if(r&&typeof r.then==="function") r.then(done,done); else done();
  return r;
 };
 var oRow=window.pdfRow;
 if(typeof oRow==="function") window.pdfRow=function(doc,y,label,value){
  var y2=oRow.apply(this,arguments);
  try{
   if(label==="Total Paid"&&CUR){
    var tip=tipOf(CUR);
    if(tip>0){ y2=oRow.call(this,doc,y2,"Tip received",pmny(tip)); y2=oRow.call(this,doc,y2,"Total received from customer",pmny(paidOf(CUR)+tip)); }
   }
  }catch(e){}
  return y2;
 };

 /* ---- the bill on the Billing page ---- */
 var oLoad=window.loadBill;
 if(typeof oLoad==="function") window.loadBill=function(){
  var r=oLoad.apply(this,arguments);
  try{
   var bt=document.getElementById("billTrip"), id=bt&&bt.value, tip=tipOf(id);
   if(tip>0){
    var box=document.getElementById("billBox")||document;
    var d=Array.prototype.filter.call(box.querySelectorAll("div"),function(x){ return /^Total paid:/.test((x.textContent||"").trim())&&x.children.length<=1; })[0];
    if(d&&!box.querySelector(".tcTipRow")){
     d.insertAdjacentHTML("afterend",'<div class="tcTipRow">Tip received: '+E(mny(tip))+'</div><div class="tcTipRow"><b>Total received from customer: '+E(mny(paidOf(id)+tip))+'</b></div>');
    }
   }
  }catch(e){}
  return r;
 };
})();

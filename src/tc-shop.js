/* Shop book - the data part (tc-shop.js, loaded by tc-regdocs.js). Screens are in tc-shopui.js / tc-shoprep.js / tc-shopimp.js.
   For the aquarium / pet shop (Mrithasanjeevani): products, sales, purchases (with transport shared over the bill), dead fish / loss,
   expenses, stock corrections. The book is a list of small records (never edited in place):
     p product  {i:productId,n:name,t:'f' fish|'i' item,c:category,pk:units per pack,pr:selling price,lo:low-stock mark,oq:opening qty,ov:opening value,al:other name,off:1 hidden,rc:[{i,q}] recipe,u:unit text,nt:1 stock not counted,ec:estimated cost each}
     s sale     {p,q,pr,pm:'C'|'U'|'D' card|'B' bank|'K' credit|'O',g:group,rp:rate as typed,no:note,sp:{C,U,D,B,K: money of the BILL paid each way (split payment),same on every line},bt:sum of sp}            b purchase {p,q,rt:rate per unit,tr:transport share,ds:share of the supplier's discount (2026-11-28; line amount = q*rt+tr-ds),su:supplier,bn:bill no,g}
     m dead/loss {p,q,r}   e expense {c,a,t}   a stock correction {p,q:+/- units,r}   o money records {t:'rc',cu,a,pm} = received from a credit customer,
       {t:'sp',su,a,pm} = paid to a supplier (older design {t:'in'|'out'} is unused). A sale with pm:'K' + cu:name is on CREDIT; a purchase with cr:amount
       has that part unpaid (dues = sum of cr - payments). Both are never counted as cash taken / paid at the time.
     v cancel {r:id of the cancelled record}   c setting {k,v}
   Every record: {id,k,d:date YYYY-MM-DD,ts,x}. A correction = cancel (v) + new record. Records live in this phone (localStorage) and are sent to
   /api/shop (functions/api/shop.js) as soon as there is a connection, so the owner's phone and the shop's phone show the same book.
   Stock = opening + bought - sold - dead +/- corrections; cost per unit = average landing cost (opening value + bought value incl. transport
   share) / (opening + bought) - the same rule as the Google Sheet it replaces. Profit = sale price - that cost. */
(function(){
 if(window.__tcShop) return;
 window.__tcShop=1;
 var LSK="tc_shop_v1";
 var S={recs:{},q:[],cur:0,cfg:{},ver:0};
 var listeners=[], memo=null, status={s:"idle",pend:0,last:""}, busy=false, saveT=null, syncT=null, userKey="";

 /* ---------- small helpers ---------- */
 function uid(){ return "r"+Date.now().toString(36)+Math.random().toString(36).slice(2,9); }
 function pad(n){ return (n<10?"0":"")+n; }
 function today(){ var t=new Date(); return t.getFullYear()+"-"+pad(t.getMonth()+1)+"-"+pad(t.getDate()); }
 function addDays(iso,n){ var p=iso.split("-"), t=new Date(+p[0],+p[1]-1,+p[2]+n); return t.getFullYear()+"-"+pad(t.getMonth()+1)+"-"+pad(t.getDate()); }
 function nm(s){ return String(s==null?"":s).toLowerCase().replace(/\s+/g," ").trim(); }
 function r2(n){ return Math.round((+n||0)*100)/100; }
 function money(n){ n=Math.round(+n||0); return (n<0?"-":"")+"₹"+Math.abs(n).toLocaleString("en-IN"); }
 function qty(n){ n=Math.round((+n||0)*1000)/1000; return String(n); }
 /* STAFF phone (tc-shopstaff.js): {owner,sid,name,role:"sale"|"stock",mobile} in localStorage tc_shop_staff - valid only while the same person is logged in.
    The server (shop.js) decides what such a phone may read and write; this file only keeps the phone from trying what the server would refuse. */
 var STAFF_OK={sale:{s:1},stock:{s:1,b:1,m:1,a:1}};
 function stf(){ try{ var j=JSON.parse(localStorage.getItem("tc_shop_staff")||"null"), u=getCurrentUser(); if(j&&j.owner&&j.sid&&STAFF_OK[j.role]&&u&&String(u.mobile)===String(j.mobile)) return j; }catch(e){} return null; }
 function me(){ if(window.__tcShopDemoKey) return String(window.__tcShopDemoKey);   /* admin test pages (tc-demo.js): a separate dummy book */
  var s=stf(); if(s) return "st-"+s.owner;   /* a staff phone keeps the shop's book in its own place, apart from any book of the person's own */
  try{ var u=getCurrentUser(); return u&&u.mobile?String(u.mobile):""; }catch(e){ return ""; } }

 /* ---------- store ---------- */
 function load(){
  userKey=me();
  S={recs:{},q:[],cur:0,cfg:{},ver:0};
  try{
   var j=JSON.parse(localStorage.getItem(LSK+":"+userKey)||"null");
   if(j&&j.recs){ S.recs=j.recs; S.q=j.q||[]; S.cur=j.cur||0; S.cfg=j.cfg||{}; }
  }catch(e){}
  S.ver++; memo=null;
 }
 function persist(){
  clearTimeout(saveT);
  saveT=setTimeout(function(){ try{ localStorage.setItem(LSK+":"+userKey,JSON.stringify({recs:S.recs,q:S.q,cur:S.cur,cfg:S.cfg})); }catch(e){} },300);
 }
 function changed(){ S.ver++; memo=null; persist(); listeners.forEach(function(f){ try{ f(); }catch(e){} }); }
 function guard(){ if(userKey!==me()) load(); }

 function add(k,x,d){
  guard();
  var sf=stf(); if(sf&&!STAFF_OK[sf.role][k]) return null;   /* staff can not edit, cancel, add products, expenses, money or settings */
  var r={id:uid(),k:k,d:d||today(),ts:new Date().toISOString(),x:x||{}};
  S.recs[r.id]=r; S.q.push(r.id); changed(); later();
  return r;
 }
 /* many records at once (import): each {id,k,d,ts,x}; an id that is already in the book is skipped; returns how many were new */
 function addMany(list){
  guard(); var n=0;
  list.forEach(function(r){ if(!r||!r.id||S.recs[r.id]) return; S.recs[r.id]={id:r.id,k:r.k,d:r.d||today(),ts:r.ts||new Date().toISOString(),x:r.x||{}}; S.q.push(r.id); n++; });
  if(n){ changed(); later(); }
  return n;
 }
 function cancel(id){ if(stf()) return null; var r=S.recs[id]; if(!r||r.k==="v") return null; return add("v",{r:id},r.d); }
 function replace(id,x,d){ if(stf()) return null; var r=S.recs[id]; if(!r) return null; cancel(id); return add(r.k,x,d||r.d); }
 function setCfg(k,v){ return add("c",{k:k,v:v}); }

 /* ---------- sync ---------- */
 function later(ms){ clearTimeout(syncT); syncT=setTimeout(sync,ms||800); }
 function api(action,body){
  var hd={"Content-Type":"application/json"}, sf=stf(); if(sf) hd["X-TC-Shop"]=String(sf.owner);
  return fetch("/api/shop?action="+action,{method:"POST",headers:hd,body:JSON.stringify(body)}).then(function(r){
   return r.json().catch(function(){ return {ok:false,error:"http_"+r.status}; }).then(function(j){ if(!j.ok&&!j.error) j.error="http_"+r.status; return j; });
  });
 }
 function setStatus(s){ status.s=s; status.pend=S.q.length; status.last=s==="ok"?new Date().toISOString():status.last; listeners.forEach(function(f){ try{ f("status"); }catch(e){} }); }
 async function sync(){
  guard();
  if(busy) return; if(!userKey) return;
  if(String(userKey).indexOf("demo-")===0) return;   /* a test book is never sent to the server */
  if(typeof navigator!=="undefined"&&navigator.onLine===false){ setStatus("off"); return; }
  busy=true; setStatus("busy");
  try{
   var guardN=0;
   while(S.q.length&&guardN++<60){
    var ids=S.q.slice(0,120), batch=ids.map(function(id){ return S.recs[id]; }).filter(Boolean);
    var j=await api("push",{records:batch.map(function(r){ return {id:r.id,k:r.k,d:r.d,ts:r.ts,x:r.x}; })});
    if(!j.ok) throw new Error(j.error||"push");
    S.q=S.q.filter(function(id){ return ids.indexOf(id)<0; });
    persist();
   }
   var more=true, n=0, got=0;
   while(more&&n++<80){
    var p=await api("pull",{since:S.cur});
    if(!p.ok) throw new Error(p.error||"pull");
    (p.rows||[]).forEach(function(r){
     if(!S.recs[r.id]){ S.recs[r.id]={id:r.id,k:r.k,d:r.d,ts:r.ts,x:r.x}; got++; }
     if(r.seq>S.cur) S.cur=r.seq;
    });
    if(p.next>S.cur) S.cur=p.next;   /* a staff page can come back empty after the server filtered it: the phone still moves on */
    more=!!p.more;
   }
   if(got){ changed(); } else persist();
   setStatus("ok");
  }catch(e){
   var em=String(e&&e.message);
   if(em.indexOf("staff_unknown")>=0&&stf()){
    /* the owner removed this phone (or closed the shop): the shop's book copy goes from this phone at once (2026-12-04) -
       only entries typed here that never reached the server are kept (sent if the phone is added again) */
    var so=stf(); try{ clearTimeout(saveT); localStorage.setItem(LSK+":st-"+so.owner,JSON.stringify({recs:{},q:S.q||[],cur:0,cfg:{}})); S.recs={}; S.cur=0; memo=null; localStorage.removeItem("tc_shop_staff"); }catch(x){}
    window.__tcStaffGone=1; setStatus("gone"); }
   else setStatus(em.indexOf("device_unverified")>=0?"auth":em.indexOf("email_required")>=0?"mail":"off");
  }finally{ busy=false; }
 }
 try{ window.addEventListener("online",function(){ later(500); }); }catch(e){}

 /* how one sale line was paid: {C:amount,...}. A split bill (x.sp, x.bt = sum of sp) gives every line the same shares; otherwise the whole line is x.pm (default cash) */
 function payParts(x,tot){
  var o={};
  if(x&&x.sp&&+x.bt>0){ var f=tot/(+x.bt); Object.keys(x.sp).forEach(function(m){ var v=(+x.sp[m]||0)*f; if(v) o[m]=v; }); return o; }
  o[(x&&x.pm)||"C"]=tot; return o;
 }

 /* ---------- compute (memoised on S.ver) ---------- */
 var FISH_CATS={"Fish":1};
 var CATS=["Fish","Fish Food","Cat Food","Dog Food","Bird Food","Medicines","Accessories","Tank","Filters","Air Pump","Other"];
 var CAT_ML={"Fish":"മീൻ","Fish Food":"മീൻ തീറ്റ","Cat Food":"പൂച്ച ഭക്ഷണം","Dog Food":"നായ ഭക്ഷണം","Bird Food":"പക്ഷി തീറ്റ","Medicines":"മരുന്ന്","Accessories":"ആക്സസറീസ്","Tank":"ടാങ്ക് / ബൗൾ","Filters":"ഫിൽട്ടർ","Air Pump":"എയർ പമ്പ്","Other":"മറ്റുള്ളവ","Grocery":"പലചരക്ക്","Stationery":"സ്റ്റേഷനറി","Electronics":"ഇലക്ട്രോണിക്സ്","Electricals":"ഇലക്ട്രിക്കൽ","Hardware":"ഹാർഡ്‌വെയർ","Clothing":"വസ്ത്രം","Toys":"കളിപ്പാട്ടം","Cosmetics":"കോസ്മെറ്റിക്സ്","Food":"ഭക്ഷണം","Drinks":"പാനീയം","Engine parts":"എൻജിൻ പാർട്സ്","Brake":"ബ്രേക്ക്","Clutch":"ക്ലച്ച്","Suspension":"സസ്പെൻഷൻ","Electrical":"ഇലക്ട്രിക്കൽ","Battery":"ബാറ്ററി","Tyre / Tube":"ടയർ / ട്യൂബ്","Oil & Lubricants":"ഓയിൽ","Body parts":"ബോഡി പാർട്സ്"};
 var WS_CATS=["Engine parts","Brake","Clutch","Suspension","Electrical","Battery","Tyre / Tube","Oil & Lubricants","Filters","Body parts","Accessories","Other"];
 var GEN_CATS=["Grocery","Food","Drinks","Stationery","Electronics","Electricals","Hardware","Clothing","Toys","Medicines","Cosmetics","Accessories","Other"];
 function cfgVal(c,k,def){ return c.hasOwnProperty(k)&&c[k]!==""&&c[k]!=null?c[k]:def; }
 /* the money of one purchase line: quantity x rate + its share of the transport - its share of the supplier's discount (owner 2026-11-28:
    the supplier billed 3010 and took 2950; the discount lowers the real cost of the items, so stock value and profit stay right) */
 function bAmt(x){ return (+x.q||0)*(+x.rt||0)+(+x.tr||0)-(+x.ds||0); }
 function calc(){
  guard();
  if(memo&&memo.ver===S.ver) return memo;
  var ids=Object.keys(S.recs).map(function(i){ return S.recs[i]; });
  ids.sort(function(a,b){ return a.ts<b.ts?-1:a.ts>b.ts?1:(a.id<b.id?-1:1); });
  var voided={}; ids.forEach(function(r){ if(r.k==="v"&&r.x&&r.x.r) voided[r.x.r]=1; });
  var live=ids.filter(function(r){ return r.k!=="v"&&!voided[r.id]; });
  var cfg={}; live.forEach(function(r){ if(r.k==="c"&&r.x&&r.x.k) cfg[r.x.k]=r.x.v; });
  var prods={};
  live.forEach(function(r){
   if(r.k!=="p"||!r.x||!r.x.i) return;
   prods[r.x.i]=Object.assign({},prods[r.x.i]||{},r.x);
  });
  /* an item merged into another (one item typed under two names) or deleted: its records count for the other item / not at all */
  var MG={}, EX={}, GONE={};
  Object.keys(prods).forEach(function(i){ var p=prods[i]; if(p.dl) GONE[i]=1; else if(p.mg&&p.mg!==i&&prods[p.mg]&&!prods[p.mg].dl) MG[i]=p.mg; });
  function canon(i){ var n=0; while(MG[i]&&n++<10) i=MG[i]; return i; }
  Object.keys(MG).forEach(function(i){ var k=canon(i), p=prods[i], e=EX[k]||(EX[k]={oq:0,ov:0,als:[]}); e.oq+=+p.oq||0; e.ov+=+p.ov||0; if(p.n) e.als.push(p.n); if(p.al) e.als.push(p.al); });
  if(Object.keys(MG).length){
   live=live.map(function(r){
    var x=r.x; if(!x||!/^[bsma]$/.test(r.k)) return r;
    var np=x.p&&MG[x.p]?canon(x.p):x.p, rcm=x.rc&&x.rc.some(function(c){ return MG[c.i]; });
    if(np===x.p&&!rcm) return r;
    var y=Object.assign({},x,{p:np}); if(x.rc) y.rc=x.rc.map(function(c){ return {i:canon(c.i),q:c.q}; });
    return Object.assign({},r,{x:y});
   });
   Object.keys(prods).forEach(function(i){ if(prods[i].rc&&prods[i].rc.length) prods[i]=Object.assign({},prods[i],{rc:prods[i].rc.map(function(c){ return {i:canon(c.i),q:c.q}; })}); });
  }
  Object.keys(MG).forEach(function(i){ delete prods[i]; }); Object.keys(GONE).forEach(function(i){ delete prods[i]; });
  var A={}; Object.keys(prods).forEach(function(i){ A[i]={pq:0,pv:0,pt:0,sq:0,sv:0,dq:0,adj:0,last:"",lastBuy:""}; });
  function acc(i){ return A[i]||(A[i]={pq:0,pv:0,pt:0,sq:0,sv:0,dq:0,adj:0,last:"",lastBuy:"",missing:1}); }
  live.forEach(function(r){
   var x=r.x||{}, a;
   if(r.k==="b"&&x.p){ a=acc(x.p); a.pq+=+x.q||0; a.pv+=bAmt(x); if(+x.gr>0) a.pt+=bAmt(x)*x.gr/(100+ +x.gr); a.lastBuy=r.d>a.lastBuy?r.d:a.lastBuy; }
   else if(r.k==="s"&&x.p){
    var pr=prods[x.p];
    var rcs=x.rc&&x.rc.length?x.rc:(pr&&pr.rc&&pr.rc.length?pr.rc:null);   /* the sale keeps the recipe it was made with, so changing a recipe later never rewrites old stock */
    if(rcs){ rcs.forEach(function(c){ var b=acc(c.i); b.sq+=(+x.q||0)*(+c.q||0); if(r.d>b.last) b.last=r.d; }); }
    else { a=acc(x.p); a.sq+=+x.q||0; }
    a=acc(x.p); a.sv+=(+x.q||0)*(+x.pr||0); if(r.d>a.last) a.last=r.d;
   }
   else if(r.k==="m"&&x.p){ a=acc(x.p); a.dq+=+x.q||0; }
   else if(r.k==="a"&&x.p){ a=acc(x.p); a.adj+=+x.q||0; }
  });
  var P={};
  Object.keys(prods).forEach(function(i){
   var p=prods[i], a=A[i], ex=EX[i]||{oq:0,ov:0,als:[]}, oq=(+p.oq||0)+ex.oq, ov=(+p.ov||0)+ex.ov, den=(ov>0?oq:0)+a.pq;   /* opening stock without a known value does not pull the average cost down */
   var avg=den>0?(ov+a.pv)/den:0, avgx=den>0?Math.max(0,(ov+a.pv-a.pt)/den):0;   /* avgx = cost each WITHOUT the GST paid on purchases (that GST is claimed back, it is not a cost) */
   if(!(avg>0)&&+p.ec>0){ avg=+p.ec; avgx=avg; }   /* estimated cost each, used until real purchases are entered (weighed / measured items) */
   P[i]={id:i,n:p.n||"?",t:p.t||"i",c:p.c||"Other",pk:+p.pk||1,pr:+p.pr||0,g:+p.g||0,gx:+p.gx?1:0,lo:p.lo===""||p.lo==null?null:+p.lo,oq:oq,ov:ov,al:p.al||"",u:p.u||"",nt:!!p.nt,ec:+p.ec||0,mp:p.mp===""||p.mp==null||isNaN(+p.mp)?null:+p.mp,als:ex.als,off:!!p.off,rc:p.rc||null,
    pq:a.pq,sq:a.sq,sv:a.sv,dq:a.dq,adj:a.adj,last:a.last,lb:a.lastBuy,avg:avg,avgx:avgx,stock:p.nt?null:oq+a.pq-a.sq-a.dq+a.adj,raw:p};
  });
  Object.keys(P).forEach(function(i){
   var p=P[i];
   if(p.rc&&p.rc.length){
    p.avg=p.rc.reduce(function(s,c){ var q=P[c.i]; return s+(q?q.avg:0)*(+c.q||0); },0); p.avgx=p.rc.reduce(function(s,c){ var q=P[c.i]; return s+(q?q.avgx:0)*(+c.q||0); },0); p.stock=null; p.comp=true;
    /* how many can still be made from the parts in stock */
    p.can=null; p.rc.forEach(function(c){ var q=P[c.i], n=(+c.q||0)>0&&q&&q.stock!=null?Math.max(0,Math.floor(q.stock/(+c.q)+1e-9)):null; if(n!=null&&(p.can==null||n<p.can)) p.can=n; });
   }
   p.value=p.stock!=null?Math.max(0,p.stock)*p.avg:0;
   p.low=p.stock!=null&&p.lo!=null&&p.stock<=p.lo;
   var aq=(cfg.kind||(Object.keys(prods).length?"aquarium":""))==="aquarium";
   var mg=p.mp!=null?p.mp:+cfgVal(cfg,"mg:"+p.c,p.t==="f"?100:+cfgVal(cfg,"mgdef",aq?50:30));   /* the item's own profit % first, else the category's, else the shop's usual */
   p.sugg=p.avg>0?r2(p.avg*(1+mg/100)):0; p.mg=mg;
  });
  var unknown=Object.keys(A).filter(function(i){ return !P[i]; });
  memo={ver:S.ver,recs:ids,live:live,voided:voided,cfg:cfg,P:P,unknown:unknown};
  return memo;
 }

 function unitCost(x,P){
  if(x&&x.rc&&x.rc.length) return x.rc.reduce(function(s,c){ var q=P[c.i]; return s+(q?q.avg:0)*(+c.q||0); },0);
  var p=x&&P[x.p]; return p?p.avg:0;
 }
 function unitCostX(x,P){
  if(x&&x.rc&&x.rc.length) return x.rc.reduce(function(s,c){ var q=P[c.i]; return s+(q?q.avgx:0)*(+c.q||0); },0);
  var p=x&&P[x.p]; return p?p.avgx:0;
 }
 function products(opt){
  opt=opt||{}; var M=calc();
  return Object.keys(M.P).map(function(i){ return M.P[i]; }).filter(function(p){
   if(!opt.all&&p.off) return false;
   if(opt.t&&p.t!==opt.t) return false;
   if(opt.noRc&&p.comp) return false;   /* a made-up item (soda + lime) is never bought or written off itself - only its parts are */
   return true;
  }).sort(function(a,b){ return nm(a.n)<nm(b.n)?-1:1; });
 }
 function prod(id){ return calc().P[id]||null; }
 function findName(name){ var k=nm(name); var L=products({all:true}); for(var i=0;i<L.length;i++) if(nm(L[i].n)===k||nm(L[i].al)===k||L[i].als.some(function(a){ return nm(a)===k; })) return L[i]; return null; }
 /* how much the book already uses an item (records + an opening stock): an unused item may be deleted, otherwise it is merged */
 function usage(id){ var p=prod(id); if(!p) return 0; var n=p.oq>0?1:0; calc().live.forEach(function(r){ if(r.x&&r.x.p===id&&/^[bsma]$/.test(r.k)) n++; if(r.x&&r.x.rc&&r.x.rc.some(function(c){ return c.i===id; })) n++; }); return n; }
 function search(q,opt){
  var k=nm(q), L=products(opt); if(!k) return L;
  var s1=[],s2=[],s3=[];
  L.forEach(function(p){
   var n=nm(p.n), a=nm(p.al);
   if(n.indexOf(k)===0||(a&&a.indexOf(k)===0)) s1.push(p);
   else if((" "+n).indexOf(" "+k)>=0||(a&&(" "+a).indexOf(" "+k)>=0)) s2.push(p);
   else if(n.indexOf(k)>=0||(a&&a.indexOf(k)>=0)) s3.push(p);
  });
  return s1.concat(s2,s3);
 }
 /* shop settings kept in the book (records k:'c'): kind aquarium|general|workshop (workshop = spare parts + vehicle jobs, tc-workshop.js) (an older book with products and no choice = aquarium), name, wageOn, wage, mgdef, gst, gstin */
 function cfg(k,def){ return cfgVal(calc().cfg,k,def); }
 function kind(){ var k=cfg("kind",""); if(k) return k; return products({all:true}).length?"aquarium":""; }
 /* wage (for whoever sells): OFF unless the shop turned it on in Settings - or its book already has "Wage" expenses (an older book that used it keeps it, rate 10).
    The rate is "Rs. per full Rs.100 sold"; the name shown is the shop's own (wageName, default "Wage"). */
 function hasWage(){ return calc().live.some(function(r){ return r.k==="e"&&r.x&&r.x.c==="Wage"; }); }
 function wageOn(){ return cfg("wageOn",hasWage()?"1":"0")==="1"; }
 function wageSal(){ var v=parseFloat(cfg("wsal","")); return v>0?v:0; }
 /* the monthly salary falling in d1..d2 (clipped to the person's joined / left dates): each day counts salary / days of its month, so a whole month = the full salary */
 function salaryFor(sal,d1,d2,s,e){
  if(!(sal>0)) return 0;
  if(s&&s>d1) d1=s; if(e&&e<d2) d2=e; if(d1>d2) return 0;
  var a=Date.UTC(+d1.slice(0,4),+d1.slice(5,7)-1,+d1.slice(8,10)), b=Date.UTC(+d2.slice(0,4),+d2.slice(5,7)-1,+d2.slice(8,10)), t=0, n=0;
  for(var x=a;x<=b&&n<3700;x+=86400000,n++){ var d=new Date(x); t+=sal/new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate(); }
  return Math.round(t);
 }
 /* the staff: cfg "staff" = JSON list [{id,n,sal,pc,s,e}] (name, monthly salary, Rs. per full Rs.100 of the SHOP's sales, joined, left).
    A book that has no list yet uses the single wage settings (wsal / wage / wageName) as one person, id "w0". */
 function staff(){
  var j=cfg("staff","");
  if(j){ try{ var L=JSON.parse(j); if(Array.isArray(L)) return L.map(function(p){ return {id:String(p.id||""),n:String(p.n||""),sal:+p.sal>0?+p.sal:0,pc:+p.pc>0?+p.pc:0,s:p.s||"",e:p.e||"",b:p.b==="own"?"own":"",m:p.m==="pf"?"pf":""}; }).filter(function(p){ return p.id; }); }catch(e){} }
  if(!wageOn()) return [];
  var sal=wageSal(), pc=wageRate(), nmv=String(cfg("wageName","")||"");
  return (sal>0||pc>0||nmv)?[{id:"w0",n:nmv,sal:sal,pc:pc,s:"",e:"",b:"",m:""}]:[];
 }
 function setStaff(L){ return setCfg("staff",JSON.stringify(L)); }
 function wageRate(){ var v=parseFloat(cfg("wage","")); return isNaN(v)?(hasWage()?10:0):v; }
 function categories(){
  var set={}; (kind()==="aquarium"?CATS:kind()==="workshop"?WS_CATS:GEN_CATS).forEach(function(c){ set[c]=1; });
  products({all:true}).forEach(function(p){ if(p.c) set[p.c]=1; });
  return Object.keys(set);
 }
 function catName(c,ml){ return ml&&CAT_ML[c]?CAT_ML[c]:c; }
 function suppliers(){
  var set={}; calc().live.forEach(function(r){ if(r.k==="b"&&r.x.su){ var k=nm(r.x.su); if(k) set[k]=r.x.su.trim(); } });
  return Object.keys(set).map(function(k){ return set[k]; }).sort();
 }

 /* ---------- reports ---------- */
 function inRange(d,a,b){ return d>=a&&d<=b; }
 function report(d1,d2){
  var M=calc(), P=M.P, wl=[], R={d1:d1,d2:d2,sales:0,costX:0,cash:0,upi:0,card:0,bank:0,other:0,cost:0,profit:0,lines:[],exp:0,expBy:{},expList:[],dead:0,deadQty:0,deadList:[],bought:0,wage:0,wagePaid:0,days:{},sb:{},xd:{},xsb:{},pd:{},psb:{},credit:0,recv:0,recvCash:0,recvUpi:0,recvCard:0,recvBank:0,supPaid:0,gst:{},gstOut:0,gstIn:0};
  /* GST tally: prices and purchase rates are taken as GST-INCLUSIVE; a record carries the rate it was made with (gr) */
  function G(rt){ return R.gst[rt]||(R.gst[rt]={rate:+rt,outBase:0,outTax:0,inBase:0,inTax:0}); }
  M.live.forEach(function(r){
   if(!inRange(r.d,d1,d2)) return;
   var x=r.x||{}, p=P[x.p];
   if(r.k==="s"){
    var tot=(+x.q||0)*(+x.pr||0), cost=(+x.q||0)*unitCost(x,P), costX=(+x.q||0)*unitCostX(x,P);
    R.sales+=tot; R.cost+=cost; R.costX+=costX;
    var pp=payParts(x,tot); Object.keys(pp).forEach(function(m){ var v=pp[m]; if(m==="U") R.upi+=v; else if(m==="D") R.card+=v; else if(m==="B") R.bank+=v; else if(m==="O") R.other+=v; else if(m==="K") R.credit+=v; else R.cash+=v; });
    if(+x.gr>0){ var tx=tot*x.gr/(100+ +x.gr), g=G(x.gr); g.outBase+=tot-tx; g.outTax+=tx; R.gstOut+=tx; }
    R.lines.push({r:r,p:p,tot:tot,cost:cost,costX:costX});
    R.days[r.d]=(R.days[r.d]||0)+tot;
    if(x.sb){ var sbd=R.sb[x.sb]||(R.sb[x.sb]={}); sbd[r.d]=(sbd[r.d]||0)+tot; }   /* sold by (staff id) */
    /* what a share-of-sales wage is worked out on: the money the shop really keeps - sales WITHOUT GST (xd / xsb), or the profit without GST (pd / psb). GST is never commissioned. */
    var tx2=+x.gr>0?tot*x.gr/(100+ +x.gr):0, lp=tot-tx2-costX;
    R.xd[r.d]=(R.xd[r.d]||0)+tot-tx2; R.pd[r.d]=(R.pd[r.d]||0)+lp;
    if(x.sb){ var xb=R.xsb[x.sb]||(R.xsb[x.sb]={}), pb=R.psb[x.sb]||(R.psb[x.sb]={}); xb[r.d]=(xb[r.d]||0)+tot-tx2; pb[r.d]=(pb[r.d]||0)+lp; }
   }else if(r.k==="e"){
    var a=+x.a||0; R.exp+=a; R.expBy[x.c||"Other"]=(R.expBy[x.c||"Other"]||0)+a; R.expList.push(r);
    if(x.c==="Wage"){ R.wagePaid+=a; wl.push({w:x.w||"",t:x.t||"",a:a,d:r.d,st:+x.st===1}); }
   }else if(r.k==="m"){
    var c=(+x.q||0)*(p?p.avg:0); R.dead+=c; R.deadQty+=+x.q||0; R.deadList.push({r:r,p:p,cost:c});
   }else if(r.k==="b"){
    R.bought+=bAmt(x);
    if(+x.gr>0){ var am=bAmt(x), tp=am*x.gr/(100+ +x.gr), gi=G(x.gr); gi.inBase+=am-tp; gi.inTax+=tp; R.gstIn+=tp; }
   }else if(r.k==="o"&&x.t==="rc"){
    var rv=+x.a||0; R.recv+=rv; if(x.pm==="U") R.recvUpi+=rv; else if(x.pm==="D") R.recvCard+=rv; else if(x.pm==="B") R.recvBank+=rv; else R.recvCash+=rv;
   }else if(r.k==="o"&&x.t==="sp"){
    R.supPaid+=+x.a||0;
   }
  });
  /* profit WITHOUT GST: the GST collected on sales belongs to the government and the GST paid on purchases is claimed back, so neither is profit or cost
     (with no GST in the book gstOut = 0 and costX = cost, so nothing changes) */
  R.profit=R.sales-R.gstOut-R.costX; R.net=R.profit-R.exp-R.dead;
  /* wages per person: salary share + (Rs. per full Rs.100 of the shop's sales on the days the person was there); payments carry the person's id (w) */
  R.staff=[]; R.wagePct=0; R.wageSal=0; R.wageOther=0;
  if(wageOn()){
   var SL=staff(), byId={}; SL.forEach(function(p){ byId[p.id]=p; });
   /* "paid on the counted cash" (owner 2026-11-28): a wage payment saved with st:1 IS that person's share-of-sales wage for its day - the share is
      not worked out again from the recorded sales of that day, so a counted cash a little below / above the book leaves nothing "still to pay" for that day.
      Days without such a payment are worked out from the sales as before; the monthly salary part never changes. */
   var SET={}; wl.forEach(function(w){ if(w.st&&w.w){ var m=SET[w.w]||(SET[w.w]={}); m[w.d]=(m[w.d]||0)+w.a; } });
   R.staff=SL.map(function(p){
    var inR=function(d){ return (!p.s||d>=p.s)&&(!p.e||d<=p.e); }, shopSold=0, own=0, pf=p.m==="pf", ST=SET[p.id]||{}, setAmt=0, setDays=0;
    var DAYS=pf?R.pd:R.xd, MINE=(pf?R.psb:R.xsb)[p.id]||{};   /* sales without GST, or profit without GST - per person's choice (m) */
    Object.keys(ST).forEach(function(d){ if(inR(d)){ setAmt+=ST[d]; setDays++; } });
    Object.keys(DAYS).forEach(function(d){ if(inR(d)&&ST[d]==null) shopSold+=DAYS[d]; });
    Object.keys(MINE).forEach(function(d){ if(inR(d)&&ST[d]==null) own+=MINE[d]; });
    var base=Math.max(0,p.b==="own"?own:shopSold), pct=Math.floor(base/100)*p.pc+setAmt, sal=salaryFor(p.sal,d1,d2,p.s,p.e);   /* share of the whole shop, or only what this person sold (b:"own") */
    return {id:p.id,n:p.n,sal:sal,pct:pct,due:sal+pct,paid:0,left:0,pc:p.pc,msal:p.sal,own:own,b:p.b,m:p.m||"",cdays:setDays,camt:setAmt};
   });
   wl.forEach(function(w){
    var t=null; R.staff.forEach(function(p){ if(w.w&&p.id===w.w) t=p; });
    if(!t&&!w.w) R.staff.forEach(function(p){ if(p.id==="w0"||(nm(p.n)&&nm(p.n)===nm(w.t))) t=t||p; });
    if(t) t.paid+=w.a; else R.wageOther+=w.a;
   });
   R.staff.forEach(function(p){ p.left=Math.max(0,p.due-p.paid); R.wagePct+=p.pct; R.wageSal+=p.sal; });
  }
  R.wage=R.wagePct+R.wageSal;
  return R;
 }
 /* credit given to customers and dues to suppliers (open balances, all dates) */
 function ledger(){
  var M=calc(), C={}, Q={};
  function ent(B,name){ var n=String(name||"").replace(/\s+/g," ").trim(), k=nm(n)||"-"; var e=B[k]||(B[k]={k:k,n:n||"?",owed:0,last:"",rows:[]}); if(n) e.n=n; return e; }
  function put(e,r,v){ e.owed+=v; e.rows.push(r); if(r.d>e.last) e.last=r.d; }
  M.live.forEach(function(r){
   var x=r.x||{};
   if(r.k==="s"&&payParts(x,(+x.q||0)*(+x.pr||0)).K>0) put(ent(C,x.cu),r,payParts(x,(+x.q||0)*(+x.pr||0)).K);
   else if(r.k==="o"&&x.t==="rc") put(ent(C,x.cu),r,-(+x.a||0));
   else if(r.k==="b"&&(+x.cr>0)) put(ent(Q,x.su),r,+x.cr);
   else if(r.k==="o"&&x.t==="sp") put(ent(Q,x.su),r,-(+x.a||0));
  });
  function list(B){ var L=Object.keys(B).map(function(k){ var e=B[k]; e.owed=r2(e.owed); return e; }); L.sort(function(a,b){ return (b.owed>0.004)-(a.owed>0.004)||b.owed-a.owed||(a.n<b.n?-1:1); }); return L; }
  var cust=list(C), sup=list(Q);
  function sum(L){ return r2(L.reduce(function(s,e){ return s+(e.owed>0?e.owed:0); },0)); }
  return {cust:cust,sup:sup,custTotal:sum(cust),supTotal:sum(sup)};
 }
 function stockValue(){ var t=0; products().forEach(function(p){ t+=p.value; }); return t; }
 function topSellers(n,days){
  var M=calc(), from=addDays(today(),-(days||45)), c={};
  M.live.forEach(function(r){ if(r.k==="s"&&r.d>=from&&r.x.p) c[r.x.p]=(c[r.x.p]||0)+1; });
  return Object.keys(c).sort(function(a,b){ return c[b]-c[a]; }).slice(0,n||8).map(function(i){ return M.P[i]; }).filter(function(p){ return p&&!p.off; });
 }

 /* ---------- product helpers ---------- */
 /* a new product record must carry its own id as product id BEFORE it is sent */
 function newProduct(x){
  guard();
  var id=uid();
  var r={id:id,k:"p",d:today(),ts:new Date().toISOString(),x:Object.assign({},x,{i:id})};
  S.recs[id]=r; S.q.push(id); changed(); later();
  return prod(id);
 }
 /* ADMIN TEST PAGES (tc-demo.js): switch to a separate dummy book "demo-<type>" (key = "" goes back to the real book). The real book is written to the phone first, a dummy book is never synced. wipe = start the dummy book empty again. */
 function setDemo(key,wipe){
  clearTimeout(saveT);
  try{ if(userKey) localStorage.setItem(LSK+":"+userKey,JSON.stringify({recs:S.recs,q:S.q,cur:S.cur,cfg:S.cfg})); }catch(e){}
  window.__tcShopDemoKey=key||"";
  if(key&&wipe){ try{ localStorage.removeItem(LSK+":"+key); }catch(e){} }
  load();
  listeners.forEach(function(f){ try{ f(); }catch(e){} });
  if(!key) later(500);
 }
 function onChange(f){ listeners.push(f); }
 function offChange(f){ listeners=listeners.filter(function(g){ return g!==f; }); }

 load();
 window.__tcShop={bAmt:bAmt,setDemo:setDemo,add:add,addMany:addMany,cancel:cancel,replace:replace,setCfg:setCfg,cfg:cfg,kind:kind,wageOn:wageOn,wageRate:wageRate,wageSal:wageSal,staff:staff,setStaff:setStaff,calc:calc,products:products,prod:prod,findName:findName,search:search,categories:categories,catName:catName,suppliers:suppliers,
  pay:payParts,report:report,stockValue:stockValue,topSellers:topSellers,unitCost:unitCost,usage:usage,ledger:ledger,newProduct:newProduct,saveProduct:function(x){ return add("p",Object.assign({},(x.i&&prod(x.i)?prod(x.i).raw:{}),x)); },
  isStaff:function(){ return !!stf(); },role:function(){ var s=stf(); return s?s.role:"owner"; },staffInfo:stf,
  sync:sync,later:later,status:status,onChange:onChange,offChange:offChange,reload:load,
  H:{today:today,addDays:addDays,nm:nm,r2:r2,money:money,qty:qty,uid:uid,pad:pad},CATS:CATS,
  _S:function(){ return S; }};
})();

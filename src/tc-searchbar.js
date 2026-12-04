/* ============================================================================
   tc-searchbar.js - SEARCH BAR FIXED UNDER THE HEADER ON EVERY PAGE (2026-12-04, loaded by tc-regdocs.js)
   Owner (screenshot of his own Home with the strip under the header marked): "keep the Local Directory search and the Nearby Vehicle
   search fixed here on every page - the customer page has them on top, but on the business pages they are far down. Business owners
   are someone else's customers too. Fixed, so it stays when the page scrolls and the page goes in under it."
   - One slim row right under the top header, sticky (top = the header's height, measured), on every page for anyone logged in:
     [Nearby vehicle] [Local directory] [Available now]  -> tcOpenTripRequest() / tcOpenDirectory() / view('activeboard').
   - On the customer Home the same three already exist (tc-custhome.js rows #tcTripReq and #tcChRow): they are only HIDDEN with CSS while
     the bar is shown (still in the page - other scripts find the customer Home by its activeboard button).
   - Not shown on the login page (no user) or while the App PIN lock is up. Nothing else on any page is changed.
   ========================================================================== */
(function(){
"use strict";
if(window.__tcSearchBar) return; window.__tcSearchBar=1;
var B=function(en,ml){ try{ return typeof tcBl==="function"?tcBl(en,ml):en; }catch(e){ return en; } };
var $=function(id){ return document.getElementById(id); };
function user(){ try{ return JSON.parse(localStorage.getItem("tc_user")||"null"); }catch(e){ return null; } }

var css=document.createElement("style");
css.textContent=
 "#tcSearchBar{position:sticky;z-index:19;display:flex;gap:6px;padding:7px 10px;background:#eef3f7;border-bottom:1px solid #d9e3ea;box-shadow:0 2px 6px rgba(8,43,73,.08)}"+
 "#tcSearchBar button{flex:1;min-width:0;margin:0;padding:6px 4px;min-height:42px;border-radius:12px;font-size:12.5px;font-weight:700;line-height:1.18;white-space:normal;overflow:hidden;border:1px solid #c9d6df;background:#fff;color:#0b4f5a}"+
 "#tcSearchBar button.tcSbGold{background:linear-gradient(135deg,#b8860b,#e0a526);color:#fff;border-color:#e0a526}"+
 "#tcSearchBar button.tcSbTeal{background:#0b4f5a;color:#fff;border-color:#0b4f5a}"+
 "#tcSearchBar button.tcSbOn{box-shadow:0 0 0 2px #fff,0 0 0 4px #0b4f5a;position:relative}"+
 "#tcSearchBar button[data-k=now].tcSbOn{background:#e3f4ea;border-color:#2e8b57;color:#1c6b2c;box-shadow:0 0 0 2px #fff,0 0 0 4px #2e8b57}"+
 "#tcSearchBar button.tcSbOn::after{content:'';position:absolute;left:30%;right:30%;bottom:3px;height:3px;border-radius:2px;background:currentColor;opacity:.85}"+
 "body.tcSbOn #tcCH #tcTripReq,body.tcSbOn #tcCH #tcChRow{display:none!important}";
document.head.appendChild(css);

function want(){
 var u=user(); if(!u||!u.mobile) return false;
 if($("tcPinOverlay")) return false;   /* App PIN lock is up */
 return true;
}
function build(){
 var b=document.createElement("div"); b.id="tcSearchBar";
 b.innerHTML=
  '<button class="tcSbGold" type="button" data-k="trip" title="'+B("Find a taxi, auto or pickup near you - alerts all nearby drivers at once","അടുത്തുള്ള ടാക്സി, ഓട്ടോ, പിക്കപ്പ് - എല്ലാ ഡ്രൈവർമാരെയും ഒരുമിച്ച് അറിയിക്കും")+'">&#128663; '+B("Nearby vehicle","അടുത്തുള്ള വാഹനം")+'</button>'+
  '<button class="tcSbTeal" type="button" data-k="dir" title="'+B("Search shops, workshops, workers, autos ... near you","കടകൾ, വർക്ക്ഷോപ്പുകൾ, തൊഴിലാളികൾ, ഓട്ടോ ... തിരയാം")+'">&#128269; '+B("Local directory","ലോക്കൽ ഡയറക്ടറി")+'</button>'+
  '<button type="button" data-k="now" title="'+B("Vehicles available right now","ഇപ്പോൾ ലഭ്യമായ വാഹനങ്ങൾ")+'">&#128994; '+B("Available now","ഇപ്പോൾ ലഭ്യം")+'</button>';
 b.addEventListener("click",function(ev){
  var t=ev.target.closest("button"); if(!t) return;
  var k=t.getAttribute("data-k");
  try{
   if(k==="trip"){ if(typeof tcOpenTripRequest==="function") tcOpenTripRequest(); else view("activeboard"); }
   else if(k==="dir"){ if(typeof tcOpenDirectory==="function") tcOpenDirectory(); }
   else if(k==="now"){ view("activeboard"); }
  }catch(e){ if(window.console) console.error("tc-searchbar",e); }
 });
 return b;
}
var lang="";
function place(){
 var top=$("topHeader"), bar=$("tcSearchBar");
 if(!top||!want()){ if(bar) bar.remove(); document.body.classList.remove("tcSbOn"); return; }
 var l=(typeof tcLang==="function"?tcLang():"")||"";
 if(bar&&l!==lang){ bar.remove(); bar=null; }   /* the language was switched: draw the words again */
 lang=l;
 if(!bar) bar=build();
 if(bar.previousElementSibling!==top) top.parentNode.insertBefore(bar,top.nextSibling);
 var h=top.offsetHeight||0; if(bar.style.top!==h+"px") bar.style.top=h+"px";
 /* the page that is open is marked (owner 2026-12-04: 'you can not tell which one was tapped') */
 var hs=location.hash, cur=(hs==="#directory"||$("tcDirList"))?"dir":(hs==="#activeboard"?"now":"");
 Array.prototype.forEach.call(bar.querySelectorAll("button"),function(x){ var on=x.getAttribute("data-k")===cur; if(x.classList.contains("tcSbOn")!==on) x.classList.toggle("tcSbOn",on); });
 document.body.classList.add("tcSbOn");
}
function start(){
 var tm=0, later=function(){ clearTimeout(tm); tm=setTimeout(function(){ try{ place(); }catch(e){} },150); };
 try{ var app=$("app"); if(app&&window.MutationObserver) new MutationObserver(later).observe(app,{childList:true}); }catch(e){}
 try{ var top=$("topHeader"); if(top&&window.MutationObserver) new MutationObserver(later).observe(top,{childList:true,subtree:true}); }catch(e){}
 window.addEventListener("resize",later); window.addEventListener("hashchange",later); window.addEventListener("storage",later);
 setInterval(function(){ try{ place(); }catch(e){} },1500);   /* login / logout / PIN lock change without a page event */
 place();
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
})();

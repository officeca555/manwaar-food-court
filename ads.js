/* Manwaar ad space (Vercel build)
   1. Sponsors come from the database (settings/ads), so the mall can add, pause and change them without a new build.
   2. Every slot counts views (seen on screen for 1 second) and taps, per sponsor, per slot, per day (Supabase ad_stats).
   3. #ads  = the mall's ad manager.   #ad=<sponsor>.<key> = a report page to send to each sponsor. */
(function(){
'use strict';
var SB=function(){return window.__mwSB};
var CFG=window.MW_SUPABASE||{};
var SLOTS=[['banner','Top banner','The big slide at the top of every table menu'],['tile','Kitchen tile (now in top banner)','Shown as a slide in the top banner'],['home','Home card','Wide card under the kitchens'],['cart','Tray strip','Inside the tray, before paying'],['track','Order tracking','While guests wait for their food'],['pay','Payment screen','Shown while the payment goes through'],['tv','Ready board','The big TV screen with order numbers']];
var SLOTN={};SLOTS.forEach(function(s){SLOTN[s[0]]=s[1]});
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function slug(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,28)||'ad'}
function rkey(){var a='abcdefghjkmnpqrstuvwxyz23456789',k='';for(var i=0;i<8;i++)k+=a[Math.floor(Math.random()*a.length)];return k}
function today(){var d=new Date(Date.now()+5.5*3600e3);return d.toISOString().slice(0,10)}
function dayAdd(d,n){var x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function fmt(n){return Number(n||0).toLocaleString('en-IN')}
function pct(t,v){return v?((t/v)*100).toFixed(1)+'%':'0%'}

/* ---------- 1. sponsors from the database ---------- */
var AD_PATH='settings/ads',DOC=null;
function apply(doc){if(!doc||!Array.isArray(doc.list))return;DOC=doc;
  var L=doc.list.map(function(a){return Object.assign({},a)});
  if(!L.some(function(a){return a.house}))L.push({k:'you',t:'Your brand here',s:'Reach every table in the food court',c:'Advertise with us',h:'tel:6350651667',house:1});
  window.MW_ADS=L;window.MW_ADS_LOADED=true;
  try{if(!document.querySelector('.mwc,.mwfs,dialog[open]')&&window.__FCD&&window.__FCD.redraw)window.__FCD.redraw()}catch(e){}
  if(ADM.open)admPaint()}
function load(){var sb=SB();if(!sb)return setTimeout(load,300);
  sb.from('docs').select('data').eq('path',AD_PATH).maybeSingle().then(function(r){if(r&&r.data&&r.data.data)apply(r.data.data);else if(ADM.open)admPaint()});
  try{sb.channel('mw-ads').on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'path=eq.'+AD_PATH},function(p){if(p&&p.new&&p.new.data)apply(p.new.data)}).subscribe()}catch(e){}}
function saveAds(list){var sb=SB();var doc={list:list,at:Date.now()};apply(doc);
  return sb.from('docs').upsert({path:AD_PATH,col:'settings',id:'ads',data:doc,updated_at:new Date().toISOString()})}
function defaults(){return (window.MW_ADS||[]).filter(function(a){return !a.house}).map(function(a){return {k:a.k,t:a.t,s:a.s,c:a.c,h:a.h||'',img:a.img||'',slots:(a.slots||['banner','home','cart','track','pay','tv']).slice(),on:true,key:rkey(),from:'',until:'',noText:a.noText?1:0}})}

/* ---------- 2. counting views and taps ---------- */
function hit(ad,slot,kind){if(!ad||!slot||!CFG.url||/^#(ads|ad=)/.test(location.hash))return;
  try{fetch(CFG.url+'/rest/v1/rpc/ad_hit',{method:'POST',keepalive:true,headers:{apikey:CFG.key,Authorization:'Bearer '+CFG.key,'Content-Type':'application/json'},body:JSON.stringify({p_ad:String(ad).slice(0,40),p_slot:slot,p_kind:kind})}).catch(function(){})}catch(e){}}
var seenSince={},lastView={};
function visible(el){if(!el.isConnected)return false;var r=el.getBoundingClientRect();if(r.width<20||r.height<20)return false;
  var vh=innerHeight,vw=innerWidth;var h=Math.min(r.bottom,vh)-Math.max(r.top,0),w=Math.min(r.right,vw)-Math.max(r.left,0);if(h<=0||w<=0||(h*w)/(r.width*r.height)<.5)return false;
  if(el.classList.contains('mwsl')&&!el.classList.contains('on'))return false;
  var cs=getComputedStyle(el);if(cs.visibility==='hidden'||+cs.opacity<.3)return false;
  var ov=document.querySelector('.mwc,.mwfs[open],.mwpay');if(ov&&!ov.contains(el))return false;return true}
setInterval(function(){if(document.visibilityState!=='visible')return;var now=Date.now(),on={};
  document.querySelectorAll('[data-adk][data-ads]').forEach(function(el){var id=el.dataset.adk+'|'+el.dataset.ads;if(!visible(el))return;on[id]=1;
    if(!seenSince[id])seenSince[id]=now;else if(now-seenSince[id]>=1000&&(!lastView[id]||now-lastView[id]>60000)){lastView[id]=now;hit(el.dataset.adk,el.dataset.ads,'view')}});
  Object.keys(seenSince).forEach(function(k){if(!on[k])delete seenSince[k]})},500);
document.addEventListener('click',function(e){var el=e.target.closest&&e.target.closest('[data-adk][data-ads]');if(el)hit(el.dataset.adk,el.dataset.ads,'tap')},true);

/* ---------- 3. pages: #ads (manager) and #ad=<k>.<key> (sponsor report) ---------- */
var css=document.createElement('style');css.textContent=[
'.adw{position:fixed;inset:0;z-index:9600;overflow:auto;background:#F7F2E9;color:#2A1A14;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}',
'.adw *{box-sizing:border-box}.adw a{color:inherit}',
'.ad-in{max-width:1080px;margin:0 auto;padding:24px 18px 80px}',
'.ad-top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px}',
'.ad-kick{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#A8873C;font-weight:700}',
'.ad-top h1{margin:4px 0 0;font:700 30px/1.1 Georgia,"Times New Roman",serif;color:#6E1324}',
'.ad-top p{margin:6px 0 0;color:#6B5A4E;font-size:14px}',
'.ad-btn{height:42px;padding:0 16px;border-radius:12px;border:1.5px solid #E2D3B6;background:#fff;color:#6E1324;font-weight:700;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none}',
'.ad-btn.pri{background:#6E1324;border-color:#6E1324;color:#fff}.ad-btn.sm{height:34px;padding:0 12px;font-size:13px;border-radius:10px}.ad-btn.dan{color:#B42318}',
'.ad-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:0 0 18px}@media(max-width:720px){.ad-kpis{grid-template-columns:repeat(2,1fr)}}',
'.ad-kpi{background:#fff;border:1px solid #EADFC9;border-radius:18px;padding:14px 16px}.ad-kpi small{display:block;font-size:12px;color:#8A7563;font-weight:600}.ad-kpi b{display:block;font:700 26px/1.2 Georgia,serif;color:#2A1A14;margin-top:4px}.ad-kpi em{font-style:normal;font-size:12px;color:#8A7563}',
'.ad-sec{margin:22px 0 10px;display:flex;justify-content:space-between;align-items:center;gap:10px}.ad-sec h2{margin:0;font:700 19px Georgia,serif;color:#2A1A14}.ad-sec span{font-size:12.5px;color:#8A7563}',
'.ad-list{display:grid;gap:12px}',
'.ad-card{display:grid;grid-template-columns:120px 1fr auto;gap:14px;align-items:center;background:#fff;border:1px solid #EADFC9;border-radius:18px;padding:12px}@media(max-width:720px){.ad-card{grid-template-columns:84px 1fr}.ad-card .ad-acts{grid-column:1/-1}}',
'.ad-card.off{opacity:.6}',
'.ad-img{width:100%;aspect-ratio:4/3;border-radius:12px;background:#F1E8D6 center/cover no-repeat;display:grid;place-items:center;font-size:28px}',
'.ad-nm b{display:block;font-size:16px}.ad-nm small{display:block;font-size:13px;color:#6B5A4E;margin-top:2px}',
'.ad-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.ad-chip{font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;background:#F6EEDD;color:#6E1324}',
'.ad-st{display:flex;gap:14px;margin-top:8px;font-size:12.5px;color:#6B5A4E}.ad-st b{color:#2A1A14;font-size:14px}',
'.ad-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
'.ad-tg{width:46px;height:28px;border-radius:999px;border:0;background:#D6CBB8;position:relative;cursor:pointer;flex:none}.ad-tg:after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:.2s}.ad-tg[aria-pressed="true"]{background:#1E7A4C}.ad-tg[aria-pressed="true"]:after{left:21px}',
'.ad-slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}',
'.ad-slot{background:#fff;border:1px solid #EADFC9;border-radius:16px;padding:12px 14px}.ad-slot b{display:block;font-size:14px}.ad-slot small{display:block;font-size:12px;color:#8A7563;margin:2px 0 6px}.ad-slot span{font-size:12.5px;color:#6E1324;font-weight:700}',
'.ad-ov{position:fixed;inset:0;z-index:9700;background:rgba(30,12,16,.5);display:flex;align-items:flex-end;justify-content:center}@media(min-width:700px){.ad-ov{align-items:center}}',
'.ad-form{width:100%;max-width:560px;max-height:92vh;overflow:auto;background:#FBF7EF;border-radius:22px 22px 0 0;padding:20px}@media(min-width:700px){.ad-form{border-radius:22px}}',
'.ad-form h3{margin:0 0 12px;font:700 22px Georgia,serif;color:#6E1324}',
'.ad-f{display:grid;gap:4px;margin-bottom:12px}.ad-f label{font-size:12.5px;font-weight:700;color:#6B5A4E}.ad-f input,.ad-f select{height:44px;border-radius:12px;border:1.5px solid #E2D3B6;background:#fff;padding:0 12px;font-size:15px;color:#2A1A14;width:100%}',
'.ad-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
'.ad-ck{display:flex;flex-wrap:wrap;gap:6px}.ad-ck label{display:flex;align-items:center;gap:6px;padding:7px 10px;border-radius:999px;border:1.5px solid #E2D3B6;background:#fff;font-size:13px;font-weight:600;cursor:pointer}.ad-ck input{accent-color:#6E1324}',
'.ad-prev{height:120px;border-radius:14px;background:#F1E8D6 center/cover no-repeat;margin-bottom:12px;display:grid;place-items:center;color:#8A7563;font-size:13px}',
'.ad-pick{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.ad-pick button{width:56px;height:42px;border-radius:8px;border:1.5px solid #E2D3B6;background:#fff center/cover no-repeat;cursor:pointer}',
'.ad-ft{display:flex;gap:10px;justify-content:flex-end;margin-top:6px}',
'.ad-note{font-size:12.5px;color:#8A7563;margin:6px 0 0}',
'.ad-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9800;background:#2A1A14;color:#fff;padding:10px 16px;border-radius:999px;font-size:13.5px;font-weight:600}',
'.rp-hero{background:linear-gradient(135deg,#6E1324,#4A0A16);color:#FFF3DA;border-radius:24px;padding:24px;display:grid;grid-template-columns:auto 1fr;gap:18px;align-items:center}.rp-hero .ad-img{width:110px}.rp-hero h1{margin:4px 0 0;font:700 28px Georgia,serif;color:#fff}.rp-hero p{margin:4px 0 0;color:#F1E3D3;font-size:14px}.rp-hero .ad-kick{color:#F3D58C}',
'.rp-per{display:flex;gap:6px;margin:18px 0 12px}.rp-per button{height:36px;padding:0 14px;border-radius:999px;border:1.5px solid #E2D3B6;background:#fff;font-weight:700;color:#6E1324;cursor:pointer}.rp-per button[aria-pressed="true"]{background:#6E1324;border-color:#6E1324;color:#fff}',
'.rp-chart{background:#fff;border:1px solid #EADFC9;border-radius:18px;padding:16px}.rp-chart svg{width:100%;height:auto;display:block}',
'.rp-leg{display:flex;gap:14px;font-size:12.5px;color:#6B5A4E;margin-bottom:8px}.rp-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}',
'.rp-tab{width:100%;border-collapse:collapse;background:#fff;border:1px solid #EADFC9;border-radius:18px;overflow:hidden}.rp-tab th,.rp-tab td{padding:11px 14px;text-align:left;font-size:13.5px;border-bottom:1px solid #F1E8D6}.rp-tab th{font-size:12px;color:#8A7563;font-weight:700;background:#FBF7EF}.rp-tab td.n{text-align:right;font-variant-numeric:tabular-nums}.rp-tab th.n{text-align:right}',
'.rp-foot{margin-top:22px;text-align:center;font-size:12.5px;color:#8A7563}'
].join('\n');document.head.appendChild(css);

var ADM={open:false,stats:[],range:7},wrap=null;
function toast(t){var d=document.createElement('div');d.className='ad-toast';d.textContent=t;document.body.appendChild(d);setTimeout(function(){d.remove()},2200)}
function closePage(){if(wrap){wrap.remove();wrap=null}ADM.open=false;document.documentElement.style.overflow=''}
function openWrap(){if(!wrap){wrap=document.createElement('div');wrap.className='adw';document.body.appendChild(wrap)}document.documentElement.style.overflow='hidden';return wrap}
function fetchStats(ad,from){var sb=SB();if(!sb)return Promise.resolve([]);var q=sb.from('ad_stats').select('ad,slot,day,views,taps').gte('day',from);if(ad)q=q.eq('ad',ad);return q.limit(5000).then(function(r){return (r&&r.data)||[]}).catch(function(){return []})}
function sum(rows,f){var o={views:0,taps:0};rows.forEach(function(r){if(!f||f(r)){o.views+=+r.views||0;o.taps+=+r.taps||0}});return o}
function list(){return DOC&&Array.isArray(DOC.list)?DOC.list:defaults()}
function linkOf(a){var h=a.h||'';if(/^tel:/.test(h))return 'Call '+h.slice(4);if(/wa\.me/.test(h))return 'WhatsApp';if(/^https?:/.test(h))return h.replace(/^https?:\/\//,'').slice(0,30);return 'No link'}

function admPaint(){var w=openWrap();var L=list(),from=dayAdd(today(),-(ADM.range-1));var S=ADM.stats.filter(function(r){return r.day>=from});
  var t=sum(S),td=sum(S,function(r){return r.day===today()});
  var bySlot={};SLOTS.forEach(function(s){bySlot[s[0]]=sum(S,function(r){return r.slot===s[0]})});
  w.innerHTML='<div class="ad-in"><div class="ad-top"><div><div class="ad-kick">Manwaar · Nexus Celebration Mall food court</div><h1>Ad space</h1><p>Sponsors on every table menu, the tray, order tracking and the TV board. Views count when an ad is on screen for 1 second.</p></div>'+
   '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="ad-btn" data-adback>← Back to food court</button><button class="ad-btn pri" data-adnew>+ Add sponsor</button></div></div>'+
   '<div class="rp-per">'+[[1,'Today'],[7,'7 days'],[30,'30 days']].map(function(p){return '<button data-adrange="'+p[0]+'" aria-pressed="'+(ADM.range===p[0])+'">'+p[1]+'</button>'}).join('')+'</div>'+
   '<div class="ad-kpis"><div class="ad-kpi"><small>Views</small><b>'+fmt(t.views)+'</b><em>today '+fmt(td.views)+'</em></div><div class="ad-kpi"><small>Taps</small><b>'+fmt(t.taps)+'</b><em>today '+fmt(td.taps)+'</em></div><div class="ad-kpi"><small>Tap rate</small><b>'+pct(t.taps,t.views)+'</b><em>taps ÷ views</em></div><div class="ad-kpi"><small>Live sponsors</small><b>'+L.filter(function(a){return window.mwAdLive(a,(a.slots||[])[0]||'home')}).length+'</b><em>of '+L.length+'</em></div></div>'+
   '<div class="ad-sec"><h2>Sponsors</h2><span>Tap “Report” to copy a link you can send to each sponsor</span></div><div class="ad-list">'+
   (L.length?L.map(function(a,i){var st=sum(S,function(r){return r.ad===a.k});var live=window.mwAdLive(a,(a.slots||[])[0]||'home');
     return '<div class="ad-card'+(live?'':' off')+'"><div class="ad-img" style="'+(a.img?"background-image:url('"+esc(a.img)+"')":'')+'">'+(a.img?'':'📣')+'</div>'+
      '<div class="ad-nm"><b>'+esc(a.t)+'</b><small>'+esc(a.s||'')+' · '+esc(linkOf(a))+(a.until?' · ends '+esc(a.until):'')+'</small><div class="ad-chips">'+(a.slots||[]).map(function(s){return '<span class="ad-chip">'+esc(SLOTN[s]||s)+'</span>'}).join('')+'</div>'+
      '<div class="ad-st"><span><b>'+fmt(st.views)+'</b> views</span><span><b>'+fmt(st.taps)+'</b> taps</span><span><b>'+pct(st.taps,st.views)+'</b> tap rate</span></div></div>'+
      '<div class="ad-acts"><button class="ad-tg" data-adon="'+i+'" aria-pressed="'+(a.on!==false)+'" aria-label="'+(a.on!==false?'Pause':'Turn on')+' '+esc(a.t)+'"></button><button class="ad-btn sm" data-adedit="'+i+'">Edit</button><button class="ad-btn sm" data-adrep="'+i+'">Report</button><button class="ad-btn sm dan" data-addel="'+i+'">Remove</button></div></div>'}).join(''):'<p class="ad-note">No sponsors yet. Add your first one.</p>')+'</div>'+
   '<div class="ad-sec"><h2>Slots</h2><span>Where ads appear · last '+(ADM.range===1?'day':ADM.range+' days')+'</span></div><div class="ad-slots">'+
   SLOTS.map(function(s){var v=bySlot[s[0]];return '<div class="ad-slot"><b>'+s[1]+'</b><small>'+s[2]+'</small><span>'+fmt(v.views)+' views · '+fmt(v.taps)+' taps</span></div>'}).join('')+'</div>'+
   '<p class="ad-note" style="margin-top:18px">The house ad “Your brand here” fills any slot with no sponsor, so the space always sells itself.</p></div>'}
function openAdmin(){ADM.open=true;admPaint();fetchStats(null,dayAdd(today(),-29)).then(function(r){ADM.stats=r;if(ADM.open)admPaint()})}

function form(i){var L=list(),a=i==null?{k:'',t:'',s:'',c:'Know more',h:'',img:'',slots:['banner','home','cart','track'],on:true,from:'',until:''}:L[i];
  var lt=/^tel:/.test(a.h)?'tel':/wa\.me/.test(a.h)?'wa':/^https?:/.test(a.h)?'web':'none',lv=lt==='tel'?a.h.slice(4):lt==='wa'?(a.h.match(/wa\.me\/(\d+)/)||[])[1]||'':lt==='web'?a.h:'';
  var ov=document.createElement('div');ov.className='ad-ov';var IMGS=['img/t/ad-ysc.webp','img/t/ad-byv.webp','img/t/ad-ncm.webp','img/t/mw-pizza.webp'];
  ov.innerHTML='<form class="ad-form" novalidate><h3>'+(i==null?'Add a sponsor':'Edit sponsor')+'</h3>'+
   '<div class="ad-prev" id="adPrev" style="'+(a.img?"background-image:url('"+esc(a.img)+"')":'')+'">'+(a.img?'':'Picture preview')+'</div>'+
   '<div class="ad-f"><label for="adT">Sponsor name</label><input id="adT" required maxlength="40" value="'+esc(a.t)+'" placeholder="e.g. Lakecity Gym"></div>'+
   '<div class="ad-f"><label for="adS">One line about the offer</label><input id="adS" maxlength="70" value="'+esc(a.s)+'" placeholder="e.g. 20% off your first month"></div>'+
   '<div class="ad-row"><div class="ad-f"><label for="adC">Button text</label><input id="adC" maxlength="20" value="'+esc(a.c)+'"></div>'+
   '<div class="ad-f"><label for="adLt">When tapped</label><select id="adLt"><option value="tel"'+(lt==='tel'?' selected':'')+'>Call a number</option><option value="wa"'+(lt==='wa'?' selected':'')+'>Open WhatsApp</option><option value="web"'+(lt==='web'?' selected':'')+'>Open a website</option><option value="none"'+(lt==='none'?' selected':'')+'>Nothing</option></select></div></div>'+
   '<div class="ad-f"><label for="adL">Number or website</label><input id="adL" value="'+esc(lv)+'" placeholder="98xxxxxxxx or https://…"></div>'+
   '<div class="ad-f"><label for="adI">Picture link (wide picture works best)</label><input id="adI" value="'+esc(a.img)+'" placeholder="https://… .jpg / .png / .webp"><div class="ad-pick">'+IMGS.map(function(u){return '<button type="button" data-adpick="'+u+'" style="background-image:url(\''+u+'\')" aria-label="Use this picture"></button>'}).join('')+'</div></div>'+
   '<div class="ad-f"><label>Show it in</label><div class="ad-ck">'+SLOTS.map(function(s){return '<label><input type="checkbox" value="'+s[0]+'"'+((a.slots||[]).indexOf(s[0])>=0?' checked':'')+'>'+s[1]+'</label>'}).join('')+'</div></div>'+
   '<div class="ad-row"><div class="ad-f"><label for="adFr">Starts</label><input id="adFr" type="date" value="'+esc(a.from||'')+'"></div><div class="ad-f"><label for="adUn">Ends</label><input id="adUn" type="date" value="'+esc(a.until||'')+'"></div></div>'+
   '<p class="ad-note" id="adErr" role="alert"></p><div class="ad-ft"><button type="button" class="ad-btn" data-adcancel>Cancel</button><button type="submit" class="ad-btn pri">Save</button></div></form>';
  document.body.appendChild(ov);setTimeout(function(){var x=ov.querySelector('#adT');x&&x.focus()},50);
  function prev(){var u=ov.querySelector('#adI').value.trim(),p=ov.querySelector('#adPrev');p.style.backgroundImage=u?"url('"+u.replace(/'/g,'')+"')":'';p.textContent=u?'':'Picture preview'}
  ov.querySelector('#adI').addEventListener('input',prev);
  ov.addEventListener('click',function(e){if(e.target===ov||e.target.closest('[data-adcancel]')){ov.remove();return}var p=e.target.closest('[data-adpick]');if(p){ov.querySelector('#adI').value=p.dataset.adpick;prev()}});
  ov.querySelector('form').addEventListener('submit',function(e){e.preventDefault();var g=function(id){return ov.querySelector(id).value.trim()};
    var t=g('#adT'),err=ov.querySelector('#adErr');if(!t){err.textContent='Add the sponsor name.';return}
    var tp=g('#adLt'),v=g('#adL'),h='';if(tp==='tel'){var d=v.replace(/\D/g,'');if(d.length<10){err.textContent='Add a 10-digit phone number.';return}h='tel:'+d.slice(-10)}
    else if(tp==='wa'){var d2=v.replace(/\D/g,'');if(d2.length<10){err.textContent='Add the WhatsApp number.';return}h='https://wa.me/'+(d2.length===10?'91'+d2:d2)}
    else if(tp==='web'){if(!/^https?:\/\/[^\s.]+\.[^\s]+/.test(v)){err.textContent='Add a website starting with https://';return}h=v}
    var img=g('#adI');if(img&&!/^(https?:\/\/|img\/)/.test(img)){err.textContent='The picture link should start with https://';return}
    var slots=[].slice.call(ov.querySelectorAll('.ad-ck input:checked')).map(function(x){return x.value});if(!slots.length){err.textContent='Pick at least one place to show it.';return}
    if((slots.indexOf('banner')>=0||slots.indexOf('tile')>=0)&&!img){err.textContent='The top banner and kitchen tile need a picture.';return}
    var L2=list().slice(),k=i==null?slug(t):L2[i].k;if(i==null){var base=k,n=2;while(L2.some(function(x){return x.k===k}))k=base+'-'+(n++)}
    var o=Object.assign({},i==null?{key:rkey(),on:true}:L2[i],{k:k,t:t,s:g('#adS'),c:g('#adC')||'Know more',h:h,img:img,slots:slots,from:g('#adFr'),until:g('#adUn')});
    if(i==null)L2.unshift(o);else L2[i]=o;
    saveAds(L2).then(function(r){if(r&&r.error){err.textContent='Could not save. Check the internet and try again.';return}ov.remove();toast(i==null?'Sponsor added · live on every table':'Saved · tables update in a few seconds')})})}

document.addEventListener('click',function(e){if(!wrap||!wrap.contains(e.target))return;var b=e.target.closest('button');if(!b)return;var d=b.dataset;
  if('adback' in d){closePage();history.replaceState(null,'',location.pathname.replace(/\/ads.*$/,'/')+(location.search||''));if(location.hash)location.hash='';return}
  if('adnew' in d){form(null);return}
  if(d.adedit!=null){form(+d.adedit);return}
  if(d.adrange){ADM.range=+d.adrange;admPaint();return}
  if(d.adon!=null){var L=list().slice(),a=Object.assign({},L[+d.adon]);a.on=a.on===false;L[+d.adon]=a;saveAds(L).then(function(){toast(a.on?a.t+' is live':a.t+' paused')});return}
  if(d.addel!=null){var L3=list().slice(),x=L3[+d.addel];if(!confirm('Remove '+x.t+' from every table? Its numbers stay in the report.'))return;L3.splice(+d.addel,1);saveAds(L3).then(function(){toast(x.t+' removed')});return}
  if(d.adrep!=null){var L4=list().slice(),y=L4[+d.adrep];if(!y.key){y=Object.assign({},y,{key:rkey()});L4[+d.adrep]=y;saveAds(L4)}
    var url=location.origin+'/ad/'+y.k+'/'+y.key;try{navigator.clipboard.writeText(url).then(function(){toast('Report link copied · send it to '+y.t)},function(){prompt('Copy this report link',url)})}catch(_){prompt('Copy this report link',url)}return}
  if(d.rprange){ADM.range=+d.rprange;repPaint();return}
});

/* sponsor report */
var REP={k:'',key:'',a:null,rows:[]};
function chart(rows,days){var W=640,H=200,pad=28,from=dayAdd(today(),-(days-1)),D=[];for(var i=0;i<days;i++)D.push(dayAdd(from,i));
  var V=D.map(function(d){return sum(rows,function(r){return r.day===d})});var mx=Math.max(4,Math.max.apply(null,V.map(function(v){return v.views})));
  var bw=(W-pad*2)/days;var bars=V.map(function(v,i){var x=pad+i*bw,h=(v.views/mx)*(H-pad*2),h2=(v.taps/mx)*(H-pad*2);
    return '<rect x="'+(x+bw*.15).toFixed(1)+'" y="'+(H-pad-h).toFixed(1)+'" width="'+(bw*.7).toFixed(1)+'" height="'+Math.max(h,1).toFixed(1)+'" rx="3" fill="#E9C27A"><title>'+D[i]+': '+v.views+' views</title></rect>'+
      (v.taps?'<rect x="'+(x+bw*.3).toFixed(1)+'" y="'+(H-pad-h2).toFixed(1)+'" width="'+(bw*.4).toFixed(1)+'" height="'+Math.max(h2,1.5).toFixed(1)+'" rx="2" fill="#6E1324"><title>'+D[i]+': '+v.taps+' taps</title></rect>':'')}).join('');
  var lab=D.map(function(d,i){return (days<=7||i%Math.ceil(days/7)===0)?'<text x="'+(pad+i*bw+bw/2).toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="#8A7563">'+d.slice(8)+'/'+d.slice(5,7)+'</text>':''}).join('');
  return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Views and taps per day"><line x1="'+pad+'" y1="'+(H-pad)+'" x2="'+(W-pad)+'" y2="'+(H-pad)+'" stroke="#EADFC9"/><text x="'+pad+'" y="14" font-size="10" fill="#8A7563">'+fmt(mx)+'</text>'+bars+lab+'</svg>'}
function repPaint(){var w=openWrap(),a=REP.a;if(!a){w.innerHTML='<div class="ad-in"><h1 style="font:700 26px Georgia,serif;color:#6E1324">Report not found</h1><p>This link may be old. Ask Manwaar for a new one.</p></div>';return}
  var days=ADM.range===1?1:ADM.range,from=dayAdd(today(),-(days-1)),R=REP.rows.filter(function(r){return r.day>=from}),t=sum(R);
  w.innerHTML='<div class="ad-in"><div class="rp-hero"><div class="ad-img" style="'+(a.img?"background-image:url('"+esc(a.img)+"')":'')+'">'+(a.img?'':'📣')+'</div><div><div class="ad-kick">Sponsor report · Manwaar food court</div><h1>'+esc(a.t)+'</h1><p>Nexus Celebration Mall, Udaipur · '+(a.on===false?'Paused':'Live on table menus')+'</p></div></div>'+
   '<div class="rp-per">'+[[1,'Today'],[7,'7 days'],[30,'30 days']].map(function(p){return '<button data-rprange="'+p[0]+'" aria-pressed="'+(ADM.range===p[0])+'">'+p[1]+'</button>'}).join('')+'</div>'+
   '<div class="ad-kpis"><div class="ad-kpi"><small>People who saw it</small><b>'+fmt(t.views)+'</b><em>views</em></div><div class="ad-kpi"><small>Taps</small><b>'+fmt(t.taps)+'</b><em>'+esc(linkOf(a))+'</em></div><div class="ad-kpi"><small>Tap rate</small><b>'+pct(t.taps,t.views)+'</b><em>taps ÷ views</em></div><div class="ad-kpi"><small>Places shown</small><b>'+(a.slots||[]).length+'</b><em>slots</em></div></div>'+
   (days>1?'<div class="rp-chart"><div class="rp-leg"><span><i style="background:#E9C27A"></i>Views</span><span><i style="background:#6E1324"></i>Taps</span></div>'+chart(R,days)+'</div>':'')+
   '<div class="ad-sec"><h2>Where it was seen</h2></div><table class="rp-tab"><thead><tr><th>Place</th><th class="n">Views</th><th class="n">Taps</th><th class="n">Tap rate</th></tr></thead><tbody>'+
   (a.slots||[]).map(function(s){var v=sum(R,function(r){return r.slot===s});return '<tr><td>'+esc(SLOTN[s]||s)+'</td><td class="n">'+fmt(v.views)+'</td><td class="n">'+fmt(v.taps)+'</td><td class="n">'+pct(v.taps,v.views)+'</td></tr>'}).join('')+'</tbody></table>'+
   '<p class="rp-foot">A view counts when the ad is on a guest\'s screen for at least 1 second (once a minute per phone). Updated live.</p></div>'}
function openReport(k,key){ADM.range=7;REP={k:k,key:key,a:null,rows:[]};openWrap().innerHTML='<div class="ad-in"><p>Loading report…</p></div>';
  var sb=SB();if(!sb)return setTimeout(function(){openReport(k,key)},300);
  sb.from('docs').select('data').eq('path',AD_PATH).maybeSingle().then(function(r){var L=(r&&r.data&&r.data.data&&r.data.data.list)||[];var a=L.find(function(x){return x.k===k&&x.key===key});REP.a=a||null;
    if(!a){repPaint();return}return fetchStats(k,dayAdd(today(),-29)).then(function(rows){REP.rows=rows;repPaint()})})}

/* router */
function route(){var h=location.hash||'';var m=h.match(/^#ad=([a-z0-9_-]+)\.([a-z0-9]+)$/);
  if(m){openReport(m[1],m[2]);return}if(h==='#ads'){openAdmin();return}if(wrap)closePage()}
addEventListener('hashchange',route);
(function(){var p=location.pathname.replace(/^\/+|\/+$/g,'');var m=p.match(/^ad\/([a-z0-9_-]+)\/([a-z0-9]+)$/);if(m)history.replaceState(null,'','/#ad='+m[1]+'.'+m[2]);else if(p==='ads')history.replaceState(null,'','/#ads')})();
/* guest left a WhatsApp number at payment: save it privately (the website itself cannot read it back) */
window.mwCust=function(c){try{var C=window.MW_SUPABASE;if(!C||!C.url||!c||!/^[6-9]\d{9}$/.test(c.phone))return;var tm=String(c.label||'').match(/Table\s*(\d+)/i)||String(location.hash).match(/t(?:able)?-(\d+)/);
  fetch(C.url+'/rest/v1/rpc/add_customer',{method:'POST',keepalive:true,headers:{apikey:C.key,Authorization:'Bearer '+C.key,'Content-Type':'application/json'},
    body:JSON.stringify({p_phone:c.phone,p_name:c.name||'',p_ok:!!c.ok,p_src:String(c.label||'').replace(/\s*·\s*Table.*$/,'').slice(0,40),p_tbl:tm?tm[1]:'',p_amount:Math.round(+c.amount||0),p_ref:window.mwWref||null})}).then(function(){return fetch(C.url+'/functions/v1/wa-notify',{method:'POST',headers:{apikey:C.key,Authorization:'Bearer '+C.key,'Content-Type':'application/json'},body:JSON.stringify({kind:'bill',phone:c.phone})})}).catch(function(){})}catch(e){}};

window.mwWA=function(body){var C=window.MW_SUPABASE;if(!C||!C.url)return Promise.resolve(null);return fetch(C.url+'/functions/v1/wa-notify',{method:'POST',headers:{'Content-Type':'application/json',apikey:C.key,Authorization:'Bearer '+C.key},body:JSON.stringify(body)}).then(function(r){return r.json()}).catch(function(){return null})};
/* a shortcut on the mall dashboard */
setInterval(function(){var m=document.querySelector('.mxact');if(m&&!m.querySelector('[data-adlink]')){var x=document.createElement('a');x.className='btn ghost';x.href='#ads';x.setAttribute('data-adlink','');x.textContent='📣 Ad space';m.insertBefore(x,m.firstChild);var y=document.createElement('a');y.className='btn ghost';y.href='/insights';y.setAttribute('data-adlink','');y.textContent='📊 Insights';m.insertBefore(y,m.firstChild)}},1000);
load();setTimeout(route,50);
})();

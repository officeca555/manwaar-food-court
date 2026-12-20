/* ===== Manwaar loyalty card (Bake Affair, ns "ba") =====
   Guest menu: paying with a WhatsApp number adds one stamp (database: loyalty_stamp), shows a toast with a link to /loyalty.
   Counter (#counter): a ☕ button in the top bar opens the Loyalty panel (owner PIN, same as Insights). */
(function(){
var NS='ba',C=window.MW_SUPABASE||{};
if(!C.url||!C.key)return;
function rpc(fn,body){return fetch(C.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:C.key,Authorization:'Bearer '+C.key,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var RULES={goal:8,reward:'Free coffee'};
rpc('loyalty_rules',{p_ns:NS}).then(function(r){if(r&&r.goal)RULES=r});
var isCtr=location.hash==='#counter'||/^\/counter/.test(location.pathname);

/* ---------------- guest side ---------------- */
if(!isCtr){
  var css=document.createElement('style');css.textContent=
    '.mwl-hint{margin:6px 0 2px;font-size:12.5px;line-height:1.35;color:#F3D48A;display:flex;gap:6px;align-items:center}'+
    '.mwl-toast{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translate(-50%,140%);z-index:2147483000;width:min(420px,calc(100vw - 24px));'+
    'background:linear-gradient(150deg,#5c0f1c,#3a0911);color:#f6ecdf;border:1px solid #d9a94a88;border-radius:18px;padding:14px 16px;box-shadow:0 18px 50px #0008;'+
    'display:flex;gap:12px;align-items:center;font:14px/1.4 system-ui,sans-serif;transition:transform .45s cubic-bezier(.2,.9,.3,1.2)}'+
    '.mwl-toast.on{transform:translate(-50%,0)}.mwl-toast b{display:block;font-size:15px;color:#f3d48a}'+
    '.mwl-dots{display:flex;gap:4px;margin-top:6px}.mwl-dots i{width:12px;height:12px;border-radius:50%;border:1.5px solid #d9a94a99}.mwl-dots i.on{background:#e0b35c;border-color:#f3d48a}'+
    '.mwl-toast a{margin-left:auto;flex:none;background:#f3d48a;color:#2a0a0f;font-weight:700;border-radius:12px;padding:10px 12px;text-decoration:none;font-size:13px}'+
    '.mwl-cup{font-size:26px;flex:none}@media (prefers-reduced-motion:reduce){.mwl-toast{transition:none}}';
  document.head.appendChild(css);
  /* a line under the WhatsApp box in the pay sheet */
  new MutationObserver(function(){var cu=document.querySelector('.mwpay .mwp-cu');
    if(cu&&!cu.parentNode.querySelector('.mwl-hint')){var h=document.createElement('div');h.className='mwl-hint';
      h.innerHTML='☕ Add your number to collect a loyalty stamp · '+esc(RULES.goal)+' stamps = '+esc(RULES.reward).toLowerCase();cu.parentNode.insertBefore(h,cu.nextSibling)}
  }).observe(document.documentElement,{childList:true,subtree:true});
  function toast(r){if(!r||r.stamps==null)return;var t=document.createElement('div');t.className='mwl-toast';t.setAttribute('role','status');
    var title=r.ready?esc(r.reward)+' unlocked!':r.added?'Stamp '+r.stamps+' of '+r.goal+' added':'Your card: '+r.stamps+' of '+r.goal;
    var sub=r.ready?'Show your card at the counter':r.added?(r.goal-r.stamps)+' more to '+esc(r.reward).toLowerCase():'One stamp per visit';
    var dots='';for(var i=0;i<r.goal;i++)dots+='<i class="'+(i<r.stamps?'on':'')+'"></i>';
    t.innerHTML='<span class="mwl-cup">☕</span><div><b>'+title+'</b>'+sub+'<div class="mwl-dots">'+dots+'</div></div><a href="/loyalty">View card</a>';
    document.body.appendChild(t);requestAnimationFrame(function(){requestAnimationFrame(function(){t.classList.add('on')})});
    setTimeout(function(){t.classList.remove('on');setTimeout(function(){t.remove()},600)},9000)}
  var orig=window.mwCust;
  window.mwCust=function(c){try{if(orig)orig(c)}catch(e){}
    try{if(!c||!/^[6-9]\d{9}$/.test(c.phone))return;try{localStorage.setItem('mwl_phone',c.phone)}catch(e){}
      var tm=String(c.label||'').match(/Table\s*(\d+)/i)||String(location.hash).match(/t(?:able)?-(\d+)/);
      rpc('loyalty_stamp',{p_ns:NS,p_phone:c.phone,p_name:c.name||'',p_amount:Math.round(+c.amount||0),p_tbl:tm?tm[1]:''}).then(function(r){setTimeout(function(){toast(r)},2600)})}catch(e){}};
  return;
}

/* ---------------- counter side ---------------- */
var PIN=null;try{PIN=sessionStorage.getItem('mwl_pin')}catch(e){}
var ST={list:null,q:'',msg:'',busy:false};
var css2=document.createElement('style');css2.textContent=
  '.mwl-ov{position:fixed;inset:0;z-index:9000;background:rgba(10,6,4,.45);display:flex;justify-content:flex-end}'+
  '.mwl-pn{width:min(520px,100vw);height:100%;background:var(--bg,#F3F0EA);color:var(--ink,#1D1510);display:flex;flex-direction:column;box-shadow:var(--shadow);font:15px/1.45 var(--ui,system-ui)}'+
  '.mwl-hd{display:flex;align-items:center;gap:10px;padding:16px 18px;border-bottom:1px solid var(--line,#E5DED4);background:var(--card,#fff)}'+
  '.mwl-hd h2{margin:0;font:600 22px/1.1 var(--wm,Georgia,serif)}.mwl-hd small{display:block;color:var(--mute);font-size:13px}'+
  '.mwl-x{margin-left:auto;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card2,#fff);color:var(--ink);font-size:18px;cursor:pointer}'+
  '.mwl-bd{flex:1;overflow:auto;padding:16px 18px 30px}'+
  '.mwl-in{width:100%;height:46px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 12px;font:inherit;font-size:16px}'+
  '.mwl-b{height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-weight:600;padding:0 14px;cursor:pointer}'+
  '.mwl-b.pri{background:var(--caramel,#B8732E);border-color:var(--caramel);color:#fff}.mwl-b.go{background:var(--go,#1E8C4A);border-color:var(--go);color:#fff}.mwl-b:disabled{opacity:.45;cursor:default}'+
  '.mwl-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.mwl-row>*{flex:1 1 auto}'+
  '.mwl-kp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}'+
  '.mwl-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:14px 0}.mwl-kpi div{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px}'+
  '.mwl-kpi b{display:block;font:600 24px/1.1 var(--wm,Georgia,serif)}.mwl-kpi span{font-size:12.5px;color:var(--mute)}'+
  '.mwl-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin-top:10px}'+
  '.mwl-card.ready{border-color:var(--go);box-shadow:0 0 0 2px var(--go-t,#E3F2E8)}'+
  '.mwl-top{display:flex;justify-content:space-between;gap:8px}.mwl-top b{font-size:16px}.mwl-top small{color:var(--mute);font-size:13px}'+
  '.mwl-dots{display:flex;gap:5px;flex-wrap:wrap;margin:8px 0}.mwl-dots i{width:16px;height:16px;border-radius:50%;border:2px solid var(--line)}.mwl-dots i.on{background:var(--caramel);border-color:var(--caramel)}'+
  '.mwl-tag{background:var(--go);color:#fff;border-radius:99px;padding:2px 9px;font-size:12.5px;font-weight:700;white-space:nowrap;align-self:flex-start}'+
  '.mwl-msg{min-height:20px;font-size:13.5px;color:var(--mute);margin:6px 0}.mwl-msg.err{color:var(--hot,#C2452D)}'+
  '.mwl-sec{font:600 13px var(--ui);color:var(--mute);margin:18px 0 6px}'+
  '.mwl-btn-top{font-size:17px}';
document.head.appendChild(css2);
var ov=null;
function fmtPh(p){return p.slice(0,5)+' '+p.slice(5)}
function ago(t){if(!t)return'';var m=Math.round((Date.now()-new Date(t))/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'}
function load(){ST.busy=true;paint();return rpc('loyalty_list',{p_pin:PIN,p_ns:NS}).then(function(r){ST.busy=false;ST.list=Array.isArray(r)?r:[];paint()})}
function open(){if(!ov){ov=document.createElement('div');ov.className='mwl-ov';ov.addEventListener('click',onClick);ov.addEventListener('input',onInput);ov.addEventListener('submit',onSubmit)}
  document.body.appendChild(ov);paint();if(PIN)load();setTimeout(function(){var i=ov.querySelector('input');if(i)i.focus()},50)}
function close(){if(ov&&ov.parentNode)ov.remove()}
addEventListener('keydown',function(e){if(e.key==='Escape'&&ov&&ov.parentNode)close()});
function paint(){if(!ov||!ov.parentNode)return;var h='<div class="mwl-pn" role="dialog" aria-modal="true" aria-label="Loyalty"><div class="mwl-hd"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="var(--caramel,#B8732E)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c0 1.2 1 1.3 1 2.5M12 3.5c0 1.2 1 1.3 1 2.5"/></svg><div><h2>Loyalty card</h2><small>'+esc(RULES.goal)+' stamps = '+esc(RULES.reward)+' · 1 stamp per paid order</small></div><button class="mwl-x" data-x aria-label="Close">✕</button></div><div class="mwl-bd">';
  if(!PIN){h+='<form data-pin><p style="margin:0 0 10px">Enter the owner PIN (the same one used for Insights) to open the guest list.</p><input class="mwl-in" id="mwlPin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="Owner PIN"><div class="mwl-msg err" id="mwlErr">'+esc(ST.msg)+'</div><button class="mwl-b pri" style="width:100%">Open</button></form>'}
  else if(!ST.list){h+='<p class="mwl-msg">Loading guests…</p>'}
  else{var L=ST.list,ready=L.filter(function(x){return x.stamps>=RULES.goal}),q=ST.q.replace(/\D/g,''),qn=ST.q.trim().toLowerCase();
    var given=L.reduce(function(a,x){return a+(x.redeemed||0)},0);
    h+='<div class="mwl-kpi"><div><b>'+L.length+'</b><span>members</span></div><div><b>'+ready.length+'</b><span>rewards waiting</span></div><div><b>'+given+'</b><span>rewards given</span></div></div>';
    h+='<form data-find class="mwl-row"><input class="mwl-in" id="mwlQ" inputmode="search" placeholder="Search number or name" value="'+esc(ST.q)+'" autocomplete="off" style="flex:1 1 200px"><button class="mwl-b pri" data-new type="button">+ Stamp a number</button></form>';
    h+='<div class="mwl-msg" id="mwlMsg">'+esc(ST.msg)+'</div>';
    var F=L.filter(function(x){return !ST.q||(q&&x.phone.indexOf(q)>=0)||(x.name&&x.name.toLowerCase().indexOf(qn)>=0)});
    if(q.length===10&&!L.some(function(x){return x.phone===q}))h+='<div class="mwl-card"><div class="mwl-top"><div><b>'+fmtPh(q)+'</b><br><small>Not a member yet</small></div></div><div class="mwl-row" style="margin-top:8px"><button class="mwl-b pri" data-act="add" data-ph="'+q+'">+ Add first stamp</button></div></div>';
    h+=F.slice(0,200).map(function(x){var r=x.stamps>=RULES.goal,d='';for(var i=0;i<RULES.goal;i++)d+='<i class="'+(i<x.stamps?'on':'')+'"></i>';
      return '<div class="mwl-card'+(r?' ready':'')+'"><div class="mwl-top"><div><b>'+esc(x.name||'Guest')+'</b> <small>'+fmtPh(x.phone)+'</small><br><small>'+x.visits+' visit'+(x.visits==1?'':'s')+(x.last_at?' · last '+ago(x.last_at):'')+(x.redeemed?' · '+x.redeemed+' reward'+(x.redeemed==1?'':'s')+' taken':'')+'</small></div>'+(r?'<span class="mwl-tag">'+esc(RULES.reward)+' ready</span>':'<small>'+x.stamps+' / '+RULES.goal+'</small>')+'</div>'+
        '<div class="mwl-dots">'+d+'</div><div class="mwl-row">'+(r?'<button class="mwl-b go" data-act="redeem" data-ph="'+x.phone+'">Give '+esc(RULES.reward).toLowerCase()+'</button>':'<button class="mwl-b" data-act="add" data-ph="'+x.phone+'">+ Stamp</button>')+'<button class="mwl-b" data-act="undo" data-ph="'+x.phone+'"'+(x.stamps?'':' disabled')+'>Undo</button></div></div>'}).join('');
    if(!L.length)h+='<p class="mwl-msg">No members yet. Guests join automatically when they pay and add their WhatsApp number. Guests can see their card at <b>/loyalty</b>.</p>';
    h+='<div class="mwl-sec">Reward rule</div><form data-rule class="mwl-row"><input class="mwl-in" id="mwlGoal" type="number" min="2" max="30" value="'+esc(RULES.goal)+'" style="flex:0 0 90px" aria-label="Stamps needed"><input class="mwl-in" id="mwlRw" maxlength="40" value="'+esc(RULES.reward)+'" aria-label="Reward" style="flex:1 1 160px"><button class="mwl-b">Save</button></form>'+
      '<p class="mwl-msg">Guest card link: <b>'+esc(location.origin)+'/loyalty</b></p><button class="mwl-b" data-lock style="margin-top:6px">Lock</button>'}
  ov.innerHTML=h+'</div></div>';
  if(ST.q){var qi=ov.querySelector('#mwlQ');if(qi){qi.focus();qi.setSelectionRange(qi.value.length,qi.value.length)}}}
function act(a,ph){ST.msg='Saving…';paint();rpc('loyalty_staff',{p_pin:PIN,p_ns:NS,p_phone:ph,p_action:a,p_name:null}).then(function(r){
  if(!r||r.error==='pin'){PIN=null;ST.msg='PIN not accepted.';paint();return}
  ST.msg=r.error?'Nothing to change.':a==='redeem'?'Reward given to '+fmtPh(ph)+'. Card reset.':a==='undo'?'Stamp removed for '+fmtPh(ph)+'.':(r.ready?'Card full for '+fmtPh(ph)+': '+r.reward+' unlocked!':'Stamp added for '+fmtPh(ph)+' ('+r.stamps+'/'+r.goal+').');load()})}
function onClick(e){if(e.target===ov||e.target.closest('[data-x]'))return close();
  var b=e.target.closest('[data-act]');if(b){act(b.dataset.act,b.dataset.ph);return}
  if(e.target.closest('[data-new]')){var q=ST.q.replace(/\D/g,'');if(/^[6-9]\d{9}$/.test(q))act('add',q);else{ST.msg='Type the guest\'s 10-digit number in the search box first.';paint()}return}
  if(e.target.closest('[data-lock]')){PIN=null;ST.list=null;try{sessionStorage.removeItem('mwl_pin')}catch(e){}paint()}}
function onInput(e){if(e.target.id==='mwlQ'){ST.q=e.target.value;ST.msg='';paint()}}
function onSubmit(e){e.preventDefault();var f=e.target;
  if(f.hasAttribute('data-pin')){var p=f.querySelector('#mwlPin').value.trim();if(!p)return;ST.msg='Checking…';paint();
    rpc('loyalty_list',{p_pin:p,p_ns:NS}).then(function(r){rpc('loyalty_staff',{p_pin:p,p_ns:NS,p_phone:'0',p_action:'x'}).then(function(c){
      if(c&&c.error==='pin'){ST.msg='Wrong PIN.';paint();return}PIN=p;try{sessionStorage.setItem('mwl_pin',p)}catch(e){}ST.msg='';ST.list=Array.isArray(r)?r:[];paint()})});return}
  if(f.hasAttribute('data-rule')){var g=+f.querySelector('#mwlGoal').value,w=f.querySelector('#mwlRw').value.trim();
    rpc('loyalty_set',{p_pin:PIN,p_ns:NS,p_goal:g,p_reward:w}).then(function(r){if(r&&r.goal){RULES=r;ST.msg='Rule saved: '+r.goal+' stamps = '+r.reward+'.'}else ST.msg='Use 2 to 30 stamps and a short reward name.';paint()});return}}
/* the ☕ button in the counter's top bar */
setInterval(function(){var m=document.querySelector('.c-meta');if(m&&!m.querySelector('[data-mwl]')){var b=document.createElement('button');b.className='c-ib mwl-btn-top';b.setAttribute('data-mwl','');b.setAttribute('aria-label','Loyalty card');b.title='Loyalty card';b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c0 1.2 1 1.3 1 2.5M12 3.5c0 1.2 1 1.3 1 2.5"/></svg>';b.addEventListener('click',open);m.insertBefore(b,m.querySelector('.c-act')||m.firstChild)}},800);
})();

/* Manwaar on Vercel: gives the app the same live database + room it uses on Claude,
   backed by Supabase (one "docs" table + Realtime). Fill config.js to turn it on. */
(function(){
  var C=window.MW_SUPABASE||{};
  if(!C.url||!C.key||!window.supabase||C.url.indexOf('YOUR')>=0)return;   /* not set up yet: app runs on this phone only */
  var sb=window.supabase.createClient(C.url,C.key,{auth:{persistSession:false},realtime:{params:{eventsPerSecond:20}}});
  window.__mwSB=sb;
  var NS=C.ns?String(C.ns)+'.':'';  /* keeps each app's data apart in the shared table */
  var PEER;try{PEER=sessionStorage.getItem('mw_peer')}catch(e){}
  if(!PEER){PEER='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);try{sessionStorage.setItem('mw_peer',PEER)}catch(e){}}
  function clone(v){return v==null?v:JSON.parse(JSON.stringify(v))}

  /* ---------------- database ---------------- */
  var cache={},loaded={},loading={},L={};
  function emit(c){(L[c]||[]).slice().forEach(function(f){try{f()}catch(e){}})}
  function ensure(c){
    if(loading[c])return loading[c];
    loading[c]=sb.from('docs').select('id,data').eq('col',NS+c).limit(3000).then(function(r){
      if(r.error){loading[c]=null;throw r.error}
      var m={};(r.data||[]).forEach(function(x){m[x.id]=x.data});cache[c]=m;loaded[c]=1;emit(c)});
    return loading[c]}
  sb.channel('mw-db').on('postgres_changes',{event:'*',schema:'public',table:'docs'},function(p){
    var row=(p.new&&p.new.path)?p.new:p.old;if(!row||!row.path)return;
    var pc=row.col||row.path.split('/')[0];if(NS){if(pc.indexOf(NS)!==0)return;}else if(pc.indexOf('.')>=0)return;var c=pc.slice(NS.length),id=row.id||row.path.slice(pc.length+1);
    var m=cache[c]||(cache[c]={});
    if(p.eventType==='DELETE')delete m[id];else m[id]=p.new.data;
    emit(c)
  }).subscribe(function(st){ if(st==='SUBSCRIBED')Object.keys(loading).forEach(function(c){loading[c]=null;ensure(c)}) });

  /* this page's own "I am here" docs (live/*, tbl/*): removed when the page closes or goes to the background */
  var MINE={},EPH={live:1,tbl:1};
  function bye(keep){var L=Object.keys(MINE);if(!L.length)return;
    try{fetch(C.url+'/rest/v1/docs?path=in.('+L.map(function(p){return '"'+p.replace(/"/g,'')+'"'}).join(',')+')',{method:'DELETE',keepalive:true,headers:{apikey:C.key,Authorization:'Bearer '+C.key}}).catch(function(){})}catch(e){}
    if(!keep)MINE={}}
  function back(){Object.keys(MINE).forEach(function(p){var r=MINE[p],d=clone(r.data),now=Date.now();if(d&&typeof d==='object'){if('ts' in d)d.ts=now;if(d.g&&typeof d.g==='object'&&'ts' in d.g)d.g.ts=now}
    sb.from('docs').upsert({path:p,col:r.col,id:r.id,data:d,updated_at:new Date(now).toISOString()}).then(function(){},function(){})})}
  addEventListener('pagehide',function(){bye(false)});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')bye(true);else back()});
  window.__mwBye=function(){bye(false)};
  function snap(id,v){return {id:id,exists:v!=null,data:function(){return clone(v)==null?undefined:clone(v)}}}
  function listen(c,f,err){(L[c]||(L[c]=[])).push(f);ensure(c).then(f,function(e){if(err)err(e)});
    return function(){L[c]=(L[c]||[]).filter(function(x){return x!==f})}}
  function Doc(path){
    var c=path.split('/')[0],id=path.slice(c.length+1);
    return {id:id,path:path,
      set:function(v){var d=clone(v);(cache[c]||(cache[c]={}))[id]=d;emit(c);if(EPH[c]&&id!=='ctr')MINE[NS+path]={col:NS+c,id:id,data:d};
        return sb.from('docs').upsert({path:NS+path,col:NS+c,id:id,data:d,updated_at:new Date().toISOString()}).then(function(r){if(r.error)throw r.error})},
      update:function(v){var d=Object.assign({},(cache[c]||{})[id]||{},clone(v));return this.set(d)},
      delete:function(){if(cache[c])delete cache[c][id];emit(c);
        return sb.from('docs').delete().eq('path',NS+path).then(function(r){if(r.error)throw r.error})},
      get:function(){return ensure(c).then(function(){return snap(id,(cache[c]||{})[id])})},
      onSnapshot:function(cb,err){var last=null;return listen(c,function(){if(!loaded[c])return;var v=(cache[c]||{})[id],k=JSON.stringify(v===undefined?null:v);if(k===last)return;last=k;cb(snap(id,v))},err)}}}
  var OPS={'==':function(a,b){return a===b},'!=':function(a,b){return a!==b},'>':function(a,b){return a>b},'<':function(a,b){return a<b},'>=':function(a,b){return a>=b},'<=':function(a,b){return a<=b},'in':function(a,b){return (b||[]).indexOf(a)>=0}};
  function Query(c,f){
    f=f||{w:[],o:[],n:0};
    var q={
      where:function(a,op,b){return Query(c,{w:f.w.concat([[a,op,b]]),o:f.o,n:f.n})},
      orderBy:function(a,d){return Query(c,{w:f.w,o:f.o.concat([[a,d==='desc'?-1:1]]),n:f.n})},
      limit:function(n){return Query(c,{w:f.w,o:f.o,n:n})},
      doc:function(id){return Doc(c+'/'+id)},
      add:function(v){var id=Date.now().toString(36)+Math.random().toString(36).slice(2,7),d=Doc(c+'/'+id);return d.set(v).then(function(){return d})},
      run:function(){var m=cache[c]||{};
        var a=Object.keys(m).map(function(id){return {id:id,v:m[id]}}).filter(function(x){return x.v&&f.w.every(function(w){var t=OPS[w[1]];return t?t(x.v[w[0]],w[2]):true})});
        if(f.o.length)a.sort(function(p,r){for(var i=0;i<f.o.length;i++){var k=f.o[i][0],s=f.o[i][1],x=p.v[k],y=r.v[k];if(x>y)return s;if(x<y)return -s}return 0});
        if(f.n)a=a.slice(0,f.n);
        var docs=a.map(function(x){return snap(x.id,x.v)});return {docs:docs,size:docs.length,empty:!docs.length,forEach:function(g){docs.forEach(g)}}},
      get:function(){return ensure(c).then(function(){return q.run()})},
      onSnapshot:function(cb,err){return listen(c,function(){if(loaded[c])cb(q.run())},err)}};
    return q}
  var DB={doc:Doc,collection:function(c){return Query(c)}};

  /* ---------------- room (who is here right now) ---------------- */
  function Room(name){
    var ch=sb.channel('mw-room-'+NS+name,{config:{presence:{key:PEER}}}),on=false,mine=null,CB=[],PB=[];
    function peers(){var st=ch.presenceState(),out=[];Object.keys(st).forEach(function(k){var a=st[k],x=a&&a[a.length-1];out.push({peer:k,presence:x&&x.p||null,sameTab:k===PEER})});return out}
    ch.on('presence',{event:'sync'},function(){var ps=peers();PB.forEach(function(f){try{f({peers:ps})}catch(e){}})});
    ch.subscribe(function(st){var v=st==='SUBSCRIBED';if(v===on&&st!=='CLOSED')return;on=v;CB.forEach(function(f){try{f(on)}catch(e){}});if(on&&mine)ch.track({p:mine})});
    addEventListener('pagehide',function(){try{ch.untrack()}catch(e){}});
    document.addEventListener('visibilitychange',function(){try{if(document.visibilityState==='hidden')ch.untrack();else if(on&&mine)ch.track({p:mine})}catch(e){}});
    return {peer:PEER,
      presence:function(p){mine=clone(p);return on?ch.track({p:mine}):Promise.resolve()},
      onConnection:function(f){CB.push(f);try{f(on)}catch(e){}return function(){CB=CB.filter(function(x){return x!==f})}},
      onPeers:function(f){PB.push(f);if(on)try{f({peers:peers()})}catch(e){}return function(){PB=PB.filter(function(x){return x!==f})}},
      join:function(n){return Promise.resolve(Room(name+'.'+n))}}}
  var ROOT=null;
  window.claude=window.claude||{};
  window.claude.use=function(n){if(n==='db')return Promise.resolve(DB);if(n==='room'){ROOT=ROOT||Room('main');return Promise.resolve(ROOT)}return Promise.resolve(null)};
})();

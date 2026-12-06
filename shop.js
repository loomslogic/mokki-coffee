/* Shared helpers for the website, the ordering page and the admin page */
(function(){
'use strict';
var cfg=window.SB||{};
function clean(u){u=String(u||'').trim();try{return new URL(u).origin}catch(e){return u.replace(/\/+$/,'')}}
var hasCfg=!!(cfg.url&&String(cfg.url).indexOf('YOUR-')<0&&cfg.key&&String(cfg.key).indexOf('YOUR-')<0);
var libOk=!!window.supabase,sb=null,err='';
if(hasCfg&&libOk){try{sb=window.supabase.createClient(clean(cfg.url),String(cfg.key).trim())}catch(e){err=e.message}}
var BC={sb:sb,hasCfg:hasCfg,libOk:libOk,err:err};
BC.peso=function(n){return '₱'+Number(n).toLocaleString('en-PH')};
BC.esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
BC.uid=function(){return (window.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2)};
BC.fmtWhen=function(iso){try{return new Date(iso).toLocaleString('en-PH',{weekday:'short',hour:'numeric',minute:'2-digit'})}catch(e){return ''}};
BC.isOpen=function(s){if(!s)return true;return !!(s.store_open||(s.store_reopen_at&&new Date()>=new Date(s.store_reopen_at)))};
BC.dineOpen=function(s){if(!s)return true;return !!(s.dine_in_available||(s.dine_in_reopen_at&&new Date()>=new Date(s.dine_in_reopen_at)))};

/* image shrinker: makes phone photos small before uploading.
   max = longest side in px, q = starting JPEG quality, limit = target size in bytes (it lowers quality, then size, until it fits) */
BC.compress=function(file,max,cb,q,limit){
  var img=new Image(),url=URL.createObjectURL(file);
  img.onload=function(){
    var sc=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');
    c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    function enc(qq){
      c.toBlob(function(b){
        if(b&&limit&&b.size>limit){
          if(qq>0.45){enc(Math.round((qq-0.1)*100)/100);return}
          if(c.width>640){var t=document.createElement('canvas');t.width=Math.round(c.width*0.8);t.height=Math.round(c.height*0.8);t.getContext('2d').drawImage(c,0,0,t.width,t.height);c=t;enc(0.6);return}
        }
        URL.revokeObjectURL(url);cb(b);
      },'image/jpeg',qq);
    }
    enc(q||0.82);
  };
  img.onerror=function(){URL.revokeObjectURL(url);cb(null)};
  img.src=url;
};

/* ---- cart (kept in the browser so it travels from the menu to the order page) ---- */
BC.CART='sbc_cart';
BC.getCart=function(){try{return JSON.parse(localStorage.getItem(BC.CART)||'{}')||{}}catch(e){return {}}};
BC.setCart=function(c){try{localStorage.setItem(BC.CART,JSON.stringify(c))}catch(e){}};
BC.state={menu:[],idx:{},cart:BC.getCart(),canOrder:false};
/* drink options: a cart id is  "<item key>#<size>"  or  "<item key>#<size>~<options>"  */
BC.parseId=function(id){var t=id.lastIndexOf('~'),sig='',base=id;if(t>-1){sig=id.slice(t+1);base=id.slice(0,t)}var p=base.lastIndexOf('#');return {k:base.slice(0,p),s:+base.slice(p+1),sig:sig}};
BC.sig=function(o){function A(v){return Array.isArray(v)?v:(v==null||v===''?[]:[v])}return Object.keys(o||{}).sort().filter(function(g){return A(o[g]).length}).map(function(g){return g+':'+A(o[g]).join('+')}).join(',')};
BC.unsig=function(sig){var o={};if(!sig)return o;sig.split(',').forEach(function(p){var i=p.indexOf(':');if(i>0)o[p.slice(0,i)]=p.slice(i+1).split('+').filter(Boolean)});return o};
BC.hasMods=function(it){return !!(window.MODS&&it&&MODS.forCat(it.c).length)};
BC.extra=function(it,o){return (window.MODS&&it&&o)?MODS.resolve(it.c,o).extra:0};
BC.unit=function(l,it){return it.p[l.s]+BC.extra(it,l.o)};
BC.optLabels=function(l,it){return (window.MODS&&it&&l.o)?MODS.resolve(it.c,l.o).labels:[]};
BC.setMenu=function(menu,canOrder){
  var S=BC.state;S.menu=menu;S.canOrder=canOrder;S.idx={};
  menu.forEach(function(m){m.i.forEach(function(i){S.idx[i.key]=i})});
  var ch=false;
  Object.keys(S.cart).forEach(function(id){var P=BC.parseId(id),it=S.idx[P.k];if(!it||P.s>=it.p.length||it.status==='soldout'){delete S.cart[id];ch=true}});
  if(ch)BC.setCart(S.cart);
};
BC.totals=function(){var S=BC.state,n=0,t=0;Object.keys(S.cart).forEach(function(id){var l=S.cart[id],it=S.idx[l.k];if(it){n+=l.q;t+=BC.unit(l,it)*l.q}});return {count:n,total:t}};
BC.qty=function(id,d){
  var S=BC.state;if(!S.canOrder)return;
  var P=BC.parseId(id),k=P.k,s=P.s,it=S.idx[k];
  if(!it||it.status==='soldout')return;
  var q=((S.cart[id]&&S.cart[id].q)||0)+d;if(q>20)q=20;
  if(q<=0)delete S.cart[id];else S.cart[id]=P.sig?{k:k,s:s,q:q,o:BC.unsig(P.sig)}:{k:k,s:s,q:q};
  BC.setCart(S.cart);
  [].forEach.call(document.querySelectorAll('[data-qty]'),function(e){if(e.getAttribute('data-qty')===id)e.textContent=(S.cart[id]&&S.cart[id].q)||0});
  if(BC.onCart)BC.onCart();
};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-act="d"]');if(b)BC.qty(b.getAttribute('data-id'),+b.getAttribute('data-d'))});

/* ---- menu loading: from Supabase when set up, otherwise from menu.js ---- */
function staticMenu(){
  var M=(typeof MENU!=='undefined'&&MENU)||[];
  if(window.ORDER_ONLY_PHOTOS!==false)M=M.map(function(m){return {c:m.c,i:m.i.filter(function(i){return i.img})}}).filter(function(m){return m.i.length});
  return M.map(function(m){return {c:m.c,i:m.i.map(function(i){return {key:m.c+'|'+i.n,c:m.c,n:i.n,p:i.p,z:i.p.length>1?(i.z||['16oz','22oz']):[],d:i.d||'',img:i.img||'',status:'on'}})}});
}
BC.group=function(rows){
  rows=rows.slice().sort(function(a,b){return (a.sort||0)-(b.sort||0)});
  var cats=[],map={};
  rows.forEach(function(r){
    var m=map[r.category];if(!m){m=map[r.category]={c:r.category,i:[]};cats.push(m)}
    var multi=r.prices.length>1;
    m.i.push({key:r.key,c:r.category,n:r.name,p:r.prices,z:multi?((r.labels&&r.labels.length)?r.labels:['16oz','22oz']):[],d:r.description||'',img:r.image||'',status:r.status,sort:r.sort||0,custom:!!r.custom});
  });
  return cats;
};
/* Drink options only show online after supabase-update-v3.sql has been run. Otherwise the site works exactly as before. */
BC.setMods=function(gs,os){
  if(!window.MODS)return;
  if(!gs||!os||!gs.length||!os.length){MODS.setGroups([]);return}
  MODS.setGroups(gs.map(function(g){return {id:g.id,name:g.name,multi:!!g.multi,cats:g.cats||[],sort:g.sort||0,
    options:os.filter(function(o){return o.group_id===g.id&&o.available!==false}).sort(function(a,b){return (a.sort||0)-(b.sort||0)}).map(function(o){return {id:o.id,n:o.name,p:Number(o.price)||0,def:!!o.is_default}})}})
    .filter(function(g){return g.options.length}).sort(function(a,b){return a.sort-b.sort}));
};
BC.load=function(){
  return new Promise(function(resolve){
    if(!sb){if(window.MODS)MODS.setGroups([]);resolve({menu:staticMenu(),settings:null,online:false});return}
    Promise.all([sb.from('menu_items').select('*').neq('status','removed').limit(1000),sb.from('settings').select('*').eq('id',1).maybeSingle(),sb.from('modifier_groups').select('*').order('sort'),sb.from('modifier_options').select('*').order('sort')]).then(function(r){
      BC.setMods(r[2]&&!r[2].error?r[2].data:null,r[3]&&!r[3].error?r[3].data:null);
      var rows=r[0].data,set=r[1].data;
      if(r[0].error||r[1].error||!rows||!rows.length||!set){resolve({menu:staticMenu(),settings:set||null,online:false,failed:!!(r[0].error||r[1].error)});return}
      resolve({menu:BC.group(rows),settings:set,online:true});
    }).catch(function(){resolve({menu:staticMenu(),settings:null,online:false,failed:true})});
  });
};

/* ---- how many of each item have been bought ----
   Reads totals from the item_sales() function in Supabase (see supabase-sales.sql).
   It returns only item names and counts, never customer details.
   If the function isn't set up yet, nothing is shown and the page works as before. */
BC.sales={};
BC.loadSales=function(){
  if(!sb)return Promise.resolve(false);
  return Promise.resolve(sb.rpc('item_sales')).then(function(r){
    if(!r||r.error||!r.data)return false;
    var m={},list=[];
    r.data.forEach(function(x){var n=Number(x.sold)||0;if(x.name&&n>0){m[String(x.name).trim().toLowerCase()]=n;list.push({name:String(x.name).trim(),sold:n})}});
    list.sort(function(a,b){return b.sold-a.sold});
    BC.sales=m;BC.salesList=list;return list.length>0;
  }).catch(function(){return false});
};
BC.soldOf=function(name){return BC.sales[String(name||'').trim().toLowerCase()]||0};
BC.fmtCount=function(n){return n>=1000?(Math.round(n/100)/10)+'k':String(n)};

/* ---- menu cards (same look on the website and on the order page) ---- */
function qtyHtml(id){
  var q=(BC.state.cart[id]&&BC.state.cart[id].q)||0;
  return '<div class="qty"><button type="button" data-act="d" data-id="'+BC.esc(id)+'" data-d="-1" aria-label="Remove one">−</button><b data-qty="'+BC.esc(id)+'">'+q+'</b><button type="button" data-act="d" data-id="'+BC.esc(id)+'" data-d="1" aria-label="Add one">+</button></div>';
}
BC.card=function(i){
  var so=i.status==='soldout',multi=i.p.length>1,canOrder=BC.state.canOrder;
  var rows=i.p.map(function(p,s){
    var lab=multi?'<em>'+BC.esc((i.z&&i.z[s])||(s?'22oz':'16oz'))+'</em> ':'';
    var ctl=so?'<span class="soldtag">Sold out</span>':(canOrder?qtyHtml(i.key+'#'+s):'');
    return '<div class="qrow"><span class="qp">'+lab+BC.peso(p)+'</span>'+ctl+'</div>';
  }).join('');
  return '<div class="card reveal pcard'+(so?' soldout':'')+'">'+(i.img?'<img class="pimg" src="'+BC.esc(i.img)+'" alt="'+BC.esc(i.n)+'" loading="lazy">':'')+'<span class="pname">'+BC.esc(i.n)+'</span>'+(i.d?'<span class="pdesc">'+BC.esc(i.d)+'</span>':'')+rows+'</div>';
};
BC.groups=function(menu){
  return menu.map(function(m,k){return '<div class="group" data-c="'+k+'"><h3>'+BC.esc(m.c)+'</h3><div class="grid">'+m.i.map(BC.card).join('')+'</div></div>'}).join('');
};
BC.chips=function(menu,el,root){
  el.innerHTML='<button class="chip on" data-c="all">All</button>'+menu.map(function(m,k){return '<button class="chip" data-c="'+k+'">'+BC.esc(m.c)+'</button>'}).join('');
  el.style.display=menu.length<2?'none':'';
  el.onclick=function(e){
    var b=e.target.closest('.chip');if(!b)return;
    [].forEach.call(el.children,function(x){x.classList.toggle('on',x===b)});
    [].forEach.call(root.querySelectorAll('.group'),function(g){g.style.display=(b.dataset.c==='all'||g.dataset.c===b.dataset.c)?'':'none'});
    [].forEach.call(root.querySelectorAll('.reveal'),function(x){x.classList.add('in')});
  };
};

/* ---- scroll-in animation ---- */
var io=null;
BC.observe=function(){
  var els=[].slice.call(document.querySelectorAll('.reveal:not([data-o])'));
  if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in')});return}
  if(!io)io=new IntersectionObserver(function(es){es.forEach(function(en){
    if(en.isIntersecting){
      var i=[].indexOf.call(en.target.parentNode.children,en.target);
      en.target.style.transitionDelay=(i%4)*90+'ms';en.target.classList.add('in');
      setTimeout(function(t){t.style.transitionDelay='0ms'},900,en.target);io.unobserve(en.target);
    }})},{threshold:.12});
  els.forEach(function(e){e.setAttribute('data-o','1');io.observe(e)});
};
/* ---- delivery helpers (used by the order page, admin page and rider page) ---- */
BC.hasPin=function(o){return !!o&&o.delivery_lat!=null&&o.delivery_lng!=null&&isFinite(Number(o.delivery_lat))&&isFinite(Number(o.delivery_lng))};
BC.addrText=function(o){return [o.delivery_street,o.delivery_barangay,[o.delivery_city,o.delivery_postal].filter(Boolean).join(' ')].filter(Boolean).join(', ')};
BC.mapsUrl=function(o){return 'https://www.google.com/maps/dir/?api=1&destination='+(BC.hasPin(o)?Number(o.delivery_lat)+','+Number(o.delivery_lng):encodeURIComponent(BC.addrText(o)))};
/* customer note without the address line that order.js adds at the start as a safety copy */
BC.noteOf=function(o){var s=String(o.instructions||'');if(o.is_delivery&&s.indexOf('Delivery: ')===0){var k=s.indexOf(' | ');return k>-1?s.slice(k+3):''}return s};
/* open a photo from a private storage bucket (staff only) in a new tab */
BC.openStored=function(bucket,path){
  if(!sb)return;
  var w=window.open('','_blank');
  return sb.storage.from(bucket).createSignedUrl(path,120).then(function(r){
    if(r&&r.data&&r.data.signedUrl&&w)w.location.href=r.data.signedUrl;
    else{if(w)w.close();alert('Could not open the photo.')}
  });
};
window.BC=BC;
})();

/* Mökki Cafe POS: runs fully in the browser and saves orders on this device (localStorage). */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const peso=n=>'₱'+Number(n).toLocaleString('en-PH',{maximumFractionDigits:2});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const store={get(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const r2=n=>Math.round(n*100)/100;
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dstr(new Date());
const daysAgo=n=>{const d=new Date();d.setDate(d.getDate()-n);return dstr(d)};
const STAT=['pending','preparing','ready','completed'];
const STAT_LABEL={pending:'Pending',preparing:'Preparing',ready:'Ready',completed:'Completed',cancelled:'Cancelled'};
const NEXT={pending:['preparing','Start preparing'],preparing:['ready','Mark ready'],ready:['completed','Mark completed']};

let cart=[],cat='All',type='Dine-in',pay='Cash',query='',disc={mode:'none',type:'amt',val:0};
let opt=null;

/* ---------- storage ---------- */
try{if(localStorage.getItem('sbc_sales')==null){const o=localStorage.getItem(['baja','da_sales'].join(''));if(o!=null)localStorage.setItem('sbc_sales',o)}}catch(e){}
const sales=()=>store.get('sbc_sales',[]).map(s=>{if(!s.status)s.status='completed';if(s.subtotal==null)s.subtotal=s.total;if(!s.discount)s.discount={label:'',amt:0};return s});
const saveSales=a=>store.set('sbc_sales',a);
const live=s=>s.status!=='cancelled';          /* counts toward sales */
const nextNo=()=>sales().filter(s=>s.date===today()).length+1;

/* ---------- menu helpers ---------- */
const itemAt=k=>{const [c,i]=k.split('.').map(Number);return {cat:MENU[c].c,item:MENU[c].i[i]}};
const sizeLabel=(it,k)=>(it.z&&it.z[k])||(k?'22oz':'16oz');

/* ---------- totals ---------- */
const subtotal=()=>r2(cart.reduce((a,l)=>a+l.p*l.q,0));
function discount(sub){
  if(disc.mode==='p10')return {label:'Discount 10%',amt:r2(sub*0.10)};
  if(disc.mode==='p20')return {label:'Senior / PWD 20%',amt:r2(sub*0.20)};
  if(disc.mode==='custom'){
    const v=Math.max(0,parseFloat($('#customVal').value)||0);
    const amt=disc.type==='pct'?r2(sub*Math.min(v,100)/100):Math.min(v,sub);
    return {label:disc.type==='pct'?'Discount '+v+'%':'Discount',amt:r2(amt)};
  }
  return {label:'',amt:0};
}
const total=()=>{const s=subtotal();return r2(s-discount(s).amt)};

/* ---------- menu grid ---------- */
function renderChips(){
  $('#chips').innerHTML=['All',...MENU.map(m=>m.c)].map(c=>`<button class="chip ${c===cat?'on':''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
}
function renderItems(){
  const q=query.toLowerCase();let out='';
  MENU.forEach((m,ci)=>{if(cat==='All'||m.c===cat)m.i.forEach((i,ii)=>{
    if(q&&!i.n.toLowerCase().includes(q))return;
    out+=`<button class="item" data-k="${ci}.${ii}"><b>${esc(i.n)}</b><span>${i.p.length>1?peso(i.p[0])+' / '+peso(i.p[1]):peso(i.p[0])}</span></button>`;
  })});
  $('#items').innerHTML=out||'<p class="empty">No items found.</p>';
}

/* ---------- item options dialog ---------- */
function openOpt(k){
  const {cat:c,item}=itemAt(k);
  if(item.p.length===1&&!MODS.forCat(c).length){addLine(item,c,0,{},1);return}
  opt={k,cat:c,item,s:0,sel:MODS.defaults(c),q:1};
  paintOpt();$('#dOpt').showModal();
}
function optPrice(){const r=MODS.resolve(opt.cat,opt.sel);return opt.item.p[opt.s]+r.extra}
function paintOpt(){
  const {item,cat:c}=opt;
  const sizes=item.p.length>1?`<div class="grp"><h4>Size</h4><div class="opts">${item.p.map((p,k)=>`<button data-sz="${k}" class="${k===opt.s?'on':''}">${esc(sizeLabel(item,k))}<small>${peso(p)}</small></button>`).join('')}</div></div>`:'';
  const groups=MODS.forCat(c).map(g=>`<div class="grp"><h4>${esc(g.name)}${g.multi?' <small>(pick any)</small>':''}</h4><div class="opts">${g.options.map(o=>{
    const on=g.multi?(opt.sel[g.id]||[]).includes(o.id):opt.sel[g.id]===o.id;
    return `<button data-g="${g.id}" data-o="${o.id}" class="${on?'on':''}">${esc(o.n)}${o.p?`<small>+${peso(o.p)}</small>`:''}</button>`}).join('')}</div></div>`).join('');
  $('#optBox').innerHTML=`<h3>${esc(item.n)}</h3>${sizes}${groups}
   <div class="row between optfoot"><div class="qty big"><button data-oq="-1">−</button><b>${opt.q}</b><button data-oq="1">+</button></div>
   <button class="primary grow" id="optAdd">Add · ${peso(optPrice()*opt.q)}</button></div><button class="ghost full" data-close>Cancel</button>`;
}
$('#dOpt').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!opt)return;
  if(t.hasAttribute('data-close')){$('#dOpt').close();return}
  if(t.dataset.sz!=null){opt.s=+t.dataset.sz}
  else if(t.dataset.g){
    const g=MODS.groups.find(x=>x.id===t.dataset.g);
    if(g.multi){const a=opt.sel[g.id]||(opt.sel[g.id]=[]),i=a.indexOf(t.dataset.o);i>-1?a.splice(i,1):a.push(t.dataset.o)}
    else opt.sel[g.id]=t.dataset.o;
  }
  else if(t.dataset.oq){opt.q=Math.max(1,Math.min(20,opt.q+(+t.dataset.oq)))}
  else if(t.id==='optAdd'){addLine(opt.item,opt.cat,opt.s,opt.sel,opt.q);$('#dOpt').close();return}
  else return;
  paintOpt();
});

/* ---------- cart ---------- */
function addLine(item,c,s,sel,q){
  const r=MODS.resolve(c,sel),size=item.p.length>1?sizeLabel(item,s):'';
  const p=item.p[s]+r.extra,key=[item.n,size,JSON.stringify(r.ids)].join('|');
  const l=cart.find(x=>x.k===key);
  l?l.q+=q:cart.push({k:key,n:item.n,size,labels:r.labels,p,q});
  renderCart();
}
function renderCart(){
  $('#orderNo').textContent='#'+nextNo();
  $('#lines').innerHTML=cart.length?cart.map((l,i)=>`<div class="line"><div><b>${esc(l.n)}</b> <small>${esc(l.size||'')}</small>${l.labels.length?`<div class="mods">${esc(l.labels.join(' · '))}</div>`:''}</div><small>${peso(l.p)}</small>
  <div class="qty"><button data-d="-1" data-i="${i}">−</button><b>${l.q}</b><button data-d="1" data-i="${i}">+</button><span class="lt">${peso(l.p*l.q)}</span></div></div>`).join(''):'<p class="empty">Tap an item to start an order.</p>';
  const sub=subtotal(),dc=discount(sub),t=r2(sub-dc.amt);
  $('#subtotal').textContent=peso(sub);
  $('#discRow').hidden=!dc.amt;$('#discLabel').textContent=dc.label||'Discount';$('#discAmt').textContent='−'+peso(dc.amt);
  $('#total').textContent=peso(t);
  $('#cashBox').style.display=pay==='Cash'?'block':'none';
  const c=parseFloat($('#cash').value)||0;
  $('#change').textContent=peso(Math.max(0,r2(c-t)));
  $('#btnCharge').disabled=!cart.length||(pay==='Cash'&&c<t);
  const q=[t,...[20,50,100,200,500,1000].filter(v=>v>=t&&v!==t)].slice(0,5);
  $('#quick').innerHTML=t?q.map(v=>`<button data-q="${v}">${peso(v)}</button>`).join(''):'';
  badge();
}
function resetOrder(){
  cart=[];$('#cash').value='';$('#note').value='';
  disc={mode:'none',type:'amt',val:0};$('#customVal').value='';$('#customRow').hidden=true;
  $$('#disc button').forEach(b=>b.classList.toggle('on',b.dataset.d==='none'));
  renderCart();
}

/* ---------- charge + receipt ---------- */
function charge(){
  const sub=subtotal(),dc=discount(sub),t=r2(sub-dc.amt),c=pay==='Cash'?(parseFloat($('#cash').value)||0):t;
  const d=new Date();
  const sale={no:nextNo(),date:today(),ts:d.getTime(),time:d.toLocaleTimeString('en-PH',{hour:'2-digit',minute:'2-digit'}),type,pay,note:$('#note').value.trim(),
    items:cart.map(({n,size,p,q,labels})=>({n,size,p,q,labels})),subtotal:sub,discount:dc,total:t,paid:c,change:Math.max(0,r2(c-t)),status:'pending'};
  const all=sales();all.push(sale);saveSales(all);
  showReceipt(sale);resetOrder();
}
function showReceipt(s){
  const lines=s.items.map(i=>`<div class="r"><span>${i.q} × ${esc(i.n)} ${esc(i.size||'')}</span><span>${peso(i.p*i.q)}</span></div>`+(i.labels&&i.labels.length?`<div class="rm">${esc(i.labels.join(', '))}</div>`:'')).join('');
  $('#receipt').innerHTML=`<h3>Mökki Cafe</h3><p>Dauin, Negros Oriental</p><p>Order #${s.no} · ${esc(s.date)} ${esc(s.time)}</p><p>${esc(s.type)} · ${esc(s.pay)}${s.note?' · '+esc(s.note):''}</p>${s.status==='cancelled'?'<p><b>CANCELLED</b></p>':''}<hr>`+lines+
   `<hr>${s.discount&&s.discount.amt?`<div class="r"><span>Subtotal</span><span>${peso(s.subtotal)}</span></div><div class="r"><span>${esc(s.discount.label||'Discount')}</span><span>−${peso(s.discount.amt)}</span></div>`:''}<div class="r"><b>Total</b><b>${peso(s.total)}</b></div>`+
   (s.pay==='Cash'?`<div class="r"><span>Cash</span><span>${peso(s.paid)}</span></div><div class="r"><span>Change</span><span>${peso(s.change)}</span></div>`:'')+`<p>Thank you! See you again.</p>`;
  $('#dReceipt').showModal();
}

/* ---------- orders board (kitchen / bar) ---------- */
function setStatus(no,date,st){
  const all=sales(),s=all.find(x=>x.no===no&&x.date===date);if(!s)return;
  s.status=st;if(st==='cancelled')s.cancelledAt=Date.now();saveSales(all);
}
function card(s,withBtns){
  const nx=NEXT[s.status];
  return `<div class="ocard st-${s.status}"><div class="row between"><b>#${s.no}${s.note?' · '+esc(s.note):''}</b><small>${esc(s.time)} · ${esc(s.type)}</small></div>
   <ul>${s.items.map(i=>`<li>${i.q} × ${esc(i.n)} ${esc(i.size||'')}${i.labels&&i.labels.length?`<div class="mods">${esc(i.labels.join(' · '))}</div>`:''}</li>`).join('')}</ul>
   <div class="row between"><b>${peso(s.total)}</b><small>${esc(s.pay)}</small></div>
   ${withBtns?`<div class="row">${nx?`<button class="primary sm" data-st="${nx[0]}" data-no="${s.no}" data-date="${s.date}">${nx[1]}</button>`:''}${s.status!=='cancelled'&&s.status!=='completed'?`<button class="danger sm" data-st="cancelled" data-no="${s.no}" data-date="${s.date}">Cancel</button>`:''}</div>`:''}</div>`;
}
function renderBoard(){
  const all=sales(),t=today();
  $('#board').innerHTML=STAT.map(st=>{
    const list=all.filter(s=>s.status===st&&(st!=='completed'||s.date===t)).sort((a,b)=>(a.ts||0)-(b.ts||0));
    return `<div class="col"><h4>${STAT_LABEL[st]} <span class="badge">${list.length}</span></h4>${list.map(s=>card(s,st!=='completed')).join('')||'<p class="empty">—</p>'}</div>`;
  }).join('');
}
function badge(){
  const n=sales().filter(s=>['pending','preparing','ready'].includes(s.status)).length;
  const b=$('#boardBadge');b.textContent=n;b.hidden=!n;
}
$('#board').addEventListener('click',e=>{
  const b=e.target.closest('[data-st]');if(!b)return;
  if(b.dataset.st==='cancelled'&&!confirm('Cancel order #'+b.dataset.no+'? It will be removed from the sales totals.'))return;
  setStatus(+b.dataset.no,b.dataset.date,b.dataset.st);renderBoard();badge();
});

/* ---------- history ---------- */
function renderHistory(){
  const d=$('#histDate').value||today();
  const list=sales().filter(s=>s.date===d).sort((a,b)=>b.no-a.no);
  $('#history').innerHTML=list.length?list.map(s=>`<div class="hrow ${s.status==='cancelled'?'cx':''}"><div><b>#${s.no}</b> · ${esc(s.time)} · ${esc(s.type)}${s.note?' · '+esc(s.note):''}<br><small>${s.items.map(i=>i.q+'× '+esc(i.n)).join(', ')}</small></div>
    <div class="hr"><b>${peso(s.total)}</b><small>${esc(STAT_LABEL[s.status])} · ${esc(s.pay)}</small><div class="row"><button class="sm" data-rc="${s.no}" data-date="${s.date}">Receipt</button>${s.status!=='cancelled'?`<button class="danger sm" data-cx="${s.no}" data-date="${s.date}">Cancel</button>`:''}</div></div></div>`).join(''):'<p class="empty">No orders on this date.</p>';
}
$('#history').addEventListener('click',e=>{
  const rc=e.target.closest('[data-rc]'),cx=e.target.closest('[data-cx]');
  if(rc){const s=sales().find(x=>x.no===+rc.dataset.rc&&x.date===rc.dataset.date);if(s)showReceipt(s)}
  if(cx){if(!confirm('Cancel order #'+cx.dataset.cx+'? It will be removed from the sales totals.'))return;setStatus(+cx.dataset.cx,cx.dataset.date,'cancelled');renderHistory();badge()}
});
$('#histDate').onchange=renderHistory;

/* ---------- sales dashboard ---------- */
function report(){
  const all=sales().filter(live),sum=a=>a.reduce((x,s)=>x+s.total,0);
  const t=today(),y=daysAgo(1);
  const mon=new Date();mon.setDate(mon.getDate()-((mon.getDay()+6)%7));const wk=dstr(mon);
  const day=all.filter(s=>s.date===t),yes=all.filter(s=>s.date===y),week=all.filter(s=>s.date>=wk&&s.date<=t);
  const by={},pays={};let given=0;
  day.forEach(s=>{pays[s.pay]=(pays[s.pay]||0)+s.total;given+=(s.discount&&s.discount.amt)||0;s.items.forEach(i=>{const k=i.n+(i.size?' '+i.size:'');by[k]=by[k]||[0,0];by[k][0]+=i.q;by[k][1]+=i.p*i.q})});
  const rows=Object.entries(by).sort((a,b)=>b[1][1]-a[1][1]);
  const best=Object.entries(by).sort((a,b)=>b[1][0]-a[1][0])[0];
  const bars=[...Array(7)].map((_,k)=>{const ds=daysAgo(6-k),v=sum(all.filter(s=>s.date===ds));return {ds,v}});
  const mx=Math.max(1,...bars.map(b=>b.v));
  const card=(l,a)=>`<div><small>${l}</small><b>${peso(sum(a))}</b><span>${a.length} order${a.length===1?'':'s'}${a.length?' · avg '+peso(sum(a)/a.length):''}</span></div>`;
  $('#report').innerHTML=`<h3>Sales dashboard</h3><div class="stat">${card('Today',day)}${card('Yesterday',yes)}${card('This week',week)}</div>
  <p><b>Best seller today:</b> ${best?esc(best[0])+' ('+best[1][0]+' sold)':'—'}</p>
  <div class="bars">${bars.map(b=>`<div><i style="height:${Math.round(b.v/mx*60)+2}px" title="${peso(b.v)}"></i><small>${b.ds.slice(5)}</small></div>`).join('')}</div>
  <p>${Object.entries(pays).map(([k,v])=>`${esc(k)}: <b>${peso(v)}</b>`).join(' · ')||'No sales yet today.'}${given?` · Discounts given: <b>${peso(given)}</b>`:''}</p>
  <table><tr><th>Item (today)</th><th>Qty</th><th>Sales</th></tr>${rows.map(([k,v])=>`<tr><td>${esc(k)}</td><td>${v[0]}</td><td>${peso(v[1])}</td></tr>`).join('')}</table>`;
  $('#dReport').showModal();
}
function csv(){
  const r=[['Order','Date','Time','Status','Type','Payment','Note','Item','Size','Options','Qty','Unit price','Line total','Order discount','Order total']];
  sales().forEach(s=>s.items.forEach(i=>r.push([s.no,s.date,s.time,s.status,s.type,s.pay,s.note||'',i.n,i.size||'',(i.labels||[]).join('; '),i.q,i.p,i.p*i.q,(s.discount&&s.discount.amt)||0,s.total])));
  const b=new Blob([r.map(x=>x.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n')],{type:'text/csv'});
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='mokki-cafe-sales.csv';a.click();
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.c){cat=t.dataset.c;renderChips();renderItems()}
  else if(t.dataset.k&&t.classList.contains('item'))openOpt(t.dataset.k);
  else if(t.dataset.d&&t.closest('.qty')){const l=cart[+t.dataset.i];l.q+=+t.dataset.d;if(l.q<1)cart.splice(+t.dataset.i,1);renderCart()}
  else if(t.dataset.q){$('#cash').value=t.dataset.q;renderCart()}
  else if(t.hasAttribute('data-close'))t.closest('dialog').close();
});
$$('#type button').forEach(b=>b.onclick=()=>{type=b.textContent;$$('#type button').forEach(x=>x.classList.toggle('on',x===b))});
$$('#pay button').forEach(b=>b.onclick=()=>{pay=b.textContent;$$('#pay button').forEach(x=>x.classList.toggle('on',x===b));renderCart()});
$$('#disc button').forEach(b=>b.onclick=()=>{disc.mode=b.dataset.d;$$('#disc button').forEach(x=>x.classList.toggle('on',x===b));$('#customRow').hidden=disc.mode!=='custom';renderCart()});
$('#customType').onchange=e=>{disc.type=e.target.value;renderCart()};
$('#customVal').oninput=renderCart;
$('#search').oninput=e=>{query=e.target.value;renderItems()};
$('#cash').oninput=renderCart;
$('#btnClear').onclick=resetOrder;
$('#btnCharge').onclick=charge;
$('#btnPrint').onclick=()=>window.print();
$('#btnReport').onclick=report;
$('#btnCsv').onclick=csv;
$('#btnBoard').onclick=()=>{renderBoard();$('#dBoard').showModal()};
$('#btnHistory').onclick=()=>{$('#histDate').value=today();renderHistory();$('#dHistory').showModal()};
$('#btnWipe').onclick=()=>{if(confirm('Delete ALL saved sales on this device? This cannot be undone.')){saveSales([]);$('#dReport').close();renderCart()}};
window.addEventListener('storage',e=>{if(e.key==='sbc_sales'){badge();if($('#dBoard').open)renderBoard()}});
renderChips();renderItems();renderCart();

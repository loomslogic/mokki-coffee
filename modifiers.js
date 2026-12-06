/* Mökki Cafe drink options (size is handled by the menu prices).
   Shared by the POS and the online ordering page.
   Edit names and prices here. p = extra peso charged for that choice (0 = free).
   def:1 marks the default choice. cats = the menu categories the group applies to. */
const MODS=(function(){
  var COFFEE=['Iced Series','Hot Series','Latte','Cold Brew'];
  var SHOTS=['Iced Series','Hot Series','Cold Brew'];
  var ICED=['Iced Series','Latte','Milk Tea','Fruit Tea & Soda','Cold Brew'];
  var DRINKS=['Iced Series','Hot Series','Latte','Milk Tea','Fruit Tea & Soda','Frappe','Cold Brew'];
  var groups=[
    {id:'milk',name:'Milk',cats:COFFEE,multi:false,options:[
      {id:'whole',n:'Whole milk',p:0,def:1},{id:'oat',n:'Oat milk',p:30},{id:'almond',n:'Almond milk',p:40}]},
    {id:'shots',name:'Espresso',cats:SHOTS,multi:false,options:[
      {id:'1',n:'1 shot',p:0,def:1},{id:'2',n:'2 shots',p:50},{id:'3',n:'Extra shot (3)',p:100}]},
    {id:'sugar',name:'Sugar',cats:DRINKS,multi:false,options:[
      {id:'0',n:'0%',p:0},{id:'25',n:'25%',p:0},{id:'50',n:'50%',p:0},{id:'75',n:'75%',p:0},{id:'100',n:'100%',p:0,def:1}]},
    {id:'ice',name:'Ice',cats:ICED,multi:false,options:[
      {id:'reg',n:'Regular ice',p:0,def:1},{id:'less',n:'Less ice',p:0},{id:'none',n:'No ice',p:0}]},
    {id:'addons',name:'Add-ons',cats:DRINKS,multi:true,options:[
      {id:'vanilla',n:'Vanilla syrup',p:20},{id:'caramel',n:'Caramel syrup',p:20},{id:'hazelnut',n:'Hazelnut syrup',p:20},
      {id:'boba',n:'Boba',p:20},{id:'cloud',n:'Sea salt cream cloud',p:25}]}
  ];
  function forCat(c){return groups.filter(function(g){return g.cats.indexOf(c)>-1})}
  function defaults(c){
    var s={};forCat(c).forEach(function(g){
      if(g.multi){s[g.id]=[];return}
      var d=g.options.filter(function(o){return o.def})[0];if(d)s[g.id]=d.id;
    });return s;
  }
  function pick(g,id){return g.options.filter(function(o){return o.id===id})[0]}
  /* selection -> {extra:number, labels:[...], ids:{group:[optionIds]}} (labels skip the free defaults) */
  function resolve(c,sel){
    var extra=0,labels=[],ids={};
    forCat(c).forEach(function(g){
      var v=sel&&sel[g.id];v=Array.isArray(v)?v:(v==null||v===''?[]:[v]);if(!g.multi)v=v.slice(0,1);
      ids[g.id]=v.slice();
      v.forEach(function(id){
        var o=pick(g,id);if(!o)return;
        extra+=o.p;
        if(g.multi)labels.push('+'+o.n);
        else if(!o.def)labels.push(g.id==='sugar'?o.n+' sugar':o.n);
      });
    });
    return {extra:extra,labels:labels,ids:ids};
  }
  function setGroups(list){groups=list||[]}
  return {get groups(){return groups},forCat:forCat,defaults:defaults,resolve:resolve,setGroups:setGroups};
})();

try{window.MODS=MODS}catch(e){}

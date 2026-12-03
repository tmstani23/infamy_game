// Node smoke test for src/ride_panel.js (Vehicle and mount panel, 2026-12-03) with a tiny fake DOM: what it shows on foot, on a ship, in the omnibus and on the horse, and the commands its buttons send
class El { constructor(t){this.tagName=t;this.children=[];this.style={setProperty(k,v){this[k]=v;}};this.dataset={};this._cls=new Set();this.listeners={};this._t='';this.hidden=false;}
  set textContent(v){this._t=String(v);if(v==='')this.children=[];} get textContent(){return this._t;}
  set className(v){this._cls=new Set(String(v).split(/\s+/).filter(Boolean));} get className(){return [...this._cls].join(' ');}
  get classList(){const s=this._cls;return{add:c=>s.add(c),remove:c=>s.delete(c),toggle:(c,on)=>{on=on===undefined?!s.has(c):!!on;on?s.add(c):s.delete(c);return on;},contains:c=>s.has(c)};}
  appendChild(c){this.children.push(c);return c;} set innerHTML(v){this._html=v;this.children=[];} get innerHTML(){return this._html||'';}
  addEventListener(k,f){(this.listeners[k]||=[]).push(f);} getBoundingClientRect(){return{left:0,top:0,right:10,bottom:10,width:10,height:10};} blur(){}
  closest(){return this;} }
globalThis.document={addEventListener(){},createElement:t=>new El(t),head:new El('head'),body:new El('body')};
globalThis.innerWidth=1920;globalThis.innerHeight=1080;globalThis.window=globalThis;globalThis.addEventListener=()=>{};
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};globalThis.Image=class{};
const { createRidePanel } = await import(new URL('../src/ride_panel.js', import.meta.url));
const sent=[]; const ents={
  h:{id:'h',type:'hero',owner:'p',place:'world',x:0,z:0},
  horse:{id:'horse',type:'horse',name:'Black Beauty',owner:'p',place:'world',x:40,z:0,hp:600,maxHp:620},
  ship:{id:'ship',type:'transport_ship',ship:true,warUnit:'transport',owner:'p',place:'world',x:0,z:0,hp:4500,maxHp:4500,sorder:{kind:'stay'}},
  t1:{id:'t1',type:'grunt',owner:'p',place:'world',inShip:'ship',aboard:'ship'},
  bus:{id:'bus',type:'omnibus',owner:'p',place:'world',hp:190,maxHp:800}};
const game={state:{tick:100,entities:ents},mounts:{mountOf:()=>ents.horse},ships:{riders:s=>Object.values(ents).filter(u=>u.inShip===s.id),holdOf:()=>12},
  omnibus:{isVehicle:e=>e&&['omnibus','rickshaw'].includes(e.type),riders:b=>Object.values(ents).filter(u=>u.aboard===b.id),near:()=>[]}};
const units={types:{transport_ship:{hp:4500},grunt:{}},rules:{}};
const ci={select:ids=>sent.push({select:ids}),mountKey:()=>sent.push('H'),mountUpKey:()=>sent.push('SH'),omnibusKey:()=>sent.push('Q'),armTarget:fn=>fn({x:1,z:2})};
const root=new El('div');
const p=createRidePanel({root,game,heroId:'h',crewInput:ci,units,send:c=>sent.push(c)});
const find=(n,pred,out=[])=>{if(pred(n))out.push(n);for(const c of n.children||[])find(c,pred,out);return out;};
const names=()=>find(root,n=>n._cls?.has('n')||n._cls?.has('ru')).map(n=>n._cls.has('ru')?find(n,x=>x.tagName==='span'&&!x._cls.size)[0]?.textContent:n.textContent);
const label=()=>find(root,n=>n._cls?.has('rp-name'))[0].textContent+' / '+find(root,n=>n._cls?.has('rp-stat'))[0].textContent;
const assert=(c,m)=>{if(!c){console.error('FAIL',m);process.exitCode=1;}else console.log('ok',m);};
p.update(); assert(label()==='On foot / Out on the island','on foot: '+label()); assert(names().join()==='Ride,Mount up,Get in','foot cmds '+names());
ents.h.inShip='ship';ents.h.aboard='ship'; p.update(); assert(label().startsWith('Transport / Lying still'),'ship: '+label()); console.log('  ',names().join());
assert(names().includes('Bow cannon')&&names().includes('Land all'),'ship cmds');
const land=find(root,n=>n._cls?.has('rc')).find(n=>find(n,x=>x.textContent==='Land all').length); land.listeners.mousedown[0]({button:0,stopPropagation(){}});
assert(sent.some(c=>c.type==='ship'&&c.action==='unload'),'land all sends unload');
const bow=find(root,n=>n._cls?.has('rc')).find(n=>find(n,x=>x.textContent==='Bow cannon').length); bow.listeners.mousedown[0]({button:0,stopPropagation(){}}); assert(sent.some(c=>c.type==='special'&&c.ability==='bowcannon'&&c.x===1),'bow cannon aims');
const seats=find(root,n=>n._cls?.has('rp-seats'))[0].innerHTML; assert(seats.includes('Hold 2 / 12'),'hold count');
delete ents.h.inShip; ents.h.aboard='bus'; ents.h.ride={kind:'omnibus'}; p.update(); assert(label().startsWith('Omnibus / Driving'),'bus: '+label()); console.log('  ',names().join());
delete ents.h.aboard; ents.h.mounted=true; ents.h.ride={kind:'horse',horse:'horse'}; ents.horse.rider='h'; p.update(); assert(label().startsWith('Black Beauty / Trotting'),'horse: '+label()); console.log('  ',names().join());
assert(find(root,n=>n._cls?.has('rp-tag'))[0]._cls.has('one'),'tag one line while riding');
delete ents.h.mounted; delete ents.h.ride; delete ents.horse.rider; p.update(); assert(!find(root,n=>n._cls?.has('rp-tag'))[0]._cls.has('one'),'tag full on foot');
console.log('stat', find(root,n=>n.tagName==='i')[0]?.textContent);

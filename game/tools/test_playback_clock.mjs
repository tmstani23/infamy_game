// Steady playback clock (2026-12-02): ticks arriving unevenly must still be drawn as even motion.
// Fake worker and fake time; compares against the old rule (blend restarts when the packet arrives).
import assert from 'node:assert/strict';
import {createSimWorkerClient} from '../src/sim_worker_client.js';

let time=0,seed=7;const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/2**32;
const game={state:{entities:{}},vision:{grid:()=>({visible:[],explored:[]})},territory:{refresh(){}}};
const packet=(tick,sequence)=>({type:'snapshot',diagnostics:{},packet:{tick,sequence,set:[['s:tick',tick]],remove:[],events:{},grid:[],map:false}});
let worker,acks=0;
const pending=createSimWorkerClient({game,options:{},match:{},now:()=>time,workerFactory:()=>worker={postMessage:m=>{if(m.type==='ack')acks++;},terminate(){}}});
worker.onmessage({data:packet(0,1)});
const client=await pending;
assert.equal(game.state.tick,0,'the first packet shows at once');

function run({frameMs,jitterMs,ticks=400}){
  // arrivals: an even 50 ms beat plus a random delay, landing only between frames (as onmessage does)
  const arrivals=[];for(let n=1;n<=ticks;n++)arrivals.push({tick:base+n,at:start+n*50+rnd()*jitterMs});
  let i=0,old={at:time,tick:base},lastNew=null,lastOld=null;const stepsNew=[],stepsOld=[];
  for(let f=1;start+f*frameMs<start+ticks*50;f++){
    time=start+f*frameMs+(rnd()-0.5)*2;
    while(i<arrivals.length&&arrivals[i].at<=time){worker.onmessage({data:packet(arrivals[i].tick,++sequence)});old={at:time,tick:arrivals[i].tick};i++;}
    client.advance();const shown=game.state.tick-1+client.alpha(),was=old.tick-1+Math.min(1,(time-old.at)/50);
    if(f>100){stepsNew.push(shown-lastNew.p-(time-lastNew.t)/50);stepsOld.push(was-lastOld.p-(time-lastOld.t)/50);}   // error against even motion, in ticks per frame
    lastNew={p:shown,t:time};lastOld={p:was,t:time};
  }
  for(;i<arrivals.length;i++)worker.onmessage({data:packet(arrivals[i].tick,++sequence)});time+=200;client.advance();
  base+=ticks;start=time+1000;time=start;   // a pause between runs: the clock must start over
  const rms=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length),max=a=>Math.max(...a.map(Math.abs));
  return {new:{rms:rms(stepsNew),max:max(stepsNew)},old:{rms:rms(stepsOld),max:max(stepsOld)}};
}
let base=0,start=0,sequence=1;
for(const c of [{frameMs:16.7,jitterMs:15},{frameMs:31,jitterMs:15},{frameMs:31,jitterMs:30},{frameMs:8,jitterMs:10}]){
  const r=run(c);
  console.log(`frame ${c.frameMs} ms, arrival spread ${c.jitterMs} ms: uneven step per frame (ticks) old rms ${r.old.rms.toFixed(3)} max ${r.old.max.toFixed(2)}, new rms ${r.new.rms.toFixed(3)} max ${r.new.max.toFixed(2)}`);
  assert.ok(r.new.rms<r.old.rms*0.5,'at least twice as even as restarting on arrival');
  assert.ok(r.new.rms<0.06,'motion is close to even');
}
assert.equal(game.state.tick,base,'every tick was shown');
assert.equal(acks,sequence,'every packet acknowledged');
// a same-tick packet (an urgent command) keeps the blend where it is
const a0=client.alpha();worker.onmessage({data:packet(base,++sequence)});client.advance();assert.equal(client.alpha(),a0);
client.dispose();
console.log('Playback clock passed');

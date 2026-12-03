import {applySnapshot} from './sim_snapshot.js';

export async function createSimWorkerClient({game,options,match,save=null,onError,workerFactory=()=>new Worker(new URL('./sim_worker.js',import.meta.url),{type:'module'}),now=()=>performance.now()}){
  const worker=workerFactory();
  let receivedAt=0,lastTick=null,span=1,diagnostics={},disposed=false,map=false,onSnapshot=()=>{},applyMs=0,maxApplyMs=0;
  const TICK_MS=50,MARGIN_MS=4,MAX_WAIT_MS=60,RESET_MS=150,queue=[];
  let phase=null,queuedTick=null,lastDue=-Infinity,drainTimer=null,drain=()=>{};
  let lastInput='',lastInputAt=-Infinity,request=0;const pending=new Map();
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{worker.terminate();reject(new Error('Simulation worker startup timed out'));},30000);
    let ready=false;
    const fail=error=>{clearTimeout(timeout);worker.terminate();disposed=true;reject(error);onError?.(error);};
    worker.onerror=e=>fail(new Error(e.message||'Simulation worker failed'));
    worker.onmessage=({data:m})=>{
      if(m.type==='fatal'){fail(new Error(m.message));return;}
      if((m.type==='save'||m.type==='loaded')&&pending.has(m.request)){const done=pending.get(m.request);pending.delete(m.request);done(m);return;}
      if(m.type!=='snapshot')return;
      try{
        // Ack on arrival so the worker keeps its 20 Hz beat; the packet itself waits for its turn below.
        worker.postMessage({type:'ack',sequence:m.packet.sequence});
        const at=now(),newTick=m.packet.tick!==queuedTick;let due=at;
        if(newTick&&queuedTick!=null){
          // Steady playback clock (2026-12-02, riding looked choppy): packets land unevenly (worker timer, tick
          // length, a busy frame), and restarting the blend on arrival made units freeze, then hop. Each tick now
          // gets a turn on an even 50 ms beat that follows the late edge of the arrivals: it rises fast when
          // packets come late, sinks slowly when they come early, and starts over after a pause or a long stall.
          const offset=at-m.packet.tick*TICK_MS;
          phase=phase==null||Math.abs(offset-phase)>RESET_MS?offset:phase+(offset-phase)*(offset>phase?0.5:0.02);
          due=Math.min(at+MAX_WAIT_MS,phase+m.packet.tick*TICK_MS+MARGIN_MS);
        }
        // never before an earlier packet's turn, so order holds (same-tick command packets follow their tick)
        due=Math.max(due,queue.length?queue[queue.length-1].due:lastDue);
        if(newTick)queuedTick=m.packet.tick;
        queue.push({m,due});drain();
        if(!ready){ready=true;clearTimeout(timeout);resolve();}
      }catch(error){fail(error);}
    };
    function apply({m,due}){
      const newTick=m.packet.tick!==lastTick;
      onSnapshot('before',newTick);const start=performance.now();applySnapshot(game,m.packet);
      applyMs=performance.now()-start;maxApplyMs=Math.max(maxApplyMs,applyMs);
      map=m.packet.map;diagnostics=m.diagnostics;lastDue=due;
      // Same-tick packets (urgent commands) must not restart interpolation, or moving units jump.
      // The blend starts at the tick's turn, not at the moment this frame got round to it.
      if(newTick){span=lastTick==null?1:Math.max(1,Math.min(4,m.packet.tick-lastTick));lastTick=m.packet.tick;receivedAt=due;}
      onSnapshot('after',newTick);   // newTick here too: the dawn autosave in main.js checks it (2026-11-30)
    }
    drain=()=>{
      if(disposed)return;
      try{
        while(queue.length&&queue[0].due<=now()+0.5)apply(queue.shift());
        clearTimeout(drainTimer);drainTimer=null;
        if(queue.length)drainTimer=setTimeout(drain,Math.max(0,queue[0].due-now()));   // frames stopped (hidden tab): still catch up
      }catch(error){fail(error);}
    };
    worker.postMessage({type:'init',options,match,save});
  });
  // one reply per request id (save / load), so overlapping asks never mix up
  const ask=m=>new Promise((resolve,reject)=>{if(disposed)return reject(new Error('Simulation stopped'));const id=++request;pending.set(id,resolve);worker.postMessage({...m,request:id});});
  return {
    input(data){
      if(disposed)return;
      const signature=JSON.stringify({...data,commands:undefined}),time=performance.now();
      const moving=data.movement&&(data.movement.right||data.movement.down);
      if(!data.commands?.length&&signature===lastInput&&(!moving||time-lastInputAt<100))return;
      lastInput=signature;lastInputAt=time;worker.postMessage({type:'input',...data});
    },
    observe(fn){onSnapshot=fn;},
    // Save and load (frontier F1): the worker answers between ticks.
    save(){return ask({type:'save'}).then(m=>m.save);},
    load(save){return ask({type:'load',save});},
    // Once at the top of each frame: shows any tick whose turn has come, so the state never changes mid-frame.
    advance(){drain();},
    alpha(){return Math.min(1,Math.max(0,(now()-receivedAt)/(TICK_MS*span)));},
    diagnostics:()=>({...diagnostics,applyMs,maxApplyMs,worker:true,queued:queue.length}),
    get map(){return map;},
    dispose(){disposed=true;clearTimeout(drainTimer);worker.terminate();},
  };
}

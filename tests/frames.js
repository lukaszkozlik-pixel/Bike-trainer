// node tests/frames.js — ekran 120 Hz, trenażer wysyła dane co 250 ms.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const code=fs.readFileSync(__dirname+"/../bike.js","utf8");
for(const fps of [15,30,60,0]){
  let remove,visibility,time=0,id=0;
  const callbacks=new Map(),positions=[],canvas={};
  let renderCount=0;
  const native=()=>{renderCount++;};
  const map={triggerRepaint:native,getPitch:()=>65,isMoving:()=>false,isZooming:()=>false,once:(ev,cb)=>{remove=cb;}};
  const state={map,running:true,followMap:true,lastSpeed:36,totalM:500};
  const ctx={state,clearTimeout,setTimeout,getElapsed:()=>time/1000,document:{body:{classList:{contains:()=>true}},
      addEventListener:(ev,cb)=>{visibility=cb;},removeEventListener:()=>{}},
    requestAnimationFrame:cb=>{callbacks.set(++id,cb);return id;},
    cancelAnimationFrame:n=>callbacks.delete(n),performance:{now:()=>time},
    scenePrefs:{fps},menuDlg:{open:false},touching:false,riderCadence:()=>90};
  vm.runInNewContext(code,ctx);
  ctx.followPosition=d=>positions.push(d);
  ctx.mountRideFrames(map,{getElement:()=>canvas});
  for(let i=0;i<=120;i++){
    time=i*1000/120;
    if(i%30===0)Object.assign(state,{positionM:time/100,lastPositionAt:time,lastSpeedAt:time});
    map.triggerRepaint();map.triggerRepaint();
    assert.equal(callbacks.size,1);
    const cb=callbacks.get(id);callbacks.clear();cb(time);
    assert.equal(state.positionM,Math.floor(i/30)*2.5);
  }
  assert.equal(renderCount,fps?fps+1:242);
  assert.equal(positions.length,1+(fps||120));
  positions.forEach((v,i)=>assert.ok(Math.abs(v-10*i/(fps||120))<1e-6));
  assert.ok(Math.abs(canvas.crankPhase-Math.PI)<1e-6);
  assert.ok(Math.abs(canvas.wheelPhase-2*Math.PI*(36/7.56%1))<1e-6);
  map.stopFrames();assert.equal(callbacks.size,0);
  map.startFrames();map.startFrames();assert.equal(callbacks.size,1);
  ctx.document.hidden=true;visibility();assert.equal(callbacks.size,0);
  ctx.document.hidden=false;visibility();assert.equal(callbacks.size,1);
  remove();assert.equal(map.triggerRepaint,native);assert.equal(callbacks.size,0);
  console.log(fps||'Bez limitu',positions.length-1,'aktualizacji,',positions.at(-1),'m');
}

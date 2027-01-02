"""Sprawdza liczbę renderów MapLibre i wskazanie licznika przy wielu żądaniach na klatkę."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":720,"height":530},device_scale_factor=1.5)
    g.set_default_timeout(20000)
    errors=[];web=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(str(e)[:160])))
    g.on("console",lambda m:print(m.text[:160]) if m.type in ('error','warning') else None)
    g.on('dialog',lambda d:d.accept())
    g.route('https://**',lambda r:(web.append(r.request.url),r.abort()))
    g.goto((root/'index.html').as_uri())
    g.wait_for_function('!!state.db')
    rates=g.evaluate("""async()=>{
      const el=document.createElement("div");
      el.style="width:96px;height:96px;position:fixed;inset:0;z-index:99999";
      document.body.append(el);
      const m=new maplibregl.Map({container:el,style:{version:8,sources:{},layers:[
        {id:"bg",type:"background",paint:{"background-color":"#567890"}}]},interactive:false,attributionControl:false});
      await new Promise(r=>m.once("load",r));
      Object.assign(state,{map:m,running:true,followMap:true,lastSpeed:20,lastPositionAt:performance.now(),
        lastSpeedAt:performance.now(),totalM:500,positionM:0});
      document.body.classList.add("ride-mode");
      followPosition=()=>m.triggerRepaint();
      scenePrefs.meter=true;
      monitorRideMap(m);
      mountRideFrames(m,{getElement:()=>document.createElement('canvas')});
      const counts=[];
      for(const fps of [0,30,15,60]){
        scenePrefs.fps=fps;m.resetMeter();
        let renders=0;
        const hit=()=>renders++;
        m.on('render',hit);
        const t=performance.now();
        await new Promise(resolve=>{
          function tick(){
            state.lastSpeedAt=performance.now();
            for(let i=0;i<5;i++)m.triggerRepaint();
            if(performance.now()-t<2400)requestAnimationFrame(tick);
            else resolve();
          }
          tick();
        });
        counts.push([fps,renders*1000/(performance.now()-t),el.querySelector('.map-fps').textContent]);
        m.off('render',hit);
      }
      state.running=false;m.remove();return counts;
    }""")
    print(rates)
    for cap,actual,label in rates:
        assert actual>0 and (not cap or actual<=cap+1.5)
        assert label.split()[0].isdigit() and (not cap or int(label.split()[0])<=cap+2)
    assert not errors,errors
    b.close()

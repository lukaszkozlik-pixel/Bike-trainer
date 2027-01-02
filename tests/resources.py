"""Test FPS, zatrzymywania renderowania i pamięci w Chromium."""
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
    g.evaluate('''()=>{
      mapOptions.source='local';$('showSim').click();$("sceneView").value="chase";$("sceneView").onchange();
      const create=createMap;
      createMap=(id,config)=>{
        if(id==="map"){
          const pts=config.points;
          function box(x,y,w,h,tags){
            return vectorFeature({tags,geometry:[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]].map(([u,v])=>({lon:15+u/71000,lat:50+v/111320}))});
          }
          const features=[lineFeature(pts.map(coordsOf),{type:"road",rank:2}),box(14,-50,290,400,{landuse:"forest"})];
          for(let i=0;i<10;i++)features.push(box(-29-3*(i%2),23*i,16,14,{building:"yes","building:levels":2+i%3}));
          features.push(box(-130,240,240,180,{landuse:"forest"}));
          routePacks.set(pts,{data:{type:"FeatureCollection",features}});
        }
        const m=create(id,config);
        if(id==="map")m.on("error",e=>console.error(e.error.message));
        return m;
      };
    }''')
    points=''.join(f'<trkpt lat="{50+min(i,25)*.0001}" lon="{15+max(0,i-10)*.000055+max(0,i-25)*.0001}"><ele>200</ele></trkpt>' for i in range(50))
    g.set_input_files('#gpxInput',dict(name='Test.gpx',mimeType='application/gpx+xml',buffer=f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()))
    web.clear();g.click('#goBtn')
    g.wait_for_function('state.running&&state.map?.isStyleLoaded()&&state.map.getLayer("scenery")')
    g.wait_for_function('state.positionMarker.getElement().wheelPhase>0')

    assert g.evaluate('scenePrefs.fps===30&&!scenePrefs.meter&&!scenePrefs.motor')
    g.evaluate('()=>$("gfx-meter").click()')
    g.wait_for_function('/^[0-9]+ FPS$/.test(document.querySelector(".map-fps").textContent)')
    print("OK licznik renderowania mapy")
    g.click('#menuBtn')
    g.wait_for_function('state.map.rideHidden')
    a=g.evaluate('state.map.worldTime')
    g.wait_for_timeout(700)
    assert a==g.evaluate('state.map.worldTime')
    g.click('#menuDlg header button')
    g.wait_for_function('t=>!state.map.rideHidden&&state.map.worldTime>t',arg=a)
    print("OK ukrycie mapy i wznowienie")
    cdp=g.context.new_cdp_session(g)
    g.evaluate('()=>{state.map.stopFrames();stopSimFrames();clearInterval(state.timer)}')
    samples=[]
    for i in range(5):
        g.evaluate("""i=>{
          const m=state.map,night=daylightAt("night");
          for(let k=0;k<1200;k++){
            const t=(1200*i+k)*.2;
            const d=10+((t*6)%365),p=pointAt(d);
            roadMesh(m,[p.lon,p.lat],d,t,night,true);
            if(k%50===0)roadMesh(m,[p.lon,p.lat],d,t,night,false);
          }
          m.triggerRepaint();
        }""",i)
        cdp.send('HeapProfiler.collectGarbage')
        samples.append(round(cdp.send('Runtime.getHeapUsage')['usedSize']/1048576,2))
    print("Sterta JS w MiB po kolejnych 4 min symulowanego ruchu",samples)
    assert samples[-1]<samples[0]+12
    assert not errors,errors
    b.close()

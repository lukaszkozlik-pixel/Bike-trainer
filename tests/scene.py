"""Model WebGL i lokalna scena z syntetycznymi obiektami OSM."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":844,"height":390},device_scale_factor=1.5)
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
          const features=[lineFeature(pts.map(coordsOf),{type:"road",rank:2}),box(22,-50,290,400,{landuse:"forest"})];
          for(let i=0;i<10;i++)features.push(box(-46,22*i,23,14,{building:"yes","building:levels":2+i%3}));
          features.push(box(-5,246,10,9,{building:"yes",height:"14"}));
          routePacks.set(pts,{data:{type:"FeatureCollection",features}});
        }
        const m=create(id,config);
        if(id==="map")m.on("error",e=>console.error(e.error.message));
        return m;
      };
    }''')
    points=''.join(f'<trkpt lat="{50+min(i,25)*.0004}" lon="{15+max(0,i-25)*.0005}"><ele>200</ele></trkpt>' for i in range(50))
    g.set_input_files('#gpxInput',dict(name='Test.gpx',mimeType='application/gpx+xml',buffer=f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()))
    web.clear();g.click('#goBtn')
    g.wait_for_function('state.running&&state.map?.isStyleLoaded()&&state.map.getLayer("scenery")')
    g.wait_for_function('state.positionMarker.getElement().wheelPhase>0')
    assert g.evaluate('state.positionMarker.getElement().dataset.model==="3d"&&state.map.getPitch()>70')
    assert g.evaluate('state.map.querySourceFeatures("scenery").some(f=>f.properties.top===6)')
    assert g.evaluate('state.map.querySourceFeatures("scenery").some(f=>f.properties.base===2)')
    g.evaluate("""()=>{
      pauseRoute();state.cameraView="rear";seekSim(260);state.map.refreshScene()
    }""")
    g.wait_for_function('Array.isArray(state.map.getFilter("scenery-faded"))&&state.map.isStyleLoaded()')
    assert g.evaluate("""()=>{
      const m=state.map,ids=m.getFilter("scenery-faded")[2][1];
      const parts=m.querySourceFeatures("scenery").filter(f=>ids.includes(f.properties.object));
      return parts.some(f=>f.properties.top===14)&&parts.some(f=>f.properties.base===14)&&
        !parts.some(f=>f.properties.top===6)&&m.getPaintProperty("scenery-faded","fill-extrusion-opacity")<.2;
    }""")
    if os.getenv("SNAP"):g.screenshot(path='/tmp/blocker.png')
    g.evaluate("state.map.setBearing(180)")
    g.wait_for_function('state.map.getFilter("scenery-faded")===false')
    assert g.evaluate("""()=>{
      const d=state.distances[25];
      if(!(bikeLean(d,22)>bikeLean(d,5)&&bikeLean(d,5)>0&&bikeLean(100,25)===0&&bikeLean(d,0)===0))return false;
      const orig=state.points;
      try{
        state.points=orig.map(p=>({...p,lon:30-p.lon}));
        if(!(bikeLean(d,22)<0))return false;
      }finally{state.points=orig}
      seekSim(d);state.running=true;state.lastSpeedAt=performance.now();state.lastSpeed=25;
      turnBike(d);const el=state.positionMarker.getElement();
      const leans=+el.dataset.lean>10&&+el.dataset.lean<=28&&el.dataset.model==="3d";
      state.running=false;turnBike(d);return leans&&+el.dataset.lean===0;
    }""")
    print("OK zasłonięcie, dach, powrót widoczności, zakręty w obie strony i zatrzymanie")
    g.evaluate('seekSim(0);state.map.refreshScene();$("simPlay").click()')
    g.wait_for_function('state.running')
    sizes=g.evaluate("""()=>[15,16,17.65,19].map(z=>{
        state.map.setZoom(z);return state.positionMarker.getElement().offsetWidth;
    })""")
    assert sizes[0]<=sizes[1]<sizes[2]<sizes[3]<100,sizes
    print("Rozmiary znacznika",sizes)
    for mode in ('chase','classic','side','opposite','drone','rear','front'):
        if mode=='drone':g.set_viewport_size({"width":390,"height":812})
        g.click('#rideCameraBtn');g.click('[data-camera="'+mode+'"]')
        assert g.evaluate("""mode=>state.running&&state.followMap&&state.cameraView===mode&&
           Math.abs(state.map.getPitch()-rideViews[mode].pitch)<.2&&
           preferences.getItem('elite3DView')==='chase'""",mode)
        if mode=='drone':
            assert g.evaluate("""()=>{
                const m=state.map;
                followPosition(400,true);const a=m.getBearing();
                followPosition(1300,true);const b=m.getBearing();
                followPosition(state.positionM,true);
                return routeBearing(1300)>85&&Math.abs(a)<.01&&Math.abs(b)<.01&&
                  m.getLayoutProperty("road-grain","visibility")==="none";
            }""")
        else:
            assert g.evaluate('state.map.getZoom()>=18 && state.map.getLayoutProperty("road-grain","visibility")==="visible"')
        g.wait_for_timeout(600)
        if os.getenv("SNAP"):g.screenshot(path='/tmp/scene-'+mode+'.png')
    assert g.evaluate("""()=>{
      const m=state.map;
      $("pavement").click();
      if(m.getLayoutProperty("road-grain","visibility")!=="none")return false;
      $("pavement").click();
      return Object.keys(surfaceData).every(t=>m.hasImage("pave-"+t))&&m.getLayoutProperty("road-grain","visibility")==="visible";
    }""")
    g.evaluate('()=>$("perspectiveBtn").click()')
    assert g.evaluate('state.map.getLayoutProperty("road-grain","visibility")==="none"')
    assert g.evaluate('state.positionMarker.getElement().dataset.model==="classic"&&state.map.getLayoutProperty("scenery","visibility")==="none"')
    g.evaluate('()=>{$("perspectiveBtn").click();$("sceneWorld").click();$("sceneRider").click()}')
    assert g.evaluate('state.positionMarker.getElement().dataset.model==="classic"&&state.map.getLayoutProperty("scenery","visibility")==="none"')
    g.evaluate("void finishRide()")
    g.wait_for_selector('#appConfirm[open]');g.keyboard.press('Escape')
    g.wait_for_selector('#appConfirm',state='detached')
    assert g.evaluate("state.running&&state.simulating")
    assert not errors and not web,(errors,web)
    print("OK kolarz, budynki, drzewa, siedem kamer, 2D i tryb lokalny")
    b.close()

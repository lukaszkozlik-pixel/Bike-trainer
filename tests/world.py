"""Żywy świat — kontrolowana pozycja kamery i czas na lokalnej trasie testowej."""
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

    g.evaluate('''()=>{
      const m=state.map;
      views.route="map";updateDashboard(true);showSimPanel(false);
      m.stopFrames();stopSimFrames();clearInterval(state.timer);
      state.startedAt=Date.now()-7600;state.motionV=7.6;state.lastSpeed=27.36;
      seekSim(62);m.worldTime=9.6;m.worldDistance=62;
      m.triggerRepaint();
    }''')
    g.wait_for_function('state.map.getLayer("road-world")&&state.map.isStyleLoaded()')
    assert g.evaluate("""()=>{
      const m=state.map,p=pointAt(62),original=state.points;
      const rider=state.positionMarker.getLngLat(),axis=coordsOf(p);
      if(rider.lng<=p.lon||Math.abs(rider.distanceTo(maplibregl.LngLat.convert(axis))-1.5)>.02)return false;
      const t=(62-36)/5.25;
      const other=worldTraffic(62,500,t,0).find(o=>o.speed===5.25);
      if(other.at!==62||other.side<2.35||other.side>3)return false;
      const unit=maplibregl.MercatorCoordinate.fromLngLat(axis).meterInMercatorCoordinateUnits();
      for(const z of [15.5,18.15,19.1,20.15,21]){
        const density=unit*512*2**z;
        const reference=86/(3.88*unit*512*2**20.15);
        if(Math.abs(trafficRiderScale(z,unit)/trafficScale(z)/reference-1)>.04)return false;
        if(z>=17.5&&trafficScale(z)*1.76>2.2)return false;
        const height=trafficRiderScale(z,unit)*density*1.77;
        if(Math.abs(height/(riderPixels(z)*1.71/3.88)-1)>.06)return false;
      }
      try{
        state.points=original.slice().reverse();buildDistances();
        const d=state.totalM-62,back=riderCoords(d,m);
        return back[0]<p.lon&&Math.abs(rider.distanceTo(maplibregl.LngLat.convert(back))-3)<.03&&
          riderCoords(d,m,0)[0]===pointAt(d).lon&&state.positionM===62;
      }finally{state.points=original;buildDistances();}
    }""")
    print("OK środek prawego pasa, odwrócenie trasy, wyprzedzanie, skala na pięciu przybliżeniach")
    if os.getenv("SNAP"):
        g.evaluate("state.map.worldTime=(62-36)/5.25;state.map.triggerRepaint();void 0")
        g.wait_for_timeout(450)
        g.screenshot(path='/tmp/pass311.png')
    for mode in ('day','night','dusk'):
        g.evaluate('''mode=>{
          const el=$("gfxDaytime");el.value=mode;el.onchange();
          state.map.worldTime=9.6;state.map.triggerRepaint();
        }''',mode)
        g.wait_for_timeout(850)
        assert g.evaluate('state.map.bikeLit')==(mode!='day')
        if os.getenv('SNAP'):g.screenshot(path='/tmp/world-'+mode+'.png')
    # Przejazd od startu GPX. Sprawdzamy reflektory i wyprzedzanie w obu kierunkach.
    g.evaluate("""()=>{
      const m=state.map;m.rideFleet={};
      const select=$("gfxDaytime");select.value="night";select.onchange();
      for(let i=0;i<=80;i++)worldTraffic(i*.7,state.totalM,i*.1,0,m.rideFleet);
      seekSim(56);m.worldTime=8;m.triggerRepaint();
    }""")
    g.wait_for_timeout(650)
    if os.getenv("SNAP"):g.screenshot(path='/tmp/lights312.png')
    assert g.evaluate("""()=>{
      const m=state.map;
      for(let i=81;i<=150;i++)worldTraffic(i*.7,state.totalM,i*.1,0,m.rideFleet);
      seekSim(105);m.worldTime=15;m.triggerRepaint();
      return m.rideFleet.cars.some(c=>c.dir===1&&c.passing&&c.side<0&&c.at>105);
    }""")
    g.wait_for_timeout(650)
    if os.getenv("SNAP"):g.screenshot(path='/tmp/pass312.png')
    assert g.evaluate('''()=>{
      const a=worldTraffic(62,500,7.6,0),b=worldTraffic(62,500,8.6,0);
      if(!a.some(o=>o.kind==="car")||!a.some(o=>o.kind==="bike")||!a.some((o,i)=>o.at!==b[i]?.at))return false;
      const m=state.map,night=daylightAt("night"),day=daylightAt("day");
      if(day.night||!night.night||!daylightAt("auto",new Date(2027,0,1,1)).night)return false;
      const geometry=moving=>roadMesh(m,m.getCenter(),62,7.6,night,moving).vertices;
      if(!geometry(true).every(Number.isFinite)||!geometry(false).length)return false;
      const s=sceneData(m.pack.data.features,15,50);
      if(!worldShadows(s,day).features.length||worldShadows(s,night).features.length)return false;
      for(const key of ["cars","cyclists","lamps","plants","rails","signs","hills","km","bikeLights","shadows"])
        $("gfx-"+key).click();
      return !geometry(true).length&&!geometry(false).length&&!m.bikeLit&&!worldShadows(s,day).features.length;
    }''')
    assert not errors and not web,(errors,web)
    print("OK ruch, pora dnia, światła, cienie i wyłączenie wszystkich elementów offline")
    b.close()

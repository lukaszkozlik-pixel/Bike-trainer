"""Regresje po jeździe — HUD, pętle, dynamika, menu i podwójne skrzyżowanie."""
from fixture import trainer_page
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv("DISPLAY"))
    g=b.new_page(viewport={"width":948,"height":420})
    errors=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(e.stack[:240])))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(16000)
    g.route('https://**',lambda r:r.abort())
    g.goto(trainer_page());g.wait_for_function('state.controlGranted')
    def snap(name):
        if os.getenv('SNAP'):g.screenshot(path='/tmp/options'+name+'.png')
    g.click('[data-go=settings]');g.click('#tileSettings summary');g.uncheck('[data-tile=run]')
    g.click('#rideGroup > summary');g.click('#aeroOptions summary');g.select_option('#riderPosture','legacy')
    assert g.evaluate('drive.area===.32')
    g.select_option('#riderPosture','normal');g.fill('#dragAdjust','135')
    assert g.evaluate('drive.area>.53 && equilibriumSpeed(0,-5,84,drive.area)<equilibriumSpeed(0,-5,84,.32)')
    g.fill('#riderHeight','185');g.press('#riderHeight','Tab')
    g.reload();g.wait_for_function('state.controlGranted')
    assert g.is_hidden('[data-go=run]') and g.is_visible('[data-go=settings]')
    assert g.evaluate('drive.area>.54 && riderHeight.value==="185"')
    g.click('[data-go=settings]');g.click('#tileSettings summary');g.click('#tileSettings button')
    g.click('#rideGroup > summary');g.click('#aeroOptions summary');g.click('#resetAero')
    print('Prędkości',g.evaluate('[.32,.4,.5].map(a=>[equilibriumSpeed(150,0,84,a),equilibriumSpeed(0,-5,84,a)])'))
    g.click('#settingsDlg header button')
    assert g.is_visible('[data-go=run]')
    assert g.evaluate("""()=>{
      const clean=arr=>{const route={points:arr.map(ele=>({ele})),distances:arr.map((_,i)=>10*i)};repairGpxSpikes(route);return route.points.map(p=>p.ele)};
      return clean([99,100,155,156,103,104]).join()==="99,100,101,102,103,104"&&clean([98,100,102,104,102,100,98])[3]===104&&clean([90,40,90])[1]===90;
    }""")
    print('OK menu, opór, filtr GPX')
    points=''.join(f'<trkpt lat="{50+i*.0002}" lon="15"><ele>{100+i}</ele></trkpt>' for i in range(50))
    g.evaluate('mapOptions.source="local"')
    g.set_input_files('#gpxInput',dict(name='Test.gpx',mimeType='application/gpx+xml',buffer=f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()))
    g.click('#goBtn');g.click('#simulatePedals');g.wait_for_function('state.running&&state.map?.isStyleLoaded()')
    g.evaluate('pauseRoute();state.ftp=200;state.lastPower=130;updateZoneStrip()')
    g.wait_for_selector('#pauseResume')
    assert g.evaluate("""()=>{const p=pauseResume.getBoundingClientRect(),m=$("map").getBoundingClientRect();
      return Math.abs(p.x+p.width/2-m.x-m.width/2)<2&&Math.abs(p.y+p.height/2-m.y-m.height/2)<2}""")
    assert g.locator('#hudZones i:visible').count()==7
    snap('hud')
    g.click('#pauseResume');g.wait_for_function('state.running')
    assert g.evaluate("""()=>{
      state.lastPower=130;updateZoneStrip();
      return Math.abs(parseFloat(document.querySelector('#hudZones .on').style.getPropertyValue('--within'))-50)<.1;
    }""")
    g.evaluate("""()=>{
      pauseRoute();state.elapsedBase=120;state.positionM=state.totalM;
      state.rec=[{ts:Date.now()-119000,t:1,dist:5,lap:0},{ts:Date.now()-60000,t:60,dist:state.totalM/2,lap:0},{ts:Date.now(),t:120,dist:state.totalM,lap:0}];routeEnd();
    }""")
    g.locator('#endDlg button',has_text='od początku').click()
    g.wait_for_function('state.running && ghost && ghostMarker && state.extraM>0')
    assert g.evaluate('ghost.elapsed===120 && state.lapStarted===120 && ghostMarker.getLngLat().lat<50.001')
    g.evaluate('pauseRoute();state.elapsedBase=180;updateHud()')
    assert g.evaluate('Math.abs(ghostMarker.getLngLat().lat-50.0049)<.0001')
    assert g.evaluate("""()=>{
      const z=climbResult;
      return z(12,[]).includes('#ffd04a')&&z(12,[10]).includes('#d9e3ed')&&z(12,[10,11]).includes('#db9058')&&!z(12,[1,2,3]).includes('<svg')&&
      !routeData(state.points,state.rec,false).features.some(x=>x.properties.kind==='slope')
    }""")
    print("OK pauza, pasek stref, duch, korony i kolory w podsumowaniu")
    g.evaluate("""()=>{
      const pts=[[0,0],[0,.0007],[0,.00088],[0,.005],[-.006,.0007],[.006,.00088]].map(([x,y])=>({lat:50+y,lon:15+x}));
      const way=(id,name,nodes)=>({type:"way",id,tags:{highway:"residential",name},nodes,geometry:nodes.map(n=>pts[n])});
      const graph=roadGraph(pts[0],[way(1,"Główna",[0,1,2,3]),way(2,"Pierwsza",[1,4]),way(3,"Druga",[2,5])]);
      const first=roadStart(graph,pts[0]),leg=roadLeg(graph,first.point,first.options[0]);
      const cache=new Map();
      for(const p of leg.points)p.ele=100;
      const j=leg.junctions[0],option=j.options.find(e=>e.exitName==="Druga");
      for(const p of roadLeg(graph,leg.points[j.index],option).points)cache.set(p.lat.toFixed(5)+","+p.lon.toFixed(5),100);
      selectRoute({name:"Test",points:leg.points,roam:roamSession(leg.junctions,graph,cache)});
      goRide();updateLive()
    }""")
    g.wait_for_selector('#roadChoices button')
    assert g.locator('#roadChoices button').count()==3
    assert g.evaluate('state.roam.junctions[0].grouped')
    snap('choices')
    g.locator('#roadChoices button',has_text="Druga").click()
    g.wait_for_function('!state.roam.job&&pointAt(190).lon>15.001')
    g.evaluate('state.positionM=85;updateLive()')
    assert not g.is_visible('#roadChoices')
    assert not errors,errors[:2]
    print('OK jeden wybór, przejazd przez pierwszy węzeł i skręt na drugim')
    b.close()

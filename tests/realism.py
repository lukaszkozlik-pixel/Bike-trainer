"""Model prędkości, ukryta symulacja, radio, historia i znaczniki."""
from pathlib import Path
import os,io,wave
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv('DISPLAY'))
    g=b.new_page(viewport={"width":390,"height":844},timezone_id="Europe/Warsaw")
    errors=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(str(e)[:160])))
    g.on('dialog',lambda d:d.accept())
    g.set_default_timeout(16000)
    audio=io.BytesIO()
    with wave.open(audio,'wb') as w:
        w.setparams((1,2,8000,0,'NONE',''));w.writeframes(bytes(480000))
    # W środowisku testowym bez sieci tylko kontrolowany adres stacji
    # zamieniamy na lokalny WAV. Pozostawiamy natywny odtwarzacz przeglądarki.
    import base64
    g.add_init_script("""{
      const desc=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'src');
      Object.defineProperty(HTMLMediaElement.prototype,'src',{...desc,set(value){
        if(value==='https://test.invalid/test.wav'){
          window.tuned=value;
          value=URL.createObjectURL(new Blob([Uint8Array.from(atob('"""+base64.b64encode(audio.getvalue()).decode()+"""'),c=>c.charCodeAt(0))],{type:'audio/wav'}));
        }
        desc.set.call(this,value);
      }});
    }""")
    g.route('https://**',lambda r:r.abort())
    g.goto((root/'index.html').as_uri());g.wait_for_function('!!state.db')
    g.evaluate('mapOptions.source="local"')
    assert g.evaluate("""()=>{
      const f=advanceMotion,flat=f(10,0,0,5),down=f(10,0,-6,5),up=f(10,0,6,5);
      const a=f(0,200,0,2),b=f(a.speed,200,0,2),c=f(0,200,0,4);
      return down.speed>10 && flat.speed<10 && up.speed<flat.speed && up.speed>0 &&
       f(0,0,5,20).meters===0 && f(10,0,0,5,{...drive,crr:.015}).speed<flat.speed &&
       Math.abs(a.meters+b.meters-c.meters)<.001;
    }""")
    g.set_input_files('#gpxInput',str(root/'Demo.gpx'));g.wait_for_selector('#goBtn')
    assert not g.locator('#simBtn').count() and g.is_hidden('#routeDlg .simNotice')
    g.click('#routeDlg header button')
    g.click('[data-go=settings]');g.click('#rideGroup > summary');g.check('#showSim');g.click('#mapGroup > summary');g.select_option('#mapSource','local');g.click('#settingsDlg header button')
    g.reload();g.click('#home .musicLink');g.click('#modeRadio')
    g.click('#radioPanel summary')
    g.fill('#stationName','Moje radio');g.fill('#stationUrl','https://test.invalid/test.wav');g.click('#stationAdd')
    g.click('#tune');g.wait_for_function('window.tuned && !audio.paused && audio.currentTime>0')
    g.click('#modeFiles');assert g.evaluate('audio.paused && !audio.hasAttribute("src")')
    g.click('#modeRadio');assert g.locator('#stationList option').count()==2
    g.context.set_offline(True);g.wait_for_selector('#tune:disabled');g.context.set_offline(False)
    g.click('#menuDlg header button')
    print('OK dynamika, radio i powrót do plików')
    g.evaluate("""async()=>{
      for(const date of ['2026-03-01','2026-03-02','2026-02-28','2026-02-26']){
        const id=Date.parse(date+'T12:00:00');await actTx('readwrite',s=>s.put({kind:'gym',id,title:'Siła',elapsed:1200,rec:[{ts:id}]}))
      }
    }""")
    g.click('[data-go=history]');g.wait_for_selector('.hist')
    assert g.locator('.histMonth').count()==2 and g.locator('.histWeek').count()==3
    assert g.locator('.hist').count()==4
    if os.getenv('SNAP'):g.screenshot(path='/tmp/hist210.png')
    g.click('#historyDlg header button')
    g.click('[data-go=routes]');g.click('.route');g.wait_for_selector('#routeDlg .simNotice');g.evaluate('showSim.click()')
    g.evaluate("()=>{state.device={gatt:{connected:true}};state.controlGranted=true;state.controlMode='inclination';$('startBtn').disabled=false}")
    g.click('#goBtn');g.wait_for_function('state.map?.isStyleLoaded()')
    g.evaluate("""()=>{
      ghost={elapsed:100,rec:[{t:0,dist:26},{t:100,dist:state.totalM}]};
      updateHud();
      state.running=true;state.lastCadence=80;state.cadenceAt=performance.now();state.lastSpeed=18;state.lastSpeedAt=performance.now();
    }""")
    g.wait_for_function('state.positionMarker.getElement().crankPhase>0')
    assert g.locator('.ghostBike b').inner_text()=='Duch'
    if os.getenv('SNAP'):g.screenshot(path='/tmp/ride210.png')
    g.evaluate("state.lastCadence=0")
    g.wait_for_timeout(80)
    a=g.evaluate('()=>{const c=state.positionMarker.getElement();return [c.crankPhase,c.wheelPhase]}')
    g.wait_for_timeout(160)
    assert g.evaluate('p=>{const c=state.positionMarker.getElement();return c.crankPhase===p[0]&&c.wheelPhase!==p[1]}',a)
    g.evaluate('state.running=false')
    assert not errors,errors
    print('OK historia, przełącznik, duch i swobodny obrót kół przy zatrzymanej korbie')
    b.close()

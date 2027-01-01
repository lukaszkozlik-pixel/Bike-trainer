"""Start, menu, strefy, zmiana nazwy i lokalna lista audio."""
import os,io,wave
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.getenv('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":390,"height":810})
    g.set_default_timeout(10000)
    errors=[]
    g.on("pageerror",lambda e:(print(e.stack[:300]),errors.append(str(e))))
    g.on("dialog",lambda d:d.accept("Podjazd") if d.type=="prompt" else d.dismiss() if "Usunąć tę trasę" in d.message or "podsumowania" in d.message else d.accept())
    g.route('https://**',lambda r:r.abort())
    g.goto((root/'index.html').as_uri())
    g.evaluate("""()=>{preferences.setItem("eliteTrain_showSim","true");preferences.setItem("eliteTrainViews",JSON.stringify({fields:{sport:["watts","heart","heart","time","speed","dist"]}}))}""")
    g.reload();g.wait_for_function('!!state.db')
    assert g.evaluate('!showSim.checked&&new Set(views.fields.sport).size===6')
    g.click('#home .musicLink');assert g.is_hidden('#audio') and g.is_hidden('#playlist')
    buf=io.BytesIO()
    with wave.open(buf,'wb') as f:
        f.setparams((1,2,8000,0,'NONE',''));f.writeframes(bytes(16000))
    g.set_input_files('#songs',dict(name='Demo.wav',mimeType='audio/wav',buffer=buf.getvalue()))
    g.click('#keepSongs');g.click('#choiceOK');g.wait_for_selector('#forgetSongs')
    g.reload();g.click('#home .musicLink');g.wait_for_selector('#forgetSongs')
    assert g.evaluate('tracks[0].name==="Demo.wav"&&audio.paused')
    g.click('#forgetSongs');g.click('#choiceOK');g.wait_for_selector('#forgetSongs',state='hidden')
    g.reload();g.wait_for_function('!!state.db')
    g.evaluate('showSim.click()')
    g.set_input_files('#gpxInput',dict(name='Gora.gpx.bin',mimeType='application/octet-stream',buffer=(root/'Demo.gpx').read_bytes()))
    g.wait_for_selector('#goBtn')
    assert g.inner_text('#routeDlg h2')=='Gora'
    y=g.locator('#goBtn').bounding_box()['y']
    g.click('#renameRoute');g.wait_for_function('state.routeName==="Podjazd"')
    assert abs(g.locator('#goBtn').bounding_box()['y']-y)<2
    g.click('#delRoute');g.click('#choiceCancel')
    assert g.evaluate("async()=>(await dbRequest('readonly',s=>s.getAll()))[0].name==='Podjazd'")
    g.click('#goBtn');g.wait_for_function('state.running&&state.rec.length>0')
    g.click('#quickPause');assert not g.evaluate('state.running')
    g.click('#pauseResume');g.click('#menuBtn')
    assert g.locator('#menuPause').bounding_box()['y']<g.locator('#music').bounding_box()['y']
    g.click('#menuPause');assert not g.evaluate('state.running')
    g.set_viewport_size(dict(width=844,height=390))
    g.evaluate('pickLayout("route","sport")')
    assert g.evaluate('new Set(views.fields.sport).size===6&&!!metricGrid.querySelector("[data-metric=watts]").style.backgroundColor')
    g.evaluate('pickLayout("route","climb")')
    g.click('#leaveClimb');assert g.evaluate('stage.dataset.layout==="sport"')
    g.click('#menuBtn');g.click('#endWorkout');g.click('#choiceOK');g.wait_for_selector('#summary:not([hidden])')
    assert g.locator('.summaryLegend span').count()==7 and 'Śr. kadencja' in g.inner_text('#summary')
    g.click('#closeSumBtn');g.wait_for_function('!home.hidden')
    g.evaluate("""()=>{
      selectRoute({name:"Krótki test",points:state.points,roam:roamSession([])});
      state.positionM=45;state.elapsedBase=180;recordSecond();
    }""")
    g.evaluate("saveRide()")
    g.evaluate('void finishRide()');g.click('#shortBack');g.wait_for_selector('#shortWorkout',state='detached')
    assert g.is_hidden('#summary') and g.evaluate('!state.done && state.rec.length')
    g.evaluate('void finishRide()');g.click('#shortDiscard')
    g.wait_for_function('!state.rec.length && !state.roam')
    g.evaluate('saveRide()')
    assert g.evaluate("async()=>!(await rideTx('readonly',s=>s.count()))")
    assert g.evaluate("async()=>(await dbRequest('readonly',s=>s.count()))===1")
    g.reload();g.wait_for_function('!!state.db');g.wait_for_timeout(500)
    assert not g.is_visible('#resumeTile')
    g.click('[data-go=run]');g.check('#noGPS');g.click('#actToggle');g.wait_for_function('act.rec.length')
    g.click('#actEnd');g.click('#shortDiscard');g.wait_for_function('!act')
    assert g.evaluate("async()=>!(await actTx('readonly',s=>s.count()))")
    g.click('[data-go=routes]');g.click('.route');g.wait_for_selector('#routeDlg[open]')
    g.evaluate('routeDlg.close();state.elapsedBase=181;state.positionM=28;recordSecond()')
    g.evaluate('void finishRide()');g.click('#choiceOK');g.wait_for_selector('#summary:not([hidden])')
    assert not g.is_visible('#shortWorkout')
    assert g.evaluate("async()=>(await rideTx('readonly',s=>s.count()))===1")
    assert not errors,errors
    print("OK lista audio po restarcie i usuwanie, przypięty start, nazwa GPX, pauza, panel podjazdu, unikalne pola, legenda, rezygnacja z zapisu GPX")
    b.close()

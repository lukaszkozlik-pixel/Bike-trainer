"""Gotowość przed startem, odtwarzanie, bieg bez lokalizacji i plan z rampą."""
from pathlib import Path
from fixture import trainer_page
import os, tempfile, wave
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
    chrome=os.getenv('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("dialog",lambda x:x.accept())
    g.route("https://**",lambda r:r.abort())
    g.set_default_timeout(12000)
    g.add_init_script('window.gpsCalls=0;navigator.geolocation.watchPosition=()=>{window.gpsCalls++;return 1}')
    g.goto(trainer_page())
    g.wait_for_function('state.controlGranted&&!document.getElementById("boot")')
    def snap(name):
        if os.getenv('SNAP'):g.screenshot(path=str(root.parent/(name+'16.png')))
    snap('home')
    g.click('[data-go=settings]');g.click('#musicGroup > summary');g.check('#keepMusic');g.click('#settingsDlg header button')
    g.click('#home .musicLink')
    audio=Path(d)/'song.wav'
    with wave.open(str(audio),'wb') as out:
        out.setparams((1,2,8000,0,'NONE',''));out.writeframes(bytes(1200000))
    g.set_input_files('#songs',str(audio));g.click('#nextTrack');g.wait_for_function("!audio.paused && audio.currentTime>0")
    g.click('#menuDlg header button')
    g.set_input_files('#gpxInput',str(root/'Demo.gpx'));g.wait_for_selector('#goBtn')
    assert g.evaluate('getComputedStyle(document.querySelector(".go")).backgroundColor==="rgba(0, 0, 0, 0)"')
    g.click("#goBtn");g.wait_for_timeout(1450);snap("ready")
    assert g.evaluate("state.waiting&&!state.running&&!state.rec.length&&!getElapsed()&&!state.positionM")
    g.click('#menuBtn');g.click('#menuDlg header button')
    g.click('#simulatePedals');g.wait_for_function("state.running&&state.rec.length>0")
    g.click('#menuBtn');g.locator('#rideOptions button',has_text="Zakończ").click();g.click('#shortSave');g.click('#closeSumBtn')
    g.wait_for_selector('#home')
    assert g.evaluate('!audio.paused')
    print("OK start od pedałowania i muzyka po zakończeniu")
    g.click('[data-go=run]');g.check('#noGPS');g.click('#actToggle');g.wait_for_function("act.rec.length>0")
    g.fill('#manualKm','3,25');snap("run");g.click('#actEnd');g.click('#shortSave')
    g.wait_for_selector('#historyDlg')
    assert g.evaluate('async()=>!gpsCalls&&(await actTx("readonly",s=>s.getAll()))[0].dist===3250')
    print("OK bieg bez żądania GPS")
    g.click('#historyDlg header button')
    g.click('[data-go=erg]');g.click('[data-mode-id=plan]');g.click('#newPlan')
    g.fill('#planName','Rozgrzewka & moc');g.fill('.endPower','200');g.fill('.cadGoal','90')
    g.click('#addStep');g.evaluate('planEditor.scrollTop=0');snap("ramp")
    box=g.locator('#draftChart').bounding_box()
    g.mouse.move(box['x']+40,box['y']+50);g.mouse.down();g.mouse.move(box['x']+40,box['y']+40);g.mouse.up()
    assert g.evaluate('readDraft()[0].watts>100')
    g.locator('[aria-label=Moc]').first.fill('100')
    g.click('#savePlan');g.wait_for_function('plan?.length===2')
    for ext in ['fit','zwo']:
        with g.expect_download() as dl:g.click('#'+ext+'Export')
        path=dl.value.path()
        assert path.stat().st_size>100
        assert g.evaluate("""async ([arr,ext])=>{
          const p=await importIntervals(new File([Uint8Array.from(arr)],'test.'+ext));
          return p[0].cad===90 && p.reduce((n,s)=>n+s.seconds,0)===360 && (ext==='fit'?p[0].watts===101:p[0].to>90);
        }""",[list(path.read_bytes()),ext])
        if os.getenv('SNAP') and ext=='fit':(root.parent/'test16.fit').write_bytes(path.read_bytes())
    for ext in ['mrc','erg']:
        assert g.evaluate("""async ext=>{
          const p=await importIntervals(new File(['[COURSE DATA]\\n0 55\\n2 90\\n2 60\\n3 60\\n[END COURSE DATA]'],'test.'+ext));
          return p.length===2&&p[0].seconds===120&&p[0].to===90&&p[1][ext==='erg'?'watts':'pct']===60;
        }""",ext)
    print("OK edytor, przeciąganie, FIT, ZWO, MRC, ERG")
    g.click('#ergStart');g.click('#simulatePedals');g.wait_for_function("state.running")
    g.evaluate('state.elapsedBase=150;renderTrainer()')
    assert g.evaluate('Math.abs(state.trainer.value-150)<=2 && stageTitle.textContent.includes("90 rpm")')
    g.click('#more');g.click('#menuBtn');g.click('[data-do=extend]');g.click('[data-do=repeat]');g.click('[data-do=skip]')
    assert g.evaluate('state.trainer.intensity===105&&state.trainer.steps.length===3&&plan.length===2&&state.trainer.steps[0].seconds===330&&stageTitle.textContent.includes("2 / 3")&&getElapsed()<180')
    assert not errors,errors
    print("OK rampa i sterowanie etapami w trakcie treningu")
    b.close()

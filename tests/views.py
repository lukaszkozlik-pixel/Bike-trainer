"""Widoki, automatyka nawierzchni, podjazdy i biblioteka."""
from pathlib import Path
from fixture import trainer_page
import os,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.getenv("CHROMIUM")
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv("DISPLAY"))
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[]
    g.on("pageerror",lambda e:(print(e.stack[:260]),errors.append(str(e))))
    g.on("console",lambda m:print(m.text[:120]) if "OSM" in m.text or "overpass" in m.text else None)
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(10000)
    def snap(name):
        if os.getenv("SNAP"):g.screenshot(path='/tmp/view'+name+'.png')
    g.route("https://**",lambda r:r.abort())
    g.add_init_script("""{
      const real=window.fetch;
      window.fetch=(url,options)=>String(url).includes('overpass-api.de')&&options.body.get('data').includes('["surface"]')?
        Promise.resolve(Response.json({elements:[{tags:{surface:'gravel'},geometry:[{lat:50,lon:15},{lat:50.006,lon:15}]}]})):real(url,options)
    }""")
    url=trainer_page()
    def start():
        g.goto(url);g.wait_for_function('state.controlGranted')
    start()
    g.click('[data-go=gym]');g.click('#gymCatalog')
    assert g.locator('#exerciseChoice option').count()>=14
    g.click('#catalogRefine summary');g.select_option('#muscle','Barki');g.select_option('#equipment','Butelki')
    assert g.input_value('#exerciseChoice')=='front'
    g.click('[data-move=front]');g.click('.exercisePause');assert g.evaluate('document.querySelector("#exerciseBody > svg").animationsPaused()')
    snap('gym')
    g.click('#exerciseLibrary header button');g.wait_for_selector('#exerciseLibrary',state='detached')
    g.click('#gymNew');g.click('#gymBrowse');g.click('[data-move=extend]');g.click('#exerciseBody .primary')
    assert g.evaluate('gymRows.lastChild.item().key==="extend"')
    print("OK biblioteka i edytor")
    start()
    g.click('[data-go=settings]');g.click('#viewGroup > summary');g.select_option('#routeLayout','sport');g.select_option('#trainerLayout','erg')
    g.check('#climbAuto');g.click('#lookGroup > summary');g.check('#nightClock')
    assert g.evaluate('scheduledNight(new Date(2026,1,1,22))&&!scheduledNight(new Date(2026,1,1,12))')
    g.uncheck('#nightClock')
    g.click('#viewCard summary');g.locator('#fieldSlots select').first.select_option('height')
    g.click('#settingsDlg header button')
    g.click('[data-go=routes]')
    with g.expect_file_chooser() as f:g.click('#addGpxBtn')
    data='<gpx><trk><trkseg>'+''.join(f'<trkpt lat="{50+i*.001}" lon="15"><ele>{z}</ele></trkpt>' for i,z in enumerate([200,200,200,205,210,215,220,225,230,220,200,200,200]))+'</trkseg></trk></gpx>'
    f.value.set_files({'name':'test.gpx','mimeType':'application/gpx+xml','buffer':data.encode()})
    g.wait_for_selector('#routeDlg #difficulty');g.fill('#difficulty','75')
    assert '75' in g.inner_text('#difficultyValue')
    snap('route')
    g.evaluate('showTiles=true;mapOptions.source="auto"')
    g.click('#goBtn');g.wait_for_selector('[data-layout=sport] #metricGrid [data-metric=height]')
    g.wait_for_function('currentSurface(330)==="dirt"')
    assert g.evaluate('currentSurface(1100)===null&&roadParams(330).crr===.013')
    assert g.evaluate('''()=>{
       const pack={data:{features:[{properties:{type:"road",surface:"cobblestone"},geometry:{coordinates:[[15,50],[15,50.006]]}}]}};
       routePacks.set(state.points,pack);prepareSurface();
       const local=currentSurface(330)==="stones"&&!surfaceSession.job;
       $("autoSurface").click();
       const manual=currentSurface(330)===null&&!$("routeAuto").checked;
       routePacks.delete(state.points);$("autoSurface").click();
       return local&&manual&&drive.auto;
    }''')
    snap('sport')
    g.evaluate('state.positionM=350;updateLive();updateDashboard()')
    g.wait_for_selector('[data-layout=climb] #ascentGraph');snap('climb')
    g.evaluate('state.positionM=1100;updateLive();updateDashboard()')
    g.wait_for_selector('[data-layout=sport] #metricGrid')
    for mode in ['map','minimal','classic']:
        g.click('#menuBtn');g.select_option('#liveLayout',mode);g.click('#menuDlg header button')
        assert g.get_attribute('#rideStage','data-layout')==mode
        snap(mode)
    print("OK nawierzchnia, trudność, zegar, pola i zmiana widoku na podjeździe")
    start()
    g.click('[data-go=erg]');g.click('[data-mode-id=plan]');g.set_input_files('#fitInput',str(root/'Demo-ERG.fit'))
    g.click('#ergStart');g.wait_for_selector('#ergQueue div')
    assert 'Teraz' in g.inner_text('#ergQueue')
    snap('erg')
    g.set_viewport_size({"width":844,"height":390});g.wait_for_timeout(500);snap('wide')
    assert not errors,errors[:2]
    print('OK profil ERG, zapis ustawień')
    b.close()

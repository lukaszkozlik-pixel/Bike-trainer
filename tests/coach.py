"""Pełna ścieżka treningu, wybór wielu ruchów i korekta mostu bez modyfikacji pliku."""
from fixture import trainer_page
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv("DISPLAY"))
    g=b.new_page(viewport={"width":360,"height":740})
    errors=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(e.stack[:240])))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(16000)
    g.route('https://**',lambda r:r.abort())
    g.goto(trainer_page());g.wait_for_function('state.controlGranted')
    def snap(name):
        if os.getenv('SNAP'):g.screenshot(path='/tmp/coach'+name+'.png')
    g.click('[data-go=settings]');g.click('#lookGroup > summary');g.click('[data-mode=dark]');g.click('#settingsDlg header button')
    g.click('[data-go=gym]');g.wait_for_selector('.weekDays')
    assert g.locator('.routineTile').count()==12
    snap('home')
    g.get_by_role('button',name='Kolarstwo',exact=True).click()
    g.click('[data-plan="6"]');g.click('#allPlans')
    g.click('#gymNew');g.fill('#gymName','Środa');g.click('#gymBrowse')
    snap('lib')
    g.click('[data-id=calf]');g.fill('#exerciseSearch','most biodrowy');g.click('[data-move=w265]');g.click('#catalogBack')
    g.click('[data-id=w265]');g.click('#catalogApply')
    assert g.evaluate('Array.from(gymRows.children,r=>r.item().key)')==['calf','w265']
    snap('editor')
    g.click('#gymSave');g.select_option('#gymBreak','30')
    g.click('#actToggle');g.click('#gymRepsLabel button:last-child');g.click('#gymEntry label:nth-child(2) button:last-child')
    assert g.input_value('#gymReps')=='9' and g.input_value('#gymKg')=='0.5'
    g.click('#gymDone');g.wait_for_selector('#restDial');g.click('#gymMore')
    assert g.evaluate('act.gym.log[0].kg===.5 && act.gym.until>40')
    g.click('#gymDone');g.wait_for_function('document.querySelector("#gymExample img").naturalWidth>0')
    snap('active')
    g.set_viewport_size({"width":800,"height":360});g.wait_for_timeout(250);snap('wide')
    assert g.evaluate('actDlg.scrollWidth<=actDlg.clientWidth+1')
    g.click('#gymDone');g.wait_for_selector('[data-phase=done]');g.click('#gymUndo');g.click('#actToggle');g.click('#gymDone')
    assert g.evaluate('act.gym.finished && act.gym.log.length===2')
    g.click('#actEnd');g.click('#shortSave');g.click('#historyDlg header button')
    print("OK trening od wyboru do zapisu")
    g.set_viewport_size({"width":390,"height":844})
    g.evaluate('mapOptions.source="local"')
    points=''.join(f'<trkpt lat="{50+i*.0002}" lon="15"><ele>{v}</ele></trkpt>' for i,v in enumerate([99,100,95,95,95,95,95,106,108]))
    g.set_input_files('#gpxInput',dict(name='Most.gpx',mimeType='application/gpx+xml',buffer=f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()))
    g.wait_for_function('previewMap?.isStyleLoaded()')
    g.evaluate('''()=>{window.raw=state.points;
      const feature=vectorFeature({tags:{highway:"primary",bridge:"yes"},geometry:[raw[2],raw[6]]});
      routePacks.set(raw,{data:{features:[feature]}});
    }''')
    g.fill('#startRange','2');g.click('#bridgePanel summary');g.click('#bridgePanel button')
    g.wait_for_function('Math.abs(state.points[4].ele-103)<.01')
    assert g.input_value('#startRange')=='2'
    g.click('#reverseBtn')
    assert g.evaluate('state.points[0].ele===108&&Math.abs(state.points[3].ele-104)<.01&&raw[4].ele===95')
    g.click('#bridgePanel button')
    assert g.evaluate('state.points[4].ele===95&&state.points[0].ele===108')
    assert g.evaluate('''()=>{
      const f=bridgeFlags(raw,[[{lon:14.99,lat:50.0008},{lon:15.01,lat:50.0008}]]);
      const flags=bridgeFlags(raw,[[raw[2],raw[6]]]);
      const arched=raw.map((p,i)=>({...p,ele:[99,100,102,105,109,108,107,106,108][i]}));
      return !f.some(Boolean)&&bridgeProfile(arched,stateDirectionDistances(raw),flags).count===0;
    }''')
    assert g.evaluate("""async()=>{
      const leg={points:raw.map((p,i)=>({...p,bridge:i>=3&&i<=6}))};
      await roadHeights(leg,new Map());
      return Math.abs(leg.points[4].ele-103)<.01;
    }""")
    assert not errors,errors[:2]
    print('OK most, odwrócenie, zachowany start, cofnięcie i pominięcie drogi pod mostem')
    b.close()

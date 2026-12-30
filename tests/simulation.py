"""Symulacja z produkcyjnego index.html, bez urządzeń i bez sieci."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv('DISPLAY'))
    g=b.new_page(viewport={"width":375,"height":812})
    g.set_default_timeout(12000)
    errors=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(str(e)[:160])))
    g.on('dialog',lambda d:d.accept())
    g.route('https://**',lambda r:r.abort())
    g.goto((root/'index.html').as_uri())
    g.wait_for_function('!!state.db')
    g.evaluate('''()=>{mapOptions.source='local';window.writes=0;state.control={writeValueWithResponse:()=>window.writes++}}''')
    points=''.join(f'<trkpt lat="{50+i*.006}" lon="15"><ele>{v}</ele></trkpt>' for i,v in enumerate([200,235,160,250]))
    g.evaluate("()=>{if(!$('showSim').checked)$('showSim').click()}")
    g.set_input_files('#gpxInput',dict(name='Test.gpx',mimeType='application/gpx+xml',buffer=f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()))
    g.click('#reverseBtn');g.fill('#startRange','1')
    g.click('#simBtn');g.wait_for_function('Number(simSeek.value)>state.distances[1]+1')
    g.click('#simPlay')
    pos=lambda:g.evaluate('Number(simSeek.value)')
    p=pos()
    assert p>660 and p<750,p
    g.click('#simNext');assert abs(pos()-p-50)<.01
    g.click('#simBack');assert abs(pos()-p)<.01
    g.wait_for_function('Array.from(liveMaps).some(m=>m.getContainer().id==="simMap"&&m.isStyleLoaded())')
    if os.getenv("SNAP"):g.screenshot(path='/tmp/sim201.png')
    g.click('#simView')
    g.wait_for_timeout(300)
    def tap(m,dx=0):
        pt=g.evaluate('''m=>{const map=[...liveMaps].find(m=>m.getContainer().id==="simMap"),p=map.project(coordsOf(pointAt(m)));return [p.x,p.y]}''',m)
        print('tap',pt)
        g.locator('#simMap').click(position={'x':pt[0]+dx,'y':pt[1]})
    tap(1600,60);assert abs(pos()-p)<.01
    tap(1600);assert abs(pos()-1600)<18,pos()
    print('OK kierunek, start, pauza, ±50 m i kliknięcie pomiędzy punktami')
    g.set_viewport_size(dict(width=812,height=375));g.wait_for_timeout(400)
    if os.getenv("SNAP"):g.screenshot(path='/tmp/simwide201.png')
    g.fill('#simSeek','20');g.click('#simBack');assert pos()==0
    g.fill('#simSeek','1990');g.click('#simNext')
    assert abs(pos()-g.evaluate('state.totalM'))<.01 and g.is_disabled('#simNext')
    g.click('#simPlay');g.wait_for_function('Number(simSeek.value)>1 && Number(simSeek.value)<100')
    g.click('#simClose');g.wait_for_selector('#simDlg',state='detached')
    assert g.evaluate('routeDlg.open && startRange.value==="1" && reverseBtn.getAttribute("aria-pressed")==="true"')
    g.click('#simBtn');g.keyboard.press("Escape");g.wait_for_selector('#simDlg',state='detached')
    assert g.evaluate('!state.running&&!state.waiting&&!state.rec.length&&!writes&&!state.positionM&&liveMaps.size===1')
    assert g.evaluate("async()=>!(await rideTx('readonly',s=>s.count()))")
    assert not errors,errors
    print('OK suwak, granice, powtórka, brak zapisu i komend, powrót do podglądu')
    b.close()

"""Kolory na wspólnym śladzie w podglądzie, symulacji i podczas jazdy."""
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
    from PIL import Image
    from io import BytesIO
    # 8% w górę, potem dokładnie tą samą drogą w dół.
    points=''.join(f'<trkpt lat="{50+i*.001}" lon="15"><ele>{200+i*9}</ele></trkpt>' for i in [0,1,2,3,4,3,2,1,0])
    g.evaluate("()=>{if(!$('showSim').checked)$('showSim').click()}")
    g.set_input_files('#gpxInput',dict(name='Powrot.gpx',mimeType='application/gpx+xml',buffer=f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()))
    g.wait_for_function('previewMap?.isStyleLoaded()')
    def check(name,up):
        g.wait_for_function("id=>[...liveMaps].some(m=>m.getContainer().id===id&&m.loaded())",arg=name)
        g.wait_for_timeout(250)
        panel=g.is_visible("#simPanel")
        if panel:g.click("#simToggle")
        img=Image.open(BytesIO(g.locator('#'+name).screenshot())).convert('RGB')
        if panel:g.click("#simToggle")
        colors=img.getcolors(1000000)
        def count(rgb):
            return sum(n for n,c in colors if max(abs(x-y) for x,y in zip(c,rgb))<18)
        orange,blue=count((255,146,44)),count((50,148,238))
        print(name,up,orange,blue)
        assert (orange>blue if up else blue>orange)
    check("previewMap",True)
    g.fill('#startRange','6');check("previewMap",False)
    g.fill('#startRange','2');check("previewMap",True)
    g.click('#goBtn');g.click('#simToggle');g.click('#simPlay')
    check("map",True)
    g.fill('#simSeek','620');check("map",False)
    g.fill('#simSeek','125');check("map",True)
    g.click('#simClose');g.evaluate('showSim.click()')
    g.evaluate("()=>{state.controlGranted=true;state.controlMode='inclination';$('startBtn').disabled=false}")
    g.click('#goBtn');g.click('#choiceOK');check('map',True)
    g.evaluate("()=>{state.positionM=650;followPosition(650)}");check('map',False)
    assert not errors,errors
    print('OK podjazd, powrót i cofanie')
    b.close()

"""Lokalny odtwarzacz, układ ekranu, sterowanie, trening FIT i meta GPX."""
from pathlib import Path
from fixture import trainer_page
from playwright.sync_api import sync_playwright
import tempfile,struct,wave,os
ROOT=Path(__file__).resolve().parent
def sample():
    def message(local,number,fields):
        header=struct.pack("<BBBH B",64+local,0,0,number,len(fields))
        for k,size,value in fields:
            header+=bytes([k,size,{1:0,2:132,4:134}[size]])
        return header+bytes([local])+b"".join(v.to_bytes(n,'little') for k,n,v in fields)
    data=message(0,0,[(0,1,5)])+message(1,26,[(4,1,2),(6,2,3)])
    for i,w in enumerate([1100,1150,1090]):
        data+=message(2,27,[(254,2,i),(1,1,0),(2,4,5000),(3,1,4),(4,4,0),(5,4,w),(6,4,w)])
    raw=struct.pack("<BBHI4s",12,16,2100,len(data),b".FIT")+data
    crc=0
    for v in raw:
        crc^=v
        for _ in range(8):crc=(crc>>1)^(0xa001 if crc&1 else 0)
    return raw+struct.pack("<H",crc)

with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
    b=pw.firefox.launch() if not os.getenv("CHROMIUM") else pw.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--enable-unsafe-swiftshader"])
    g=b.new_page(viewport={"width":844,"height":390})
    g.set_default_timeout(10000)
    errors=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("dialog",lambda x:(print(x.message),x.accept()))
    g.route("https://**",lambda r:r.abort())
    g.goto(trainer_page())
    g.wait_for_function("state.controlGranted")
    assert g.locator(".tiles button").count()==6
    g.screenshot(path=str(Path(d)/'home.png'))
    g.click("[data-go=erg]");g.click("#ergStart");g.click('#simulatePedals');g.wait_for_function('state.running')
    g.wait_for_function("state.lastCommand===100 && state.positionM>0")
    g.click("#more");g.wait_for_function("state.lastCommand===105")
    g.wait_for_function("document.querySelector('.wheel').hasAttribute('transform')")
    g.screenshot(path=str(Path(d)/'bike.png'))
    g.click("#menuBtn")
    assert g.locator('#music').bounding_box()['x']<g.locator('#rideOptions').bounding_box()['x']
    for i in [1,2]:
        with wave.open(str(Path(d)/f'track{i}.wav'),'wb') as out:
            out.setparams((1,2,8000,0,'NONE',''));out.writeframes(bytes(320000))
    g.set_input_files("#folder",d)
    g.wait_for_function('playlist.options.length===2')
    g.click('#nextTrack');g.wait_for_function("audio.currentTime>0")
    g.screenshot(path=str(Path(d)/'music.png'))
    g.set_viewport_size({"width":390,"height":844})
    assert g.locator('#music').bounding_box()['y']<g.locator('#rideOptions').bounding_box()['y']
    g.click('#menuDlg header button')
    assert g.evaluate('!audio.paused && state.running')
    print("OK ERG, animacja, folder z muzyką, oba układy")
    g.click('#menuBtn');g.locator('#rideOptions button',has_text="Zakończ").click();g.click('#shortSave')
    g.wait_for_selector('#closeSumBtn')
    with g.expect_download() as dl:g.click('#pngBtn')
    assert dl.value.suggested_filename.endswith('.png')
    g.click('#closeSumBtn')
    g.click('[data-go=erg]');g.click('[data-mode-id=plan]')
    g.set_input_files('#fitInput',{'name':'plan.fit','mimeType':'application/octet-stream','buffer':sample()})
    g.click('#ergStart');g.click('#simulatePedals');g.wait_for_function('state.running');g.wait_for_function('state.lastCommand===100')
    g.evaluate("state.elapsedBase=6");g.wait_for_function("state.lastCommand===150")
    g.evaluate("state.elapsedBase=16");g.wait_for_selector("#endDlg")
    g.locator('#endDlg button',has_text="Dalej").click()
    g.click('#more');g.wait_for_function('state.lastCommand===10')
    print("OK FIT, zmiana celu, zakończenie, ręczny opór")
    g.click('#menuBtn');g.locator('#rideOptions button',has_text="Zakończ").click();g.click('#shortSave')
    g.click('#closeSumBtn')
    g.set_input_files('#gpxInput',str(ROOT.parent/'Demo.gpx'));g.click('#goBtn');g.click('#simulatePedals');g.wait_for_function('state.running')
    g.evaluate('state.positionM=state.totalM')
    g.wait_for_selector('#endDlg')
    assert g.is_visible('#studio') and not g.is_visible('#map')
    g.locator('#endDlg button',has_text='od początku').click()
    assert g.evaluate('state.running && !state.free && state.positionM<10')
    assert not errors,errors
    print("OK meta i kolejna pętla")
    b.close()

"""Pakiety lokalne, praca offline, plany, ulubione i migracja stacji."""
import functools,http.server,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[]
    g.on('pageerror',lambda e:(errors.append(str(e)),print(e.stack[:200])))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(12000)
    g.goto((ROOT/'index.html').as_uri())
    g.evaluate('preferences.setItem("radioStations",JSON.stringify([["Test","https://example.org/station"]]))')
    def radio():
        g.reload();g.click('#home .musicLink');g.click('#modeRadio');g.click('#radioPanel summary')
        return g.locator('#stationList option').all_text_contents()
    assert radio()==['Radio 357','Test']
    g.click('#stationDelete');g.click('#choiceOK')
    assert radio()==['Test']
    g.click('#stationDelete');g.click('#choiceOK')
    assert not radio() and g.is_disabled('#tune')
    g.fill('#stationName','357');g.fill('#stationUrl','https://stream.radio357.pl');g.click('#stationAdd')
    assert radio()==['357']
    print('OK radio')
    g.reload();g.click('[data-go=gym]');g.click('#gymCatalog')
    assert g.locator('#exerciseChoice option').count()==78
    g.fill('#exerciseSearch','sztangi leżąc');g.click('[data-move=w73]')
    g.wait_for_function('document.querySelector("#exerciseBody img").naturalWidth>0')
    print("Codec",g.evaluate('document.createElement("video").canPlayType(\'video/mp4; codecs="avc1.42E01E"\')'))
    g.click('#starMove')
    if os.getenv('SNAP'):g.screenshot(path='/tmp/demoatlas.png')
    g.click('#catalogBack');g.fill('#exerciseSearch','');g.click('#browsePacks');g.check('[data-pack=en]');g.click('#exercisePacks header button')
    g.wait_for_function('exerciseChoice.options.length===975')
    g.click('#catalogRefine summary');g.select_option('#whichPack','en');assert g.locator('#exerciseChoice option').count()==897
    g.reload();g.click('[data-go=gym]');g.click('#gymNew');g.fill('#gymName','Test atlasu')
    g.click('#gymBrowse');g.click('#onlyStars');assert g.input_value('#exerciseChoice')=='w73'
    g.click('[data-move=w73]');g.click('#exerciseBody .primary');g.click('#gymSave')
    plan=g.input_value('#gymPlan')
    g.reload();g.click('[data-go=settings]');g.click('#libraryGroup > summary');g.click('#managePacks');g.uncheck('[data-pack=gym]')
    g.reload();g.click('[data-go=gym]');g.click(f'[data-plan="{plan}"]')
    g.wait_for_function('document.querySelector("#gymList summary img").naturalWidth>0')
    g.click('#actToggle');g.wait_for_function('document.querySelector("#gymExample img").naturalWidth>0');g.click('#gymDone');g.wait_for_function('act.gym.finished')
    print('OK 975 kart, ulubione i zachowanie planu po wyłączeniu pakietu')
    g.goto(f'http://127.0.0.1:{srv.server_port}/index.html')
    g.click('[data-go=settings]');g.click('#libraryGroup > summary');g.click('#managePacks')
    row=g.locator('#exercisePacks article').filter(has=g.locator('[data-pack=gym]')).locator('.assetRow')
    for el in [row.first,row.last]:
        el.locator('button').first.click()
        el.get_by_text('Dostępne offline').wait_for()
    g.click('#exercisePacks header button');g.click('#settingsDlg header button')
    g.context.set_offline(True)
    g.click('[data-go=gym]');g.click('#gymCatalog');g.fill('#exerciseSearch','sztangi leżąc');g.click('[data-move=w73]')
    g.wait_for_function('document.querySelector("#exerciseBody img").naturalWidth>0 && document.querySelector("#exerciseBody video").src.startsWith("blob:")')
    if g.evaluate('document.createElement("video").canPlayType(\'video/mp4; codecs="avc1.42E01E"\')'):
        g.evaluate('document.querySelector("#exerciseBody video").play()')
        g.wait_for_function('document.querySelector("#exerciseBody video").currentTime>0')
        print('OK odtwarzanie filmu offline')
    g.click('#catalogBack');g.click('#browsePacks');row.last.locator('button').last.click();row.last.get_by_text('Offline 0 /',exact=False).wait_for()
    assert not errors,errors[:2]
    print('OK pobieranie i usuwanie multimediów')
    b.close()
srv.shutdown()

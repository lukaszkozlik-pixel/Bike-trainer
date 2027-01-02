"""Lokalny serwer dwóch wydań, aktualizacja offline-first i ustawienia grafiki."""
import os, shutil, tempfile, http.server, threading, functools
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    path=Path(tmp)/"app"
    shutil.copytree(ROOT,path)
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=tmp))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/app/"
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':375,'height':812})
    g=ctx.new_page()
    g.set_default_timeout(16000)
    errors=[]
    g.on('pageerror',lambda e:(print(e),errors.append(str(e))))
    g.goto(url)
    g.wait_for_function('!!navigator.serviceWorker.controller&&!!state.db')
    version=g.evaluate('APP_VERSION')
    new=version.rsplit('.',1)[0]+'.'+str(int(version.split('.')[-1])+1)
    g.click('#home .settingsLink');g.click('#graphicsGroup summary')
    assert g.input_value('#gfxFps')=='30'
    g.select_option('#gfxFps','0');g.select_option('#gfxDaytime','dusk');g.uncheck('#gfx-cars')
    g.select_option('#gfxTrees','80');g.select_option('#gfxRange','150');g.select_option('#gfxQuality','low')
    assert g.evaluate("""()=>{
      const f=vectorFeature({tags:{building:"church","building:colour":"#abc","roof:colour":"red"},geometry:[[15,50],[15.0001,50],[15.0001,50.0001],[15,50]].map(([lon,lat])=>({lon,lat}))});
      const a=sceneData([f],15,50).features,b=sceneData([f],15.01,50).features;
      return a.length===1&&b.length===0&&a[0].properties.color==="#aabbcc"&&a[0].properties.roof==="#ff0000";
    }""")
    g.evaluate("""async()=>{
      await dbRequest("readwrite",s=>s.put({id:"test",name:"Test",points:[{lat:50,lon:15},{lat:50.1,lon:15}]}));
      await packTx("readwrite",s=>s.put({id:"test",geo:"test"}));
      await rideTx("readwrite",s=>s.put({id:42,finished:true,rec:[]}));
    }""")
    (path/'version.js').write_text(f'self.APP_VERSION="{new}";')
    g.click('#updateGroup summary');g.click('#checkUpdate')
    g.wait_for_function('v=>document.getElementById("availableVersion").textContent===v',arg=new)
    g.click('#settingsDlg header button')
    g.wait_for_selector('#updateBanner')
    g.click('#laterUpdate');assert not g.is_visible('#updateBanner')
    assert version in g.evaluate('async()=>await (await fetch("./version.js")).text()')
    print("OK powiadomienie, odroczenie, spójność wydania")
    g.reload()
    g.wait_for_selector('#updateBanner')
    assert g.evaluate('APP_VERSION')==version
    assert g.evaluate('scenePrefs.daytime==="dusk"&&!scenePrefs.cars&&scenePrefs.fps===0&&scenePrefs.quality==="low"&&scenePrefs.trees===80&&scenePrefs.range===150')
    g.evaluate("state.running=true");g.click('#reviewUpdate')
    g.wait_for_selector('#installUpdate:disabled')
    g.evaluate('state.running=false')
    g.wait_for_selector('#installUpdate:enabled')
    g.click('#installUpdate');g.click('#choiceCancel')
    assert g.evaluate('APP_VERSION')==version
    other=ctx.new_page()
    other.goto(url)
    g.click('#installUpdate');g.click('#choiceOK')
    g.wait_for_function('updateStatus.textContent.includes("pozostałe okna")')
    other.close()
    g.click('#installUpdate')
    with g.expect_navigation():g.click('#choiceOK')
    g.wait_for_function('!!state.db')
    assert g.evaluate('APP_VERSION')==new
    assert g.evaluate('''async()=>scenePrefs.trees===80&&(await packTx("readonly",s=>s.get("test"))).geo==="test"&&
      (await dbRequest("readonly",s=>s.get("test"))).name==="Test"&&(await rideTx("readonly",s=>s.get(42))).finished''')
    ctx.set_offline(True);g.reload()
    assert g.evaluate('APP_VERSION')==new
    g.click('#home .settingsLink');g.click('#graphicsGroup summary');g.click('#graphicsGroup button')
    g.reload()
    assert g.evaluate('scenePrefs.daytime==="day"&&scenePrefs.cars&&scenePrefs.fps===30&&scenePrefs.quality==="normal"&&scenePrefs.trees===240&&scenePrefs.range===700')
    assert not errors,errors
    print("OK blokada treningu, anulowanie, aktywacja, ustawienia, GPX, mapa, historia i start offline")
    b.close();server.shutdown()

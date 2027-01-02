"""Pakiety GPX. Sztuczna odpowiedź Overpass i lokalne kafle Terrarium, także po restarcie i odwróceniu trasy."""
from pathlib import Path
from fixture import trainer_page
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv('DISPLAY'))
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[];web=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("console",lambda m:print(m.type,m.text[:180]) if m.type in ['error','warning'] and not 'Failed to load' in m.text else None)
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(35000)
    g.route('https://**',lambda r:(web.append(r.request.url),r.abort()))
    g.add_init_script("""{
      const orig=window.fetch;
      window.queries=0;window.tiles=0;window.fail=false;
      window.fetch=async (u,o)=>{
        if(String(u).includes('overpass-api.de')){
          window.queries++;
          if(window.delay)return new Promise((ok,no)=>o.signal.addEventListener('abort',()=>no(new Error('abort'))));
          if(window.fail)return new Response('error',{status:503});
          if(!o.body.get('data').includes('around:'))throw Error("bad query");
          const way=(id,tags,coords)=>({type:"way",id,tags,geometry:coords.map(([lat,lon])=>({lat,lon}))});
          return Response.json({elements:[way(4,{building:'barn','roof:colour':'#753a3a','building:material':'wood'},[[49.91,18.765],[49.9102,18.765],[49.9102,18.7651],[49.91,18.765]]),way(1,{highway:'secondary'},[[49.91,18.765],[49.93,18.775],[49.94,18.80]]),way(2,{landuse:'forest'},[[49.915,18.745],[49.934,18.76],[49.93,18.774],[49.917,18.773],[49.915,18.745]]),way(3,{waterway:'river'},[[49.92,18.75],[49.922,18.77],[49.926,18.79]])]});
        }
        if(String(u).includes('terrarium')){
          window.tiles++;const c=document.createElement('canvas');c.width=c.height=256;
          const x=c.getContext('2d'),grad=x.createLinearGradient(0,0,256,256);
          grad.addColorStop(0,'rgb(129,10,0)');grad.addColorStop(0.5,'rgb(129,235,0)');grad.addColorStop(1,'rgb(129,10,0)');
          x.fillStyle=grad;x.fillRect(0,0,256,256);
          return new Response(await new Promise(ok=>c.toBlob(ok)));
        }
        return orig(u,o);
      };
    }""")
    g.goto(trainer_page())
    g.wait_for_function('state.controlGranted')
    g.evaluate("()=>{if(!$('showSim').checked)$('showSim').click()}")
    g.set_input_files('#gpxInput',str(root/'Demo.gpx'))
    g.click('#offlinePanel > summary');g.wait_for_selector('#preparePack')
    g.fill('#startRange','8')
    g.evaluate('window.delay=true')
    g.click('#preparePack');g.wait_for_function("queries>0");g.click('#preparePack')
    g.wait_for_function("packState.textContent.includes('Anulowano')")
    assert g.evaluate("async()=>!(await packTx('readonly',s=>s.count()))")
    g.evaluate('window.delay=false')
    g.uncheck('#packTerrain')
    g.click('#preparePack');g.wait_for_function("packState.textContent.includes('✓ Offline')")
    assert g.evaluate('!previewMap.pack&&previewMap.getLayoutProperty("sat","visibility")==="visible"')
    g.click('#routeDlg .layer-btn')
    assert g.evaluate('previewMap.getLayoutProperty("map","visibility")==="visible"')
    g.click('#routeDlg .layer-btn')
    g.check('#usePack')
    assert g.evaluate("!Object.keys(previewMap.pack.dem).length&&!previewMap.pack.terrain")
    g.uncheck('#usePack');g.wait_for_function('!previewMap.pack&&!!previewMap.getSource("map")')
    g.check('#usePack')
    g.check('#packTerrain')
    print("OK anulowanie, mapa 2D i zmiana źródła")
    g.click('#preparePack')
    g.wait_for_function("packState.textContent.includes('✓ Offline')")
    assert g.evaluate('queries>0&&tiles>0&&Object.keys(previewMap.pack.dem).length>0&&startRange.value==="8"')
    print("Zapis",g.inner_text("#packState"))
    g.evaluate('window.fail=true')
    g.click('#preparePack');g.wait_for_function("packState.textContent.includes('503')")
    assert g.evaluate('routePacks.has(state.points)')
    print("OK zachowano mapę po błędzie odświeżenia")
    g.context.set_offline(True)
    g.reload()
    g.wait_for_function('state.controlGranted')
    web.clear()
    g.click('[data-go=routes]');g.wait_for_selector('.route')
    assert "Offline" in g.inner_text('.route')
    g.click('.route');g.wait_for_function('previewMap?.getSource("region")&&previewMap.isStyleLoaded()')
    assert g.evaluate('!previewMap.getSource("map") && previewMap.pack.data.features.length===4')
    g.click('#reverseBtn');g.click('#goBtn');g.click('#simToggle')
    g.wait_for_function("[...liveMaps].some(m=>m.getContainer().id==='map' && m.pack && m.getTerrain()?.exaggeration===1.5 && m.queryTerrainElevation(m.getCenter())>240)")
    g.click('#simPlay');g.fill('#simSeek','1025')
    assert g.evaluate('Number(simSeek.value)===1025&&!state.running&&!state.waiting')
    g.click('#simClose');g.wait_for_selector('#routeDlg[open]');g.evaluate('showSim.click()')
    print("OK symulacja bez sieci na mapie 3D")
    g.click('#goBtn')
    g.wait_for_function('state.map?.getTerrain()?.exaggeration===1.5')
    g.wait_for_function('state.map.queryTerrainElevation(state.map.getCenter())>240')
    print('OK wysokość DEM',g.evaluate('state.map.queryTerrainElevation(state.map.getCenter())'))
    g.evaluate("()=>{$('shade').click();$('terrain').click()}")
    assert g.evaluate('!state.map.getTerrain()&&state.map.getLayoutProperty("local-hills","visibility")==="none"')
    g.evaluate("()=>{$('terrain').click();$('shade').click();$('terrainScale').value='2';$('terrainScale').onchange({target:$('terrainScale')})}")
    g.wait_for_function('state.map.getTerrain()?.exaggeration===2')
    g.click('#simulatePedals');g.wait_for_function('state.rec.length>=1')
    if os.getenv("SNAP"):g.screenshot(path=str(root.parent/'offline18.png'))
    assert g.evaluate('state.running&&state.map.pack&&!tiles&&!queries')
    g.click('#menuBtn');g.locator('#rideOptions button',has_text='Zakończ').click();g.click('#shortSave')
    g.wait_for_function("summaryMap?.getSource('region')")
    with g.expect_download() as dl:g.click('#pngBtn')
    assert dl.value.path().stat().st_size>5000
    g.click('#closeSumBtn');g.click('[data-go=routes]');g.click('.route')
    assert not web,web[:2]
    g.click('#offlinePanel > summary');g.click('#deletePack');g.click('#choiceOK')
    g.wait_for_function("packState.textContent.includes('usunięta')")
    assert g.evaluate("async()=>!(await packTx('readonly',s=>s.count()))&&(await dbRequest('readonly',s=>s.count()))===1")
    assert not errors,errors
    print("OK offline bez połączeń, podsumowanie, usunięcie tylko mapy")
    g.click('#routeDlg header button')
    g.click('[data-go=settings]');g.click('#packFiles summary');g.select_option('#fileRoute',index=1)
    g.wait_for_function('!$("readMap").disabled')
    assert g.is_hidden('#saveMap') and g.is_hidden('#readDem') and g.is_visible('#readMap')
    g.click('#settingsDlg header button')
    g.context.set_offline(False)
    g.click('[data-go=routes]');g.click('.route')
    g.click('#offlinePanel > summary');g.check('#packTerrain');g.click('#preparePack')
    g.wait_for_function("packState.textContent.includes('✓ Offline')")
    g.click('#routeDlg header button')
    g.click('[data-go=settings]');g.click('#packFiles summary');g.select_option('#fileRoute',index=1)
    files={}
    for ext in ['Map','Dem']:
        with g.expect_download() as dl:g.click('#save'+ext)
        files[ext]=dl.value.path()
    g.context.set_offline(True)
    g.evaluate('async()=>{await packTx("readwrite",s=>s.clear())}')
    g.reload();g.wait_for_function('state.controlGranted')
    web.clear();g.click('[data-go=settings]');g.click('#packFiles summary');g.select_option('#fileRoute',index=1)
    g.wait_for_function('!$("readMap").disabled')
    for ext in ['Map','Dem']:
        assert g.is_visible('#read'+ext)
        g.set_input_files('#'+ext.lower()+'File',files[ext])
        g.wait_for_function('!$("fileRoute").disabled && $("fileStatus").textContent.startsWith("Zapisano")')
    g.set_input_files('#demFile',dict(name='blad.etdem',mimeType='application/octet-stream',buffer=files["Dem"].read_bytes()[:-1]))
    g.wait_for_function('fileStatus.textContent.includes("niekompletny")')
    g.click('#settingsDlg header button');g.click('[data-go=routes]');g.click('.route')
    g.wait_for_function('previewMap?.pack?.terrain&&previewMap.isStyleLoaded()')
    assert g.evaluate('previewMap.pack.data.features.some(f=>f.properties.building==="barn"&&f.properties.roof==="#753a3a"&&f.properties.material==="wood")')
    g.click('#goBtn');g.wait_for_function('state.map?.getTerrain()?.exaggeration===2')
    g.wait_for_function('state.map.queryTerrainElevation(state.map.getCenter())>240')
    assert not errors and not web,(errors,web[:1])
    print("OK transfer mapy i wysokości, błąd pliku, skala i jazda bez sieci")
    b.close()

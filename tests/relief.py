"""Trasa bez pakietu. Symulowane kafle wysokości i podgląd pełnoekranowy."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv('DISPLAY'))
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[];web=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(str(e)[:160])))
    g.on('dialog',lambda d:d.accept())
    g.set_default_timeout(22000)
    g.add_init_script("""{
      const orig=window.fetch;window.tiles=0;
      const c=document.createElement("canvas");c.width=c.height=256;
      const ctx=c.getContext("2d");ctx.fillStyle="#811400";ctx.fillRect(0,0,256,256);
      const data=new Promise(ok=>c.toBlob(ok));
      window.fetch=async (u,o)=>{
        const url=typeof u==="string"?u:u.url;
        if(url?.includes("overpass")&&o?.body?.get("data")?.includes('["building"]')){
          window.sceneRequests=(window.sceneRequests||0)+1;
          return new Response("",{status:503});
        }
        if(url?.includes("terrarium"))window.tiles++;
        if(url?.startsWith("https://"))return new Response(await data,{headers:{"Content-Type":"image/png"}});
        return orig(u,o);
      };
    }""")
    g.goto((root/'index.html').as_uri())
    g.wait_for_function('!!state.db')
    g.evaluate("()=>{if(!$('showSim').checked)$('showSim').click()}")
    g.set_input_files('#gpxInput',str(root/'Demo.gpx'))
    g.wait_for_function('previewMap?.getLayer("local-hills") && previewMap.isStyleLoaded()')
    assert g.evaluate('tiles>0&&!previewMap.pack')
    g.click('#previewMap')
    g.evaluate("window.large=[...liveMaps].find(m=>m.getContainer().id==='largeMap')")
    g.wait_for_function('large.getTerrain()?.exaggeration===1.5 && large.queryTerrainElevation(large.getCenter())>250')
    g.click('#largeTilt');g.wait_for_function('large.getPitch()>40')
    g.click('#largeFit')
    g.wait_for_function('large.loaded()')
    x,y=g.evaluate('()=>{const p=large.project(coordsOf(state.points[30]));return [p.x,p.y]}')
    g.locator('#largeMap').click(position={'x':x,'y':y})
    assert int(g.input_value('#largeStart'))>0
    g.fill('#largeStart','9');g.click('#largeApply');assert g.input_value('#startRange')=='9'
    g.click('#previewMap');g.fill('#largeStart','2');g.click('#largeClose')
    assert g.input_value('#startRange')=='9'
    print('OK podgląd, pochylenie i start')
    g.click('#goBtn');g.click('#simToggle')
    g.evaluate("window.sim=[...liveMaps].find(m=>m.getContainer().id==='map')")
    g.wait_for_function('sim.getTerrain()?.exaggeration===1.5 && sim.queryTerrainElevation(sim.getCenter())>250')
    g.wait_for_function('window.sceneRequests>0 && state.positionMarker.getElement().dataset.model==="3d"')
    print("OK jazda 3D po błędzie serwera otoczenia")
    g.context.set_offline(True)
    g.wait_for_function('!sim.getTerrain()&&!sim.getSource("heights")')
    g.context.set_offline(False)
    g.wait_for_function('sim.getTerrain()?.exaggeration===1.5 && sim.queryTerrainElevation(sim.getCenter())>250')
    g.click('#simClose');g.evaluate('showSim.click()')
    g.evaluate("()=>{state.controlGranted=true;state.controlMode='inclination';$('startBtn').disabled=false}")
    g.click('#goBtn');g.click('#choiceOK')
    g.wait_for_function('state.map?.getTerrain()?.exaggeration===1.5 && state.map.queryTerrainElevation(state.map.getCenter())>250')
    assert not errors,errors
    print('OK 3D online bez pakietu, powrót sieci i jazda')
    b.close()

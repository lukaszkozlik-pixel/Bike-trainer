"""Test symulatora, z deterministyczną siecią ulic i wysokością."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.getenv("CHROMIUM")
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(30000)
    g.route('https://**',lambda r:r.abort())
    g.add_init_script("""{
      const positions=[[0,0],[0,0.00072],[0,0.005],[-.001,.00072],[.001,.00072],[.002,.00072]];
      const way=(id,name,nodes,tags={})=>({type:"way",id,tags:{highway:"residential",name,...tags},nodes,
        geometry:nodes.map(n=>({lat:49.92+positions[n][1],lon:18.77+positions[n][0]}))});
      const elements=[way(1,"Główna",[0,1,2]),way(2,"Krótka",[1,3]),way(3,"Polna",[1,4]),way(4,"Zakaz",[5,1],{oneway:"yes"})];
      const orig=window.fetch;window.calls=0;
      window.fetch=async (u,o)=>{
        if(String(u).includes('overpass-api.de')){
          if(!window.calls++)return new Response('error',{status:503});
          return Response.json({elements});
        }
        if(String(u).includes('open-meteo.com'))return Response.json({elevation:new URL(u).searchParams.get("latitude").split(",").map(v=>230+(+v-49.92)*1000)});
        return orig(u,o);
      };
    }""")
    g.goto((root/'index.html').as_uri())
    g.wait_for_function('!!state.db')
    g.evaluate('showSim.click()')
    g.click('[data-go=roam]')
    g.evaluate('pinRoad({lat:49.92,lon:18.77})')
    g.click('#genGo')
    g.wait_for_function('genStatus.textContent.includes("Nie udało")')
    g.click('#genGo');g.wait_for_selector('#roadDirection');g.click('#genGo')
    g.wait_for_function('state.simulating && state.running && state.roam && state.rec.length>0')
    assert g.locator('#roadChoices button').count()==3
    g.click('#simToggle')
    assert not g.is_visible('#simSeek')
    g.click('#simPlay');assert g.evaluate('!state.running')
    g.click('#simClose')
    assert g.evaluate('async()=>!state.simulating&&!state.roam&&!state.rec.length&&!(await rideTx("readonly",s=>s.count()))')
    assert not errors,errors
    print("OK symulacja jazdy swobodnej bez urządzeń")
    b.close()

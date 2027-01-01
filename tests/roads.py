"""Test symulatora, z deterministyczną siecią ulic i wysokością."""
import os
from pathlib import Path
from fixture import trainer_page
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.getenv("CHROMIUM")
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(12000)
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
    g.goto(trainer_page())
    g.wait_for_function("state.controlGranted")
    def snap(name):
        if os.getenv("SNAP"):g.screenshot(path=str(root.parent/(name+'15.png')))
    snap('home')
    g.click('[data-go=roam]')
    g.evaluate('pinRoad({lat:49.92,lon:18.77})')
    g.click('#genGo')
    g.wait_for_function('genStatus.textContent.includes("Nie udało")')
    g.click('#genGo');g.wait_for_selector('#roadDirection');g.click('#genGo')
    g.click('#simulatePedals');g.wait_for_function('state.running && state.roam')
    assert g.locator('#roadChoices button').count()==3
    assert 'Prosto' in g.inner_text('#roadChoices [aria-pressed=true]')
    snap('turns')
    g.set_viewport_size({'width':844,'height':390})
    g.wait_for_timeout(300);snap('cross')
    g.locator('#roadChoices button').first.click()
    g.wait_for_function("!state.roam.job && state.roam.junctions[0].chosen===3")
    g.evaluate('state.positionM=90;updateLive()')
    assert "zawracamy" in g.inner_text('#roadMessage')
    assert g.evaluate('pointAt(145).lon<pointAt(170).lon')
    g.evaluate('state.positionM=170;updateLive()')
    assert 'Prosto' in g.inner_text('#roadChoices [aria-pressed=true]')
    g.wait_for_function("state.rec.length>0")
    g.context.set_offline(True)
    g.wait_for_function('!state.running')
    assert not g.is_visible('#endDlg')
    g.context.set_offline(False)
    g.wait_for_function('navigator.onLine')
    g.click('#menuBtn');g.locator('#rideOptions button',has_text='wznów').click()
    g.wait_for_function("state.running")
    g.evaluate("state.positionM=265;updateLive();recordSecond()")
    assert g.evaluate("pointAt(265).lon>18.77")
    g.evaluate("pauseRoute();saveRide()")
    g.wait_for_function("async()=> (await rideTx('readonly',s=>s.getAll())).some(r=>r.roam && r.dist>=265)")
    g.reload();g.wait_for_function("state.controlGranted")
    g.click("#resumeTile");g.wait_for_function("state.roam && state.positionM>=265")
    g.click('#menuBtn');g.locator('#rideOptions button',has_text='wznów').click()
    g.wait_for_function("state.running")
    g.evaluate("pauseRoute();updateLive()")
    g.click('#turnBack')
    g.wait_for_function('!state.roam.turn')
    if g.evaluate("window.calls===1"):
        assert "Nie udało" in g.inner_text("#reversePanel") and g.evaluate("pointAt(state.positionM+3).lon>pointAt(state.positionM).lon")
        g.click('#turnBack')
        g.wait_for_function('!state.roam.turn')
    assert g.evaluate("state.positionM>=265 && pointAt(state.positionM+3).lon<pointAt(state.positionM).lon")
    g.evaluate("state.positionM+=5;updateLive()")
    g.click('#turnBack')
    g.wait_for_function('!state.roam.turn')
    assert g.evaluate("pointAt(state.positionM+3).lon>pointAt(state.positionM).lon && !state.running")
    print("OK zawrócenie po wznowieniu i drugi zwrot")
    print("OK ponowienie, skręt, ślepa uliczka, pauza offline, prosto")
    g.click('#menuBtn');g.locator('#rideOptions button',has_text='Zakończ').click();g.click('#shortSave')
    g.wait_for_function('document.querySelector("#summary").innerText.includes("Zapisano ślad GPX")')
    assert g.evaluate('state.totalM>=265 && state.totalM<320 && !state.roam')
    g.click('#closeSumBtn');g.reload()
    g.click('[data-go=routes]');g.click('.route')
    with g.expect_download() as dl:g.click('#trackDownload')
    xml=dl.value.path().read_text()
    assert g.evaluate("xml=>parseGPX(xml).length===state.points.length && state.totalM<320",xml)
    g.click('#reverseBtn');g.click('#goBtn');g.click('#simulatePedals');g.wait_for_function('state.running');g.wait_for_function("state.running && !state.roam")
    assert not errors,errors
    print("OK GPX bez prognozy, trwały zapis, pobranie i odwrócenie")
    result=g.evaluate("""async()=>{
      pauseRoute();
      const long={type:"way",id:9,tags:{highway:"cycleway"},nodes:Array.from({length:31},(_,i)=>i+10),
        geometry:Array.from({length:31},(_,i)=>({lat:50+i*.001,lon:18}))};
      const make=center=>roadGraph(center,[long]);
      const origin=long.geometry[0],graph=make(origin),start=roadStart(graph,origin);
      const cache=new Map(),leg=await roadHeights(roadLeg(graph,start.point,start.options[0]),cache);
      selectRoute({name:"Test",points:leg.points,roam:roamSession(leg.junctions,graph,cache)});
      let reads=0;
      getRoads=async center=>{reads++;return make(center)};
      for(let i=0;i<2;i++){
        state.positionM=state.totalM-80;
        await growRoad(state.roam);
        if(state.roam.error||state.roam.junctions.length)return false;
      }
      return reads===1 && state.totalM>2000 && hasElevations();
    }""")
    assert result
    assert g.evaluate("""async()=>{
      state.positionM=state.totalM-130;
      const s=state.roam,edge=travelEdge(),node=s.graph.nodes.get(edge.id),out=node.out;
      node.out=out.filter(e=>e.id!==edge.prev);
      const points=state.points;
      await turnAround();
      const blocked=points===state.points && reversePanel.innerText.includes("jednokierunkowa");
      node.out=out;
      state.running=true;
      const d=state.positionM;
      await turnAround();
      const ok=blocked&&state.running&&state.positionM>=d&&pointAt(state.positionM+5).lat<pointAt(state.positionM).lat;
      state.running=false;
      return ok;
    }""")
    print("OK odcinek jednokierunkowy i zawracanie w ruchu")
    print("OK doczytanie kolejnego obszaru bez fałszywego zawracania")
    b.close()

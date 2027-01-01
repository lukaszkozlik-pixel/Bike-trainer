"""Lasy wieloczęściowe, polany i izolowane uskoki na nierównym próbkowaniu."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page()
    g.route('https://**',lambda r:r.abort())
    g.goto((root/'index.html').as_uri())
    g.wait_for_function('!!state.db')
    assert g.evaluate("""()=>{
      const member=(role,list)=>({type:"way",role,geometry:list.map(([lon,lat])=>({lon:15+lon*.001,lat:50+lat*.001}))});
      const rel={type:"relation",tags:{landuse:"forest"},members:[
        member("outer",[[-3,-3],[3,-3],[3,3]]),
        member("outer",[[-3,-3],[-3,3],[3,3]]),
        member("inner",[[-.55,-.55],[.55,-.55],[.55,.55],[-.55,.55],[-.55,-.55]]),
        member("outer",[[5,5],[6,5],[6,6],[5,6],[5,5]])
      ]};
      const features=mapFeatures(rel);
      if(features.length!==2||features[0].geometry.coordinates.length!==2)return false;
      const trees=sceneData(features,15,50).features.filter(f=>f.properties.base===0);
      if(trees.length<100)return false;
      for(const tree of trees){
        const ring=tree.geometry.coordinates[0];
        const point=[(ring[0][0]+ring[3][0])/2,ring[0][1]];
        if(ringContains(point,features[0].geometry.coordinates[1]))return false;
      }
      const circle=Array.from({length:201},(_,i)=>[15+.001*Math.cos(i*Math.PI/100),50+.001*Math.sin(i*Math.PI/100)]);
      return inForestRing(15,50,circle)&&!inForestRing(15.1,50,circle);
    }""")
    print("OK obrócone fragmenty, polana, dwa obrysy i duży las")
    assert g.evaluate("""()=>{
      const distances=[0,60,125,140,155,185,220,260];
      const check=(heights,expect)=>{
        const route={distances,points:heights.map(ele=>({ele}))};
        const changed=repairGpxSpikes(route);
        return (changed>0)===expect&&!repairGpxSpikes(route)&&
          (!expect||Math.abs(route.points[3].ele-route.points[2].ele)<.5);
      };
      return check([273,272,271.5,274.5,274.8,275.4,276.1,277],true)&&
        check([280,279,278,274,274.3,275,275.7,276],true)&&
        check(distances.map(d=>100+.18*d),false)&&
        check([100,100,100,103,106,108,109,110],false);
    }""")
    print("OK skok dodatni, ujemny, brak powtórnej korekty i zachowanie podjazdów")
    b.close()

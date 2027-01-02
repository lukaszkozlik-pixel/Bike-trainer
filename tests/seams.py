"""Dwa kafle Terrarium wczytane osobno, potem powrót na styk przy 18,4 km."""
import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
 g=b.new_page(viewport=dict(width=400,height=750))
 errors=[];g.on('pageerror',lambda e:errors.append(str(e)))
 g.route('https://**',lambda r:r.abort())
 g.goto((Path(__file__).resolve().parents[1]/'index.html').as_uri())
 g.wait_for_function('!!state.db')
 g.evaluate('''async()=>{
 const x=18.64555,y=Math.atan(Math.sinh(Math.PI*(1-2*1392/4096)))*180/Math.PI;
 window.y=y;const pts=[{lon:x,lat:y-.001,ele:250},{lon:x,lat:y+.001,ele:270}];
 const dem={};
 for(let j of [1391,1392]){
  const c=document.createElement("canvas");c.width=c.height=256;
  const ctx=c.getContext("2d");ctx.fillStyle=j===1392?"#80f000":"#80fa00";ctx.fillRect(0,0,256,256);
  dem["12/2260/"+j]=await (await new Promise(r=>c.toBlob(r))).arrayBuffer();
 }
 mapOptions.source='local';routePacks.set(pts,{terrain:true,dem,data:{type:'FeatureCollection',features:[]}});
 const box=document.createElement("div");box.id="largeMap";box.style="position:fixed;inset:0;z-index:999999;width:400px;height:750px";document.body.prepend(box);
 const m=window.m=createMap('largeMap',{points:pts,zoom:18,center:[x,y]});
 window.arr=[];m.on('sourcedata',e=>{if(e.sourceId==="heights"&&e.tile?.dem)arr.push(e.tile)});
 m.on('error',e=>console.log(e.error.message));
 m.jumpTo({center:[x,y-.012],zoom:18.4,pitch:45});
 }''')
 g.wait_for_function('arr.some(t=>t.tileID.canonical.y===1392)')
 g.evaluate('m.jumpTo({center:[18.64555,y+.012]});void 0')
 g.wait_for_function('arr.some(t=>t.tileID.canonical.y===1391)')
 g.evaluate('m.jumpTo({center:[18.64555,y],pitch:65});void 0')
 g.wait_for_function("m.isStyleLoaded()&&m.getTerrain()&&m.queryTerrainElevation([18.64555,y])>350")
 heights=g.evaluate("[-10,-.01,.01,10].map(i=>m.queryTerrainElevation([18.64555,y+i/111200]))")
 assert 360<heights[0]<heights[1]<heights[2]<heights[3]<375,heights
 assert heights[2]-heights[1]<.05,heights
 assert not errors,errors
 print('OK styk DEM po skoku',heights)
 b.close()

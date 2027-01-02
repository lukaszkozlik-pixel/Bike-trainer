/* Osobna baza map. Gotowy pakiet zastępuje poprzednią wersję w jednej transakcji. */
const routePacks=new WeakMap(),demMaps=new Map();
let packDB,packJob,demSerial=0;
async function packTx(mode,fn){
  packDB??=new Promise((resolve,reject)=>{
    const q=indexedDB.open(DEMO?"elite-train-demo-offline":"elite-train-offline",1);
    q.onupgradeneeded=()=>q.result.createObjectStore("maps",{keyPath:"id"});
    q.onsuccess=()=>resolve(q.result);
    q.onerror=()=>reject(q.error);
  });
  const db=await packDB;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("maps",mode),req=fn(tx.objectStore("maps"));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||Error("Nie udało się zapisać mapy."));
  });
}
async function bindPack(id,points){
  if(!id||!points?.length)return;
  try{
    const pack=await packTx("readonly",s=>s.get(id));
    if(pack&&(pack.key===routeKey(points)||pack.key===routeKey([...points].reverse()))){
      pack.data=JSON.parse(pack.geo);delete pack.geo;
      routePacks.set(points,pack);
    }
  }catch(e){console.warn("Nie udało się odczytać mapy offline",e);}
}
function releaseRideMap(){
  const m=state.map;
  if(!m)return;
  ghostMarker?.remove();ghostMarker=null;
  state.map=null;state.positionMarker?.remove();state.positionMarker=null;m.remove();
}
const packSize=n=>n<104858?Math.max(1,Math.round(n/1024))+" KB":(n/1048576).toLocaleString("pl-PL",{minimumFractionDigits:1,maximumFractionDigits:1})+" MB";
// Próbkujemy ślad co najwyżej co 150 m, by ograniczyć długość zapytania.
function corridor(points){
  const line=[points[0]];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],d=haversine(a,b);
    if(Math.abs(b.lon-a.lon)>180||Math.abs(b.lat)>85||Math.abs(a.lat)>85)throw Error("Ten ślad wykracza poza obsługiwany zakres mapy.");
    const n=Math.ceil(d/150);
    for(let j=1;j<n;j++)line.push({lat:a.lat+(b.lat-a.lat)*j/n,lon:a.lon+(b.lon-a.lon)*j/n});
    if(haversine(line.at(-1),b)>95||i===points.length-1)line.push(b);
    if(line.length>12000)throw Error("Podziel długą trasę na krótsze pliki GPX.");
  }
  return line;
}
function demKeys(line,m){
  const keys=new Set(),n=4096;
  for(const p of line){
    const phi=p.lat*Math.PI/180,x=(p.lon+180)/360*n,y=(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n;
    const r=(m+300)*n/(40075017*Math.cos(phi));
    for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)
      for(let j=Math.floor(y-r);j<=Math.floor(y+r);j++)
        if(j>=0&&j<n)keys.add("12/"+((i+n)%n)+"/"+j);
    if(keys.size>900)throw Error("Za duży obszar 3D. Wybierz mniejszy pas lub mapę bez terenu.");
  }
  return [...keys];
}
function mapPieces(line){
  const chunks=[];let part=[line[0]],length=0;
  for(const p of line.slice(1)){
    length+=haversine(part.at(-1),p);part.push(p);
    if(length>=12000||part.length>=140){chunks.push(part);part=[p];length=0;}
  }
  if(part.length>1)chunks.push(part);
  return chunks;
}
function vectorFeature(w){
  const t=w.tags||{},raw=w.geometry;
  if(!raw?.length||raw.length<2||!raw.every(p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)))return;
  const coords=raw.map(p=>[+p.lon.toFixed(6),+p.lat.toFixed(6)]);
  const closed=coords.length>=4&&coords[0][0]===coords.at(-1)[0]&&coords[0][1]===coords.at(-1)[1];
  if(t.highway){
    const rank=/^(motorway|trunk|primary|secondary|tertiary)/.test(t.highway)?3:/^(residential|living_street|unclassified|road)$/.test(t.highway)?2:1;
    return lineFeature(coords,{type:"road",rank,bridge:isBridgeTag(t.bridge),surface:t.surface});
  }
  if(t.waterway&&!closed)return lineFeature(coords,{type:"stream"});
  if(!closed)return;
  if(t.building&&t.building!=="no"){
    const height=Math.min(300,Math.max(2,parseFloat(t.height)||3*parseFloat(t["building:levels"])||7));
    return {type:"Feature",properties:{type:"building",height,...buildingStyle(t)},geometry:{type:"Polygon",coordinates:[coords]}};
  }
  const trees=t.natural==="wood"||t.landuse==="forest"||t.leisure==="park";
  const type=t.natural==="water"||t.waterway||t.landuse==="reservoir"?"water":t.landuse==="residential"?"town":"green";
  return {type:"Feature",properties:{type,trees:trees||undefined},geometry:{type:"Polygon",coordinates:[coords]}};
}
async function packRoads(part,width,signal){
  const area="(around:"+(width+100)+","+part.map(p=>p.lat.toFixed(5)+","+p.lon.toFixed(5)).join(",")+")";
  const filters=['["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|unclassified|residential|living_street|road|cycleway|track|service|path)$"]',
    '["landuse"~"^(forest|residential|reservoir|meadow)$"]','["natural"~"^(water|wood|grassland)$"]','["waterway"~"^(river|canal|stream|riverbank)$"]','["leisure"="park"]'];
  const buildings='way["building"]'+area.replace("around:"+(width+100)+",","around:"+Math.min(180,width)+",")+";";
  const forest=forestQuery(area,part.filter((_,i)=>i%8===0||i===part.length-1));
  const query="[out:json][timeout:50];"+forest.prefix+"("+buildings+forest.extra+filters.map(f=>"way"+f+area+";").join("")+");out geom;";
  const res=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data:query}),signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])});
  if(!res.ok)throw Error("Serwer mapy zwrócił HTTP "+res.status+". Spróbuj później lub wybierz węższy pas.");
  const json=await res.json();
  if(json.remark||!Array.isArray(json.elements))throw Error("Niepełna odpowiedź serwera mapy. Spróbuj węższego pasa.");
  return json.elements;
}
async function preparePack(id,points,width,terrain,controller,progress){
  const signal=controller.signal,line=corridor(points),pieces=mapPieces(line),keys=terrain?demKeys(line,width):[];
  const seen=new Set(),features=[],dem={};
  let vertices=0,bytes=0,done=0;
  const total=pieces.length+keys.length;
  for(const part of pieces){
    progress("Mapa · odcinek "+(done+1)+" z "+pieces.length,done,total);
    const ways=await packRoads(part,width,signal);
    signal.throwIfAborted();
    for(const w of ways){
      const key=(w.type||"way")+":"+w.id;
      if(seen.has(key))continue;
      seen.add(key);
      for(const f of mapFeatures(w)){
        features.push(f);
        const coords=f.geometry.coordinates;
        vertices+=f.geometry.type==="Polygon"?coords.reduce((n,r)=>n+r.length,0):coords.length;
      }
      if(vertices>950000)throw Error("Za dużo obiektów na mapie. Wybierz węższy pas lub krótszy ślad.");
    }
    done++;
  }
  if(!features.length)throw Error("Brak obiektów mapy wzdłuż trasy. Spróbuj szerszego pasa.");
  const geo=JSON.stringify({type:"FeatureCollection",features});
  bytes=new Blob([geo]).size;
  const available=await navigator.storage?.estimate?.().catch(()=>null);
  if(available?.quota&&available.quota-available.usage<bytes+keys.length*45000)throw Error("Za mało miejsca. Usuń inne mapy lub wyłącz teren 3D.");
  let cursor=0;
  async function nextTile(){
    while(cursor<keys.length){
      signal.throwIfAborted();
      const key=keys[cursor++];
      progress("Teren 3D · "+(done-pieces.length)+" z "+keys.length+" · "+packSize(bytes),done,total);
      try{
        const res=await fetch("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"+key+".png",{signal:AbortSignal.any([signal,AbortSignal.timeout(25000)])});
        if(!res.ok)throw Error();
        const buf=await res.arrayBuffer(),v=new DataView(buf);
        if(v.getUint32(0)!==0x89504e47||v.getUint32(16)!==256||v.getUint32(20)!==256)throw Error();
        const im=await createImageBitmap(new Blob([buf],{type:"image/png"}));im.close();
        dem[key]=buf;bytes+=buf.byteLength;done++;
      }catch(e){if(signal.aborted)throw e;throw Error("Nie udało się pobrać terenu. Spróbuj ponownie lub wyłącz teren 3D.");}
    }
  }
  await Promise.all(Array.from({length:Math.min(3,keys.length)},nextTile));
  signal.throwIfAborted();
  progress("Zapisuję "+packSize(bytes)+"…",total,total);
  const route=await dbRequest("readonly",s=>s.get(id));
  const key=routeKey(points);
  if(!route||routeKey(route.points)!==key)throw Error("Trasa została zmieniona.");
  signal.throwIfAborted();
  const pack={id,key,geo,dem,width,bytes,terrain,saved:Date.now()};
  await packTx("readwrite",s=>s.put(pack));
  delete pack.geo;pack.data={type:"FeatureCollection",features};return pack;
}
function offlinePanel(id,original,redraw){
  let pack=routePacks.get(original);
  const panel=document.createElement("details");panel.id="offlinePanel";
  panel.innerHTML=`<summary>Mapa offline <span id="packState" role="status"></span></summary>
  <label id="packChoice" hidden><input type="checkbox" id="usePack" checked> Używaj pobranej mapy</label>
  <div id="packOptions"><label>Pas po każdej stronie<select id="packWidth"><option value="500">500 m</option><option value="1000" selected>1 km</option><option value="2000">2 km</option></select></label>
  <label><input id="packTerrain" type="checkbox" checked> Teren 3D</label></div>
  <details class="apiInfo"><summary>Źródła i prywatność</summary><small id="packPrivacy">Drogi, lasy i woda z OpenStreetMap. Fragmenty śladu trafią do Overpass API, a numery kafli wysokości do Amazon S3. Bez zdjęć satelitarnych.</small></details>
  <progress id="packProgress" hidden></progress>
  <button class="secondary" id="preparePack"></button>
  <button class="secondary" id="deletePack">Usuń tylko mapę</button>`;
  $("trackDownload").parentElement.before(panel);
  const status=$("packState"),bar=$("packProgress"),btn=$("preparePack"),del=$("deletePack"),width=$("packWidth"),terrain=$("packTerrain");
  const use=$("usePack");
  function paint(msg=""){
    const busy=!!packJob;
    btn.textContent=busy?"Anuluj pobieranie":pack?"Pobierz ponownie":"Przygotuj do jazdy offline";
    bar.hidden=!busy;del.hidden=busy||!pack;
    $("packChoice").hidden=!pack;
    use.disabled=busy||!navigator.onLine||!showTiles||mapOptions.source==="local";
    use.checked=wantsLocal(pack);
    btn.disabled=!busy&&(!id||!navigator.onLine);
    width.disabled=terrain.disabled=busy;
    $("goBtn").disabled=$("delRoute").disabled=busy;
    const text=pack?"✓ Offline · "+packSize(pack.bytes)+" · ±"+pack.width+" m"+(pack.terrain?" · teren 3D":""):"";
    status.textContent=[text,msg||(!id?"Brak lokalnego zapisu GPX.":!navigator.onLine?"Pobieranie wymaga internetu.":"")].filter(Boolean).join(" · ");
  }
  if(pack){width.value=pack.width;terrain.checked=pack.terrain;}
  use.onchange=()=>{
    if(!pack)return;
    pack.online=!use.checked;redraw();paint();
  };
  const refresh=()=>{
    if(pack&&!!previewMap?.pack!==wantsLocal(pack))redraw();
    const btn=previewBox.querySelector(".layer-btn");
    if(previewMap&&allowRaster(previewMap)){
      if(!btn)$("previewMap").after(layerButton());
    }else btn?.remove();
    if(!packJob)paint();
  };
  window.addEventListener("mapsettings",refresh);
  routeDlg.addEventListener("close",()=>{
    window.removeEventListener("mapsettings",refresh);
    packJob?.abort();packJob=null;
  },{once:true});
  btn.onclick=async()=>{
    if(packJob){packJob.abort();return;}
    const task=packJob=new AbortController();
    bar.removeAttribute("value");
    const update=(label,n,total)=>{if(packJob===task){status.textContent=label;bar.max=total;bar.value=n;}};
    paint();
    let msg="";
    try{
      const data=await preparePack(id,original,+width.value,terrain.checked,task,update);
      if(task!==packJob)return;
      const choice=pack?.online;
      pack=data;
      if(choice!==undefined)pack.online=choice;
      routePacks.set(original,pack);routePacks.set(state.points,pack);
      redraw();
    }catch(e){
      msg=task.signal.aborted?"Anulowano.":e.name==="QuotaExceededError"?"Brak miejsca na mapę.":e instanceof TypeError?"Nie udało się pobrać danych. Sprawdź połączenie.":e.message;
      task.abort();
    }finally{if(packJob===task){packJob=null;paint(msg);}}
  };
  del.onclick=async()=>{
    if(!await confirmAction("Usunąć pobraną mapę i teren? Plik GPX pozostanie na liście.","Usuń"))return;
    try{
      await packTx("readwrite",s=>s.delete(id));
      pack=null;routePacks.delete(original);routePacks.delete(state.points);
      redraw();paint("Mapa usunięta. Trasa GPX pozostała.");
    }catch(e){paint("Nie udało się usunąć mapy.");}
  };
  paint();
}

// Wysokości Terrarium. Nie odwołuj się do sieci nawet po odsunięciu kamery od trasy.
let levelTile;
maplibregl.addProtocol("elite-dem",async({url})=>{
  const [,id,key]=/^elite-dem:\/\/(\d+)\/(\d+\/\d+\/\d+)/.exec(url)||[];
  const data=demMaps.get(id)?.[key];
  if(data)return {data:data.slice(0)};
  if(!levelTile)levelTile=new Promise(resolve=>{
    const c=document.createElement("canvas");c.width=c.height=256;
    const ctx=c.getContext("2d");ctx.fillStyle="#800000";ctx.fillRect(0,0,256,256);
    c.toBlob(async b=>resolve(await b.arrayBuffer()),"image/png");
  });
  return {data:(await levelTile).slice(0)};
});
// Identyczny format Terrarium w sieci i w pakiecie. Krótka pamięć RAM
// współdzieli kafle między cieniowaniem, podglądem i mapą jazdy.
const demBuffer=new Map();
maplibregl.addProtocol("elite-online",async({url},controller)=>{
  const key=/^elite-online:\/\/(\d+\/\d+\/\d+)\.png$/.exec(url)?.[1];
  if(!key||!navigator.onLine)throw Error("Brak sieci");
  if(!demBuffer.has(key)){
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
    const response=await fetch("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"+key+".png",{signal});
    if(!response.ok)throw Error("Błąd pobierania terenu "+response.status);
    const buf=await response.arrayBuffer(),v=new DataView(buf);
    if(buf.byteLength<24||v.getUint32(0)!==0x89504e47||v.getUint32(16)!==256||v.getUint32(20)!==256)throw Error("Niepoprawny kafel wysokości");
    if(demBuffer.size>=96)demBuffer.delete(demBuffer.keys().next().value);
    demBuffer.set(key,buf);
  }
  return {data:demBuffer.get(key).slice(0)};
});
function addLocalLayers(pack,sources,layers,ride){
  const id=String(++demSerial);
  sources.region={type:"geojson",data:pack.data,attribution:LAYERS.map.credit+" · ODbL",maxzoom:15};
  const match=type=>["==",["get","type"],type];
  for(const [type,color] of [["town","#e9e3da"],["green","#a9d2ac"],["water","#8fc9e7"]])
    layers.push({id:"local-"+type,type:"fill",source:"region",filter:match(type),paint:{"fill-color":color}});
  layers.push({id:"local-stream",type:"line",source:"region",filter:match("stream"),paint:{"line-color":"#65b1dd","line-width":2}});
  if(pack.terrain)addHeights(pack,sources,layers,ride,id);
  for(const casing of [true,false]){
    const size=casing?1.5:0;
    layers.push({id:casing?"local-edges":"local-roads",type:"line",source:"region",filter:match("road"),
      layout:{"line-join":"round","line-cap":"round"},
      paint:{"line-color":casing?"#afb6ae":["match",["get","rank"],3,"#ffe2a1",2,"#ffffff","#f8fbf7"],
        "line-width":["interpolate",["linear"],["zoom"],9,0.35,14,["+",size,["*",1.5,["get","rank"]]],18,["+",size,["*",5,["get","rank"]]]]}});
  }
  return id;
}
function addHeights(pack,sources,layers,ride,id=String(++demSerial)){
    if(pack)demMaps.set(id,pack.dem);
    const url=pack?"elite-dem://"+id+"/{z}/{x}/{y}.png":"elite-online://{z}/{x}/{y}.png";
    const dem={type:"raster-dem",tiles:[url],minzoom:pack?12:0,maxzoom:12,tileSize:256,encoding:"terrarium",
      attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain Tiles · Copernicus / EU-DEM</a>'};
    sources.shading=dem;
    if(ride)sources.heights={...dem};
    layers.push({id:"local-hills",type:"hillshade",source:"shading",layout:{visibility:mapOptions.shade?"visible":"none"},paint:{"hillshade-shadow-color":"#314738","hillshade-exaggeration":0.44}});
  return id;
}
function applyTerrain(map){
  if(!map||!map.getSource("heights"))return;
  const scale=mapOptions.terrain?mapOptions.scale:0;
  if((map.getTerrain()?.exaggeration??0)===scale)return;
  map.setTerrain(scale>0?{source:"heights",exaggeration:scale}:null);
}

// MapLibre uzupełnia marginesy DEM przy wczytaniu tylko dla kafli będących
// jednocześnie w kadrze. Po skoku lub powrocie z pamięci podręcznej oba
// kafle mogą już być załadowane, lecz wciąż mieć niezależne krawędzie.
function joinTerrainEdges(map){
  const recent=new Map();
  function receive(e){
    const t=e.tile,c=t?.tileID?.canonical;
    if(e.sourceId!=="heights"||!c||!t.dem?.backfillBorder)return;
    const {x,y,z}=c,n=2**z;
    const key=(a,b)=>z+"/"+((a+n)%n)+"/"+b;
    const k=key(x,y);
    if(recent.get(k)?.dem===t.dem)return;
    recent.delete(k);
    recent.set(k,{tile:t,dem:t.dem});
    if(recent.size>32)recent.delete(recent.keys().next().value);
    let joined=false;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(!i&&!j)continue;
      const other=recent.get(key(x+i,y+j));
      if(!other||other.tile===t||other.dem.dim!==t.dem.dim)continue;
      t.dem.backfillBorder(other.dem,i,j);
      other.dem.backfillBorder(t.dem,-i,-j);
      t.needsTerrainPrepare=true;
      if(other.tile.dem===other.dem)other.tile.needsTerrainPrepare=true;
      joined=true;
    }
    if(joined)map.triggerRepaint();
  }
  map.on("sourcedata",receive);
  map.once("remove",()=>{recent.clear();map.off("sourcedata",receive);});
}

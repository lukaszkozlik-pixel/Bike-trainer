/* Warstwa nachylenia jest niezależna od koloru treningu i obciążenia FTMS. */
const slopeScale=[
  [0,"#3294ee","Zjazd"],[3,"#32c779","0–3%"],[6,"#ffda32","3–6%"],
  [9,"#ff922c","6–9%"],[12,"#f44946","9–12%"],[Infinity,"#ae56f7","≥12%"]
];
const slopeColor=g=>slopeScale.find(([top])=>Math.round(g*10)/10<top)?.[1]||"#97a3ad";
const slopeLegend=()=>'<div class="slopeLegend" aria-label="Kolory nachylenia">'+slopeScale.map(([,color,label])=>'<span><i style="background:'+color+'"></i>'+label+'</span>').join("")+'</div>';
const mapOptions={
  source:pref("eliteSource","online"),bands:pref("eliteBands","on")==="on",
  shade:pref("eliteShade","on")==="on",camera:pref("eliteCamera","on")==="on",
  terrain:pref("eliteTerrain","on")==="on",scale:Number(pref("eliteTerrainScale","1.5"))||1.5
};
if(!["auto","online","local"].includes(mapOptions.source))mapOptions.source="auto";
if(![1,1.5,2,3].includes(mapOptions.scale))mapOptions.scale=1.5;
if(pref("eliteTerrainScale","")==="0")mapOptions.terrain=false;
const bandCache=new WeakMap(),passCache=new WeakMap();
// Granice przejazdów po tej samej drodze. Ostry nawrót dzielimy w punkcie
// GPX. Przy pętli lub szerokim nawrocie szukamy powrotu do śladu co 8 m.
function routePasses(points,distances,total,at){
  const starts=[0],grid=new Map(),scale=Math.cos(points[0].lat*Math.PI/180);
  const step=Math.max(8,total/100000);
  let sample=0;
  function split(d){
    if(d>starts.at(-1)+1){starts.push(d);grid.clear();}
  }
  for(let i=1;i<points.length;i++){
    const end=distances[i];
    while(sample<end){
      const p=at(sample),x=p.lon*scale*111200/step,y=p.lat*111200/step;
      const col=Math.floor(x),row=Math.floor(y);
      let repeat=false;
      for(let u=col-1;u<=col+1&&!repeat;u++)for(let v=row-1;v<=row+1;v++){
        const prev=grid.get(u+","+v);
        if(prev&&sample-prev.d>3*step&&Math.hypot(x-prev.x,y-prev.y)<1){
          repeat=true;break;
        }
      }
      if(repeat)split(sample-step);
      grid.set(col+","+row,{x,y,d:sample});sample+=step;
    }
    if(i===points.length-1||end<1||total-end<1)continue;
    const a=at(end-Math.min(10,end)),b=points[i],c=at(Math.min(total,end+10));
    const dx=(b.lon-a.lon)*scale,dy=b.lat-a.lat,ex=(c.lon-b.lon)*scale,ey=c.lat-b.lat;
    if(dx*ex+dy*ey<-.9*Math.hypot(dx,dy)*Math.hypot(ex,ey))split(end);
  }
  return starts;
}
// Najbliższy jeszcze nieprzejechany odcinek jest nad dalszymi.
// Za rowerem pozostaje kolor ostatniego przejazdu.
function showRoutePass(map,points,d){
  const starts=passCache.get(points);
  if(!map||!starts||!map.getLayer("grade-band"))return;
  const pass=lowerBound(starts,d);
  const active=starts[pass]>d?pass-1:pass;
  if(map.slopePass===active&&map.slopeStarts===starts)return;
  map.slopePass=active;map.slopeStarts=starts;
  const key=["get","pass"];
  map.setLayoutProperty("grade-band","line-sort-key",starts.length===1?0:
    ["case",["<",key,active],["-",key,2*starts.length],["-",0,key]]);
}
function gradeBands(points){
  if(points.length<2)return [];
  if(bandCache.has(points))return bandCache.get(points);
  if(!points.every(p=>Number.isFinite(p.ele)))return [];
  const track={points};buildDistances(track);
  const {distances,totalM}=track;
  if(totalM<1)return [];
  // Przecinamy nawet bardzo długie odcinki GPX. Nie prostujemy zakrętów.
  const at=d=>{
    const i=Math.max(1,lowerBound(distances,d)),a=points[i-1],b=points[i];
    const f=(d-distances[i-1])/(distances[i]-distances[i-1]||1);
    return {lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f,ele:a.ele+(b.ele-a.ele)*f};
  };
  const features=[],count=Math.max(1,Math.min(40000,Math.round(totalM/18)));
  const starts=routePasses(points,distances,totalM,at);
  passCache.set(points,starts);
  let k=1,segment=null,first=points[0],pass=0,from=0;
  for(let i=1;i<=count;i++){
    const limit=starts[pass+1]??totalM,goal=i===count?totalM:i*totalM/count;
    const end=Math.min(limit,goal),last=at(end),mid=(from+end)/2;
    const a=Math.max(starts[pass],mid-12),b=Math.min(limit,mid+12);
    const color=slopeColor(100*(at(b).ele-at(a).ele)/(b-a));
    if(!segment||segment.properties.color!==color){
      segment=lineFeature([coordsOf(first)],{kind:"slope",color,pass});features.push(segment);
    }
    const coords=segment.geometry.coordinates;
    while(k<points.length&&distances[k]<=end){
      if(distances[k]<end-.001)coords.push(coordsOf(points[k]));
      k++;
    }
    coords.push(coordsOf(last));first=last;from=end;
    if(end===limit){pass++;segment=null;}
    if(end<goal)i--;
  }
  bandCache.set(points,features);return features;
}
function slopePaint(ride){
  const stops=ride?[10,5,14,12,16,19,18,24]:[9,4,13,9,16,15,18,19];
  return ["interpolate",["linear"],["zoom"],...stops];
}
function wantsLocal(pack){
  return !!pack&&(mapOptions.source==="local"||!navigator.onLine||!showTiles||!(pack.online??(mapOptions.source==="online")));
}
function allowRaster(map){
  return showTiles&&navigator.onLine&&!map.pack&&(map.roadMode||mapOptions.source!=="local"||map.temporaryOnline);
}
function showSlopeLayer(map){
  if(!map.getLayer("grade-band"))return;
  for(const id of ["grade-base","grade-band"])map.setLayoutProperty(id,"visibility",mapOptions.bands?"visible":"none");
}
function reflectMapChanges(){
  for(const map of liveMaps){
    syncRelief(map);showSlopeLayer(map);
    if(map.getLayer("local-hills"))map.setLayoutProperty("local-hills","visibility",mapOptions.shade?"visible":"none");
    applyTerrain(map);
  }
  for(const legend of document.querySelectorAll("#routeDlg .slopeLegend"))legend.hidden=!mapOptions.bands;
  if(state.map&&!state.free&&state.followMap)followPosition(state.positionM);
}
function refreshRideSource(){
  const m=state.map;
  if(!m||state.roam||state.free||viewing)return;
  const pack=routePacks.get(state.points);
  if(!!m.pack===wantsLocal(pack)){
    applyBaseLayer(m);rideLayerBtn.hidden=!allowRaster(m);return;
  }
  const zoom=m.getZoom(),follow=state.followMap,view={center:m.getCenter(),bearing:m.getBearing(),pitch:m.getPitch(),zoom};
  releaseRideMap();initMap();
  if(!state.map)return;
  if(!follow){state.followMap=false;updateFollowButton();state.map.jumpTo(view);turnBike();}
  else state.map.setZoom(zoom);
}
function networkChanged(){
  refreshRideSource();
  window.dispatchEvent(new Event("mapsettings"));
  for(const map of liveMaps){
    applyBaseLayer(map);
    if(map.demError){map.demError=false;map.getContainer().querySelector(".map-note").hidden=true;}
    syncRelief(map);
  }
  if(state.map)rideLayerBtn.hidden=!allowRaster(state.map);
}
window.addEventListener("online",networkChanged);
window.addEventListener("offline",networkChanged);
const terrainCard=document.createElement("section");terrainCard.className="card";terrainCard.id="terrainCard";
terrainCard.innerHTML=`<h3>Mapy i teren</h3>
<label>Mapa dla GPX<select id="mapSource"><option value="auto">Automatycznie</option><option value="online">Preferuj internet</option><option value="local">Tylko lokalnie</option></select></label>
<p id="sourceHint"></p>
<label>Kolorowy pas nachylenia<input type="checkbox" id="bands"></label>
${slopeLegend()}
<label>Kamera reaguje na nachylenie<input type="checkbox" id="camera"></label>
<label>Cieniowanie terenu<input type="checkbox" id="shade"></label>
<label>Teren 3D podczas jazdy<input type="checkbox" id="terrain"></label>
<label>Wysokość wzniesień<select id="terrainScale"><option value="1">1×</option><option value="1.5">1,5×</option><option value="2">2×</option><option value="3">3×</option></select></label>
<details class="apiInfo"><summary>Skąd pochodzą wysokości?</summary><p>Wysokości pobieramy na bieżąco z Amazon S3. Bez internetu potrzebny jest pakiet z terenem 3D. Skala zmienia tylko obraz. Pas i opór trenażera korzystają z profilu GPX.</p></details>`;
$("themeCard").after(terrainCard);
function sourceHint(){
  $("sourceHint").textContent=({auto:"Używa pobranej mapy, a jeśli jej nie ma, korzysta z internetu.",online:"Online domyślnie zobaczysz satelitę. Bez sieci aplikacja użyje pobranej mapy trasy.",local:"Nie pobiera tła GPX z sieci. Bez pakietu widać sam ślad."})[mapOptions.source];
}
$("mapSource").value=mapOptions.source;sourceHint();
$("mapSource").onchange=e=>{
  mapOptions.source=e.target.value;preferences.setItem("eliteSource",mapOptions.source);
  const p=routePacks.get(state.points);if(p)delete p.online;
  sourceHint();networkChanged();
};
for(const name of ["bands","camera","shade","terrain"]){
  const input=$(name);input.checked=mapOptions[name];
  input.onchange=()=>{
    mapOptions[name]=input.checked;
    preferences.setItem("elite"+name[0].toUpperCase()+name.slice(1),input.checked?"on":"off");
    $("terrainScale").disabled=!mapOptions.terrain;
    if(name==="terrain")preferences.setItem("eliteTerrainScale",String(mapOptions.scale));
    reflectMapChanges();
  };
}
$("terrainScale").value=String(mapOptions.scale);$("terrainScale").disabled=!mapOptions.terrain;
$("terrainScale").onchange=e=>{
  mapOptions.scale=+e.target.value;preferences.setItem("eliteTerrainScale",e.target.value);reflectMapChanges();
};

// Przy braku lokalnego DEM pobieramy tylko kafle widoczne na ekranie.
// Odłączamy źródła po utracie sieci, również w podglądzie i symulacji.
function syncRelief(map){
  if(!map.reliefReady||!liveMaps.has(map))return;
  const online=navigator.onLine&&showTiles&&!map.demError&&(map.roadMode||mapOptions.source!=="local");
  if(online&&!map.onlineDEM){
    const src={},layers=[];
    addHeights(null,src,layers,map.streamRelief==="terrain");
    map.onlineDEM=true;
    for(const [name,source] of Object.entries(src))map.addSource(name,source);
    map.addLayer(layers[0],map.getLayer("local-edges")?"local-edges":map.getLayer("grade-base")?"grade-base":"casing");
    applyTerrain(map);
  }else if(!online&&map.onlineDEM){
    map.onlineDEM=false;
    if(map.getTerrain())map.setTerrain(null);
    if(map.getLayer("local-hills"))map.removeLayer("local-hills");
    for(const id of ["heights","shading"])if(map.getSource(id))map.removeSource(id);
  }
}

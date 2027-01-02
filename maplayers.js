/* Wspólne mapy MapLibre. Wszystkie współrzędne GeoJSON mają kolejność [lon,lat]. */

const LAYERS={
  map:{url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",maxzoom:19,
    credit:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'},
  sat:{url:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",maxzoom:18,
    credit:"Tiles © Esri, Maxar, Earthstar Geographics, GIS User Community"}
};
let mapStyle="sat";
let showTiles=!DEMO||preferences.getItem("eliteTrainTiles")!=="off";
function toggleTiles(visible){
  showTiles=visible;
  try{preferences.setItem("eliteTrainTiles",visible?"on":"off");}catch(e){}
  for(const map of liveMaps){
    applyBaseLayer(map);
    const note=map.getContainer().querySelector(".map-note");
    if(note)note.hidden=true;
  }
  networkChanged();
}
try{if(preferences.getItem("eliteTrainMap")==="map")mapStyle="map";}catch(e){}
const liveMaps=new Set();
const layerLabel=()=>mapStyle==="map"?"🛰 Satelita":"🗺 Mapa";
function layerButton(){
  const b=document.createElement("button");
  b.type="button";b.className="secondary layer-btn";b.hidden=!showTiles;b.textContent=layerLabel();
  b.onclick=()=>{
    mapStyle=mapStyle==="map"?"sat":"map";
    try{preferences.setItem("eliteTrainMap",mapStyle);}catch(e){}
    for(const btn of document.querySelectorAll(".layer-btn"))btn.textContent=layerLabel();
    for(const map of liveMaps)applyBaseLayer(map);
  };
  return b;
}
function applyBaseLayer(map){
  for(const id of Object.keys(LAYERS))
    if(map.getLayer(id))map.setLayoutProperty(id,"visibility",allowRaster(map)&&id===mapStyle?"visible":"none");
}
const coordsOf=p=>[p.lon,p.lat];
const lineFeature=(coordinates,properties={})=>({type:"Feature",properties,geometry:{type:"LineString",coordinates}});
function routeData(points,rec,bands=true){
  const features=[];
  if(points.length>1){
    features.push(lineFeature(points.map(coordsOf),{kind:"route"}));
    if(bands)for(const segment of gradeBands(points))features.push(segment);
  }
  // Jeden obiekt na ciągły fragment w tej samej strefie, z przerwami między okrążeniami.
  let segment=null;
  for(let i=1;i<rec.length;i++){
    const a=rec[i-1],b=rec[i];
    if(a.lap!==b.lap||![a.lat,a.lon,b.lat,b.lon].every(Number.isFinite)){segment=null;continue;}
    const color=currentPowerZone(b.power)?.color||"#7f8ea3";
    if(segment?.properties.color!==color){
      segment=lineFeature([coordsOf(a)],{kind:"ride",color});features.push(segment);
    }
    segment.geometry.coordinates.push(coordsOf(b));
  }
  return {type:"FeatureCollection",features};
}
function createMap(container,{points=[],rec=[],center=[18.77,49.92],zoom=11,pitch=0,interactive=true}={}){
  const el=$(container);
  el.textContent="";
  const ride=container==="map";
  const relief=ride||container==="largeMap";
  const savedPack=routePacks.get(points),pack=wantsLocal(savedPack)?savedPack:null;
  const roadMode=container==="genMap"||container==="map"&&!!state.roam;
  const temporaryOnline=!!savedPack?.online;
  const online=allowRaster({pack,roadMode,temporaryOnline});
  const layers=[{id:"background",type:"background",paint:{"background-color":pack?"#e6ebdb":"#dae3e3"}}],sources={};
  let packId=pack?addLocalLayers(pack,sources,layers,relief):null;
  if(!pack)for(const [id,layer] of Object.entries(LAYERS)){
    sources[id]={type:"raster",tiles:[layer.url],tileSize:256,maxzoom:layer.maxzoom,attribution:layer.credit};
    layers.push({id,type:"raster",source:id,layout:{visibility:online&&id===mapStyle?"visible":"none"}});
  }
  if(!pack&&savedPack?.terrain)packId=addHeights(savedPack,sources,layers,relief);
  const route=ride?"#118457":container==="previewMap"||container==="largeMap"?"#242441":"#44556b";
  if(points.length){
    sources.route={type:"geojson",data:routeData(points,rec,container!=="summaryMap")};
    const layout={"line-cap":"round","line-join":"round"};
    const band=slopePaint(ride);
    if(container!=="summaryMap")for(const [id,color,width] of [["grade-base","#182d3a",band.map((v,i)=>i>=4&&i%2===0?v+2:v)],["grade-band",["get","color"],band]]){
      layers.push({id,type:"line",source:"route",layout:{"line-join":"round","line-cap":"butt","line-sort-key":id==="grade-band"?["-",0,["get","pass"]]:0,visibility:mapOptions.bands?"visible":"none"},
        filter:["==",["get","kind"],"slope"],paint:{"line-color":color,"line-width":width}});
    }
    for(const [id,kind,color,width] of [["casing","route","#ffffff",ride?6:5],["route-line","route",route,ride?3.5:3],["ride-line","ride",["get","color"],5]]){
      layers.push({id,type:"line",source:"route",layout,filter:["==",["get","kind"],kind],
        paint:{"line-color":color,"line-width":width,"line-opacity":id==="casing"?.8:1}});
    }
  }
  let map;
  try{
    map=new maplibregl.Map({container,style:{version:8,sources,layers},center,zoom,pitch,
      interactive,attributionControl:{compact:true},touchPitch:false,maxPitch:ride?83:70,maxZoom:ride?21:19});
    if(relief)joinTerrainEdges(map);
    if(ride)map.once("style.load",()=>{
      mountScenery(map,savedPack);
      mountPavement(map);
    });
    map.pack=pack;map.roadMode=roadMode;map.temporaryOnline=temporaryOnline;
    if(packId){
      map.on("remove",()=>demMaps.delete(packId));
      if(savedPack.terrain&&relief)map.once("load",()=>{if(liveMaps.has(map))applyTerrain(map);});
    }
    liveMaps.add(map);
    if(points.length&&!savedPack?.terrain){
      map.streamRelief=relief?"terrain":"shade";
      map.once("style.load",()=>{map.reliefReady=true;syncRelief(map);});
    }
    map.on("remove",()=>liveMaps.delete(map));
    const note=document.createElement("span");note.className="map-note";note.hidden=true;el.append(note);
    map.on("error",e=>{
      if(map.streamRelief&&["heights","shading"].includes(e.sourceId)){
        if(map.onlineDEM){
          note.textContent="Nie udało się pobrać wysokości. Widok płaski.";note.hidden=false;
          map.demError=true;syncRelief(map);
        }
        return;
      }
      if(!showTiles && (e.tile||LAYERS[e.sourceId]))return;
      if(e.sourceId && e.sourceId!==mapStyle && LAYERS[e.sourceId])return;
      if(e.sourceId===mapStyle||e.tile){
        note.textContent="Brak części kafli mapy";note.hidden=false;
      }else{
        note.textContent="Błąd mapy";note.hidden=false;console.warn("MapLibre",e.error||e);
      }
    });
    map.on("sourcedata",e=>{if(!map.demError&&e.sourceId===mapStyle&&e.tile?.state==="loaded")note.hidden=true;});
    if(points.length && !ride){
      const bounds=new maplibregl.LngLatBounds();
      const summary=container==="summaryMap",done=summary?rec.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)):[];
      for(const p of done.length>1?done:points)bounds.extend(coordsOf(p));
      map.fitBounds(bounds,{padding:summary?12:24,maxZoom:summary?18:17,duration:0});
    }
    return map;
  }catch(error){
    demMaps.delete(packId);map?.remove();
    console.warn("Nie udało się uruchomić mapy",error);
    el.classList.add("no-gl");
    el.textContent="Mapa wymaga WebGL 2. Pozostałe funkcje działają bez mapy.";
    return null;
  }
}
function createDotMarker(map,point,color="#8b5cf6",size=14){
  const el=document.createElement("div");el.className="map-dot-marker";
  el.style.width=el.style.height=size+"px";el.style.background=color;
  return new maplibregl.Marker({element:el,anchor:"center"}).setLngLat(coordsOf(point)).addTo(map);
}

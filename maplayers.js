/* Wspólne mapy MapLibre. Wszystkie współrzędne GeoJSON mają kolejność [lon,lat]. */

const LAYERS={
  map:{url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",maxzoom:19,
    credit:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'},
  sat:{url:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",maxzoom:18,
    credit:"Tiles © Esri, Maxar, Earthstar Geographics, GIS User Community"}
};
let mapStyle="map";
let showTiles=!DEMO||(navigator.onLine&&preferences.getItem("eliteTrainTiles")!=="off");
function toggleTiles(visible){
  showTiles=visible;
  try{preferences.setItem("eliteTrainTiles",visible?"on":"off");}catch(e){}
  for(const map of liveMaps){
    applyBaseLayer(map);
    const note=map.getContainer().querySelector(".map-note");
    if(note)note.hidden=true;
  }
  for(const b of document.querySelectorAll(".layer-btn"))b.hidden=!visible;
}
try{if(preferences.getItem("eliteTrainMap")==="sat")mapStyle="sat";}catch(e){}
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
    if(map.getLayer(id))map.setLayoutProperty(id,"visibility",showTiles&&id===mapStyle?"visible":"none");
}
const coordsOf=p=>[p.lon,p.lat];
const lineFeature=(coordinates,properties={})=>({type:"Feature",properties,geometry:{type:"LineString",coordinates}});
function routeData(points,rec){
  const features=[];
  if(points.length>1)features.push(lineFeature(points.map(coordsOf),{kind:"route"}));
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
  const layers=[{id:"background",type:"background",paint:{"background-color":"#dae3e3"}}],sources={};
  for(const [id,layer] of Object.entries(LAYERS)){
    sources[id]={type:"raster",tiles:[layer.url],tileSize:256,maxzoom:layer.maxzoom,attribution:layer.credit};
    layers.push({id,type:"raster",source:id,layout:{visibility:showTiles&&id===mapStyle?"visible":"none"}});
  }
  const route=container==="map"?"#118457":container==="previewMap"?"#e5484d":"#44556b";
  if(points.length){
    sources.route={type:"geojson",data:routeData(points,rec)};
    const layout={"line-cap":"round","line-join":"round"};
    for(const [id,kind,color,width] of [["casing","route","#ffffff",9],["route-line","route",route,5],["ride-line","ride",["get","color"],5]]){
      layers.push({id,type:"line",source:"route",layout,filter:["==",["get","kind"],kind],
        paint:{"line-color":color,"line-width":width,"line-opacity":id==="casing"?.8:1}});
    }
  }
  let map;
  try{
    map=new maplibregl.Map({container,style:{version:8,sources,layers},center,zoom,pitch,
      interactive,attributionControl:{compact:true},touchPitch:false,maxPitch:70,maxZoom:19});
    liveMaps.add(map);
    map.on("remove",()=>liveMaps.delete(map));
    const note=document.createElement("span");note.className="map-note";note.hidden=true;el.append(note);
    map.on("error",e=>{
      if(!showTiles && (e.tile||LAYERS[e.sourceId]))return;
      if(e.sourceId && e.sourceId!==mapStyle && LAYERS[e.sourceId])return;
      if(e.sourceId===mapStyle||e.tile){
        note.textContent="Brak części kafli mapy";note.hidden=false;
      }else{
        note.textContent="Błąd mapy";note.hidden=false;console.warn("MapLibre",e.error||e);
      }
    });
    map.on("sourcedata",e=>{if(e.sourceId===mapStyle&&e.tile?.state==="loaded")note.hidden=true;});
    if(points.length && container!=="map"){
      const bounds=new maplibregl.LngLatBounds();
      for(const p of points)bounds.extend(coordsOf(p));
      map.fitBounds(bounds,{padding:24,maxZoom:17,duration:0});
    }
    return map;
  }catch(error){
    map?.remove();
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

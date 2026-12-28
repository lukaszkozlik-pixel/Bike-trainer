/* ELITE TRAIN — przełącznik mapa / satelita */
const LAYERS={
  map:["https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,crossOrigin:true,attribution:"© OpenStreetMap"}],
  sat:["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,maxNativeZoom:18,attribution:"Tiles © Esri, Maxar, Earthstar Geographics, GIS User Community"}]
};
let mapStyle="map";
try{if(localStorage.getItem("eliteTrainMap")==="sat")mapStyle="sat";}catch(e){}
const baseLayers=new Map(),layerButtons=new Set();
const layerLabel=()=>mapStyle==="map"?"🛰 Satelita":"🗺 Mapa";
function setBaseLayer(map){
  if(!window.L||!map)return;
  baseLayers.get(map)?.remove();
  baseLayers.set(map,L.tileLayer(...LAYERS[mapStyle]).addTo(map));
}
function layerButton(getMap){
  const b=document.createElement("button");b.type="button";b.className="secondary layer-btn";b.textContent=layerLabel();
  b.onclick=()=>{
    mapStyle=mapStyle==="map"?"sat":"map";
    try{localStorage.setItem("eliteTrainMap",mapStyle);}catch(e){}
    for(const btn of layerButtons)btn.textContent=layerLabel();
    setBaseLayer(state.map);setBaseLayer(getMap());
  };
  layerButtons.add(b);return b;
}

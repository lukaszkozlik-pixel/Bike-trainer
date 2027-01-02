/* Jezdnia na siatce terenu MapLibre. Tekstury powstają lokalnie.
   Obliczenia obciążenia i pomiary pozostają niezależne od widoku. */
const pavementSwitch=document.createElement("label");
pavementSwitch.innerHTML='Tekstura jezdni w zbliżeniu<input type="checkbox" id="pavement">';
$("sceneWorld").closest("label").after(pavementSwitch);
$("pavement").checked=pref("elitePavement","on")==="on";
$("pavement").onchange=()=>{
  try{preferences.setItem("elitePavement",$("pavement").checked?"on":"off");}catch{}
  state.map?.refreshPavement?.();
};
const roadWidthM=6;
function hasRideLanes(pitch,zoom){
  return $("pavement").checked&&pitch>=20&&zoom>=17.5&&rideCamera()!==rideViews.drone;
}
// Przesunięcie tylko do rysowania. Oś GPX i dystans są wspólne dla obu pasów.
function rideLane(pitch,zoom){
  return hasRideLanes(pitch,zoom)?roadWidthM/4:0;
}
function riderCoords(d,map,pitch=map.getPitch(),zoom=map.getZoom()){
  const p=pointAt(d),side=rideLane(pitch,zoom);
  if(!side)return coordsOf(p);
  const a=bikeHeading(d,2)*Math.PI/180;
  const v=maplibregl.MercatorCoordinate.fromLngLat(coordsOf(p));
  const offset=side*v.meterInMercatorCoordinateUnits();
  v.x+=Math.cos(a)*offset;v.y+=Math.sin(a)*offset;
  return v.toLngLat().toArray();
}
function roadTexture(kind){
  const c=document.createElement("canvas");
  c.width=c.height=128;
  const ctx=c.getContext("2d");
  let seed=291;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const paved=kind==="road"||kind==="rough";
  ctx.fillStyle=({road:"#515762",rough:"#66666a",stones:"#858388",dirt:"#ad916d",soft:"#886644"})[kind];
  ctx.fillRect(0,0,128,128);
  if(kind==="stones"){
    ctx.strokeStyle="#504e4c";
    for(let i=0;i<16;i++)for(let j=-1;j<9;j++)ctx.strokeRect(j*16+i%2*8,i*8,16,8);
  }
  for(let i=0;i<3600;i++){
    ctx.fillStyle=rand()<.5?"#fff2":"#0002";
    const r=kind==="road"?1:1+rand()*2;
    ctx.fillRect(rand()*128,rand()*128,r,r);
  }
  if(paved){
    ctx.fillStyle="#f8f6e5";
    for(const y of [6,119])ctx.fillRect(0,y,128,3);
    ctx.fillRect(0,62,62,4);
  }else if(kind!=="stones"){
    ctx.fillStyle="#442c183b";
    for(const y of [29,83])ctx.fillRect(0,y,128,16);
  }
  return ctx.getImageData(0,0,128,128);
}
// Nie odpytywać sieci na potrzeby grafiki. Używamy już dostępnych danych OSM.
function roadSections(distance){
  const start=Math.max(0,Math.floor(distance/200)*200-600),end=Math.min(state.totalM,start+1400);
  const features=[];
  let i=Math.max(1,lowerBound(state.distances,start)),part;
  for(let d=start;d<end;){
    const to=Math.min(end,d+16);
    const kind=currentSurface((d+to)/2,false)||drive.surface||"road";
    if(part?.properties.kind!==kind){
      part=lineFeature([coordsOf(pointAt(d))],{kind,texture:"pave-"+kind});features.push(part);
    }
    const coords=part.geometry.coordinates;
    while(i<state.points.length&&state.distances[i]<to){
      if(state.distances[i]>d)coords.push(coordsOf(state.points[i]));
      i++;
    }
    coords.push(coordsOf(pointAt(to)));d=to;
  }
  return {type:"FeatureCollection",features};
}
function mountPavement(map){
  if(!map.getSource("route"))return;
  const empty={type:"FeatureCollection",features:[]};
  const base=slopePaint(true),outline=stops=>stops.map((n,i)=>i>=4&&i%2===0?n+2:n);
  for(const kind of Object.keys(surfaceData))map.addImage("pave-"+kind,roadTexture(kind));
  map.addSource("pavement",{type:"geojson",data:empty,maxzoom:19,tolerance:.1});
  // Około 6 m szerokości w środkowej części ekranu.
  const latitude=Math.min(75,Math.abs(map.getCenter().lat));
  const width=roadWidthM*512*2**19/(40075017*Math.cos(latitude*Math.PI/180));
  const widths=extra=>["interpolate",["exponential",2],["zoom"],17,width/4+extra,21,width*4+extra];
  const band=widths(22);
  const route=["==",["get","kind"],"route"];
  for(const [id,source,paint] of [
    ["road-rim","route",{"line-width":widths(3),"line-color":"#2d343b"}],
    ["road-bed","route",{"line-width":widths(0),"line-color":"#636872"}],
    ["road-grain","pavement",{"line-width":widths(0),"line-pattern":["get","texture"]}]
  ]){
    map.addLayer({id,source,type:"line",...(source==="route"?{filter:route}:{}),
      layout:{"line-join":"round","line-cap":"butt",visibility:"none"},paint},map.getLayer("scenery")?"scenery":undefined);
  }
  let visible=false,key,points,session;
  function refresh(d=state.positionM){
    if(state.map!==map)return;
    const show=hasRideLanes(map.getPitch(),map.getZoom());
    if(visible!==show){
      visible=show;
      if(state.positionMarker)state.positionMarker.setLngLat(riderCoords(map.worldDistance??state.positionM,map));
      if(ghostMarker&&Number.isFinite(ghostMarker.routeM))ghostMarker.setLngLat(riderCoords(ghostMarker.routeM,map));
      for(const id of ["road-rim","road-bed","road-grain"])map.setLayoutProperty(id,"visibility",show?"visible":"none");
      const size=show?band:base;
      map.setPaintProperty("grade-band","line-width",size);
      map.setPaintProperty("grade-base","line-width",outline(size));
    }
    if(!show||state.points.length<2)return;
    const next=[Math.floor(d/200),drive.surface,drive.auto,drive.enabled,surfaceSession?.grid.size,surfaceSession?.done.size].join("/");
    if(next===key&&points===state.points&&session===surfaceSession)return;
    key=next;points=state.points;session=surfaceSession;
    map.getSource("pavement").setData(roadSections(d));
  }
  map.refreshPavement=refresh;
  const sync=()=>refresh();
  map.on("zoomend",sync);map.on("pitchend",sync);refresh();
  map.once("remove",()=>{delete map.refreshPavement;});
}

/* Scena jazdy. Budynki i zasięg zieleni pochodzą z OSM.
   Siatka drzew jest zakotwiczona geograficznie, by nie przeskakiwały. */
const sceneOptions={rider:pref("elite3DRider","on")==="on",world:pref("elite3DWorld","on")==="on",view:pref("elite3DView","classic")};
if(!Object.hasOwn(rideViews,sceneOptions.view))sceneOptions.view="classic";
terrainCard.insertAdjacentHTML("beforeend",`
<label>Kolarz 3D<input id="sceneRider" type="checkbox"></label>
<label>Domyślna kamera jazdy<select id="sceneView">${Object.entries(rideViews).map(([id,v])=>`<option value="${id}">${v.name}</option>`).join("")}</select></label>
<label>Budynki, drzewa i niebo<input id="sceneWorld" type="checkbox"></label>
<p>W perspektywie online pobieramy otoczenie z OpenStreetMap przez Overpass, wysyłając położenie na trasie. Do jazdy offline przygotuj mapę ponownie. Wysokości części budynków są szacowane, drzewa są poglądowe.</p>`);
for(const [id,key] of [["Rider","rider"],["World","world"],["View","view"]]){
  const el=$("scene"+id),prop=key==="view"?"value":"checked";
  el[prop]=sceneOptions[key];
  el.onchange=()=>{
    sceneOptions[key]=el[prop];
    try{preferences.setItem("elite3D"+id,key==="view"?el.value:el.checked?"on":"off");}catch{}
    if(key==="view")return;
    const map=state.map;
    if(!map||!state.positionMarker)return;
    map.refreshScene?.();

    turnBike();
  };
}
function sceneData(features,lon,lat){
  if(!features.length)return {type:"FeatureCollection",features:[]};
  const {quality,range,trees:limit}=scenePrefs;
  const sides={low:4,normal:6,high:10}[quality];
  const scale=111320*Math.cos(lat*Math.PI/180),items=[],trees=[];
  const X=x=>(x-lon)*scale,Y=y=>(y-lat)*111320;
  const planted=new Set();
  const route=[];
  for(let i=1;i<state.points.length;i++){
    const a=state.points[i-1],b=state.points[i];
    if(Math.abs(Y(a.lat))>600&&Math.abs(Y(b.lat))>600&&Y(a.lat)*Y(b.lat)>0)continue;
    const x=X(a.lon),y=Y(a.lat),u=X(b.lon)-x,v=Y(b.lat)-y;
    if(Math.abs(x)<600+Math.abs(u))route.push([x,y,u,v]);
  }
  function nearRoad(x,y){
    return route.some(([a,b,u,v])=>{
      const t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
      return (x-a-u*t)**2+(y-b-v*t)**2<81;
    });
  }
  for(const f of features){
    const {type,height,trees:wood}=f.properties;
    if(type!=="building"&&(!wood||!limit))continue;
    const ring=f.geometry.coordinates[0];
    if(type==="building"){
      const d=X(ring[0][0])**2+Y(ring[0][1])**2;
      if(d<range**2)items.push({d,geometry:f.geometry,properties:{base:0,top:height,...buildingPaint(f.properties,ring)}});
      continue;
    }
    let left=180,right=-180,top=-90,bottom=90;
    for(const [x,y] of ring){left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);}
    const dx=.00020,dy=.00013;
    const holes=f.geometry.coordinates.slice(1);
    for(let i=Math.floor(Math.max(lat-.003,bottom)/dy);i*dy<=Math.min(lat+.003,top);i++)
      for(let j=Math.floor(Math.max(lon-.005,left)/dx);j*dx<=Math.min(lon+.005,right);j++){
        const rand=Math.abs(Math.sin(i*12.98+j*78.23)*43758.55)%1;
        const x=(j+rand)*dx,y=(i+rand*17%1)*dy,d=X(x)**2+Y(y)**2;
        const cell=i+","+j;
        if(d>Math.min(range,320)**2||planted.has(cell)||!inForestRing(x,y,ring)||holes.some(h=>inForestRing(x,y,h))||nearRoad(X(x),Y(y)))continue;
        planted.add(cell);
        trees.push({x,y,d,rand});
      }
  }
  let object=0;
  const result=items.sort((a,b)=>a.d-b.d).slice(0,{low:350,normal:800,high:1100}[quality]);
  for(const {geometry,properties} of result.slice()){
    const top=properties.top;properties.object=++object;
    if(quality!=="low")result.push({geometry,properties:{object,base:top,top:top+.55,color:properties.roof}});
  }
  for(const {x,y,rand} of trees.sort((a,b)=>a.d-b.d).slice(0,limit)){
    const h=7+rand*6;object++;
    for(const [r,base,top,color] of [[.45,0,3,"#805c44"],[h*.31,2,h*.75,rand<.5?"#397e60":"#588c4f"],[h*.21,h*.75,h,rand<.5?"#59a676":"#84b95f"]]){
      if(quality==="low"&&base>2)continue;
      const ring=Array.from({length:sides+1},(_,i)=>[x+r*Math.cos(i%sides*2*Math.PI/sides)/scale,y+r*Math.sin(i%sides*2*Math.PI/sides)/111320]);
      result.push({geometry:{type:"Polygon",coordinates:[ring]},properties:{object,base,top,color}});
    }
  }
  return {type:"FeatureCollection",features:result.map(({geometry,properties})=>({type:"Feature",geometry,properties}))};
}
function mountScenery(map,pack){
  let enabled=false,controller,last,origin,previous=-Infinity,features=pack?.data?.features||[];
  const empty={type:"FeatureCollection",features:[]};
  map.addSource("scenery",{type:"geojson",data:empty,maxzoom:17,tolerance:.15,attribution:LAYERS.map.credit+" · ODbL"});
  for(const faded of [false,true])map.addLayer({id:faded?"scenery-faded":"scenery",...(faded?{filter:false}:{}),type:"fill-extrusion",source:"scenery",minzoom:14,layout:{visibility:"none"},
    paint:{"fill-extrusion-height":["get","top"],"fill-extrusion-base":["get","base"],"fill-extrusion-color":["get","color"],"fill-extrusion-opacity":faded?.16:1}});
  const setScenery=watchScenery(map);
  const far=(a,b,m)=>!a||a.distanceTo(b)>m;
  function update(){
    const visible=sceneOptions.world&&map.getPitch()>=20;
    if(visible!==enabled){
      enabled=visible;
      for(const layer of ["scenery","scenery-faded"])map.setLayoutProperty(layer,"visibility",enabled?"visible":"none");
      map.setSky(enabled?{"sky-color":"#519deb","horizon-color":"#f6fcff","fog-color":"#d6e5ec","sky-horizon-blend":.68,"horizon-fog-blend":.45,"fog-ground-blend":.48}:undefined);
      if(enabled)map.setLight({anchor:"map",position:[1.5,210,35],intensity:.42});
    }
    if(!enabled||map.getZoom()<14||document.hidden){controller?.abort();return;}
    const c=map.getCenter();
    if(features.length&&far(last,c,55)){
      last=c;
      setScenery(sceneData(features,c.lng,c.lat));
    }
    if(pack||!allowRaster(map)){controller?.abort();return;}
    if(controller||!far(origin,c,310)||performance.now()-previous<25000)return;
    previous=performance.now();
    const area="(around:620,"+c.lat.toFixed(5)+","+c.lng.toFixed(5)+")";
    const forest=forestQuery(area,[{lat:c.lat,lon:c.lng}]);
    const data='[out:json][timeout:18];'+forest.prefix+'('+forest.extra+['["building"]','["natural"="wood"]','["landuse"="forest"]','["leisure"="park"]'].map(f=>"way"+f+area+";").join("")+");out geom;";
    controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(21000)]);
    fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data}),signal})
      .then(r=>r.ok?r.json():null).then(json=>{
        if(signal.aborted||!Array.isArray(json?.elements))return;
        features=json.elements.flatMap(mapFeatures);origin=c;last=null;
        if(!features.length)setScenery(empty);
        update();
      }).catch(()=>{}).finally(()=>{controller=null;});
  }
  map.refreshScene=force=>{if(force)last=null;update();};map.on("pitchend",update);update();
  const timer=setInterval(update,1500);
  map.once("remove",()=>{clearInterval(timer);controller?.abort();delete map.refreshScene;});
}

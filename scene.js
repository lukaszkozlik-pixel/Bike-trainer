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
function sceneData(features,lon,lat,view=null){
  if(!features.length)return {type:"FeatureCollection",features:[]};
  const {quality,range,trees:limit}=scenePrefs;
  const sides={low:4,normal:6,high:10}[quality];
  const scale=111320*Math.cos(lat*Math.PI/180),items=[],trees=[];
  const X=x=>(x-lon)*scale,Y=y=>(y-lat)*111320;
  const planted=new Set();
  const west=view?.west??lon-.005,east=view?.east??lon+.005,south=view?.south??lat-.003,north=view?.north??lat+.003;
  const stride=view?Math.max(1,2**Math.ceil(Math.log2(Math.sqrt((east-west)*(north-south)/.00020/.00013/6000)))):1;
  const radius=view?Math.max(600,X(east),-X(west),Y(north),-Y(south)):600;
  const route=[];
  for(let i=1;i<state.points.length;i++){
    const a=state.points[i-1],b=state.points[i];
    if(Math.abs(Y(a.lat))>radius&&Math.abs(Y(b.lat))>radius&&Y(a.lat)*Y(b.lat)>0)continue;
    const x=X(a.lon),y=Y(a.lat),u=X(b.lon)-x,v=Y(b.lat)-y;
    if(Math.abs(x)<radius+Math.abs(u))route.push([x,y,u,v]);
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
    const dx=.00020*stride,dy=.00013*stride;
    const holes=f.geometry.coordinates.slice(1);
    for(let i=Math.floor(Math.max(south,bottom)/dy);i*dy<=Math.min(north,top);i++)
      for(let j=Math.floor(Math.max(west,left)/dx);j*dx<=Math.min(east,right);j++){
        const rand=Math.abs(Math.sin(i*12.98+j*78.23)*43758.55)%1;
        const x=(j+rand)*dx,y=(i+rand*17%1)*dy,d=X(x)**2+Y(y)**2;
        const cell=i+","+j;
        if((view?!view.contains(x,y):d>Math.min(range,320)**2)||planted.has(cell)||!inForestRing(x,y,ring)||holes.some(h=>inForestRing(x,y,h))||nearRoad(X(x),Y(y)))continue;
        planted.add(cell);
        trees.push({x,y,d,rand,rank:view?Math.abs(Math.sin(i*42.47-j*17.53)*17891.21)%1:d});
      }
  }
  let object=0;
  const result=items.sort((a,b)=>a.d-b.d).slice(0,{low:350,normal:800,high:1100}[quality]);
  for(const {geometry,properties} of result.slice()){
    const top=properties.top;properties.object=++object;
    if(quality!=="low")result.push({geometry,properties:{object,base:top,top:top+.55,color:properties.roof}});
  }
  for(const {x,y,rand,d} of trees.sort((a,b)=>a.rank-b.rank).slice(0,limit)){
    const h=7+rand*6;object++;
    const far=scenePrefs.lod&&d>155**2;
    const pine=scenePrefs.species&&rand<.43;
    const simple=quality==="low"||far;
    const layers=[[.45,0,3,"#805c44"]];
    if(pine){
      layers.push([h*.255,2,h*.61,"#235b49"],[h*.19,h*.61,h*.87,"#347558"],[h*.105,h*.87,h*1.12,"#55926c"]);
    }else{
      layers.push([h*.31,2,h*.75,rand<.65?"#397e60":"#588c4f"],[h*.21,h*.75,h,rand<.65?"#59a676":"#84b95f"]);
    }
    if(simple){layers.length=2;layers[1][2]=h*.92;}
    const n=far?4:sides;
    for(const [r,base,top,color] of layers){
      const ring=Array.from({length:n+1},(_,i)=>[x+r*Math.cos(i%n*2*Math.PI/n)/scale,y+r*Math.sin(i%n*2*Math.PI/n)/111320]);
      result.push({geometry:{type:"Polygon",coordinates:[ring]},properties:{object,base,top,color}});
    }
  }
  return {type:"FeatureCollection",features:result.map(({geometry,properties})=>({type:"Feature",geometry,properties}))};
}
function mountScenery(map,pack){
  let enabled=false,controller,last,origin,previous=-Infinity,features=pack?.data?.features||[];
  const empty={type:"FeatureCollection",features:[]};
  map.addSource("scenery",{type:"geojson",data:empty,maxzoom:17,tolerance:.15,attribution:LAYERS.map.credit+" · ODbL"});
  for(const faded of [false,true])map.addLayer({id:faded?"scenery-faded":"scenery",filter:faded?false:["!",["has","solid"]],type:"fill-extrusion",source:"scenery",minzoom:14,layout:{visibility:"none"},
    paint:{"fill-extrusion-height":["get","top"],"fill-extrusion-base":["get","base"],"fill-extrusion-color":["get","color"],"fill-extrusion-opacity":faded?.16:1}});
  const canopy=mountCanopy(map);
  try{mountBuildingDetails(map);}catch(e){console.warn("Detale budynków",e);}
  try{mountRoadWorld(map);}catch(e){console.warn("Żywy świat",e);}
  const setScenery=watchScenery(map);
  let frameKey="",coverage=0,seekTimer,requested,urgent=false;
  const far=(a,b,m)=>!a||a.distanceTo(b)>m;
  function update(){
    const visible=sceneOptions.world&&map.getPitch()>=20;
    if(visible!==enabled){
      enabled=visible;
      for(const layer of ["scenery","scenery-faded"])map.setLayoutProperty(layer,"visibility",enabled?"visible":"none");
      map.setSky(enabled?{"sky-color":"#519deb","horizon-color":"#f6fcff","fog-color":"#d6e5ec","sky-horizon-blend":.68,"horizon-fog-blend":.45,"fog-ground-blend":.48}:undefined);
      map.updateWorld?.();
    }
    if(document.hidden)return;
    const c=map.getCenter(),frame=enabled?droneFrame(map):null;
    canopy(features,!!frame);
    if(!enabled||(!frame&&map.getZoom()<14)){controller?.abort();return;}
    const key=frame?[map.getZoom().toFixed(1),Math.round(map.getBearing()),map.getCanvas().width,map.getCanvas().height].join("/"):"ride";
    if(features.length&&(key!==frameKey||far(last,c,frame?24:30))){
      last=c;frameKey=key;
      setScenery(map.getZoom()<14?empty:sceneData(features,c.lng,c.lat,frame));
    }
    if(pack||!allowRaster(map)){controller?.abort();return;}
    const radius=frame?Math.min(3500,Math.max(620,Math.ceil(frame.extent+220))):620;
    if(controller||seekTimer||(!far(origin,c,310)&&radius<=coverage+25))return;
    if(!urgent&&performance.now()-previous<(radius>coverage?4500:25000))return;
    urgent=false;requested=c;
    previous=performance.now();
    const area="(around:620,"+c.lat.toFixed(5)+","+c.lng.toFixed(5)+")";
    const woods=area.replace("around:620,","around:"+radius+",");
    const forest=forestQuery(woods,[{lat:c.lat,lon:c.lng}]);
    const data='[out:json][timeout:18];'+forest.prefix+'('+forest.extra+'way["building"]'+area+';'+['["natural"="wood"]','["landuse"="forest"]','["leisure"="park"]'].map(f=>"way"+f+woods+";").join("")+");out geom;";
    controller=new AbortController();
    const task=controller;
    const signal=AbortSignal.any([task.signal,AbortSignal.timeout(21000)]);
    fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data}),signal})
      .then(r=>r.ok?r.json():null).then(json=>{
        if(signal.aborted||!Array.isArray(json?.elements))return;
        features=json.elements.flatMap(mapFeatures);origin=c;coverage=radius;last=null;
        if(!features.length)setScenery(empty);
        update();
      }).catch(()=>{}).finally(()=>{if(controller===task)controller=null;});
  }
  map.afterSeek=()=>{
    if(pack||!allowRaster(map))return;
    clearTimeout(seekTimer);
    seekTimer=setTimeout(()=>{
      seekTimer=null;
      const c=map.getCenter();
      if(controller&&far(requested,c,500)){controller.abort();controller=null;}
      urgent=!controller&&far(origin,c,500);
      update();
    },500);
  };
  map.refreshScene=force=>{if(force)last=null;update();};map.on("pitchend",update);map.on("zoomend",update);map.on("resize",update);update();
  const timer=setInterval(update,1500);
  map.once("remove",()=>{clearInterval(timer);clearTimeout(seekTimer);controller?.abort();delete map.afterSeek;delete map.refreshScene;});
}

/* Rzut roweru w układzie kamery. Oś X biegnie wzdłuż drogi, Z pionowo.
   Punkt kotwiczenia leży na jezdni pomiędzy oponami. */
const RIDE_PITCH=62, SIDE_ANGLE=42;
let perspective=true;
try{perspective=preferences.getItem("eliteTrainPerspective")!=="off";}catch(e){}
function bikeElement(){
  const canvas=document.createElement("canvas");
  canvas.className="bike-map-marker";
  canvas.width=canvas.height=192;
  canvas.setAttribute("aria-label","Pozycja na trasie");
  return canvas;
}
function roadTilt(distance){
  const a=Math.max(0,distance-12),b=Math.min(state.totalM,distance+12);
  if(b-a<5||!Number.isFinite(state.points[0]?.ele))return 0;
  const g=100*(elevationAt(b)-elevationAt(a))/(b-a);
  return Math.round(Math.max(-18,Math.min(18,g||0))*10)/10;
}
function turnBike(distance=state.positionM,map=state.map,marker=state.positionMarker){
  const c=marker?.getElement();
  if(!map||!c)return;
  const angle=Math.round(routeBearing(distance)-map.getBearing()),pitch=Math.round(map.getPitch());
  const slope=pitch<20?0:roadTilt(distance);
  const key=angle+"/"+pitch+"/"+slope;
  c.dataset.slope=String(slope);
  if(c.dataset.view===key)return;
  c.dataset.view=key;
  const ctx=c.getContext("2d"),rad=Math.PI/180;
  const s=Math.sin(angle*rad),f=Math.cos(angle*rad),h=Math.cos(pitch*rad),v=Math.sin(pitch*rad);
  ctx.setTransform(2,0,0,2,96,96);ctx.clearRect(-48,-48,96,96);
  ctx.lineCap=ctx.lineJoin="round";
  const tilt=Math.atan(slope/100),ct=Math.cos(tilt),st=Math.sin(tilt);
  const project=([x,z=0,y=0])=>{
    const along=x*ct-z*st,up=x*st+z*ct;
    return [along*s+y*f,(-along*f+y*s)*h-up*v];
  };
  function path(points,color,width,fill=false){
    ctx.beginPath();
    points.forEach((p,i)=>ctx[i?"lineTo":"moveTo"](...project(p)));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
  }
  if(pitch<20){
    path([[19,0],[ -14,0,13],[-8,0],[-14,0,-13],[19,0]],"#fff",3,"#d91939");
    return;
  }
  const dark="#172330",red="#ed163b";
  const rear=[-17,11],front=[17,11],seat=[-7,25],head=[11,24],crank=[-2,10];
  path([[-20,0],[20,0]],"#10152255",5);
  for(const [x,z] of [rear,front]){
    const rim=Array.from({length:41},(_,i)=>[x+11*Math.cos(i*Math.PI/20),z+11*Math.sin(i*Math.PI/20)]);
    path(rim,"#fff",4.6);path(rim,dark,2.7);
    for(let i=0;i<20;i+=5)path([rim[i],rim[i+20]],"#46536399",.8);
  }
  const frame=[rear,seat,head,crank,rear],fork=[front,head,[10,29]],tube=[crank,seat,[-9,30]];
  for(const line of [frame,fork,tube]){path(line,"#fff",4.2);path(line,red,2.8);}
  path([[-13,30],[-5,30]],dark,3.8);
  path([[10,29],[14,30],[14,30,-6],[14,30,6],[17,28,6],[15,26,6]],dark,2.5);
  path([[0,6],crank,[-4,14]],dark,2.2);
  path([crank,crank],dark,5);
}
function followPosition(distance,resetZoom=false){
  const map=state.map;
  if(!map||!state.points.length)return;
  const center=coordsOf(pointAt(distance)),bearing=routeBearing(distance)-(perspective?SIDE_ANGLE:0);
  showRoutePass(map,state.points,distance);
  state.positionMarker.setLngLat(center);
  const target=RIDE_PITCH+(mapOptions.camera?roadTilt(distance)*.35:0);
  const pitch=resetZoom||map.getPitch()<20||!mapOptions.camera?target:map.getPitch()+(target-map.getPitch())*.19;
  map.jumpTo({center,bearing,pitch:perspective?pitch:0,...(resetZoom?{zoom:Math.max(16,map.getZoom())}:{})});
  turnBike(distance);
}
function initMap(){
  const el=$("map");el.classList.remove("map-placeholder");
  const map=state.map=createMap("map",{points:state.points,center:coordsOf(pointAt(state.positionM)),zoom:16,pitch:perspective?RIDE_PITCH:0});
  $("perspectiveBtn").hidden=!map;rideLayerBtn.hidden=!map||!allowRaster(map);
  if(!map)return;
  state.positionMarker=new maplibregl.Marker({element:bikeElement(),anchor:"center",
    pitchAlignment:"viewport",rotationAlignment:"viewport",subpixelPositioning:true})
    .setLngLat(coordsOf(pointAt(state.positionM))).addTo(map);
  map.addControl(new maplibregl.NavigationControl({showCompass:false}),"top-right");
  let timer;
  map.on("remove",()=>clearTimeout(timer));
  function follow(){
    if(state.map!==map)return;
    clearTimeout(timer);state.followMap=true;updateFollowButton();followPosition(state.positionM,true);
  }
  function manual(e){
    // jumpTo również generuje rotatestart, ale nie zawiera zdarzenia użytkownika.
    if(!e.originalEvent)return;
    clearTimeout(timer);state.followMap=false;updateFollowButton();
  }
  function resume(){
    if(state.followMap)return;
    clearTimeout(timer);timer=setTimeout(()=>{if(state.running)follow();},15000);
  }
  map.on("dragstart",manual);map.on("rotatestart",manual);
  map.on("dragend",resume);map.on("rotateend",resume);
  map.on("rotate",()=>{if(!state.followMap)turnBike();});
  map.on("pitch",()=>turnBike());
  $("followMapBtn").onclick=follow;
  const button=$("perspectiveBtn");
  const label=()=>{button.textContent=perspective?"Widok 2D":"Perspektywa";button.setAttribute("aria-pressed",String(perspective));};
  button.onclick=()=>{
    perspective=!perspective;label();
    try{preferences.setItem("eliteTrainPerspective",perspective?"on":"off");}catch(e){}
    if(state.followMap)followPosition(state.positionM);
    else map.setPitch(perspective?RIDE_PITCH:0);
  };
  label();follow();
}
function drawMap(){
  if(!state.points.length||!state.map)return;
  const map=state.map;
  const apply=()=>map.getSource("route")?.setData(routeData(state.points,[]));
  if(map.getSource("route"))apply();else map.once("load",apply);
  if(state.followMap)followPosition(state.positionM);else moveMapMarker();
}
function moveMapMarker(){
  if(!state.map||!state.points.length||state.running&&state.followMap)return;
  showRoutePass(state.map,state.points,state.positionM);
  state.positionMarker.setLngLat(coordsOf(pointAt(state.positionM)));turnBike();
}

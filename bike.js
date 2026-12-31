/* Rzut roweru w układzie kamery. Oś X biegnie wzdłuż drogi, Z pionowo.
   Punkt kotwiczenia leży na jezdni pomiędzy oponami. */
const RIDE_PITCH=62, SIDE_ANGLE=42;
let perspective=true;
try{perspective=preferences.getItem("eliteTrainPerspective")!=="off";}catch(e){}
function bikeElement(){
  const canvas=document.createElement("canvas");
  canvas.className="bike-map-marker";
  canvas.width=canvas.height=288;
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
  const root=marker?.getElement(),ghost=root?.classList.contains("ghostBike");
  const c=ghost?root.querySelector("canvas"):root;
  if(!map||!c)return;
  const flatGhost=ghost&&map.getPitch()<20;
  const angle=flatGhost?78:Math.round(routeBearing(distance)-map.getBearing()),pitch=flatGhost?55:Math.round(map.getPitch());
  const slope=pitch<20||flatGhost?0:roadTilt(distance);
  const phase=c.crankPhase||0,wheel=c.wheelPhase||0;
  const key=[angle,pitch,slope,pitch<20?0:phase,pitch<20?0:wheel].join("/");
  c.dataset.slope=String(slope);
  if(c.dataset.view===key)return;
  c.dataset.view=key;
  const ctx=c.getContext("2d"),rad=Math.PI/180;
  const s=Math.sin(angle*rad),f=Math.cos(angle*rad),h=Math.cos(pitch*rad),v=Math.sin(pitch*rad);
  ctx.setTransform(2,0,0,2,144,144);ctx.clearRect(-72,-72,144,144);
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
  if(pitch<20&&!ghost){
    path([[19,0],[ -14,0,13],[-8,0],[-14,0,-13],[19,0]],"#fff",3,"#d91939");
    return;
  }
  const dark="#172330",red=ghost?"#7944e5":"#ed163b";
  const rear=[-17,11],front=[17,11],seat=[-7,25],head=[11,24],crank=[-2,10];
  path([[-20,0],[20,0]],"#10152255",5);
  for(const [x,z] of [rear,front]){
    const rim=Array.from({length:41},(_,i)=>[x+11*Math.cos(i*Math.PI/20),z+11*Math.sin(i*Math.PI/20)]);
    path(rim,"#fff",4.6);path(rim,dark,2.7);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/4-wheel,dx=10*Math.cos(a),dz=10*Math.sin(a);
      path([[x+dx,z+dz],[x-dx,z-dz]],"#46536399",.8);
      if(!i)path([[x+dx*.74,z+dz*.74],[x+dx,z+dz]],"#ffc533",2.4);
    }
  }
  const hip=[-8,33],shoulder=[6,44],skin=ghost?"#c5b7ff":"#e7a478";
  const leg=(side,a,near)=>{
    const y=side*3,p=[-2+5.3*Math.cos(a),10-5.3*Math.sin(a),y];
    const ankle=[p[0]-2,p[1]+2.5,y],knee=[...kneeAt(hip,ankle,14.4),y];
    path([crank,p],dark,1.9);
    path([hip,knee,ankle],"#ffffffdf",5);
    path([hip,knee],near?"#172338":"#435269",4.7);
    path([knee,ankle],near?skin:"#ad7767",3.3);
    path([ankle,[p[0]+2,p[1]+1,y]],dark,3.8);
    path([ankle,[p[0]+2,p[1]+1,y]],"#fff",1.9);
  };
  const side=s>=0?1:-1;
  leg(-side,phase+Math.PI,false);
  const frame=[rear,seat,head,crank,rear],fork=[front,head,[10,29]],tube=[crank,seat,[-9,30]];
  for(const line of [frame,fork,tube]){path(line,"#fff",4.2);path(line,red,2.8);}
  path([[-13,30],[-5,30]],dark,3.8);
  path([[10,29],[14,30],[14,30,-6],[14,30,6],[17,28,6],[15,26,6]],dark,2.5);
  path([crank,crank],dark,5);
  for(const n of [-side,side]){
    const elbow=[9,35,5*n],hand=[14,30,5*n];
    path([shoulder,elbow,hand],dark,4.7);path([shoulder,elbow,hand],skin,3);
    path([shoulder,[8,39,4*n]],ghost?"#8450df":"#058d88",5);
    path([hand,hand],dark,3.8);
  }
  path([hip,[-1,39],shoulder],"#fff",12);
  path([hip,[-1,39],shoulder],dark,10.5);
  path([[-5,36],shoulder],ghost?"#9368ff":"#12bfa7",9);
  path([[-4,36],[-2,38]],"#fff",8.8);
  path([shoulder,[10,48]],skin,4);
  path([[11,49],[12,48]],dark,9);
  path([[11,49],[12,48]],skin,7);
  path([[8,51],[11,53],[15,52]],dark,6);
  path([[8,51],[11,53],[15,52]],ghost?"#d2c2ff":"#fff",4.2);
  path([[12,50],[15,50]],dark,2);
  leg(side,phase,true);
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
  if(state.simulating&&!state.roam)map.on("click",pickSimPoint);
  state.positionMarker=new maplibregl.Marker({element:bikeElement(),anchor:"center",
    pitchAlignment:"viewport",rotationAlignment:"viewport",subpixelPositioning:true})
    .setLngLat(coordsOf(pointAt(state.positionM))).addTo(map);
  animateBike(map,state.positionMarker,()=>state.running&&state.map===map&&!state.free&&document.body.classList.contains("ride-mode")&&!menuDlg.open?
    [smoothPosition(),riderCadence(performance.now()),performance.now()-state.lastSpeedAt<2500?state.lastSpeed:0]:null);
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

// Przecięcie dwóch okręgów o stałej długości ud i podudzi.
function kneeAt([hx,hz],[ax,az],length){
  const x=ax-hx,z=az-hz,d=Math.hypot(x,z)||1;
  const offset=Math.sqrt(Math.max(0,length*length-d*d/4))/d;
  return [(hx+ax)/2-z*offset,(hz+az)/2+x*offset];
}
function animateBike(map,marker,read){
  const c=marker.getElement();
  let last=performance.now();
  const timer=setInterval(()=>{
    const now=performance.now(),dt=Math.min(.18,(now-last)/1000);last=now;
    if(document.hidden||map.getPitch()<20)return;
    const frame=read();
    if(!frame)return;
    const [d,rpm,speed]=frame;
    if(!(rpm>0||speed>0))return;
    c.crankPhase=((c.crankPhase||0)+rpm*dt*Math.PI/30)%(2*Math.PI);
    c.wheelPhase=((c.wheelPhase||0)+speed*dt*2*Math.PI/7.56)%(2*Math.PI);
    turnBike(d,map,marker);
  },40);
  map.once("remove",()=>clearInterval(timer));
}

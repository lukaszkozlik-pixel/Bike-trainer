/* Rzut roweru w układzie kamery. Oś X biegnie wzdłuż drogi, Z pionowo.
   Punkt kotwiczenia leży na jezdni pomiędzy oponami. */
// Minimalny rozmiar pozwala odnaleźć kolarza po oddaleniu mapy.
function riderPixels(zoom){
  // Przy zbliżeniu kamery „Blisko z tyłu” zachowujemy dotychczasowe 86 px.
  // W pozostałych kamerach wspólna skala zachowuje proporcje na jezdni.
  return Math.max(16,86*2**(zoom-20.15)*trafficScale(zoom));
}
function trafficScale(zoom){
  const reference=86*2**(zoom-20.15);
  // Przy dużym oddaleniu zostaje czytelna miniatura. Na jezdni maks. +15%.
  return Math.max(16/reference,1+Math.min(.15,Math.max(0,20.15-zoom)*.15));
}
function scaleBike(el,map){
  if(!el||!map)return;
  const isGhost=el.classList.contains("ghostBike");
  const base=riderPixels(map.getZoom());
  let size=map.getPitch()<20?null:Math.round(base);
  if(isGhost){
    const pos=ghostMarker?.getLngLat();
    let ratio=1;
    if(pos&&map.getPitch()>=20){
      // Rzut odcinka prostopadłego do osi kamery maleje wraz z odległością.
      const yaw=map.getBearing()*Math.PI/180;
      const span=p=>{
        const offset=[p.lng+Math.cos(yaw)*.00001/Math.max(.1,Math.cos(p.lat*Math.PI/180)),p.lat-Math.sin(yaw)*.00001];
        return map.project(p).dist(map.project(offset));
      };
      ratio=span(pos)/(span(map.getCenter())||1);
    }
    size=map.getPitch()<20?Math.round(.94*Math.max(34,Math.min(86,86*2**((map.getZoom()-19)*.45)))):
      Math.round(Math.max(9,base*Math.min(1.25,ratio||1)));
    el.style.setProperty("--ghost-scale",Math.max(.66,Math.min(1,size/68)));
  }
  const css=size?size+"px":"";
  if(el.style.width!==css)el.style.width=el.style.height=css;
}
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
// Krótka styczna prowadzi koła, a szerszy wycinek łuku prowadzi kamerę.
// Kierunek w stopniach rośnie w prawo. Różnicę liczymy przez północ.
function bikeHeading(d,r=3){
  const a=pointAt(Math.max(0,d-r)),b=pointAt(Math.min(state.totalM,d+r));
  if(Math.abs(b.lat-a.lat)+Math.abs(b.lon-a.lon)<1e-8){
    const p=pointAt(d);
    return d<state.totalM?roadBearing(p,b):roadBearing(a,p);
  }
  return roadBearing(a,b);
}
function bikeLean(d,kmh){
  if(!(kmh>1)||state.totalM<3)return 0;
  const speed=Math.min(kmh/3.6,35),radius=Math.max(4,Math.min(11,speed*.85));
  const l=Math.max(0,d-radius),r=Math.min(state.totalM,d+radius);
  if(r-l<1)return 0;
  const angle=turnAngle(bikeHeading(l,4),bikeHeading(r,4));
  // Przy nawrocie na tej samej drodze nie znamy strony zawracania.
  if(Math.abs(angle)>165)return 0;
  const curvature=angle*Math.PI/180/(r-l);
  const tilt=Math.atan(speed*speed*curvature/9.81)*180/Math.PI;
  return Math.max(-28,Math.min(28,tilt));
}
function smoothLean(c,d,requested){
  const now=performance.now();
  const k=c.leanAt==null||Math.abs(c.leanD-d)>15?1:1-Math.exp(-(now-c.leanAt)/155);
  c.leanAt=now;c.leanD=d;
  c.lean=(c.lean||0)*(1-k)+requested*k;
  return Math.round(c.lean*2)/2;
}
function turnBike(distance=state.positionM,map=state.map,marker=state.positionMarker){
  const root=marker?.getElement(),ghost=root?.classList.contains("ghostBike");
  const c=ghost?root.querySelector("canvas"):root;
  if(!map||!c)return;
  scaleBike(root,map);
  const flatGhost=ghost&&map.getPitch()<20;
  const angle=flatGhost?78:Math.round((map.getPitch()<20?routeBearing(distance):bikeHeading(distance))-map.getBearing()),pitch=flatGhost?55:Math.round(map.getPitch());
  const slope=pitch<20||flatGhost?0:roadTilt(distance);
  const phase=c.crankPhase||0,wheel=c.wheelPhase||0;
  const model=sceneOptions.rider&&pitch>=20&&!flatGhost;
  const moving=!ghost&&pitch>=20&&state.running&&performance.now()-state.lastSpeedAt<2500;
  const lean=moving?smoothLean(c,distance,bikeLean(distance,state.lastSpeed)):0;
  if(!moving){c.lean=0;c.leanAt=null;}
  c.dataset.lean=String(lean);
  const lamps=!ghost&&map.bikeLit?(tailPulse(map.worldTime||0)?2:1):0;
  const key=[lamps,model,angle,pitch,slope,lean,pitch<20?0:phase,pitch<20?0:wheel].join("/");
  c.dataset.slope=String(slope);
  if(c.dataset.view===key)return;
  c.dataset.view=key;
  const rendered=model&&drawRider3D(c,angle,pitch,slope,phase,wheel,!!ghost,lean,lamps);
  c.dataset.model=rendered?"3d":"classic";
  if(rendered)return;
  const ctx=c.getContext("2d"),rad=Math.PI/180;
  const s=Math.sin(angle*rad),f=Math.cos(angle*rad),h=Math.cos(pitch*rad),v=Math.sin(pitch*rad);
  ctx.setTransform(2,0,0,2,144,144);ctx.clearRect(-72,-72,144,144);
  ctx.lineCap=ctx.lineJoin="round";
  const tilt=Math.atan(slope/100),ct=Math.cos(tilt),st=Math.sin(tilt);
  const cl=Math.cos(lean*rad),sl=Math.sin(lean*rad);
  const project=([x,z=0,y=0])=>{
    const lateral=y*cl+z*sl;
    z=z*cl-y*sl;y=lateral;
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
function followPosition(distance,resetZoom=false,dt=.1){
  const map=state.map;
  if(!map||!state.points.length)return;
  map.worldDistance=distance;map.worldTime=getElapsed();
  const camera=rideCamera(),drone=perspective&&camera===rideViews.drone;
  const zoom=resetZoom?(perspective?camera.zoom:Math.max(16,map.getZoom())):map.getZoom();
  const center=riderCoords(distance,map,perspective?camera.pitch:0,zoom);
  const bearing=drone?0:perspective?bikeHeading(distance,10)-camera.angle:routeBearing(distance);
  showRoutePass(map,state.points,distance);
  state.positionMarker.setLngLat(center);
  const target=camera.pitch+(!drone&&mapOptions.camera?roadTilt(distance)*.35:0);
  const pitch=resetZoom||map.getPitch()<20||!mapOptions.camera?target:map.getPitch()+(target-map.getPitch())*(1-Math.pow(.81,dt*10));
  map.jumpTo({center,bearing,pitch:perspective?pitch:0,...(resetZoom?{zoom}:{})});
  map.refreshPavement?.(distance);
  turnBike(distance);
}
function initMap(){
  const el=$("map");el.classList.remove("map-placeholder");
  if(!state.cameraView)perspective=pref("eliteTrainPerspective","on")!=="off";
  state.cameraView??=sceneOptions.view;
  const map=state.map=createMap("map",{points:state.points,center:coordsOf(pointAt(state.positionM)),zoom:perspective?rideCamera().zoom:16,pitch:perspective?rideCamera().pitch:0});
  $("perspectiveBtn").hidden=!map;rideLayerBtn.hidden=!map||!allowRaster(map);
  if(!map)return;
  if(state.simulating&&!state.roam)map.on("click",pickSimPoint);
  state.positionMarker=new maplibregl.Marker({element:bikeElement(),anchor:"center",
    pitchAlignment:"viewport",rotationAlignment:"viewport",subpixelPositioning:true})
    .setLngLat(riderCoords(state.positionM,map)).addTo(map);
  mountRideFrames(map,state.positionMarker);
  monitorRideMap(map);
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
  map.on("zoom",()=>{
    scaleBike(state.positionMarker?.getElement(),map);
    scaleBike(ghostMarker?.getElement(),map);
  });
  map.on("move",()=>{if(ghostMarker)scaleBike(ghostMarker.getElement(),map);});
  map.on("pitch",()=>{if(!map.followingFrame)turnBike();});
  $("followMapBtn").onclick=follow;
  const button=$("perspectiveBtn");
  const label=()=>{button.textContent=perspective?"Widok 2D":"Perspektywa";button.setAttribute("aria-pressed",String(perspective));};
  button.onclick=()=>{
    perspective=!perspective;label();
    try{preferences.setItem("eliteTrainPerspective",perspective?"on":"off");}catch(e){}
    if(state.followMap)followPosition(state.positionM);
    else map.setPitch(perspective?rideCamera().pitch:0);
  };
  cameraControl(map,()=>{perspective=true;label();follow();});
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
  state.positionMarker.setLngLat(riderCoords(state.positionM,state.map));turnBike();
}

// Przecięcie dwóch okręgów o stałej długości ud i podudzi.
function kneeAt([hx,hz],[ax,az],length){
  const x=ax-hx,z=az-hz,d=Math.hypot(x,z)||1;
  const offset=Math.sqrt(Math.max(0,length*length-d*d/4))/d;
  return [(hx+ax)/2-z*offset,(hz+az)/2+x*offset];
}
// Terminy liczymy od poprzedniego planowanego odświeżenia. Spóźnione
// klatki pomijamy, bez nadrabiania ich serią wywołań w jednej klatce.
function rideFrameDue(clock,time,fps){
  if(clock.fps!==fps){clock.fps=fps;clock.next=time;}
  if(!fps)return true;
  if(time+.5<clock.next)return false;
  const period=1000/fps;
  clock.next+=period*(1+Math.floor((time+.5-clock.next)/period));
  return true;
}
function mountRideFrames(map,marker){
  const c=marker.getElement(),clock={};
  let id=null,last=null,visual=null,idle=null,active=false,pending=false,removed=false;
  // MapLibre zgłasza dodatkowe odrysowania np. po pobraniu kafli, zmianie
  // stylu i w czasie animacji. Łączymy je z ruchem zamiast zmieniać licznik.
  const nativeRepaint=map.triggerRepaint;
  function schedule(){
    if(!removed&&id===null&&!document.hidden&&(pending||(active&&idle===null)))
      id=requestAnimationFrame(frame);
  }
  if(nativeRepaint)map.triggerRepaint=function(){
    if(!scenePrefs.fps)return nativeRepaint.call(map);
    pending=true;schedule();
  };
  function stop(){
    active=false;
    if(id!==null)cancelAnimationFrame(id);
    clearTimeout(idle);idle=id=last=visual=null;
    if(map.resetMeter){roadAudio(map);map.resetMeter();}
    schedule();
  }
  function start(){
    active=!map.rideHidden&&state.running&&!state.free&&state.map===map&&!document.hidden;
    schedule();
  }
  function visibility(){if(document.hidden)stop();else start();}
  function frame(time){
    // W trakcie update() zachowujemy id, aby kolejne żądania czekały
    // na rejestrację klatki MapLibre przed następnym krokiem kamery.
    if(removed||document.hidden){id=null;return;}
    if(rideFrameDue(clock,time,scenePrefs.fps)){
      if(active&&idle===null&&state.running&&state.map===map&&!state.free&&!map.rideHidden)update(time);
      if(pending){
        pending=false;
        nativeRepaint.call(map);
      }
    }
    id=null;
    schedule();
  }
  function update(time){
    if(menuDlg.open||!document.body.classList.contains("ride-mode")){
      last=visual=null;return;
    }
    const dt=last===null?0:(time-last)/1000;
    last=time;
    const now=performance.now(),speed=now-state.lastSpeedAt<1500?state.lastSpeed||0:0;
    const rpm=riderCadence(now),v=speed/3.6;
    // Korekta dotyczy wyłącznie obrazu. Dystans i opór nadal liczy consumeBikeFrame.
    const age=Math.max(0,Math.min(1.5,(now-state.lastPositionAt)/1000));
    const target=Math.min(state.totalM,state.positionM+v*age);
    if(visual===null||dt>.35||Math.abs(target-visual)>10)visual=target;
    else visual=Math.min(state.totalM,Math.max(visual,target+(visual+v*dt-target)*Math.exp(-dt/.1)));
    if(map.getPitch()>=20&&dt>0&&dt<.5){
      c.crankPhase=((c.crankPhase||0)+rpm*dt*Math.PI/30)%(2*Math.PI);
      c.wheelPhase=((c.wheelPhase||0)+speed*dt*2*Math.PI/7.56)%(2*Math.PI);
    }
    map.worldDistance=visual;map.worldTime=getElapsed();
    if(!speed&&!rpm){
      idle=setTimeout(()=>{idle=null;start();},180);
    }
    if(state.followMap&&!touching&&!map.isZooming()&&!map.isMoving()){
      map.followingFrame=true;
      try{followPosition(visual,false,dt);}finally{map.followingFrame=false;}
    }else{
      map.triggerRepaint?.();
      if(!state.followMap)marker.setLngLat(riderCoords(visual,map));
      turnBike(visual,map,marker);
    }
  }
  map.startFrames=start;map.stopFrames=stop;
  map.resetVisualPosition=()=>{visual=null;};
  document.addEventListener("visibilitychange",visibility);
  map.once("remove",()=>{
    removed=true;pending=false;
    if(nativeRepaint)map.triggerRepaint=nativeRepaint;
    stop();document.removeEventListener("visibilitychange",visibility);
    delete map.startFrames;delete map.stopFrames;delete map.resetVisualPosition;
  });
  start();
}

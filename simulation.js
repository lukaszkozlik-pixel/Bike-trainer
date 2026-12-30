/* Osobny odtwarzacz trasy. Nie zmienia pozycji treningu, nie uruchamia
   zegara treningowego, zapisu ani sterowania trenażerem. */
function simulateRoute(start){
  const {points,distances,totalM:total}=state;
  if(packJob||!(total>0)||$("simDlg"))return;
  prepareSurface();
  const dlg=document.createElement("dialog");
  dlg.id="simDlg";dlg.setAttribute("aria-label","Symulacja trasy");
  dlg.innerHTML=`<section class="simHud">
    <div class="simBar"><button id="simClose">← Wróć</button><strong>SYMULACJA</strong><button id="simView">Cała trasa</button></div>
    <div class="simStats"><div><small>Pozycja</small><b id="simPos"></b></div><div><small>Nachylenie</small><b id="simSlope"></b></div><div><small>Wysokość</small><b id="simElev"></b></div><div><small>Do mety</small><b id="simLeft"></b></div></div>
  </section>
  <div id="simMap"></div>
  <section class="simPanel">
    <div class="simBar"><strong>Profil trasy</strong><span id="simStatus"></span></div>
    <div id="simGraph"><canvas id="simProfile" aria-label="Profil wysokości całej trasy"></canvas><i></i></div>
    <input id="simSeek" type="range" min="0" max="${total}" step="any" aria-label="Pozycja na trasie">
    <div class="simKeys"><button id="simBack">−50 m</button><button id="simPlay"></button><button id="simNext">+50 m</button></div>
    <small id="simGround"></small><small>Dotknij śladu na mapie, aby zmienić pozycję.</small>
  </section>`;
  document.body.append(dlg);dlg.showModal();
  const seek=$("simSeek"),play=$("simPlay"),view=$("simView"),graph=$("simGraph");
  let previewV=0,d=start,playing=true,follow=true,map,marker,timer,last=performance.now(),cameraPitch=null;
  const km=m=>(m/1000).toFixed(3).replace(".",",")+" km";
  const bounds=new maplibregl.LngLatBounds();
  for(const p of points)bounds.extend(coordsOf(p));
  function render(jump=false){
    if(d>=total)playing=false;
    $("simGround").textContent=drive.enabled?surfaceCaption(d):"";
    const g=gradeAt(d),e=elevationAt(d);
    $("simPos").textContent=km(d);$("simLeft").textContent=km(total-d);
    $("simElev").textContent=Number.isFinite(e)?Math.round(e)+" m":"—";
    $("simSlope").textContent=g==null?"—":(g>=.05?"+":"")+g.toFixed(1).replace(".",",")+"%";
    $("simSlope").style.background=slopeColor(g);
    $("simStatus").textContent=d>=total?"Meta":playing?(previewV*3.6).toFixed(1).replace(".",",")+" km/h · "+Math.floor(d/total*100)+"%":"Pauza · "+Math.floor(d/total*100)+"%";
    play.textContent=playing?"Pauza":d>=total?"Od początku":"Wznów";
    $("simBack").disabled=d<=0;$("simNext").disabled=d>=total;
    seek.value=d;seek.setAttribute("aria-valuetext",km(d));
    graph.style.setProperty("--progress",100*d/total+"%");
    if(!map)return;
    const center=coordsOf(pointAt(d));
    showRoutePass(map,points,d);
    marker.setLngLat(center);
    if(follow&&!map.isZooming()){
      const target=perspective?RIDE_PITCH+(mapOptions.camera?roadTilt(d)*.35:0):0;
      cameraPitch=jump||cameraPitch===null?target:cameraPitch+(target-cameraPitch)*.19;
      map.jumpTo({center,bearing:routeBearing(d)-(perspective?SIDE_ANGLE:0),pitch:cameraPitch});
    }
    turnBike(d,map,marker);
  }
  let zoom=16;
  function detach(){
    if(!follow)return;
    zoom=map.getZoom();follow=false;view.textContent="Do roweru";
  }
  function focus(){
    if(!map||follow)return;
    follow=true;view.textContent="Cała trasa";map.stop();map.setZoom(zoom);
  }
  function move(m){
    previewV=0;d=Math.min(total,Math.max(0,m));last=performance.now();
    focus();render(true);
  }
  // Rzut na odcinek, a nie na najbliższy węzeł GPX. Przy nakładających
  // się śladach wybieramy najbliższe wystąpienie przed rowerem.
  function pick({lngLat,point}){
    let best=Infinity,order=Infinity,hit=null;
    const k=Math.cos(lngLat.lat*Math.PI/180);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],x=(b.lon-a.lon)*k,y=b.lat-a.lat;
      const t=Math.max(0,Math.min(1,((lngLat.lng-a.lon)*k*x+(lngLat.lat-a.lat)*y)/(x*x+y*y||1)));
      const lon=a.lon+(b.lon-a.lon)*t,lat=a.lat+y*t;
      const delta=Math.hypot((lngLat.lng-lon)*k,lngLat.lat-lat);
      const m=distances[i-1]+t*(distances[i]-distances[i-1]),rank=m>=d?m-d:total+d-m;
      if(delta<best-1e-9||Math.abs(delta-best)<1e-9&&rank<order){
        best=delta;order=rank;hit={m,lon,lat};
      }
    }
    if(!hit)return;
    const px=map.project([hit.lon,hit.lat]);
    if(Math.hypot(px.x-point.x,px.y-point.y)<=19)move(hit.m);
  }
  function mount(){
    marker?.remove();map?.remove();
    map=createMap("simMap",{points,center:coordsOf(pointAt(d)),zoom,pitch:0});
    view.hidden=!map;
    if(!map)return;
    map.doubleClickZoom.disable();
    marker=new maplibregl.Marker({element:bikeElement(),anchor:"center",pitchAlignment:"viewport",rotationAlignment:"viewport",subpixelPositioning:true})
      .setLngLat(coordsOf(pointAt(d))).addTo(map);
    animateBike(map,marker,()=>playing&&!dragging&&dlg.open?[d,roadTilt(d)<=-3&&previewV>=6?0:Math.min(86,previewV*19),previewV*3.6]:null);
    map.addControl(new maplibregl.NavigationControl({showCompass:false}),"top-right");
    map.on("click",pick);
    for(const ev of ["dragstart","rotatestart"])map.on(ev,e=>{if(e.originalEvent)detach();});
    map.on("rotate",()=>{if(!follow)turnBike(d,map,marker);});
    if(!follow)overview();
    render(true);
  }
  function overview(){
    detach();map.fitBounds(bounds,{padding:35,pitch:0,bearing:0,maxZoom:17,duration:0});
    turnBike(d,map,marker);
  }
  view.onclick=()=>{if(follow)overview();else move(d);};
  $("simClose").onclick=()=>dlg.close();
  $("simBack").onclick=()=>move(d-50);$("simNext").onclick=()=>move(d+50);
  play.onclick=()=>{
    playing=!playing;last=performance.now();
    if(d>=total)move(0);else render();
  };
  let dragging=false;
  seek.onpointerdown=()=>{dragging=true;};
  seek.oninput=()=>move(+seek.value);
  const release=()=>{dragging=false;last=performance.now();};
  window.addEventListener("pointerup",release);window.addEventListener("pointercancel",release);
  function network(){
    if(!map)return;
    if(!!map.pack!==wantsLocal(routePacks.get(points))){
      if(follow)zoom=map.getZoom();
      mount();
    }
  }
  window.addEventListener("mapsettings",network);
  const observer=new ResizeObserver(()=>{
    if(!dlg.open)return;
    drawSummaryProfile(0,$("simProfile"));map?.resize();
  });
  observer.observe(graph);observer.observe($("simMap"));
  dlg.onclose=()=>{
    clearInterval(timer);observer.disconnect();marker?.remove();map?.remove();
    window.removeEventListener("mapsettings",network);
    window.removeEventListener("pointerup",release);window.removeEventListener("pointercancel",release);
    dlg.remove();
  };
  mount();render(true);
  timer=setInterval(()=>{
    const now=performance.now(),dt=Math.min(.35,(now-last)/1000);last=now;
    if(!playing||dragging||document.hidden||!dlg.open)return;
    const g=roadTilt(d),pedal=g>-3||previewV<6;
    const result=advanceMotion(previewV,pedal?180:0,g,dt,roadParams(d));
    previewV=drive.enabled?result.speed:25/3.6;
    d=Math.min(total,d+(drive.enabled?result.meters:previewV*dt));render();
  },100);
}

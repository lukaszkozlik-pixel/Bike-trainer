/* ELITE TRAIN v0.2 — GPX + Leaflet/OSM + FTMS + local route library.
 * Trainer commands must be validated on the user's actual Direto XR-T before training.
 */
const $ = id => document.getElementById(id);
const state = {
  points: [], distances: [], totalM: 0, positionM: 0, running: false,
  device: null, server: null, ftms: null, control: null, indoorBike: null,
  lastCommand: null, lastCommandAt: 0, lastSpeed: null, lastPower: null, lastCadence: null,
  lastSpeedAt: 0, lastPositionAt: 0, startedAt: null, elapsedBase: 0, timer: null,
  controlGranted: false, supportedInclinationRange: null, ftmsFeatures: null, controlMode: null, hrDevice: null, hrServer: null, hrCharacteristic: null, hrBpm: null, map: null, routeLayer: null, positionMarker: null, followMap: true, lastFollowPanAt: 0,
  elevationSource: "GPX", routeName: "", db: null, cpWaiter: null, lastControlError: "", powerLog: [], hrLog: [], rec: [], title: "", startM: 0, extraM: 0, free: false, routeTime: null, ftp: null, hrTimer: null, lastHrChartAt: -Infinity, hrUpdatedAt: null
};
const FTMS = {service:0x1826, feature:0x2acc, indoorBikeData:0x2ad2, fitnessMachineControlPoint:0x2ad9, supportedInclinationRange:0x2ad5};
const HEART_RATE = {service:0x180d, measurement:0x2a37};
const LOOKAHEAD_METERS = [0,10,20,30,45,60];

function haversine(a,b){const r=6371000,rad=x=>x*Math.PI/180,dLat=rad(b.lat-a.lat),dLon=rad(b.lon-a.lon);const x=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;return 2*r*Math.asin(Math.sqrt(x));}
function parseGPX(xmlText){
  const doc=new DOMParser().parseFromString(xmlText,"application/xml");if(doc.querySelector("parsererror"))throw new Error("Nie można odczytać XML pliku GPX.");
  const nodes=[...doc.querySelectorAll("trkpt, rtept")].filter(n=>n.hasAttribute("lat")&&n.hasAttribute("lon"));
  if(nodes.length<2)throw new Error("GPX musi zawierać co najmniej dwa punkty trasy.");
  const pts=nodes.map(n=>{const ele=n.querySelector("ele");const v=ele?Number(ele.textContent):null;return {lat:Number(n.getAttribute("lat")),lon:Number(n.getAttribute("lon")),ele:Number.isFinite(v)?v:null};});
  if(pts.some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180))throw new Error("Plik zawiera nieprawidłowe współrzędne.");return pts;
}
function buildDistances(){state.distances=[0];state.totalM=0;for(let i=1;i<state.points.length;i++){state.totalM+=haversine(state.points[i-1],state.points[i]);state.distances.push(state.totalM);}}
function hasElevations(){return state.points.length>1&&state.points.every(p=>Number.isFinite(p.ele));}
async function fetchElevations(){
  const filled=[];
  for(let i=0;i<state.points.length;i+=100){const chunk=state.points.slice(i,i+100),lat=chunk.map(p=>p.lat).join(","),lon=chunk.map(p=>p.lon).join(",");const url=`https://api.open-meteo.com/v1/elevation?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}`;const res=await fetch(url);if(!res.ok)throw new Error("Usługa wysokości terenu nie odpowiedziała.");const data=await res.json();if(!Array.isArray(data.elevation)||data.elevation.length!==chunk.length||data.elevation.some(v=>!Number.isFinite(v)))throw new Error("Niepełne dane wysokości z modelu terenu.");filled.push(...data.elevation);}
  state.points.forEach((p,i)=>{if(!Number.isFinite(p.ele))p.ele=filled[i];});state.elevationSource="model terenu (Open-Meteo)";
}
function interpolateSmallGaps(){
  for(let i=0;i<state.points.length;i++){if(Number.isFinite(state.points[i].ele))continue;let a=i-1,b=i+1;while(a>=0&&!Number.isFinite(state.points[a].ele))a--;while(b<state.points.length&&!Number.isFinite(state.points[b].ele))b++;if(a>=0&&b<state.points.length&&b-a<=6){const t=(state.distances[i]-state.distances[a])/(state.distances[b]-state.distances[a]||1);state.points[i].ele=state.points[a].ele+(state.points[b].ele-state.points[a].ele)*t;}}
}
function smoothElevations(){
  // Distance-based 15 m moving median; avoids depending on GPX point density.
  const raw=state.points.map(p=>p.ele);return raw.map((_,i)=>{const vals=[];for(let j=0;j<raw.length;j++)if(Math.abs(state.distances[j]-state.distances[i])<=7.5&&Number.isFinite(raw[j]))vals.push(raw[j]);vals.sort((a,b)=>a-b);return vals.length?vals[Math.floor(vals.length/2)]:raw[i];});
}
function lowerBound(a,x){let l=0,r=a.length-1;while(l<r){const m=(l+r)>>1;if(a[m]<x)l=m+1;else r=m;}return l;}
function elevationAt(distance){if(!state.points.length)return null;const i=lowerBound(state.distances,distance),a=Math.max(0,i-1),b=Math.min(state.points.length-1,i);if(a===b)return state.points[a].ele;const span=state.distances[b]-state.distances[a]||1,t=(distance-state.distances[a])/span;return state.points[a].ele+(state.points[b].ele-state.points[a].ele)*t;}
function pointAt(distance){if(!state.points.length)return null;const i=lowerBound(state.distances,distance),a=Math.max(0,i-1),b=Math.min(state.points.length-1,i);if(a===b)return state.points[a];const span=state.distances[b]-state.distances[a]||1,t=(distance-state.distances[a])/span;return {lat:state.points[a].lat+(state.points[b].lat-state.points[a].lat)*t,lon:state.points[a].lon+(state.points[b].lon-state.points[a].lon)*t};}
function gradeAt(distance){if(state.free)return 0;if(!hasElevations())return null;const a=Math.max(0,distance-12),b=Math.min(state.totalM,distance+12),run=b-a;if(run<5)return 0;const g=100*(elevationAt(b)-elevationAt(a))/run;return Math.max(-25,Math.min(25,g));}
function fmtKm(m){return (m/1000).toFixed(1).replace(".",",")+" km";}
function formatTime(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(Math.floor(s%60)).padStart(2,"0");}
function getElapsed(){return state.elapsedBase+(state.running&&state.startedAt?(Date.now()-state.startedAt)/1000:0);}

function routeBearing(distance){
  const a=pointAt(Math.max(0,distance-5)),b=pointAt(Math.min(state.totalM,distance+25));if(!a||!b)return 0;
  const r=x=>x*Math.PI/180,y=Math.sin(r(b.lon-a.lon))*Math.cos(r(b.lat)),x=Math.cos(r(a.lat))*Math.sin(r(b.lat))-Math.sin(r(a.lat))*Math.cos(r(b.lat))*Math.cos(r(b.lon-a.lon));
  return (Math.atan2(y,x)*180/Math.PI+360)%360;
}
function createDotMarker(map,point,color="#8b5cf6",size=14){
  const el=document.createElement("div");el.className="map-dot-marker";el.style.width=size+"px";el.style.height=size+"px";el.style.background=color;el.style.border="2px solid #fff";el.style.borderRadius="50%";el.style.boxShadow="0 1px 5px #0009";
  return new maplibregl.Marker({element:el,anchor:"center"}).setLngLat([point.lon,point.lat]).addTo(map);
}
function initMap(){if(!window.maplibregl){$("routeInfo").textContent="Silnik mapy nie załadował się. Sprawdź internet i odśwież stronę.";return;}
  $("map").textContent="";$("map").classList.remove("map-placeholder");
  const style={version:8,sources:{osm:{type:"raster",tiles:["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],tileSize:256,attribution:"© OpenStreetMap contributors"}},layers:[{id:"osm",type:"raster",source:"osm",minzoom:0,maxzoom:19}]};
  state.map=new maplibregl.Map({container:"map",style,center:[19,50],zoom:11,pitch:0,bearing:0,attributionControl:true,dragRotate:true,touchPitch:false});
  state.map.addControl(new maplibregl.NavigationControl({showCompass:true,visualizePitch:true}),"top-right");
  const bike=document.createElement("div");bike.className="bike-map-marker";bike.innerHTML='<svg viewBox="0 0 44 28" width="44" height="28" fill="none" stroke="#e11d2e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="19" r="7.5"/><circle cx="35" cy="19" r="7.5"/><path d="M9 19L17 8H30L22 19H9M15 4L22 19M30 8L35 19M13 4H18M30 8L29 4H33Q35 6 33 8"/></svg>';
  state.positionMarker=new maplibregl.Marker({element:bike,anchor:"center"}).setLngLat([19,50]).addTo(state.map);state.positionMarker.setStyle=()=>{};
  state.map.on("load",()=>{state.map.addSource("route",{type:"geojson",data:{type:"Feature",geometry:{type:"LineString",coordinates:[]}}});state.map.addLayer({id:"route-line",type:"line",source:"route",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":"#16865b","line-width":5,"line-opacity":.95}});});
  let followTimer=null;
  const manual=()=>{clearTimeout(followTimer);state.followMap=false;updateFollowButton();};
  state.map.on("dragstart",manual);state.map.on("rotatestart",manual);
  const resumeFollow=()=>{clearTimeout(followTimer);followTimer=setTimeout(()=>{if(state.running&&!state.followMap)$("followMapBtn").click();},15000);};
  state.map.on("dragend",resumeFollow);state.map.on("rotateend",resumeFollow);
  $("followMapBtn").addEventListener("click",()=>{state.followMap=true;const p=pointAt(state.positionM);if(p){state.map.easeTo({center:[p.lon,p.lat],zoom:Math.max(state.map.getZoom(),15),bearing:state.running?routeBearing(state.positionM):state.map.getBearing(),duration:250});state.lastFollowPanAt=performance.now();}updateFollowButton();});
  let perspective=true;try{perspective=localStorage.getItem("eliteTrainPerspective")!=="off";}catch(_){}
  state.map.setPitch(perspective?52:0);$("perspectiveBtn").textContent="Perspektywa: "+(perspective?"ON":"OFF");
  $("perspectiveBtn").addEventListener("click",()=>{const on=state.map.getPitch()<1;state.map.easeTo({pitch:on?52:0,duration:350});$("perspectiveBtn").textContent="Perspektywa: "+(on?"ON":"OFF");try{localStorage.setItem("eliteTrainPerspective",on?"on":"off");}catch(_){}});
  updateFollowButton();state.map.on("error",e=>console.warn("MapLibre:",e.error||e));
}
function updateFollowButton(){
  const b=$("followMapBtn");if(!b)return;
  b.textContent=state.followMap?"Śledzenie: ON":"Wróć do pozycji";
  b.classList.toggle("follow-active",state.followMap);
}
function updateHeartRateUI(){
  const connected=!!(state.hrDevice?.gatt?.connected&&state.hrCharacteristic);
  $("heartRate").textContent=connected&&state.hrBpm!=null?String(state.hrBpm):"—";
  const status=$("hrStatus");
  if(status){
    status.textContent=connected?`Połączony: ${state.hrDevice.name||"pulsometr BLE"}`:"Pulsometr rozłączony";
    status.classList.toggle("connected",connected);
    status.classList.toggle("disconnected",!connected);
  }
  $("connectHrBtn").textContent=connected?"Połącz ponownie":"Połącz pulsometr";
}
async function connectHeartRate(known){
  if(!navigator.bluetooth){alert("Bluetooth niedostępny. Otwórz aplikację w Chrome na Androidzie przez HTTPS.");return;}
  $("hrStatus").textContent="Wyszukiwanie pulsometru…";
  $("hrStatus").className="hr-status searching";
  try{
    // Urządzenie musi udostępniać standardowy Bluetooth LE Heart Rate Service.
    const device=known?.gatt?known:await navigator.bluetooth.requestDevice({filters:[{services:[HEART_RATE.service]}],optionalServices:["battery_service"]});
    if(state.hrDevice?.gatt?.connected){try{state.hrDevice.gatt.disconnect();}catch(_){}}
    state.hrDevice=device;
    device.addEventListener("gattserverdisconnected",()=>{
      state.hrCharacteristic=null;state.hrBpm=null;state.hrUpdatedAt=null;state.hrServer=null;updateHeartRateUI();
    });
    state.hrServer=await device.gatt.connect();
    const service=await state.hrServer.getPrimaryService(HEART_RATE.service);
    state.hrCharacteristic=await service.getCharacteristic(HEART_RATE.measurement);
    await state.hrCharacteristic.startNotifications();
    state.hrCharacteristic.addEventListener("characteristicvaluechanged",readHeartRate);
    state.hrBpm=null;
    updateHeartRateUI();rememberDevice("hr",device);await readHrBattery();
  }catch(e){
    state.hrCharacteristic=null;state.hrBpm=null;
    updateHeartRateUI();
    if(e.name!=="NotFoundError"&&!known?.gatt){
      console.warn("Nie udało się połączyć pulsometru BLE",e);
      $("hrStatus").textContent="Błąd połączenia z pulsometrem";
      alert("Nie udało się połączyć pulsometru: "+e.message);
    }
  }
}
function readHeartRate(event){
  const d=event.target.value;
  if(d.byteLength<2)return;
  const flags=d.getUint8(0);
  state.hrBpm=(flags&0x01)?d.getUint16(1,true):d.getUint8(1);
  state.hrUpdatedAt=getElapsed();
  updateHeartRateUI();
}
const POWER_ZONES = [
  {name:"Z1",label:"Regeneracja",min:0,max:0.55,color:"#7f8ea3"},
  {name:"Z2",label:"Wytrzymałość",min:0.55,max:0.75,color:"#3b8be0"},
  {name:"Z3",label:"Tempo",min:0.75,max:0.90,color:"#35b56a"},
  {name:"Z4",label:"Próg",min:0.90,max:1.05,color:"#e6c229"},
  {name:"Z5",label:"VO₂max",min:1.05,max:1.20,color:"#f28c28"},
  {name:"Z6",label:"Anaerobowa",min:1.20,max:1.50,color:"#e5484d"},
  {name:"Z7",label:"Neuromięśniowa",min:1.50,max:Infinity,color:"#a855f7"}
];
function currentPowerZone(power){
  if(!Number.isFinite(power)||!Number.isFinite(state.ftp)||state.ftp<=0)return null;
  const ratio=power/state.ftp;
  return POWER_ZONES.find(z=>ratio<z.max)||POWER_ZONES[POWER_ZONES.length-1];
}
let ftpFlashTimer=null;
function updateFTP(){
  const input=$("ftpInput"),status=$("ftpStatus"),btn=$("saveFtpBtn");
  const text=input.value.trim().replace(",","."),raw=Number(text);
  if(text===""||!Number.isFinite(raw)||raw<50||raw>1000){
    status.textContent="Nie zapisano: podaj FTP od 50 do 1000 W."+(state.ftp?` Nadal obowiązuje ${state.ftp} W.`:"");
    input.focus();return;
  }
  state.ftp=Math.round(raw);input.value=String(state.ftp);input.blur();
  let stored=true;
  try{localStorage.setItem("eliteTrainFTP",String(state.ftp));}catch(e){stored=false;console.warn("Nie można zapisać FTP",e);}
  status.textContent=stored?`Zapisano: FTP ${state.ftp} W. Strefy przeliczone.`:`FTP ${state.ftp} W działa tylko do zamknięcia aplikacji (pamięć przeglądarki niedostępna).`;
  btn.textContent=stored?"Zapisano ✓":"Zapisz FTP";
  clearTimeout(ftpFlashTimer);ftpFlashTimer=setTimeout(()=>btn.textContent="Zapisz FTP",2000);
  drawPerformanceChart();updatePowerZoneUI();
}
function updatePowerZoneUI(){
  const zone=currentPowerZone(state.lastPower);
  $("power").parentElement.style.background=zone?zone.color+"d9":"";
  const el=$("currentPowerZone");
  if(typeof updateZoneStrip==="function")updateZoneStrip();
  if(el)el.textContent=zone?`${zone.name} • ${zone.label}`:(state.ftp?"Poza strefą — brak pomiaru":"Ustaw FTP");
}
function recordPerformanceSample(kind="power"){
  if(!state.running)return;
  const t=getElapsed();
  if(kind==="hr"){
    if(t-state.lastHrChartAt<1.95)return;
    state.lastHrChartAt=t;
    const connected=!!(state.hrDevice?.gatt?.connected&&state.hrCharacteristic);
    const fresh=connected&&Number.isFinite(state.hrBpm)&&t-(state.hrUpdatedAt??-Infinity)<=10;
    state.hrLog.push({t,hr:fresh?state.hrBpm:null});
  }else if(Number.isFinite(state.lastPower)){
    // Jedna komórka na sekundę: cała jazda zostaje w pamięci bez obcinania.
    const sec=Math.floor(t),cell=state.powerLog[sec]||(state.powerLog[sec]={sum:0,n:0});
    cell.sum+=Math.max(0,state.lastPower);cell.n++;
  }
  drawPerformanceChart();
}
function powerAt(sec){
  const c=state.powerLog[sec]||state.powerLog[sec-1]||state.powerLog[sec-2];
  return c?c.sum/c.n:null;
}
function drawPerformanceChart(target){
  const canvas=target||$("performanceChart");if(!canvas)return;
  const ctx=canvas.getContext("2d"),w=canvas.clientWidth||320,h=Math.max(70,canvas.clientHeight||150),dpr=window.devicePixelRatio||1;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const connected=!!(state.hrDevice?.gatt?.connected&&state.hrCharacteristic);
  const mean=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
  const avgPower=mean(state.powerLog.filter(Boolean).map(c=>c.sum/c.n)),avgHr=mean(state.hrLog.map(h=>h.hr).filter(Number.isFinite));
  $("chartPowerValue").textContent=avgPower===null?"śr. — W":`śr. ${avgPower} W`;
  $("chartHeartValue").textContent=avgHr===null?"śr. — bpm":`śr. ${avgHr} bpm`;
  updatePowerZoneUI();
  const left=28,right=w-28,top=8,bottom=h-18,plotW=Math.max(1,right-left),plotH=Math.max(1,bottom-top);
  const elapsed=getElapsed(),live=!target; // na żywo ostatnie 10 minut, w podsumowaniu całość
  const start=live?Math.max(0,Math.floor(elapsed/5)-119)*5:0,domain=live?600:Math.max(60,elapsed);
  const count=live?120:Math.max(1,Math.min(Math.floor(plotW/2.5),Math.ceil(domain))),step=domain/count,barW=plotW/count;
  const bars=[];
  for(let i=0;i<count&&start+i*step<=elapsed;i++){
    let sum=0,n=0;
    for(let sec=Math.floor(start+i*step);sec<Math.ceil(start+(i+1)*step)&&sec<=elapsed;sec++){const p=powerAt(sec);if(p!==null){sum+=p;n++;}}
    if(n)bars.push({i,p:sum/n});
  }
  const maxPower=Math.ceil(Math.max(200,...bars.map(b=>b.p*1.05))/50)*50;
  const hrShown=state.hrLog.filter(s=>s.t>=start);
  const hrs=hrShown.map(s=>s.hr).filter(Number.isFinite);
  const hrMin=hrs.length?Math.floor((hrs.reduce((a,b)=>Math.min(a,b))-10)/10)*10:60;
  const hrMax=hrs.length?Math.ceil((hrs.reduce((a,b)=>Math.max(a,b))+5)/10)*10:180;
  ctx.strokeStyle="#ffffff18";ctx.lineWidth=1;
  for(let i=0;i<=2;i++){const y=top+plotH*i/2;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();}
  for(const b of bars){
    const zone=currentPowerZone(b.p),height=Math.min(1,b.p/maxPower)*plotH;
    ctx.fillStyle=zone?zone.color:"#7f8ea3";
    ctx.fillRect(left+b.i*barW,bottom-height,Math.max(1,barW*0.8),height);
  }
  const xAt=t=>left+Math.min(1,(t-start)/domain)*plotW,yHr=v=>bottom-(v-hrMin)/(hrMax-hrMin)*plotH;
  ctx.strokeStyle="#ff4d63";ctx.lineWidth=2.5;ctx.lineJoin="round";ctx.lineCap="round";ctx.beginPath();
  let begun=false;
  for(const s of hrShown){
    if(!Number.isFinite(s.hr)){begun=false;continue;}
    if(begun)ctx.lineTo(xAt(s.t),yHr(s.hr));else{ctx.moveTo(xAt(s.t),yHr(s.hr));begun=true;}
  }
  ctx.stroke();
  ctx.font="9px system-ui";ctx.textBaseline="middle";
  for(let i=0;i<=2;i++){
    const y=top+plotH*i/2;
    ctx.fillStyle="#9aabb8";ctx.textAlign="right";ctx.fillText(String(Math.round(maxPower*(1-i/2))),left-4,y);
    ctx.fillStyle="#ff8292";ctx.textAlign="left";ctx.fillText(String(Math.round(hrMax-(hrMax-hrMin)*i/2)),right+4,y);
  }
  // Oś czasu w minutach, na końcu dokładny czas jazdy.
  ctx.fillStyle="#9aabb8";ctx.textBaseline="top";ctx.textAlign="center";
  const minutes=domain/60,tick=[1,2,5,10,15,20,30,60].find(m=>minutes/m<=7)||120;
  for(let m=Math.ceil(start/60/tick)*tick;m*60<=start+domain;m+=tick){const x=xAt(m*60);if(x<right-42)ctx.fillText(String(m),x,bottom+5);}
  ctx.textAlign="right";ctx.fillText(formatTime(start+domain),right,bottom+5);
  if(!bars.length&&!hrs.length){ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("Wykres pojawi się po rozpoczęciu treningu",w/2,(top+bottom)/2);}
}

function toggleRideMode(){
  const active=document.body.classList.contains("ride-mode");
  if(active){
    document.body.classList.remove("ride-mode");
    if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
  }else{
    document.body.classList.add("ride-mode");
  }
  updateRideModeButton();
  setTimeout(()=>{if(state.map)state.map.resize();if(state.points.length)drawProfile();},180);
}
function updateRideModeButton(){
  const active=document.body.classList.contains("ride-mode");
  $("fullscreenBtn").textContent=active?"Wyjdź z pełnego ekranu":"Pełny ekran";
}
// Wyjście z pełnego ekranu (np. gest wstecz) nie zmienia układu jazdy.
document.addEventListener("fullscreenchange",()=>setTimeout(()=>state.map?.resize(),150));
function drawMap(){if(!state.points.length||!state.map)return;const coords=state.points.map(p=>[p.lon,p.lat]);const apply=()=>{if(!state.map.getSource("route"))return;state.map.getSource("route").setData({type:"Feature",geometry:{type:"LineString",coordinates:coords}});const p=pointAt(state.positionM);if(p)state.positionMarker.setLngLat([p.lon,p.lat]);const bounds=coords.reduce((b,c)=>b.extend(c),new maplibregl.LngLatBounds(coords[0],coords[0]));state.map.fitBounds(bounds,{padding:24,duration:0});};if(state.map.isStyleLoaded())apply();else state.map.once("load",apply);state.routeLayer=true;}

function turnBike(){
  const svg=state.positionMarker?.getElement()?.querySelector("svg");if(!svg)return;
  const end=Math.min(state.totalM,state.positionM+25),a=pointAt(Math.max(0,end-25)),b=pointAt(end);if(!a||!b)return;
  const dx=(b.lon-a.lon)*Math.cos(a.lat*Math.PI/180),dy=b.lat-a.lat;if(!dx&&!dy)return;
  const deg=Math.atan2(dy,dx)*180/Math.PI;
  const screenDeg=deg+(state.map?.getBearing()||0);svg.style.transform=dx>=0?`rotate(${-screenDeg}deg)`:`rotate(${180-screenDeg}deg) scaleX(-1)`; // w lewo: lustro, żeby nie jechał do góry kołami
}
function moveMapMarker(){setTimeout(turnBike);
  if(!state.map||!state.points.length)return;
  // Podczas jazdy ze śledzeniem pozycję i mapę prowadzi płynna pętla w hud.js.
  if(state.running&&state.followMap)return;
  const p=pointAt(state.positionM);if(p)state.positionMarker.setLngLat([p.lon,p.lat]);
}
function drawProfile(){const c=$("profile"),ctx=c.getContext("2d"),w=c.clientWidth||320,h=Math.max(40,c.clientHeight||90),dpr=window.devicePixelRatio||1;c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);if(!hasElevations())return;const vals=state.points.map(p=>p.ele),min=Math.min(...vals),max=Math.max(...vals),span=Math.max(1,max-min),xAt=d=>state.totalM?d/state.totalM*w:0,yAt=v=>h-12-(v-min)/span*(h-24);
  ctx.strokeStyle="#56d39b";ctx.lineWidth=2;ctx.beginPath();vals.forEach((v,i)=>{const x=xAt(state.distances[i]),y=yAt(v);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
  const x=xAt(state.positionM);ctx.strokeStyle="#ffbf47";ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle="#ffbf47";ctx.beginPath();ctx.arc(x,yAt(elevationAt(state.positionM)),4,0,Math.PI*2);ctx.fill();
}
function updateRouteUI(){if(!state.points.length)return;$("distance").textContent=fmtKm(state.totalM);const elev=state.points.map(p=>p.ele);let gain=0;for(let i=1;i<elev.length;i++)if(elev[i]>elev[i-1])gain+=elev[i]-elev[i-1];$("ascent").textContent=Math.round(gain)+" m";$("elevation").textContent=Math.round(elev[0])+" m";$("routeStatus").textContent="Gotowa";$("routeInfo").textContent=`${state.routeName||"Trasa GPX"} • ${state.points.length} punktów • ${fmtKm(state.totalM)} • wysokości: ${state.elevationSource}.`;drawProfile();drawMap();}
function updateLive(){if(!state.points.length)return;const p=pointAt(state.positionM),g=gradeAt(state.positionM);$("grade").textContent=g==null?"brak danych":(g>=0?"+":"")+g.toFixed(1).replace(".",",")+"%";if(p&&Number.isFinite(elevationAt(state.positionM)))$("elevation").textContent=Math.round(elevationAt(state.positionM))+" m";$("elapsed").textContent=formatTime(getElapsed());$("profileDistance").textContent=fmtKm(state.positionM);drawProfile();moveMapMarker();if(typeof updateHud==="function")updateHud();}

// IndexedDB stores route points locally; network is only needed for map tiles / missing elevations.
function openDB(){return new Promise((resolve,reject)=>{if(!("indexedDB" in window)){resolve(null);return;}const req=indexedDB.open("elite-train",1);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("routes"))db.createObjectStore("routes",{keyPath:"id"});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function dbRequest(mode,fn){return new Promise((resolve,reject)=>{if(!state.db){resolve(null);return;}const tx=state.db.transaction("routes",mode),store=tx.objectStore("routes"),req=fn(store);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
const routeKey=pts=>pts.map(p=>p.lat.toFixed(5)+","+p.lon.toFixed(5)).join(";");
async function saveRoute(){if(!state.points.length||!state.db)return;const key=routeKey(state.points),same=(await dbRequest("readonly",s=>s.getAll())||[]).find(r=>routeKey(r.points)===key);const id=same?same.id:crypto.randomUUID?crypto.randomUUID():String(Date.now());const route={id,fav:!!same?.fav,name:state.routeName||"Trasa "+new Date().toLocaleString("pl-PL"),points:state.points,totalM:state.totalM,elevationSource:state.elevationSource,savedAt:Date.now()};await dbRequest("readwrite",s=>s.put(route));await refreshSavedRoutes(id);if(typeof afterRouteSaved==="function")afterRouteSaved();}
async function refreshSavedRoutes(selectId=""){const routes=await dbRequest("readonly",s=>s.getAll())||[];const sel=$("savedRoutes");sel.innerHTML='<option value="">Zapisane trasy…</option>';const seen=new Set();routes.sort((a,b)=>b.savedAt-a.savedAt).forEach(r=>{const key=routeKey(r.points);if(seen.has(key)&&r.id!==selectId)return;seen.add(key);const o=document.createElement("option");o.value=r.id;o.textContent=r.name;sel.appendChild(o);});if(selectId)sel.value=selectId;$("deleteRouteBtn").disabled=!sel.value;}
async function loadSavedRoute(id){if(!id)return;const r=await dbRequest("readonly",s=>s.get(id));if(!r)return;state.points=r.points;state.routeName=r.name;state.elevationSource=r.elevationSource||"zapisane dane";state.positionM=0;state.elapsedBase=0;state.lastCommand=null;state.powerLog=[];state.hrLog=[];state.rec=[];state.title="";state.startM=0;state.extraM=0;state.free=false;state.routeTime=null;document.body.classList.remove("paused");$("finishBtn").disabled=true;state.lastHrChartAt=-Infinity;drawPerformanceChart();buildDistances();updateRouteUI();updateLive();$("startBtn").disabled=!state.controlGranted;$("resetBtn").disabled=false;}
async function deleteSavedRoute(){const id=$("savedRoutes").value;if(!id)return;const all=await dbRequest("readonly",s=>s.getAll())||[],target=all.find(r=>r.id===id);if(!target)return;const key=routeKey(target.points);for(const r of all)if(routeKey(r.points)===key)await dbRequest("readwrite",s=>s.delete(r.id));await refreshSavedRoutes();}

function onDisconnected(){if(state.running){pauseRoute();saveRide();}state.controlGranted=false;state.supportedInclinationRange=null;state.ftmsFeatures=null;state.controlMode=null;$("connectionState").textContent="Połączenie przerwane";$("connectBtn").textContent="Połącz ponownie";$("startBtn").disabled=true;$("pauseBtn").disabled=true;}
function waitControlResponse(opcode,timeout=3500){return new Promise((resolve,reject)=>{if(state.cpWaiter)state.cpWaiter.reject(new Error("Przerwano poprzednią komendę FTMS."));const timer=setTimeout(()=>{if(state.cpWaiter?.opcode===opcode){state.cpWaiter=null;reject(new Error("Trenażer nie potwierdził polecenia FTMS."));}},timeout);state.cpWaiter={opcode,resolve:r=>{clearTimeout(timer);state.cpWaiter=null;resolve(r);},reject:e=>{clearTimeout(timer);state.cpWaiter=null;reject(e);}};});}
function onControlResponse(event){const v=event.target.value;if(v.byteLength<3||v.getUint8(0)!==0x80)return;const req=v.getUint8(1),status=v.getUint8(2);if(!state.cpWaiter||state.cpWaiter.opcode!==req)return;if(status===0x01)state.cpWaiter.resolve(status);else state.cpWaiter.reject(new Error(`FTMS: trenażer odrzucił polecenie (status ${status}).`));}
async function sendControl(opcode,payload=[]){
  if(!state.control)throw new Error("Brak charakterystyki sterowania FTMS.");
  const response=waitControlResponse(opcode);
  try{
    const packet=new Uint8Array([opcode,...payload]);
    if(typeof state.control.writeValueWithResponse==="function")await state.control.writeValueWithResponse(packet);
    else await state.control.writeValue(packet);
  }catch(e){if(state.cpWaiter?.opcode===opcode)state.cpWaiter.reject(e);throw e;}
  return await response;
}
async function requestControl(){if(!state.control)return false;await sendControl(0x00);state.controlGranted=true;return true;}
async function connectTrainer(known){
  if(!navigator.bluetooth){alert("Web Bluetooth niedostępny. Otwórz aplikację w Chrome na Androidzie przez HTTPS.");return;}
  try{const device=known?.gatt?known:await navigator.bluetooth.requestDevice({filters:[{services:[FTMS.service]}],optionalServices:[FTMS.service]});state.device=device;device.addEventListener("gattserverdisconnected",onDisconnected);state.server=await device.gatt.connect();state.ftms=await state.server.getPrimaryService(FTMS.service);
    try{state.control=await state.ftms.getCharacteristic(FTMS.fitnessMachineControlPoint);await state.control.startNotifications();state.control.addEventListener("characteristicvaluechanged",onControlResponse);}catch(e){console.warn("FTMS Control Point niedostępny",e);state.control=null;}
    try{state.indoorBike=await state.ftms.getCharacteristic(FTMS.indoorBikeData);await state.indoorBike.startNotifications();state.indoorBike.addEventListener("characteristicvaluechanged",readBikeData);}catch(e){console.warn("Indoor Bike Data niedostępne",e);}
    state.supportedInclinationRange=null;state.ftmsFeatures=null;state.controlMode=null;
    // Fitness Machine Feature contains separate measurement and target-setting bitfields.
    try{
      const featureChar=await state.ftms.getCharacteristic(FTMS.feature);
      const f=await featureChar.readValue();
      if(f.byteLength<8)throw new Error("Fitness Machine Feature ma nieprawidłową długość.");
      const machine=f.getUint32(0,true),targets=f.getUint32(4,true);
      state.ftmsFeatures={machine,targets};
      if(targets&(1<<13))state.controlMode="bike-simulation";
      else if(targets&(1<<1))state.controlMode="inclination";
      console.info("FTMS feature words",state.ftmsFeatures,"selected mode",state.controlMode);
    }catch(e){console.warn("Nie udało się odczytać Fitness Machine Feature",e);}
    if(state.controlMode==="inclination"){
      try{
        const rangeChar=await state.ftms.getCharacteristic(FTMS.supportedInclinationRange);
        const r=await rangeChar.readValue();
        if(r.byteLength>=6){
          const min=r.getInt16(0,true),max=r.getInt16(2,true),step=r.getUint16(4,true);
          if(min<=max&&step>0)state.supportedInclinationRange={min,max,step};
        }
      }catch(e){console.warn("Brak zakresu Supported Inclination Range",e);}
      if(!state.supportedInclinationRange)state.controlMode=null;
    }
    $("connectionState").textContent="Połączono: "+(device.name||"Elite");$("connectBtn").textContent="Połączono";
    const granted=await requestControl();
    const modeLabel=state.controlMode==="bike-simulation"?"symulacja rowerowa FTMS":state.controlMode==="inclination"?"nachylenie FTMS":"brak rozpoznanej komendy nachylenia";
    $("connectionState").textContent+=granted?" • sterowanie przyznane":" • brak sterowania FTMS";
    $("connectionState").textContent+=" • "+modeLabel;
    if(state.supportedInclinationRange)$("connectionState").textContent+=" • zakres "+(state.supportedInclinationRange.min/10)+"…"+(state.supportedInclinationRange.max/10)+"% / krok "+(state.supportedInclinationRange.step/10)+"%";
    $("startBtn").disabled=!state.points.length||!granted||!state.controlMode;rememberDevice("trainer",state.device);
  }catch(e){console.error(e);state.controlGranted=false;if(!known?.gatt)alert("Nie udało się połączyć lub uzyskać sterowania: "+e.message);}
}
function readBikeData(event){
  const d=event.target.value;let i=0;try{const flags=d.getUint16(i,true);i+=2;
    if(!(flags&0x01)){state.lastSpeed=d.getUint16(i,true)/100;i+=2;state.lastSpeedAt=performance.now();}
    if(flags&0x02)i+=2; // Average Speed
    if(flags&0x04){state.lastCadence=d.getUint16(i,true)/2;i+=2;}
    if(flags&0x08)i+=2; // Average Cadence
    if(flags&0x10)i+=3; // Total Distance
    if(flags&0x20)i+=2; // Resistance Level
    if(flags&0x40){state.lastPower=d.getInt16(i,true);i+=2;}
    if(flags&0x80)i+=2; // Average Power
    if(flags&0x100)i+=1; // Expended Energy: total
    if(flags&0x200)i+=2; // Expended Energy: per hour
    if(flags&0x400)i+=2; // Expended Energy: per minute
    if(flags&0x800)i+=1; // Ignore trainer-reported heart rate; use dedicated BLE monitor only.
    if(flags&0x1000)i+=1; // Metabolic Equivalent
    if(flags&0x2000)i+=2; // Elapsed Time
    if(flags&0x4000)i+=2; // Remaining Time
    $("power").textContent=state.lastPower??"—";$("speed").textContent=state.lastSpeed!=null?state.lastSpeed.toFixed(1):"—";$("cadence").textContent=state.lastCadence!=null?Math.round(state.lastCadence):"—";
    updatePowerZoneUI();recordPerformanceSample("power");
    if(state.running&&state.lastSpeed!=null){const now=performance.now(),dt=state.lastPositionAt?(now-state.lastPositionAt)/1000:0;state.lastPositionAt=now;if(dt>0&&dt<3)state.positionM=Math.min(state.free?Infinity:state.totalM,state.positionM+(state.lastSpeed/3.6)*dt);updateLive();}
  }catch(e){console.warn("Nie udało się odczytać Indoor Bike Data",e);}
}
async function setSimulationGrade(grade){
  if(!state.controlGranted)throw new Error("Trenażer nie przyznał sterowania.");
  if(!Number.isFinite(Number(grade)))throw new Error("Nieprawidłowa wartość nachylenia.");
  const requested=Math.max(-10,Math.min(20,Number(grade)));
  if(state.controlMode==="bike-simulation"){
    // FTMS Set Indoor Bike Simulation Parameters (0x11):
    // wind speed SINT16 0.001 m/s; grade SINT16 0.01%;
    // rolling resistance UINT8 0.0001; wind resistance UINT8 0.01.
    const packet=new ArrayBuffer(6),dv=new DataView(packet);
    const gradeValue=Math.round(requested*100);
    dv.setInt16(0,0,true);       // no head/tail wind
    dv.setInt16(2,gradeValue,true);
    dv.setUint8(4,40);           // Crr = 0.0040
    dv.setUint8(5,51);           // Cw = 0.51
    await sendControl(0x11,[...new Uint8Array(packet)]);
    return gradeValue/100;
  }
  if(state.controlMode==="inclination"){
    const range=state.supportedInclinationRange;
    if(!range)throw new Error("Brak prawidłowego zakresu nachylenia FTMS.");
    let value=Math.max(range.min,Math.min(range.max,Math.round(requested*10)));
    // Align to the exact increment advertised by the trainer.
    value=range.min+Math.round((value-range.min)/range.step)*range.step;
    value=Math.max(range.min,Math.min(range.max,value));
    const payload=new Uint8Array(2);new DataView(payload.buffer).setInt16(0,value,true);
    await sendControl(0x03,[payload[0],payload[1]]);
    return value/10;
  }
  throw new Error("Trenażer nie zgłosił obsługi symulacji nachylenia FTMS.");
}
let commandBusy=false;
async function controlTick(){if(!state.running||commandBusy||!state.controlGranted||!hasElevations())return;const look=LOOKAHEAD_METERS[Number($("smoothing").value)]||0;const future=gradeAt(Math.min(state.totalM,state.positionM+look));if(future==null)return;const difficulty=Number($("difficulty").value)/100;const requested=Math.max(-10,Math.min(20,future*difficulty));const range=state.supportedInclinationRange||{min:-100,max:200};const target=Math.max(range.min,Math.min(range.max,Math.round(requested*10)))/10;const now=Date.now();if(state.lastCommand!==null&&Math.abs(target-state.lastCommand)<0.35&&now-state.lastCommandAt<2500)return;commandBusy=true;try{state.lastCommand=await setSimulationGrade(requested);state.lastCommandAt=now;state.lastControlError="";}catch(e){state.lastControlError=e.message;$("connectionState").textContent="Połączono • błąd sterowania: "+e.message;console.warn("FTMS command failed",e);}finally{commandBusy=false;}}
function lockRoutes(on){$("gpxInput").disabled=on;$("savedRoutes").disabled=on;$("deleteRouteBtn").disabled=on||!$("savedRoutes").value;}
const RESUME_MS=3600000;
function startRoute(){if(state.running||!state.points.length)return;if(state.rec.length&&Date.now()-state.rec[state.rec.length-1].ts>RESUME_MS){alert("Minęła ponad godzina od przerwania. Tego treningu nie można wznowić — zakończ go, aby pobrać podsumowanie.");return;}if(!hasElevations()){alert("Trasa nie ma kompletnych danych wysokości. Nie uruchamiam symulacji nachylenia.");return;}if(!state.controlGranted){alert("Najpierw połącz trenażer i uzyskaj zgodę na sterowanie.");return;}if(!state.controlMode){alert("Trenażer nie zgłosił obsługi komendy symulacji nachylenia FTMS. Nie uruchamiam sterowania w ciemno.");return;}state.running=true;document.body.classList.remove("paused");lockRoutes(true);state.followMap=true;state.lastFollowPanAt=0;updateFollowButton();const startPoint=pointAt(state.positionM);if(startPoint)state.map?.easeTo({center:[startPoint.lon,startPoint.lat],zoom:Math.max(state.map.getZoom(),15),bearing:routeBearing(state.positionM),duration:0});state.startedAt=Date.now();state.lastPositionAt=performance.now();$("startBtn").disabled=true;$("pauseBtn").disabled=false;$("resetBtn").disabled=false;recordPerformanceSample("power");drawPerformanceChart();state.timer=setInterval(()=>{updateLive();recordSecond();controlTick();if(!state.free&&state.positionM>=state.totalM){pauseRoute();saveRide();routeEnd();}},1000);state.hrTimer=setInterval(()=>recordPerformanceSample("hr"),2000);}
function pauseRoute(){if(!state.running)return;recordPerformanceSample("power");recordPerformanceSample("hr");state.elapsedBase=getElapsed();state.running=false;state.startedAt=null;document.body.classList.add("paused");lockRoutes(false);clearInterval(state.timer);clearInterval(state.hrTimer);state.hrTimer=null;$("startBtn").disabled=false;$("pauseBtn").disabled=true;drawPerformanceChart();}
function resetRoute(){if(state.rec.length&&!confirm("Zacząć od początku? Obecny trening zostanie w historii."))return;pauseRoute();saveRide();state.positionM=0;state.elapsedBase=0;state.lastCommand=null;state.lastPositionAt=0;state.powerLog=[];state.hrLog=[];state.rec=[];state.title="";state.startM=0;state.extraM=0;state.free=false;state.routeTime=null;document.body.classList.remove("paused");$("finishBtn").disabled=true;state.lastHrChartAt=-Infinity;updateLive();drawPerformanceChart();$("startBtn").disabled=!state.points.length||!state.controlGranted;}

$("connectBtn").addEventListener("click",connectTrainer);$("connectHrBtn").addEventListener("click",connectHeartRate);$("fullscreenBtn").addEventListener("click",toggleRideMode);
$("gpxInput").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{$("routeStatus").textContent="Wczytywanie…";state.routeName=file.name;state.points=parseGPX(await file.text());buildDistances();interpolateSmallGaps();state.elevationSource="GPX";if(!hasElevations()){ $("routeInfo").textContent="Brak pełnych wysokości w GPX — pobieranie wysokości z modelu terenu…";await fetchElevations();}if(!hasElevations())throw new Error("Nie udało się uzyskać wysokości dla każdego punktu. Nie będę zgadywać profilu podjazdów.");const smooth=smoothElevations();state.points.forEach((p,i)=>p.ele=smooth[i]);state.positionM=0;state.elapsedBase=0;state.lastCommand=null;state.powerLog=[];state.hrLog=[];state.rec=[];state.title="";state.startM=0;state.extraM=0;state.free=false;state.routeTime=null;document.body.classList.remove("paused");$("finishBtn").disabled=true;state.lastHrChartAt=-Infinity;drawPerformanceChart();updateRouteUI();updateLive();$("startBtn").disabled=!state.controlGranted;$("resetBtn").disabled=false;await saveRoute();}catch(err){console.error(err);$("routeStatus").textContent="Błąd";alert("Błąd GPX: "+err.message);}finally{e.target.value="";}});
$("savedRoutes").addEventListener("change",async e=>{await loadSavedRoute(e.target.value);$("deleteRouteBtn").disabled=!e.target.value;});$("deleteRouteBtn").addEventListener("click",deleteSavedRoute);
$("startBtn").addEventListener("click",startRoute);$("pauseBtn").addEventListener("click",pauseRoute);$("resetBtn").addEventListener("click",resetRoute);
$("ftpInput").addEventListener("input",()=>$("ftpStatus").textContent="Niezapisane. Naciśnij „Zapisz FTP”.");$("saveFtpBtn").addEventListener("click",updateFTP);$("ftpInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();updateFTP();}});
$("difficulty").addEventListener("input",e=>$("difficultyValue").textContent=e.target.value+"%");$("smoothing").addEventListener("input",e=>$("smoothingValue").textContent=LOOKAHEAD_METERS[Number(e.target.value)]+" m");
window.addEventListener("resize",()=>{if(state.points.length)drawProfile();drawPerformanceChart();if(state.map)setTimeout(()=>state.map.resize(),100);});
(async()=>{initMap();try{state.db=await openDB();await refreshSavedRoutes();}catch(e){console.warn("Lokalna baza tras niedostępna",e);$("routeInfo").textContent="Pamięć tras niedostępna w tej przeglądarce; możesz nadal importować GPX.";}if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}).then(reg=>reg.update()).catch(console.warn);if(!navigator.bluetooth)$("connectionState").textContent="Bluetooth wymaga Chrome na Androidzie";updateHeartRateUI();const savedFTP=Number(localStorage.getItem("eliteTrainFTP"));if(Number.isFinite(savedFTP)&&savedFTP>=50&&savedFTP<=1000){state.ftp=savedFTP;$("ftpInput").value=String(savedFTP);$("ftpStatus").textContent=`FTP ${savedFTP} W • strefy przeliczone`;}updatePowerZoneUI();updateRideModeButton();drawPerformanceChart();})();

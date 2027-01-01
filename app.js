/* ELITE TRAIN v0.2 — GPX + MapLibre/OSM + FTMS + local route library.
 * Trainer commands must be validated on the user's actual Direto XR-T before training.
 */
const $ = id => document.getElementById(id);
const state = {
  points: [], distances: [], totalM: 0, positionM: 0, running: false,
  device: null, server: null, ftms: null, control: null, indoorBike: null,
  lastCommand: null, lastCommandAt: 0, lastSpeed: null, lastPower: null, lastCadence: null,
  lastSpeedAt: 0, lastPositionAt: 0, startedAt: null, elapsedBase: 0, timer: null,
  controlGranted: false, supportedInclinationRange: null, ftmsFeatures: null, controlMode: null, hrDevice: null, hrServer: null, hrCharacteristic: null, hrBpm: null, map: null, positionMarker: null, followMap: true, 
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
  const pts=nodes.map(n=>{const ele=n.querySelector("ele");const v=ele?.textContent.trim()?Number(ele.textContent):null;return {lat:Number(n.getAttribute("lat")),lon:Number(n.getAttribute("lon")),ele:Number.isFinite(v)?v:null};});
  if(nodes.some(n=>!n.getAttribute("lat").trim()||!n.getAttribute("lon").trim())||pts.some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180))throw new Error("Plik zawiera nieprawidłowe współrzędne.");
  if(!pts.some(p=>haversine(pts[0],p)>0))throw new Error("Trasa ma zerową długość.");
  return pts;
}
function buildDistances(route=state){
  route.distances=[0];route.totalM=0;
  for(let i=1;i<route.points.length;i++){
    route.totalM+=haversine(route.points[i-1],route.points[i]);
    route.distances.push(route.totalM);
  }
}
function hasElevations(route=state){return route.points.length>1&&route.points.every(p=>Number.isFinite(p.ele));}
async function fetchElevations(route){
  const missing=route.points.filter(p=>!Number.isFinite(p.ele));
  for(let i=0;i<missing.length;i+=100){
    const chunk=missing.slice(i,i+100),url=new URL("https://api.open-meteo.com/v1/elevation");
    url.searchParams.set("latitude",chunk.map(p=>p.lat).join(","));
    url.searchParams.set("longitude",chunk.map(p=>p.lon).join(","));
    let res;
    try{res=await fetch(url,{signal:AbortSignal.timeout(20000)});}
    catch(e){throw new Error("Nie można pobrać wysokości z Open-Meteo. Sprawdź połączenie lub wybierz GPX z wysokościami.");}
    if(!res.ok)throw new Error("Usługa wysokości terenu nie odpowiedziała (HTTP "+res.status+").");
    const data=await res.json();
    if(!Array.isArray(data.elevation)||data.elevation.length!==chunk.length||data.elevation.some(v=>!Number.isFinite(v)))
      throw new Error("Niepełne dane wysokości z modelu terenu.");
    chunk.forEach((p,j)=>p.ele=data.elevation[j]);
  }
  route.elevationSource="model terenu (Open-Meteo)";
}
function interpolateSmallGaps({points,distances}){
  let a=-1;
  for(let b=0;b<points.length;b++){
    if(!Number.isFinite(points[b].ele))continue;
    if(a>=0&&b-a<=6)for(let i=a+1;i<b;i++){
      const t=(distances[i]-distances[a])/(distances[b]-distances[a]||1);
      points[i].ele=points[a].ele+(points[b].ele-points[a].ele)*t;
    }
    a=b;
  }
}
function smoothElevations({points,distances}){
  // Mediana z okna 15 m, bez ponownego przeglądania całej trasy dla każdego punktu.
  const raw=points.map(p=>p.ele);
  return raw.map((_,i)=>{
    const vals=[];
    for(let j=lowerBound(distances,distances[i]-7.5);j<raw.length&&distances[j]<=distances[i]+7.5;j++)vals.push(raw[j]);
    vals.sort((a,b)=>a-b);
    return vals[Math.floor(vals.length/2)];
  });
}
function lowerBound(a,x){let l=0,r=a.length-1;while(l<r){const m=(l+r)>>1;if(a[m]<x)l=m+1;else r=m;}return l;}
function elevationAt(distance){distance=Math.min(distance,state.totalM);if(!state.points.length)return null;const i=lowerBound(state.distances,distance),a=Math.max(0,i-1),b=Math.min(state.points.length-1,i);if(a===b)return state.points[a].ele;const span=state.distances[b]-state.distances[a]||1,t=(distance-state.distances[a])/span;return state.points[a].ele+(state.points[b].ele-state.points[a].ele)*t;}
function pointAt(distance){distance=Math.min(distance,state.totalM);if(!state.points.length)return null;const i=lowerBound(state.distances,distance),a=Math.max(0,i-1),b=Math.min(state.points.length-1,i);if(a===b)return state.points[a];const span=state.distances[b]-state.distances[a]||1,t=(distance-state.distances[a])/span;return {lat:state.points[a].lat+(state.points[b].lat-state.points[a].lat)*t,lon:state.points[a].lon+(state.points[b].lon-state.points[a].lon)*t,ele:state.points[a].ele+(state.points[b].ele-state.points[a].ele)*t};}
function gradeAt(distance){if(state.free)return 0;if(!hasElevations())return null;const a=Math.max(0,distance-12),b=Math.min(state.totalM,distance+12),run=b-a;if(run<5)return 0;const g=100*(elevationAt(b)-elevationAt(a))/run;return Math.max(-25,Math.min(25,g));}
function routeLabel(name){return String(name||"").replace(/\.gpx(?:\.bin)?$/i,"").replace(/_+/g," ").trim()||"Trasa";}
function fmtKm(m){return (m/1000).toFixed(1).replace(".",",")+" km";}
function formatTime(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(Math.floor(s%60)).padStart(2,"0");}
function getElapsed(){return state.elapsedBase+(state.running&&state.startedAt?(Date.now()-state.startedAt)/1000:0);}

function routeBearing(distance){
  if(state.roam){const d=Math.min(distance,state.totalM-0.01);return roadBearing(pointAt(d),pointAt(d+1));}
  distance=Math.min(distance,state.totalM);
  const a=pointAt(Math.max(0,distance-5)),b=pointAt(Math.min(state.totalM,distance+25));if(!a||!b)return 0;
  const r=x=>x*Math.PI/180,y=Math.sin(r(b.lon-a.lon))*Math.cos(r(b.lat)),x=Math.cos(r(a.lat))*Math.sin(r(b.lat))-Math.sin(r(a.lat))*Math.cos(r(b.lat))*Math.cos(r(b.lon-a.lon));
  return (Math.atan2(y,x)*180/Math.PI+360)%360;
}
function updateFollowButton(){
  const b=$("followMapBtn");if(!b)return;
  b.textContent=state.followMap?"Śledzenie: ON":"Wróć do pozycji";
  b.classList.toggle("follow-active",state.followMap);
}
function updateHeartRateUI(){
  const connected=state.simulating||!!(state.hrDevice?.gatt?.connected&&state.hrCharacteristic);
  $("heartRate").textContent=connected&&state.hrBpm!=null?String(state.hrBpm):"—";
  if(state.simulating)return;
  const status=$("hrStatus");
  if(status){
    status.textContent=connected?`Połączony: ${state.hrDevice.name||"pulsometr BLE"}`:"Pulsometr rozłączony";
    status.classList.remove("searching");
    status.classList.toggle("connected",connected);
    status.classList.toggle("disconnected",!connected);
  }

}
async function connectHeartRate(known){
  if(state.simulating)return;
  if(!navigator.bluetooth){alert("Bluetooth niedostępny. Otwórz aplikację w Chrome na Androidzie przez HTTPS.");return;}
  $("hrStatus").textContent="Wyszukiwanie pulsometru…";
  $("hrStatus").className="hr-status searching";
  try{
    // Urządzenie musi udostępniać standardowy Bluetooth LE Heart Rate Service.
    const device=known?.gatt?known:await navigator.bluetooth.requestDevice({filters:[{services:[HEART_RATE.service]}],optionalServices:["battery_service"]});
    if(state.hrDevice?.gatt?.connected){try{state.hrDevice.gatt.disconnect();}catch(_){}}
    state.hrDevice=device;state.hrSampleAt=null;
    device.addEventListener("gattserverdisconnected",()=>{
      if(device!==state.hrDevice)return;
      state.hrSampleAt=null;state.hrCharacteristic=null;state.hrBpm=null;state.hrUpdatedAt=null;state.hrServer=null;updateHeartRateUI();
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
  if(state.simulating)return;
  const d=event.target.value;
  if(d.byteLength<2)return;
  const flags=d.getUint8(0);
  state.hrBpm=(flags&0x01)?d.getUint16(1,true):d.getUint8(1);
  state.hrUpdatedAt=getElapsed();state.hrSampleAt=performance.now();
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
  try{preferences.setItem("eliteTrainFTP",String(state.ftp));}catch(e){stored=false;console.warn("Nie można zapisać FTP",e);}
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
    const connected=state.simulating||!!(state.hrDevice?.gatt?.connected&&state.hrCharacteristic);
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
  const connected=state.simulating||!!(state.hrDevice?.gatt?.connected&&state.hrCharacteristic);
  const mean=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
  const avgPower=mean(state.powerLog.filter(Boolean).map(c=>c.sum/c.n)),avgHr=mean(state.hrLog.map(h=>h.hr).filter(Number.isFinite));
  $("chartPowerValue").textContent=avgPower===null?"śr. — W":`śr. ${avgPower} W`;
  $("chartHeartValue").textContent=avgHr===null?"śr. — bpm":`śr. ${avgHr} bpm`;
  updatePowerZoneUI();
  const left=32,right=w-32,top=10,bottom=h-21,plotW=Math.max(1,right-left),plotH=Math.max(1,bottom-top);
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
  ctx.font="10px system-ui";ctx.textBaseline="middle";
  for(let i=0;i<=2;i++){
    const y=top+plotH*i/2;
    ctx.fillStyle="#9aabb8";ctx.textAlign="right";ctx.fillText(String(Math.round(maxPower*(1-i/2))),left-4,y);
    ctx.fillStyle="#ff8292";ctx.textAlign="left";ctx.fillText(String(Math.round(hrMax-(hrMax-hrMin)*i/2)),right+4,y);
  }
  // Oś czasu w minutach, na końcu dokładny czas jazdy.
  ctx.fillStyle="#9aabb8";ctx.textBaseline="top";ctx.textAlign="center";
  const minutes=domain/60,tick=[1,2,5,10,15,20,30,60].find(m=>minutes/m<=7)||120;
  for(let m=Math.ceil(start/60/tick)*tick;m*60<=start+domain;m+=tick){const x=xAt(m*60);if(x<right-54)ctx.fillText(String(m)+"′",x,bottom+4);}
  ctx.textAlign="right";ctx.fillText(formatTime(start+domain),right,bottom+4);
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
function drawProfile(){const c=$("profile"),ctx=c.getContext("2d"),w=c.clientWidth||320,h=Math.max(40,c.clientHeight||90),dpr=window.devicePixelRatio||1;c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);if(!hasElevations())return;const vals=state.points.map(p=>p.ele),min=vals.reduce((a,b)=>Math.min(a,b)),max=vals.reduce((a,b)=>Math.max(a,b)),span=Math.max(1,max-min),xAt=d=>state.totalM?d/state.totalM*w:0,yAt=v=>h-12-(v-min)/span*(h-24);
  ctx.strokeStyle="#56d39b";ctx.lineWidth=2;ctx.beginPath();vals.forEach((v,i)=>{const x=xAt(state.distances[i]),y=yAt(v);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
  const x=xAt(state.positionM);ctx.strokeStyle="#ffbf47";ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle="#ffbf47";ctx.beginPath();ctx.arc(x,yAt(elevationAt(state.positionM)),4,0,Math.PI*2);ctx.fill();
}
function updateRouteUI(){if(!state.points.length)return;$("distance").textContent=fmtKm(state.totalM);const elev=state.points.map(p=>p.ele);let gain=0;for(let i=1;i<elev.length;i++)if(elev[i]>elev[i-1])gain+=elev[i]-elev[i-1];$("ascent").textContent=Math.round(gain)+" m";$("elevation").textContent=Math.round(elev[0])+" m";$("routeStatus").textContent="Gotowa";$("routeInfo").textContent=`${state.routeName||"Trasa GPX"} • ${state.points.length} punktów • ${fmtKm(state.totalM)} • wysokości: ${state.elevationSource}.`;drawProfile();drawMap();}
function updateLive(){if(state.roam)roadTick();if(state.free){updateHudTop();renderTrainer();return;}if(!state.points.length)return;const p=pointAt(state.positionM),g=gradeAt(state.positionM);$("grade").textContent=g==null?"brak danych":(g>=0?"+":"")+g.toFixed(1).replace(".",",")+"%";if(p&&Number.isFinite(elevationAt(state.positionM)))$("elevation").textContent=Math.round(elevationAt(state.positionM))+" m";$("elapsed").textContent=formatTime(getElapsed());$("profileDistance").textContent=fmtKm(state.positionM);drawProfile();moveMapMarker();if(typeof updateHud==="function")updateHud();}

// IndexedDB stores route points locally; network is only needed for map tiles / missing elevations.
function openDB(){return new Promise((resolve,reject)=>{if(!("indexedDB" in window)){resolve(null);return;}const req=indexedDB.open(DEMO?"elite-train-demo":"elite-train",1);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("routes"))db.createObjectStore("routes",{keyPath:"id"});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function dbRequest(mode,fn){return new Promise((resolve,reject)=>{if(!state.db){reject(new Error("Brak dostępu do bazy tras."));return;}const tx=state.db.transaction("routes",mode),store=tx.objectStore("routes"),req=fn(store);tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error);});}
const routeKey=pts=>pts.map(p=>p.lat.toFixed(5)+","+p.lon.toFixed(5)).join(";");
async function saveRoute(route){
  await appReady;
  if(!state.db){$("savedRoutes").value="";return;}
  const key=routeKey(route.points);
  const same=(await dbRequest("readonly",s=>s.getAll())).find(r=>routeKey(r.points)===key);
  const id=same?.id??crypto.randomUUID?.()??String(Date.now());
  const {name,points,totalM,elevationSource}=route;
  await dbRequest("readwrite",s=>s.put({id,name,points,totalM,elevationSource,fav:!!same?.fav,savedAt:Date.now()}));
  await refreshSavedRoutes(id);
}
async function refreshSavedRoutes(selectId=""){const routes=await dbRequest("readonly",s=>s.getAll())||[];const sel=$("savedRoutes");sel.innerHTML='<option value="">Zapisane trasy…</option>';const seen=new Set();routes.sort((a,b)=>b.savedAt-a.savedAt).forEach(r=>{const key=routeKey(r.points);if(seen.has(key)&&r.id!==selectId)return;seen.add(key);const o=document.createElement("option");o.value=r.id;o.textContent=routeLabel(r.name);sel.appendChild(o);});if(selectId)sel.value=selectId;$("deleteRouteBtn").disabled=!sel.value;}
function selectRoute(route){
  releaseRideMap();cancelWait();
  if(route.roam){$("difficulty").value="100";$("difficultyValue").textContent="100%";}
  clearRoad();state.roam=route.roam||null;
  Object.assign(state,{trainer:null,lastControlError:"",points:route.points,routeName:route.name,elevationSource:route.elevationSource||"zapisane dane",
    positionM:0,lapStarted:0,elapsedBase:0,lastCommand:null,powerLog:[],hrLog:[],rec:[],title:"",startM:0,extraM:0,
    free:false,routeTime:null,done:null,lastHrChartAt:-Infinity});
  document.body.classList.remove("paused");$("finishBtn").disabled=true;
  buildDistances();drawPerformanceChart();updateRouteUI();updateLive();
  $("startBtn").disabled=!state.controlGranted||!state.controlMode;$("resetBtn").disabled=false;
}
async function loadSavedRoute(id){
  if(!id)return;
  const route=await dbRequest("readonly",s=>s.get(id));
  if(!route)throw new Error("Nie znaleziono trasy.");
  buildDistances(route);repairGpxSpikes(route);
  await bindPack(id,route.points);$("savedRoutes").value=id;selectRoute(route);
}
async function deleteSavedRoute(){const id=$("savedRoutes").value;if(!id)return;const all=await dbRequest("readonly",s=>s.getAll())||[],target=all.find(r=>r.id===id);if(!target)return;const key=routeKey(target.points);for(const r of all)if(routeKey(r.points)===key){await dbRequest("readwrite",s=>s.delete(r.id));await packTx("readwrite",s=>s.delete(r.id)).catch(console.warn);}await refreshSavedRoutes();}

function onDisconnected(event){if(event?.target&&event.target!==state.device)return;cancelWait();state.controlGranted=false;if(state.running&&!state.simulating){pauseRoute();saveRide();}state.controlGranted=false;state.ranges={};state.supportedInclinationRange=null;state.ftmsFeatures=null;state.controlMode=null;$("connectionState").textContent="Połączenie przerwane";if(!state.simulating){$("startBtn").disabled=true;$("pauseBtn").disabled=true;}}
function waitControlResponse(opcode,timeout=3500){return new Promise((resolve,reject)=>{if(state.cpWaiter)state.cpWaiter.reject(new Error("Przerwano poprzednią komendę FTMS."));const timer=setTimeout(()=>{if(state.cpWaiter?.opcode===opcode){state.cpWaiter=null;reject(new Error("Trenażer nie potwierdził polecenia FTMS."));}},timeout);state.cpWaiter={opcode,resolve:r=>{clearTimeout(timer);state.cpWaiter=null;resolve(r);},reject:e=>{clearTimeout(timer);state.cpWaiter=null;reject(e);}};});}
function onControlResponse(event){const v=event.target.value;if(v.byteLength<3||v.getUint8(0)!==0x80)return;const req=v.getUint8(1),status=v.getUint8(2);if(!state.cpWaiter||state.cpWaiter.opcode!==req)return;if(status===0x01)state.cpWaiter.resolve(status);else state.cpWaiter.reject(new Error(`FTMS: trenażer odrzucił polecenie (status ${status}).`));}
async function sendControl(opcode,payload=[]){
  if(state.simulating)throw Error("Symulacja bez sterowania FTMS");
  if(!state.control)throw new Error("Brak charakterystyki sterowania FTMS.");
  const response=waitControlResponse(opcode);
  response.catch(()=>{}); // timeout może upłynąć przed zakończeniem zapisu BLE
  try{
    const packet=new Uint8Array([opcode,...payload]);
    if(typeof state.control.writeValueWithResponse==="function")await state.control.writeValueWithResponse(packet);
    else await state.control.writeValue(packet);
  }catch(e){if(state.cpWaiter?.opcode===opcode)state.cpWaiter.reject(e);await response.catch(()=>{});throw e;}
  return await response;
}
async function requestControl(){if(!state.control)return false;await sendControl(0x00);state.controlGranted=true;return true;}
async function connectTrainer(known){
  if(state.simulating)return;
  if(!navigator.bluetooth){alert("Web Bluetooth niedostępny. Otwórz aplikację w Chrome na Androidzie przez HTTPS.");return;}
  try{const device=known?.gatt?known:await navigator.bluetooth.requestDevice({filters:[{services:[FTMS.service]}],optionalServices:[FTMS.service]});state.device=device;state.sensorAt=null;state.powerAt=state.cadenceAt=-Infinity;state.controlGranted=false;device.addEventListener("gattserverdisconnected",onDisconnected);state.server=await device.gatt.connect();state.ftms=await state.server.getPrimaryService(FTMS.service);
    try{state.control=await state.ftms.getCharacteristic(FTMS.fitnessMachineControlPoint);await state.control.startNotifications();state.control.addEventListener("characteristicvaluechanged",onControlResponse);}catch(e){console.warn("FTMS Control Point niedostępny",e);state.control=null;}
    try{state.indoorBike=await state.ftms.getCharacteristic(FTMS.indoorBikeData);await state.indoorBike.startNotifications();state.indoorBike.addEventListener("characteristicvaluechanged",readBikeData);}catch(e){console.warn("Indoor Bike Data niedostępne",e);}
    state.ranges={};state.supportedInclinationRange=null;state.ftmsFeatures=null;state.controlMode=null;
    // Fitness Machine Feature contains separate measurement and target-setting bitfields.
    try{
      const featureChar=await state.ftms.getCharacteristic(FTMS.feature);
      const f=await featureChar.readValue();
      if(f.byteLength<8)throw new Error("Fitness Machine Feature ma nieprawidłową długość.");
      const machine=f.getUint32(0,true),targets=f.getUint32(4,true);
      state.ftmsFeatures={machine,targets};state.ranges=await readTargetRanges(state.ftms,targets);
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
    $("connectionState").textContent="Połączono: "+(device.name||"Elite");
    const granted=await requestControl();
    const modeLabel=state.controlMode==="bike-simulation"?"symulacja rowerowa FTMS":state.controlMode==="inclination"?"nachylenie FTMS":"brak rozpoznanej komendy nachylenia";
    $("connectionState").textContent+=granted?" • sterowanie przyznane":" • brak sterowania FTMS";
    $("connectionState").textContent+=" • "+modeLabel;
    if(state.supportedInclinationRange)$("connectionState").textContent+=" • zakres "+(state.supportedInclinationRange.min/10)+"…"+(state.supportedInclinationRange.max/10)+"% / krok "+(state.supportedInclinationRange.step/10)+"%";
    if(!state.simulating)$("startBtn").disabled=!granted||(!state.free&&(!state.points.length||!state.controlMode));rememberDevice("trainer",state.device);
  }catch(e){console.error(e);state.controlGranted=false;if(!known?.gatt)alert("Nie udało się połączyć lub uzyskać sterowania: "+e.message);}
}
function readBikeData(event){
  if(state.simulating)return;
  const d=event.target.value;let i=0;try{const flags=d.getUint16(i,true);i+=2;
    if(!(flags&0x01)){state.sensorSpeed=d.getUint16(i,true)/100;i+=2;state.sensorAt=state.lastSpeedAt=performance.now();}
    if(flags&0x02)i+=2; // Average Speed
    if(flags&0x04){state.cadenceAt=performance.now();state.lastCadence=d.getUint16(i,true)/2;i+=2;}
    if(flags&0x08)i+=2; // Average Cadence
    if(flags&0x10)i+=3; // Total Distance
    if(flags&0x20)i+=2; // Resistance Level
    if(flags&0x40){state.powerAt=performance.now();state.lastPower=d.getInt16(i,true);i+=2;}
    // Pozostałe pola ramki nie są potrzebne. Tętno pochodzi z osobnego czujnika.
    consumeBikeFrame(performance.now(),!(flags&1));
    $("power").textContent=state.lastPower??"—";$("speed").textContent=state.lastSpeed!=null?state.lastSpeed.toFixed(1).replace(".",","):"—";$("cadence").textContent=state.lastCadence!=null?Math.round(state.lastCadence):"—";
    if(state.waiting&&((flags&4)?state.lastCadence>0:(flags&64)&&state.lastPower>0))beginPedaling();
    updatePowerZoneUI();recordPerformanceSample("power");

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
async function controlTick(){if(state.simulating)return;if(state.free)return trainerTick();if(!state.running||commandBusy||!state.controlGranted||!hasElevations())return;const look=LOOKAHEAD_METERS[Number($("smoothing").value)]||0;const future=gradeAt(Math.min(state.totalM,state.positionM+look));if(future==null)return;const difficulty=Number($("difficulty").value)/100;const requested=Math.max(-10,Math.min(20,future*difficulty));const range=state.supportedInclinationRange||{min:-100,max:200};const target=Math.max(range.min,Math.min(range.max,Math.round(requested*10)))/10;const now=Date.now();if(state.lastCommand!==null&&Math.abs(target-state.lastCommand)<0.35&&now-state.lastCommandAt<2500)return;commandBusy=true;try{const applied=await setSimulationGrade(requested);if(state.free)return;state.lastCommand=applied;state.lastCommandAt=now;state.lastControlError="";}catch(e){state.lastControlError=e.message;$("connectionState").textContent="Połączono • błąd sterowania: "+e.message;console.warn("FTMS command failed",e);}finally{commandBusy=false;}}
function lockRoutes(on){$("gpxInput").disabled=on;$("savedRoutes").disabled=on;$("deleteRouteBtn").disabled=on||!$("savedRoutes").value;}
const RESUME_MS=3600000;
function startRoute(){if(state.roam&&!canResumeRoad())return;if(state.running||(!state.free&&!state.points.length))return;if(state.free){try{checkTrainer(state.trainer);}catch(e){alert(e.message);return;}state.lastCommand=null;state.lastControlError="";}if(state.rec.length&&Date.now()-state.rec[state.rec.length-1].ts>RESUME_MS){alert("Minęła ponad godzina od przerwania. Tego treningu nie można wznowić — zakończ go, aby pobrać podsumowanie.");return;}if(!state.simulating&&!state.free&&!hasElevations()){alert("Trasa nie ma kompletnych danych wysokości. Nie uruchamiam symulacji nachylenia.");return;}if(!state.simulating&&!state.controlGranted){alert("Najpierw połącz trenażer i uzyskaj zgodę na sterowanie.");return;}if(!state.simulating&&!state.free&&!state.controlMode){alert("Trenażer nie zgłosił obsługi komendy symulacji nachylenia FTMS. Nie uruchamiam sterowania w ciemno.");return;}const prepared=state.waiting;cancelWait();
  state.running=true;quickPause.hidden=false;document.body.classList.remove("paused");lockRoutes(true);
  if(!prepared){state.followMap=true;updateFollowButton();if(!state.free)followPosition(state.positionM,true);}
  state.motionV=0;state.startedAt=Date.now();state.lastPositionAt=performance.now();if(state.simulating)startSimFrames();$("startBtn").disabled=true;$("pauseBtn").disabled=false;$("resetBtn").disabled=false;recordPerformanceSample("power");drawPerformanceChart();if(state.free)trainerTick();state.timer=setInterval(()=>{updateLive();recordSecond();if(!state.roam&&!state.free&&state.positionM>=state.totalM){pauseRoute();if(state.simulating)showSimPanel();else routeEnd();}else controlTick();},1000);state.hrTimer=setInterval(()=>recordPerformanceSample("hr"),2000);}
function pauseRoute(){if(!state.running)return;recordPerformanceSample("power");recordPerformanceSample("hr");state.elapsedBase=getElapsed();state.running=false;quickPause.hidden=true;if(state.simulating)stopSimFrames();else easeOff();if(state.free)renderTrainer();wakeLock?.release().catch(()=>{});state.startedAt=null;document.body.classList.add("paused");lockRoutes(false);clearInterval(state.timer);clearInterval(state.hrTimer);state.hrTimer=null;$("startBtn").disabled=false;$("pauseBtn").disabled=true;drawPerformanceChart();}
function resetRoute(){if(state.roam)return;if(state.rec.length&&!confirm("Zacząć od początku? Obecny trening zostanie w historii."))return;pauseRoute();saveRide();state.positionM=0;state.lapStarted=0;hudPoints=null;state.elapsedBase=0;state.lastCommand=null;state.lastPositionAt=0;state.powerLog=[];state.hrLog=[];state.rec=[];state.title="";state.startM=0;state.extraM=0;state.free=false;state.routeTime=null;document.body.classList.remove("paused");$("finishBtn").disabled=true;state.lastHrChartAt=-Infinity;updateLive();drawPerformanceChart();$("startBtn").disabled=!state.points.length||!state.controlGranted;}

$("connectBtn").addEventListener("click",connectTrainer);$("connectHrBtn").addEventListener("click",connectHeartRate);$("fullscreenBtn").addEventListener("click",toggleRideMode);
$("gpxInput").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  home.inert=true;
  try{
    // Błąd importu nie może podmienić punktów w przerwanym treningu.
    $("routeStatus").textContent="Wczytywanie…";
    const route={name:routeLabel(file.name),points:parseGPX(await file.text()),elevationSource:"GPX"};
    buildDistances(route);interpolateSmallGaps(route);
    if(!hasElevations(route)){
      $("routeInfo").textContent="Brak pełnych wysokości w GPX — pobieranie wysokości z modelu terenu…";
      await fetchElevations(route);
    }
    repairGpxSpikes(route);
    const smooth=smoothElevations(route);
    route.points.forEach((p,i)=>p.ele=smooth[i]);
    await saveRoute(route);await bindPack($("savedRoutes").value,route.points);selectRoute(route);afterRouteSaved();
  }catch(err){
    $("routeStatus").textContent="Błąd";$("routeInfo").textContent="Błąd GPX: "+err.message;
    alert($("routeInfo").textContent);
  }finally{e.target.value="";home.inert=false;}
});
$("savedRoutes").addEventListener("change",async e=>{await loadSavedRoute(e.target.value);$("deleteRouteBtn").disabled=!e.target.value;});$("deleteRouteBtn").addEventListener("click",deleteSavedRoute);
$("startBtn").addEventListener("click",startRoute);$("pauseBtn").addEventListener("click",pauseRoute);$("resetBtn").addEventListener("click",resetRoute);
$("ftpInput").addEventListener("input",()=>$("ftpStatus").textContent="Niezapisane. Naciśnij „Zapisz FTP”.");$("saveFtpBtn").addEventListener("click",updateFTP);$("ftpInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();updateFTP();}});
$("difficulty").addEventListener("input",e=>$("difficultyValue").textContent=e.target.value+"%");$("smoothing").addEventListener("input",e=>$("smoothingValue").textContent=LOOKAHEAD_METERS[Number(e.target.value)]+" m");
window.addEventListener("resize",()=>{if(state.points.length)drawProfile();drawPerformanceChart();if(state.map)setTimeout(()=>state.map?.resize(),100);});
const appReady=(async()=>{try{state.db=await openDB();await refreshSavedRoutes();}catch(e){console.warn("Lokalna baza tras niedostępna",e);$("routeInfo").textContent="Pamięć tras niedostępna w tej przeglądarce; możesz nadal importować GPX.";}if(!DEMO&&location.protocol!=="file:"&&"serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}).then(reg=>reg.update()).catch(console.warn);if(!navigator.bluetooth)$("connectionState").textContent="Bluetooth wymaga Chrome na Androidzie";updateHeartRateUI();const savedFTP=Number(preferences.getItem("eliteTrainFTP"));if(Number.isFinite(savedFTP)&&savedFTP>=50&&savedFTP<=1000){state.ftp=savedFTP;$("ftpInput").value=String(savedFTP);$("ftpStatus").textContent=`FTP ${savedFTP} W • strefy przeliczone`;}updatePowerZoneUI();updateRideModeButton();drawPerformanceChart();})();

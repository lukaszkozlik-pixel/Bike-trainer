/* ELITE TRAIN — prototyp 0.1
 * GPX import + optional elevation lookup + Web Bluetooth FTMS control.
 * Tested hardware is required before relying on trainer commands.
 */
const $ = id => document.getElementById(id);
const state = {
  points: [], distances: [], totalM: 0, positionM: 0, running: false,
  device: null, server: null, ftms: null, control: null, indoorBike: null,
  lastCommand: null, lastTick: 0, startedAt: null, elapsedBase: 0,
  timer: null, controlGranted: false, lastPower: null, lastSpeed: null, lastCadence: null
};

const FTMS = {
  service: 0x1826,
  indoorBikeData: 0x2ad2,
  fitnessMachineControlPoint: 0x2ad9,
  fitnessMachineFeature: 0x2acc,
  supportedResistanceRange: 0x2ad6
};

function haversine(a,b){
  const r=6371000, rad=x=>x*Math.PI/180;
  const dLat=rad(b.lat-a.lat),dLon=rad(b.lon-a.lon);
  const x=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
  return 2*r*Math.asin(Math.sqrt(x));
}
function parseGPX(xmlText){
  const doc=new DOMParser().parseFromString(xmlText,"application/xml");
  if(doc.querySelector("parsererror")) throw new Error("Nie można odczytać XML pliku GPX.");
  const nodes=[...doc.querySelectorAll("trkpt, rtept, wpt")].filter(n=>n.hasAttribute("lat")&&n.hasAttribute("lon"));
  if(nodes.length<2) throw new Error("GPX musi zawierać co najmniej dwa punkty trasy.");
  const pts=nodes.map(n=>({lat:Number(n.getAttribute("lat")),lon:Number(n.getAttribute("lon")),ele:n.querySelector("ele")?Number(n.querySelector("ele").textContent):null}));
  if(pts.some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lon))) throw new Error("Plik zawiera nieprawidłowe współrzędne.");
  return pts;
}
function buildDistances(){
  state.distances=[0]; state.totalM=0;
  for(let i=1;i<state.points.length;i++){state.totalM+=haversine(state.points[i-1],state.points[i]);state.distances.push(state.totalM);}
}
function hasElevations(){return state.points.filter(p=>Number.isFinite(p.ele)).length/state.points.length>0.95;}
async function fetchElevations(){
  // Open-Meteo Elevation endpoint accepts batches of coordinates; keep chunks small.
  const filled=[];
  for(let i=0;i<state.points.length;i+=100){
    const chunk=state.points.slice(i,i+100);
    const lat=chunk.map(p=>p.lat).join(","),lon=chunk.map(p=>p.lon).join(",");
    const url=`https://api.open-meteo.com/v1/elevation?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}`;
    const res=await fetch(url); if(!res.ok) throw new Error("Usługa wysokości terenu nie odpowiedziała.");
    const data=await res.json();
    if(!Array.isArray(data.elevation)||data.elevation.length!==chunk.length) throw new Error("Niepełne dane wysokości.");
    filled.push(...data.elevation);
  }
  state.points.forEach((p,i)=>p.ele=Number(filled[i]));
}
function interpolateMissing(){
  // Fill short internal gaps only. Long/leading gaps require DEM lookup.
  for(let i=0;i<state.points.length;i++){
    if(Number.isFinite(state.points[i].ele)) continue;
    let a=i-1,b=i+1;while(a>=0&&!Number.isFinite(state.points[a].ele))a--;while(b<state.points.length&&!Number.isFinite(state.points[b].ele))b++;
    if(a>=0&&b<state.points.length&&b-a<=6){
      const t=(state.distances[i]-state.distances[a])/(state.distances[b]-state.distances[a]||1);
      state.points[i].ele=state.points[a].ele+(state.points[b].ele-state.points[a].ele)*t;
    }
  }
}
function smoothElevations(){
  const raw=state.points.map(p=>p.ele),n=state.points.length;
  // 5-point median-like moving average, preserve broad terrain shape.
  return raw.map((_,i)=>{let vals=raw.slice(Math.max(0,i-2),Math.min(n,i+3)).filter(Number.isFinite);return vals.reduce((a,b)=>a+b,0)/Math.max(1,vals.length);});
}
function gradeAt(distanceM){
  const i=lowerBound(state.distances,distanceM),left=Math.max(0,i-2),right=Math.min(state.points.length-1,i+2);
  const a=state.points[left],b=state.points[right];if(!a||!b||!Number.isFinite(a.ele)||!Number.isFinite(b.ele))return 0;
  const run=state.distances[right]-state.distances[left];return run>0?100*(b.ele-a.ele)/run:0;
}
function lowerBound(a,x){let l=0,r=a.length-1;while(l<r){const m=(l+r)>>1;if(a[m]<x)l=m+1;else r=m;}return l;}
function pointAt(distanceM){return state.points[lowerBound(state.distances,distanceM)]||state.points[state.points.length-1];}
function fmtKm(m){return (m/1000).toFixed(1).replace(".",",")+" km";}
function updateRouteUI(){
  $("distance").textContent=fmtKm(state.totalM);
  const elev=state.points.map(p=>p.ele).filter(Number.isFinite);
  if(elev.length){$("elevation").textContent=Math.round(elev[0])+" m";let gain=0;for(let i=1;i<elev.length;i++)if(elev[i]>elev[i-1])gain+=elev[i]-elev[i-1];$("ascent").textContent=Math.round(gain)+" m";}
  $("routeStatus").textContent=hasElevations()?"Gotowa":"Brak wysokości";
  $("routeInfo").textContent=`${state.points.length} punktów • ${fmtKm(state.totalM)} • ${hasElevations()?"Dane wysokości dostępne.":"Wysokości uzupełniono z modelu terenu."}`;
  drawProfile();drawMap();
}
function drawProfile(){
  const c=$("profile"),ctx=c.getContext("2d"),w=c.clientWidth||320,h=130,dpr=window.devicePixelRatio||1;
  c.width=w*dpr;c.height=h*dpr;ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
  const vals=state.points.map(p=>p.ele);if(!vals.length||vals.some(v=>!Number.isFinite(v)))return;
  const min=Math.min(...vals),max=Math.max(...vals),span=Math.max(1,max-min);
  ctx.strokeStyle="#56d39b";ctx.lineWidth=2;ctx.beginPath();
  vals.forEach((v,i)=>{const x=i/(vals.length-1)*w,y=h-8-(v-min)/span*(h-18);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();
  const x=state.totalM?state.positionM/state.totalM*w:0;ctx.strokeStyle="#ffbf47";ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.setLineDash([]);
}
function drawMap(){
  const el=$("map");if(!state.points.length)return;
  // Lightweight offline schematic map fallback. OSM tile map is added in a later stage.
  const pts=state.points, lats=pts.map(p=>p.lat),lons=pts.map(p=>p.lon);
  const minLat=Math.min(...lats),maxLat=Math.max(...lats),minLon=Math.min(...lons),maxLon=Math.max(...lons);
  const xy=p=>({x:12+(p.lon-minLon)/(maxLon-minLon||1)*276,y:12+(maxLat-p.lat)/(maxLat-minLat||1)*150});
  const path=pts.map((p,i)=>{const q=xy(p);return `${i?"L":"M"}${q.x.toFixed(1)},${q.y.toFixed(1)}`}).join(" ");
  const q=xy(pointAt(state.positionM));
  el.innerHTML=`<svg viewBox="0 0 300 175" role="img" aria-label="Schematyczny przebieg trasy"><path d="${path}" fill="none" stroke="#56d39b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${q.x}" cy="${q.y}" r="7" fill="#ffbf47" stroke="#17232b" stroke-width="3"/></svg><span class="map-note">Podgląd przebiegu trasy • mapa uliczna w kolejnym kroku</span>`;
}
function updateLive(){
  const p=pointAt(state.positionM),g=gradeAt(state.positionM);
  $("grade").textContent=(g>=0?"+":"")+g.toFixed(1).replace(".",",")+"%";
  if(p&&Number.isFinite(p.ele))$("elevation").textContent=Math.round(p.ele)+" m";
  $("elapsed").textContent=formatTime(getElapsed());
  drawProfile();drawMap();
}
function formatTime(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(Math.floor(s%60)).padStart(2,"0");}
function getElapsed(){return state.elapsedBase+(state.running&&state.startedAt?(Date.now()-state.startedAt)/1000:0);}

async function connectTrainer(){
  if(!navigator.bluetooth){alert("Web Bluetooth niedostępny. Otwórz aplikację w Chrome na Androidzie przez HTTPS.");return;}
  try{
    const device=await navigator.bluetooth.requestDevice({filters:[{services:[FTMS.service]}],optionalServices:[FTMS.service]});
    state.device=device;device.addEventListener("gattserverdisconnected",onDisconnected);
    state.server=await device.gatt.connect();
    state.ftms=await state.server.getPrimaryService(FTMS.service);
    try{state.control=await state.ftms.getCharacteristic(FTMS.fitnessMachineControlPoint);}catch{}
    try{state.indoorBike=await state.ftms.getCharacteristic(FTMS.indoorBikeData);await state.indoorBike.startNotifications();state.indoorBike.addEventListener("characteristicvaluechanged",readBikeData);}catch{}
    $("connectionState").textContent="Połączono: "+(device.name||"Elite");$("connectBtn").textContent="Połączono";
    await requestControl();
  }catch(e){console.error(e);alert("Nie udało się połączyć: "+e.message);}
}
function onDisconnected(){state.running=false;clearInterval(state.timer);$("connectionState").textContent="Połączenie przerwane";$("connectBtn").textContent="Połącz ponownie";$("startBtn").disabled=true;}
async function requestControl(){
  if(!state.control)return;
  // FTMS Request Control opcode 0x00. Response must be 0x80, 0x00, 0x01.
  await state.control.writeValue(new Uint8Array([0x00]));
  state.controlGranted=true;
}
function readBikeData(event){
  const d=event.target.value;let i=0;const flags=d.getUint16(i,true);i+=2;
  if(!(flags&0x01)){state.lastSpeed=d.getUint16(i,true)/100;i+=2;}
  if(!(flags&0x02)){state.lastPower=d.getInt16(i,true);i+=2;}
  if(flags&0x04)i+=2;
  if(flags&0x08){state.lastCadence=d.getUint16(i,true)/2;i+=2;}
  $("power").textContent=state.lastPower??"—";$("speed").textContent=state.lastSpeed!=null?state.lastSpeed.toFixed(1):"—";$("cadence").textContent=state.lastCadence!=null?Math.round(state.lastCadence):"—";
  // Distance advances from trainer speed while the route is running.
  if(state.running&&state.lastSpeed!=null){const now=performance.now(),dt=state.lastTick?(now-state.lastTick)/1000:0;state.positionM=Math.min(state.totalM,state.positionM+state.lastSpeed/3.6*dt);updateLive();}
  state.lastTick=performance.now();
}
async function setSimulationGrade(grade){
  if(!state.control||!state.controlGranted)return;
  // FTMS Set Target Inclination opcode 0x03; signed 0.01% units.
  const val=Math.round(grade*100),bytes=new Uint8Array([0x03,val&255,(val>>8)&255]);
  await state.control.writeValue(bytes);
}
let commandBusy=false;
async function controlTick(){
  if(!state.running||commandBusy||!state.controlGranted)return;
  const raw=gradeAt(state.positionM);
  const difficulty=Number($("difficulty").value)/100;
  const smoothing=Number($("smoothing").value);
  const lookAhead=[0,5,10,15,20,25][smoothing]; // meters of anticipation
  const futureGrade=gradeAt(Math.min(state.totalM,state.positionM+lookAhead));
  // Trainer target is clamped conservatively. Negative grades are allowed but limited.
  const target=Math.max(-10,Math.min(20,futureGrade*difficulty));
  const now=Date.now();if(state.lastCommand!=null&&Math.abs(target-state.lastCommand)<0.4&&now-state.lastTickCommand<1800)return;
  commandBusy=true;
  try{await setSimulationGrade(target);state.lastCommand=target;state.lastTickCommand=now;}
  catch(e){console.warn("FTMS command failed",e);}
  finally{commandBusy=false;}
}
function startRoute(){
  if(!state.points.length)return;
  if(!state.controlGranted){alert("Najpierw połącz trenażer i przyznaj aplikacji sterowanie.");return;}
  state.running=true;state.startedAt=Date.now();state.lastTick=performance.now();
  $("startBtn").disabled=true;$("pauseBtn").disabled=false;$("resetBtn").disabled=false;
  state.timer=setInterval(()=>{updateLive();controlTick();if(state.positionM>=state.totalM)pauseRoute();},1000);
}
function pauseRoute(){
  if(!state.running)return;state.elapsedBase=getElapsed();state.running=false;state.startedAt=null;clearInterval(state.timer);
  $("startBtn").disabled=false;$("pauseBtn").disabled=true;
  // Do not send a new grade while paused; user retains trainer's current resistance.
}
function resetRoute(){pauseRoute();state.positionM=0;state.elapsedBase=0;state.lastCommand=null;updateLive();$("startBtn").disabled=!state.points.length;}
$("connectBtn").addEventListener("click",connectTrainer);
$("gpxInput").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const xml=await file.text();state.points=parseGPX(xml);buildDistances();interpolateMissing();
    if(!hasElevations()){
      $("routeInfo").textContent="Brak kompletnych wysokości. Pobieranie danych terenu…";
      await fetchElevations();
    }
    const smoothed=smoothElevations();state.points.forEach((p,i)=>p.ele=smoothed[i]);
    state.positionM=0;updateRouteUI();updateLive();
    $("startBtn").disabled=!state.controlGranted;$("resetBtn").disabled=false;
  }catch(err){console.error(err);alert("Błąd GPX: "+err.message);}
});
$("startBtn").addEventListener("click",startRoute);$("pauseBtn").addEventListener("click",pauseRoute);$("resetBtn").addEventListener("click",resetRoute);
$("difficulty").addEventListener("input",e=>$("difficultyValue").textContent=e.target.value+"%");
$("smoothing").addEventListener("input",e=>$("smoothValue").textContent=["Bardzo szybkie","Szybkie","Średnie","Łagodne","Bardzo łagodne"][Number(e.target.value)-1]);
window.addEventListener("resize",()=>{if(state.points.length){drawProfile();drawMap();}});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));
if(!navigator.bluetooth)$("connectionState").textContent="Bluetooth wymaga Chrome na Androidzie";

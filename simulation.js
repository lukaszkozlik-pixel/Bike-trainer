/* Symulacja korzysta z zegara, fizyki i HUD zwykłej jazdy.
   Flaga sesji jest niezależna od ustawienia dla kolejnej trasy. */
home.querySelector("h1").insertAdjacentHTML("beforeend",'<small class="simNotice">Symulacja jazdy włączona</small>');
$("genGo").insertAdjacentHTML("beforebegin",'<span class="simNotice">Symulacja włączona · bez zapisu</span>');
menuBtn.insertAdjacentHTML("beforebegin",'<button id="simToggle" aria-controls="simPanel" aria-expanded="false" hidden>SIM – sterowanie</button>');
$("rideStage").insertAdjacentHTML("beforeend",`
<section id="simPanel" hidden aria-label="Sterowanie symulacją">
  <div><b>Symulacja · bez zapisu</b><button id="simHide" aria-label="Zwiń panel">×</button></div>
  <div id="simTrack"><button id="simView">Cała trasa</button><output id="simPos"></output></div>
  <input id="simSeek" type="range" min="0" step="any" aria-label="Pozycja na trasie">
  <div><button id="simBack">−50 m</button><button id="simPlay">Pauza</button><button id="simNext">+50 m</button></div>
  <button id="simClose">Wróć do trasy</button>
</section>`);
let simTimer,simReturn,simDefaultFTP;
const simPanel=$("simPanel"),simToggle=$("simToggle"),simSeek=$("simSeek");
// Sekundy, część FTP, bpm. Płynny powtarzalny cykl 5 minut.
const simSteps=[[0,.46,100],[30,.68,113],[62,.84,128],[90,.98,140],[115,1.14,151],
  [137,1.31,160],[146,1.58,168],[151,1.55,171],[170,.48,153],[211,.60,118],
  [245,.92,135],[265,1.06,150],[285,.41,118],[300,.46,100]];
function simSample(t){
  const sec=t%300,i=simSteps.findIndex(s=>s[0]>sec);
  const a=simSteps[i-1],b=simSteps[i],f=(sec-a[0])/(b[0]-a[0]);
  const mix=k=>a[k]+(b[k]-a[k])*f;
  return {power:Math.round(state.ftp*mix(1)),hr:Math.round(mix(2))};
}
function simulateRoute(start,onReturn=null){
  if(state.running||state.simulating||!(state.totalM>0))return;
  simReturn=onReturn;simDefaultFTP=!state.ftp;
  if(simDefaultFTP)state.ftp=200;
  state.simulating=true;state.positionM=state.startM=start;
  state.lastSpeed=0;state.followMap=true;
  simToggle.hidden=false;homeAction.textContent="⏏ Wyjdź z symulacji";
  $("simClose").textContent=onReturn?"Wróć do trasy":"Wyjdź z symulacji";
  for(const id of ["simBack","simNext","simSeek","simTrack"])$(id).hidden=!!state.roam;
  $("startBtn").disabled=false;
  goRide();updateLive();$("startBtn").click();
}
function simFrame(){
  if(!state.simulating||!state.running)return;
  const t=getElapsed(),now=performance.now(),{power,hr}=simSample(t);
  Object.assign(state,{lastPower:power,powerAt:now,hrBpm:hr,hrUpdatedAt:t,
    lastCadence:Math.round(82+9*Math.sin(t*Math.PI/30)),cadenceAt:now,sensorSpeed:25,lastSpeedAt:now});
  consumeBikeFrame(now,true);
  $("power").textContent=power;$("cadence").textContent=state.lastCadence;
  $("speed").textContent=state.lastSpeed.toFixed(1).replace(".",",");updateHeartRateUI();
  if(Math.floor(t)!==state.simSecond){
    state.simSecond=Math.floor(t);recordPerformanceSample("power");recordPerformanceSample("hr");
  }
  if(!simPanel.hidden)syncSimPanel();
}
function startSimFrames(){
  clearInterval(simTimer);simTimer=setInterval(simFrame,250);simFrame();
  syncSimPanel();
}
function stopSimFrames(){clearInterval(simTimer);syncSimPanel();}
function leaveSimulation(){
  stopSimFrames();showSimPanel(false);simToggle.hidden=true;
  homeAction.textContent="⏏ Menu główne (pauza)";
  clearRoad();releaseRideMap();simReturn=null;
  if(simDefaultFTP&&!preferences.getItem("eliteTrainFTP"))state.ftp=null;
  Object.assign(state,{simulating:false,simSecond:null,lastPower:null,lastCadence:null,hrBpm:null,hrUpdatedAt:null,
    lastSpeed:null,sensorSpeed:0,hrLog:[],powerLog:[],rec:[],elapsedBase:0,lastHrChartAt:-Infinity,
    lastSpeedAt:-Infinity,sensorAt:null,hrSampleAt:null,powerAt:-Infinity,cadenceAt:-Infinity,positionM:0,startM:0,motionV:0,done:null});
  for(const id of ["power","cadence","speed"])$(id).textContent="—";
  $("startBtn").disabled=!state.controlGranted||!state.controlMode;
  $("finishBtn").disabled=true;document.body.classList.remove("paused");
  updateHeartRateUI();updatePowerZoneUI();
}
function syncSimPanel(){
  const m=state.positionM,end=!state.roam&&m>=state.totalM;
  $("simPlay").textContent=state.running?"Pauza":end?"Od początku":"Wznów";
  if(state.roam)return;
  simSeek.max=state.totalM;simSeek.value=m;
  $("simPos").textContent=fmtKm(m)+" / "+fmtKm(state.totalM);
  $("simBack").disabled=m<=0;$("simNext").disabled=end;
  $("simView").hidden=!state.map;$("simView").textContent=state.followMap?"Cała trasa":"Do roweru";
}
function showSimPanel(open=true){
  simPanel.hidden=!open;simToggle.setAttribute("aria-expanded",String(open));
  if(open)syncSimPanel();
}
function seekSim(m){
  if(!state.simulating||state.roam)return;
  state.positionM=Math.max(0,Math.min(state.totalM,m));
  state.startM=Math.min(state.startM,state.positionM);
  state.lastPositionAt=performance.now();
  state.map?.resetVisualPosition?.();
  state.map?.afterSeek?.();
  state.followMap=true;updateFollowButton();followPosition(state.positionM,true);
  updateLive();syncSimPanel();
}
simToggle.onclick=()=>showSimPanel(simPanel.hidden);
$("simHide").onclick=()=>showSimPanel(false);
$("simPlay").onclick=()=>{
  if(state.running)return pauseRoute();
  if(!state.roam&&state.positionM>=state.totalM)seekSim(0);
  $("startBtn").click();
};
$("simBack").onclick=()=>seekSim(state.positionM-50);
$("simNext").onclick=()=>seekSim(state.positionM+50);
simSeek.oninput=()=>seekSim(+simSeek.value);
$("simClose").onclick=()=>{const back=simReturn;goHome();back?.();};
$("simView").onclick=()=>{
  if(!state.followMap)return seekSim(state.positionM);
  state.followMap=false;updateFollowButton();
  const bounds=new maplibregl.LngLatBounds();
  for(const p of state.points)bounds.extend(coordsOf(p));
  showSimPanel(false);
  state.map.fitBounds(bounds,{padding:35,pitch:0,bearing:0,maxZoom:17,duration:0});
};
  // Rzut na odcinek, a nie na najbliższy węzeł GPX. Przy nakładających
  // się śladach wybieramy najbliższe wystąpienie przed rowerem.
  function pickSimPoint({lngLat,point}){
    if(!state.simulating||state.roam)return;
    const {map,points,distances,totalM:total,positionM:d}=state;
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
    if(Math.hypot(px.x-point.x,px.y-point.y)<=19)seekSim(hit.m);
  }

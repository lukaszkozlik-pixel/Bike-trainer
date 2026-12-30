/* Dynamika na trasach GPX i w jeździe swobodnej. Jednostki SI.
   Ten model oblicza prędkość wirtualną, nie wysyła poleceń FTMS. */
const rideSettings=document.createElement("section");
rideSettings.id="rideSettings";rideSettings.className="card";
rideSettings.innerHTML=`<h3>Jazda na trasie</h3>
<label>Pokaż przycisk „Symulacja”<input type="checkbox" id="showSim"></label>
<label>Prędkość z mocy i nachylenia<input type="checkbox" id="useMotion"></label>
<small>Na trasie bezwładność i zjazdy wpływają na prędkość, dystans i zapis treningu. Bez danych o mocy oraz w ERG używamy prędkości trenażera.</small>
<div id="motionOptions">
<label>Rower<select id="bikeKind"><option value="road">Szosowy</option><option value="gravel">Gravel</option><option value="mtb">Górski</option></select></label>
<label>Masa roweru (kg)<input type="number" min="3" max="60" step="0.1" id="bikeMass"></label>
<label>Nawierzchnia<select id="surfaceKind"><option value="road">Asfalt</option><option value="rough">Nierówny asfalt</option><option value="dirt">Szuter</option></select></label>
<label>Automatyczna nawierzchnia<input type="checkbox" id="autoSurface"></label>
<small>Używamy dróg z mapy offline lub danych OpenStreetMap. W trybie online fragmenty śladu są przesyłane do Overpass API. Gdy brak danych, obowiązuje wybór ręczny.</small>
<small>Używamy masy ciała z ustawień treningu. Domyślnie 75 kg.</small></div>`;
$("terrainCard").before(rideSettings);
const drive={};
function configureMotion(){
  $("motionOptions").hidden=!$("useMotion").checked;
  if($("simBtn"))$("simBtn").hidden=!$("showSim").checked;
  const weight=Number(preferences.getItem("eliteTrainKg"));
  drive.mass=(weight>=30&&weight<=200?weight:75)+Number($("bikeMass").value);
  drive.area={road:.32,gravel:.39,mtb:.5}[$("bikeKind").value];
  drive.crr={road:.004,rough:.007,dirt:.013}[$("surfaceKind").value];
  drive.auto=$("autoSurface").checked;
  drive.surface=$("surfaceKind").value;
  if($("routeAuto"))$("routeAuto").checked=drive.auto;
  drive.enabled=$("useMotion").checked;
  if(document.body.classList.contains("ride-mode"))prepareSurface();
}
const motionDefaults={showSim:false,useMotion:true,bikeKind:"road",bikeMass:9,surfaceKind:"road",autoSurface:true};
for(const [id,fallback] of Object.entries(motionDefaults)){
  const input=$(id),key="eliteTrain_"+id,stored=preferences.getItem(key)??String(fallback);
  if(input.type==="checkbox")input.checked=stored==="true";
  else{
    input.value=stored;
    if(!input.value||!input.checkValidity())input.value=fallback;
  }
  input.onchange=()=>{
    if(input.type==="number"&&(!input.value||!input.checkValidity()))input.value=fallback;
    preferences.setItem(key,input.type==="checkbox"?String(input.checked):input.value);
    configureMotion();
  };
}
configureMotion();$("weightInput").addEventListener("change",configureMotion);
function advanceMotion(speed,watts,grade,seconds,params=drive){
  const {mass,area,crr}=params;
  const slope=grade/100,normal=mass*9.80665/Math.hypot(1,slope);
  const roadForce=normal*(slope+crr);
  let v=speed,meters=0;
  // Małe kroki ograniczają zależność wyniku od częstości ramek Bluetooth.
  while(seconds>1e-8){
    const dt=Math.min(.05,seconds),air=v;
    const drag=.5*1.225*area*air*Math.abs(air);
    const thrust=Math.min(450,Math.max(0,watts)*.97/Math.max(1.4,v));
    const a=(thrust-roadForce-drag)/(mass+1.6);
    const next=Math.max(0,v+a*dt);
    meters+=(next+v)*.5*(next===0&&a<0?Math.min(dt,-v/a):dt);
    v=next;seconds-=dt;
  }
  return {speed:v,meters};
}
function riderCadence(now){
  return now-state.cadenceAt<2500?state.lastCadence||0:0;
}
function consumeBikeFrame(now,hasSpeed){
  const virtual=drive.enabled&&!state.free&&state.running&&Number.isFinite(state.lastPower)&&now-state.powerAt<2500;
  if(!state.running){state.lastSpeed=state.sensorSpeed;return;}
  if(!hasSpeed&&!virtual)return;
  const dt=(now-state.lastPositionAt)/1000;
  state.lastPositionAt=now;
  let m=0;
  if(!(dt>=0&&dt<3)){state.motionV=0;state.lastSpeed=0;return;}
  if(virtual){
    const coast=now-state.cadenceAt<2500&&state.lastCadence===0;
    const result=advanceMotion(state.motionV||0,coast?0:state.lastPower,gradeAt(state.positionM)||0,dt,roadParams(state.positionM));
    state.motionV=result.speed;state.lastSpeed=result.speed*3.6;
    state.lastSpeedAt=now;m=result.meters;
  }else if(hasSpeed){
    state.lastSpeed=state.sensorSpeed;state.motionV=state.lastSpeed/3.6;m=state.motionV*dt;
  }
  state.positionM=Math.min(state.free?Infinity:state.totalM,state.positionM+m);
  updateLive();
}

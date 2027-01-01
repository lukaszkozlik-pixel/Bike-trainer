/* Dynamika na trasach GPX i w jeździe swobodnej. Jednostki SI.
   Ten model oblicza prędkość wirtualną, nie wysyła poleceń FTMS. */
const rideSettings=document.createElement("section");
rideSettings.id="rideSettings";rideSettings.className="card";
rideSettings.innerHTML=`<h3>Jazda na trasie</h3>
<label>Symulacja jazdy<input type="checkbox" id="showSim"></label>
<small>„Jedź” uruchomi podgląd GPX lub swobodnej jazdy z przykładową mocą i tętnem, bez zapisu treningu. Zmiana dotyczy kolejnej jazdy.</small>
<label>Prędkość z mocy i nachylenia<input type="checkbox" id="useMotion"></label>
<small>Na trasie bezwładność i zjazdy wpływają na prędkość, dystans i zapis treningu. Bez danych o mocy oraz w ERG używamy prędkości trenażera.</small>
<div id="motionOptions">
<label>Rower<select id="bikeKind"><option value="road">Szosowy</option><option value="gravel">Gravel</option><option value="mtb">Górski</option></select></label>
<label>Masa roweru (kg)<input type="number" min="3" max="60" step="0.1" id="bikeMass"></label>
<label>Nawierzchnia<select id="surfaceKind"><option value="road">Asfalt</option><option value="rough">Nierówny asfalt</option><option value="dirt">Szuter</option></select></label>
<label>Automatyczna nawierzchnia<input type="checkbox" id="autoSurface"></label>
<details class="apiInfo"><summary>Źródła danych o nawierzchni</summary><small>Używamy dróg z mapy offline lub danych OpenStreetMap. W trybie online fragmenty śladu są przesyłane do Overpass API. Gdy brak danych, obowiązuje wybór ręczny.</small></details>
<details id="aeroOptions"><summary>Zaawansowane · opór powietrza</summary>
<label>Wzrost (cm)<input type="number" id="riderHeight" min="100" max="230" step="1"></label>
<label>Pozycja<select id="riderPosture"><option value="low">Niska</option><option value="normal">Zwykła</option><option value="high">Wyprostowana</option><option value="legacy">Jak w 2.4.0</option></select></label>
<label for="dragAdjust">Opór powietrza <output id="dragPct"></output></label>
<input id="dragAdjust" type="range" min="60" max="200" step="5">
<small>Większy opór zmniejsza prędkość, szczególnie na zjazdach. Zmienia obliczenia jazdy, bez zmiany komend trenażera.</small>
<div id="aeroEstimate" aria-live="polite"></div>
<small>Szacunek dla stałej prędkości na asfalcie bez wiatru. Na trasie wynik zależy też od rozpędu i nawierzchni.</small>
<button class="secondary" id="resetAero">Przywróć ustawienia oporu</button></details>
<small>Używamy masy ciała z ustawień treningu. Domyślnie 75 kg.</small></div>`;
$("terrainCard").before(rideSettings);
const drive={};
function configureMotion(){
  $("motionOptions").hidden=!$("useMotion").checked;
  document.body.classList.toggle("simEnabled",$("showSim").checked);
  const weight=Number(preferences.getItem("eliteTrainKg"));
  drive.mass=(weight>=30&&weight<=200?weight:75)+Number($("bikeMass").value);
  const kind=$("bikeKind").value,posture=$("riderPosture").value;
  const height=+$("riderHeight").value||178,adjust=+$("dragAdjust").value;
  const base={road:.32,gravel:.39,mtb:.5}[kind];
  // Szacunek względnej powierzchni. Pozycja, odzież i budowa wymagają kalibracji.
  const scale=Math.pow(height/178,.725)*Math.pow((drive.mass-Number($("bikeMass").value))/75,.425);
  drive.area=(posture==="legacy"?base:(base+.08)*scale*({low:.8,normal:1,high:1.28}[posture]||1))*adjust/100;
  $("riderHeight").disabled=posture==="legacy";
  $("dragPct").textContent=adjust+"%";
  const kmh=(p,g)=>equilibriumSpeed(p,g,drive.mass,drive.area).toFixed(1).replace(".",",");
  $("aeroEstimate").innerHTML="<small>CdA ≈ "+drive.area.toFixed(3).replace(".",",")+" m² · "+drive.mass.toFixed(1).replace(".",",")+" kg z rowerem</small><div>Płasko · 150 W <b>"+kmh(150,0)+" km/h</b></div><div>Zjazd −5% · 0 W <b>"+kmh(0,-5)+" km/h</b></div>";
  drive.crr={road:.004,rough:.007,dirt:.013}[$("surfaceKind").value];
  drive.auto=$("autoSurface").checked;
  drive.surface=$("surfaceKind").value;
  if($("routeAuto"))$("routeAuto").checked=drive.auto;
  drive.enabled=$("useMotion").checked;
  if(document.body.classList.contains("ride-mode"))prepareSurface();
}
function equilibriumSpeed(power,grade,mass,area){
  let a=0,b=100;
  for(let i=0;i<32;i++){
    const v=(a+b)/2;
    const diff=.97*power/Math.max(1.4,v)-mass*9.80665*(grade/100+.004)/Math.hypot(1,grade/100)-.5*1.225*area*v*v;
    if(diff>0)a=v;else b=v;
  }
  return (a+b)*1.8;
}
const motionDefaults={riderHeight:178,riderPosture:"normal",dragAdjust:100,showSim:false,useMotion:true,bikeKind:"road",bikeMass:9,surfaceKind:"road",autoSurface:true};
for(const [id,fallback] of Object.entries(motionDefaults)){
  const input=$(id),key=id==="showSim"?"eliteTrain_simEnabled270":"eliteTrain_"+id,stored=preferences.getItem(key)??String(fallback);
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
$("dragAdjust").oninput=$("dragAdjust").onchange;
$("resetAero").onclick=()=>{
  for(const id of ["riderHeight","riderPosture","dragAdjust"]){$(id).value=motionDefaults[id];$(id).onchange();}
};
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

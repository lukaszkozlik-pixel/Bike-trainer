/* Jazda bez śladu GPS oraz dalsza jazda po mecie. */
const ergDlg=sheet("ergDlg","Rower / ERG");
const ergTile=document.createElement("button");
ergTile.dataset.go="erg";
ergTile.innerHTML='<i>'+svgIcon("M3 19h18M5 15V9m5 6V4m5 11V8m5 7V5")+'</i>Rower / ERG<small>Opór i plany</small>';
home.querySelector('[data-go="routes"]').after(ergTile);
ergDlg.lastElementChild.innerHTML=`
<div class="seg" id="trainerModes"><button data-mode-id="power">ERG · waty</button><button data-mode-id="resistance">Opór</button><button data-mode-id="plan">Plany ERG</button></div>
<div class="card" id="trainerSetup"><p id="ergTip"></p>
<label id="manualLabel"><span id="manualUnit"></span><input id="manualValue" type="number" inputmode="decimal"></label>
<div id="fitSetup"><button class="secondary" id="chooseFit">Wybierz plan .fit</button><input id="fitInput" type="file" accept=".fit" hidden><p id="fitInfo"></p><div id="fitSteps"></div></div></div>
<p role="status" id="ergStatus"></p><button class="secondary" id="ergConnect">Ustawienia urządzeń</button>
<button class="primary" id="ergStart">Rozpocznij trening ▶</button>`;
let setupMode="power",plan=null,planTitle="";
async function readTargetRanges(service,targets){
  const ranges={};
  for(const [kind,bit,id] of [["power",8,0x2ad8],["resistance",4,0x2ad6]]){
    if(!(targets&bit))continue;
    try{
      const data=await (await service.getCharacteristic(id)).readValue();
      const min=data.getInt16(0,true),max=data.getInt16(2,true),step=data.getUint16(4,true);
      if(step>0&&max>=min&&max>0)ranges[kind]={min,max,step};
    }catch(e){console.warn("Nie odczytano zakresu",kind,e);}
  }
  return ranges;
}
function targetRange(mode){
  if(mode==="slope")return state.controlMode?{min:0,max:100,step:5}:null;
  const kind=mode==="plan"?"power":mode;
  const r=state.ranges?.[kind];
  if(!r)return null;
  const min=r.min+Math.max(0,Math.ceil(((kind==="power"?1:0)-r.min)/r.step))*r.step;
  return min>r.max?null:{min,max:min+Math.floor((r.max-min)/r.step)*r.step,step:r.step};
}
const targetUnit=mode=>mode==="resistance"?"":mode==="slope"?" %":" W";
const targetText=(v,mode)=>String(["resistance","slope"].includes(mode)?v/10:v).replace(".",",")+targetUnit(mode);
const alignTarget=(v,r)=>Math.max(r.min,Math.min(r.max,r.min+Math.round((v-r.min)/r.step)*r.step));
function setupTrainer(mode){
  setupMode=mode;
  for(const b of $("trainerModes").children)b.setAttribute("aria-pressed",String(b.dataset.modeId===mode));
  $("manualLabel").hidden=mode==="plan";$("fitSetup").hidden=mode!=="plan";
  const r=targetRange(mode);
  $("ergTip").textContent=mode==="plan"?"Wybierz zapisany trening, wczytaj FIT, ZWO, ERG lub MRC lub ułóż własny plan.":mode==="power"?"Trenażer utrzymuje zadaną moc. Możesz ją zmienić podczas jazdy.":"Ustaw stały poziom oporu. Moc zależy od tempa pedałowania.";
  $("manualUnit").textContent=mode==="power"?"Moc (W)":"Poziom oporu";
  const scale=mode==="resistance"?10:1;
  if(r)Object.assign($("manualValue"),{min:r.min/scale,max:r.max/scale,step:r.step/scale,value:alignTarget(mode==="power"?100:r.min,r)/scale});
  $("manualValue").disabled=!r;
  $("ergStatus").textContent=!state.controlGranted?"Połącz trenażer w ustawieniach.":!r?"Trenażer nie zgłosił obsługi tego trybu i jego zakresu.":"Zakres urządzenia: "+targetText(r.min,mode)+" – "+targetText(r.max,mode);
  $("ergStart").disabled=!state.controlGranted||!r||mode==="plan"&&!plan;
}
ergTile.onclick=()=>{setupTrainer("power");ergDlg.showModal();};
$("trainerModes").onclick=e=>{if(e.target.dataset.modeId)setupTrainer(e.target.dataset.modeId);};
$("ergConnect").onclick=()=>settingsDlg.showModal();
settingsDlg.addEventListener("close",()=>{if(ergDlg.open){if(setupMode==="plan")selectPlan(selectedPlan);else setupTrainer(setupMode);}});
$("chooseFit").onclick=()=>$("fitInput").click();
function checkTrainer(t){
  const r=targetRange(t.mode);
  if(!["plan","power","resistance","slope"].includes(t?.mode)||!state.controlGranted||!r)throw new Error("Sprawdź połączenie oraz obsługę wybranego trybu.");
  const valid=v=>Number.isFinite(v)&&v>=r.min&&v<=r.max;
  if(t.mode==="plan"){
    let end=0;
    if(!Array.isArray(t.steps)||!t.steps.length||t.steps.length>2000||t.steps.some(p=>!valid(p.watts*(t.intensity||100)/100)||p.to!=null&&!valid(p.to*(t.intensity||100)/100)||!Number.isFinite(p.seconds)||p.seconds<1||(end+=p.seconds)!==p.end||end>86400))
      throw new Error("Nieprawidłowy plan lub moc poza zakresem trenażera.");
  }else if(!valid(t.value)||alignTarget(t.value,r)!==t.value)throw new Error("Wybierz wartość zgodną z zakresem i krokiem urządzenia.");
}
$("ergStart").onclick=async()=>{
  const mode=setupMode,t={mode,steps:mode==="plan"?plan.map(s=>({...s})):null,value:mode==="plan"?plan?.[0].watts:$("manualValue").valueAsNumber*(mode==="resistance"?10:1)};
  try{checkTrainer(t);}catch(e){$("ergStatus").textContent=e.message;return;}
  if(!await mayLeave())return;
  ergDlg.close();
  selectRoute({points:[],name:mode==="plan"?planTitle:mode==="power"?"Rower • ERG":"Rower • opór"});
  state.free=true;state.trainer=t;$("startBtn").disabled=false;
  goRide();waitForPedals();updateLive();
};
function afterFinishMode(){
  const r=targetRange("resistance");
  if(r)return {mode:"resistance",value:r.min};
  if(state.controlMode)return {mode:"slope",value:0};
  return {mode:"power",value:targetRange("power")?.min||0};
}
const studio=document.createElement("section");studio.id="studio";
const wheel=x=>`<g transform="translate(${x} 104)"><g class="wheel"><circle r="44" stroke="#071019" stroke-width="9"/><circle r="42" stroke="#99b5c7" stroke-width="2"/>
${Array.from({length:10},(_,i)=>`<path d="M-42 0H42" transform="rotate(${i*18})" stroke="#9bbac46b" stroke-width="1"/>`).join("")}
<circle r="44" stroke="#9ff4ce" stroke-width="4" stroke-dasharray="27 111"/><circle cx="36" r="3" fill="white"/></g></g>`;
studio.innerHTML=`<small id="stageTitle"></small>
<svg viewBox="0 -110 300 270" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-label="Rower treningowy">
<ellipse cx="150" cy="150" rx="138" ry="5" fill="#060e18"/>
${wheel(66)}${wheel(234)}
<g id="farLeg" stroke="#7192a6" stroke-width="15"><path/><path/></g>
<path d="M66 104L149 112 202 49 125 55 66 104M149 112L114 25M234 104L197 32" stroke="#83e6ba" stroke-width="7"/>
<path d="M99 23L130 24M197 32L220 27Q241 31 224 46L218 47" stroke="white" stroke-width="6"/>
<path d="M66 101L149 100M66 109L149 124" stroke="#d7dee6" stroke-width="2"/>
<circle cx="149" cy="112" r="13" fill="#162435" stroke="#d9e7ed" stroke-width="3"/>
<g transform="translate(149 112)"><g id="crank"><path d="M-14 -14L14 14m-5 0h11m-40 -28h10" stroke="white" stroke-width="4"/></g></g>
<path d="M183 -50L196 -16 222 29" stroke="#ca845e" stroke-width="12"/>
<path d="M119 6Q145 -38 182 -51" stroke="#0f243a" stroke-width="45"/>
<path d="M134 -12Q160 -41 182 -51" stroke="#1fc5a3" stroke-width="42"/>
<path d="M135 -14L142 -20" stroke="#f7fcff" stroke-width="42"/>
<path d="M179 -49L197 -66" stroke="#eba877" stroke-width="18"/>
<circle cx="203" cy="-69" r="18" fill="#efb282"/>
<path d="M181 -73Q194 -104 225 -79L221 -75L183 -67Z" fill="#eefaff" stroke="#0e233a" stroke-width="4"/>
<path d="M195 -82L211 -86M205 -69L222 -72" stroke="#142b42" stroke-width="6"/>
<path d="M181 -49L183 -6 218 29" stroke="#efb282" stroke-width="13"/>
<path d="M181 -49L182 -25" stroke="#078a7a" stroke-width="22"/>
<path d="M216 26L222 30" stroke="#0e233a" stroke-width="12"/>
<g id="nearLeg"><path stroke="#142c4a" stroke-width="22"/><path stroke="#efb282" stroke-width="14"/><path stroke="white" stroke-width="10"/></g></svg>
<div id="targetBar"><button id="less" aria-label="Zmniejsz">−</button><strong id="target"></strong><button id="more" aria-label="Zwiększ">+</button></div>
<small id="trainerNote" role="status"></small>`;
$("rideStage").append(studio);
function showStudio(){
  $("planLive").hidden=!state.free||!state.trainer?.steps;
  $("rideStage").classList.toggle("indoor",!!state.free);
  if(state.free){state.trainer??=afterFinishMode();renderTrainer();startSpin();}
  else state.map?.resize();
  updateDashboard(true);
}
function renderTrainer(){
  const t=state.trainer;if(!t)return;
  const r=targetRange(t.mode),steps=t.steps;
  const time=planTime(t),i=steps?.findIndex(p=>p.end>time);
  if(steps&&i>=0&&r)t.value=alignTarget(rampWatts(steps[i],time)*(t.intensity||100)/100,r);
  $("stageTitle").textContent=steps?(i>=0?"Etap "+(i+1)+" / "+steps.length+" · "+formatTime(Math.ceil(steps[i].end-time))+(steps[i].cad?" · Cel "+steps[i].cad+" rpm":""):"Koniec planu"):
    t.mode==="power"?"ERG • moc docelowa":t.mode==="slope"?"Nachylenie":"Poziom oporu";
  $("target").textContent=targetText(t.value,t.mode);
  $("less").disabled=!r||(!steps&&t.value<=r.min);
  $("more").disabled=!r||(!steps&&t.value>=r.max);
  $("trainerNote").textContent=state.lastControlError||(!state.running?"Wstrzymano":state.lastCommand===t.value?"Ustawiono na trenażerze":"Ustawianie…");
  if(steps){
    updateTimeline(steps,time);
    $("trainerNote").textContent="Intensywność "+(t.intensity||100)+"% · "+$("trainerNote").textContent;
  }
  $("hudTime").textContent=formatTime(getElapsed());
  $("hudLeft").textContent=fmtKm(state.extraM+state.positionM-state.startM);
  $("hudDone").textContent="przejechane";
}
function nudge(dir){
  const t=state.trainer,r=targetRange(t.mode);if(!r)return;if(t.steps)return adjustStage(dir<0?"less":"more");
  t.value=alignTarget(t.value+dir*r.step*Math.max(1,Math.round((t.mode==="power"?5:1)/r.step)),r);
  renderTrainer();controlTick();
}
$("less").onclick=()=>nudge(-1);$("more").onclick=()=>nudge(1);
let wheelAngle=0,crankAngle=0,frameTime=0;
let animation=0;
function studioLegs(){
  for(const side of [1,-1]){
    const a=(crankAngle+45)*Math.PI/180,px=149+side*19.8*Math.cos(a),py=112+side*19.8*Math.sin(a);
    const hip=[119,-5],ankle=[px-9,10-py],knee=kneeAt(hip,ankle,68);
    const [thigh,shin,foot]=$(side>0?"nearLeg":"farLeg").children;
    thigh.setAttribute("d","M119 5L"+knee[0]+" "+(-knee[1]));
    shin.setAttribute("d","M"+knee[0]+" "+(-knee[1])+"L"+ankle[0]+" "+(-ankle[1]));
    foot?.setAttribute("d","M"+(px-12)+" "+(py-7)+"L"+(px+8)+" "+(py-3));
  }
}
studioLegs();
function startSpin(){
  if(!animation)animation=requestAnimationFrame(spin);
}
function spin(now){
  animation=0;
  if(!state.free||!document.body.classList.contains("ride-mode"))return;
  if(now-frameTime<32){startSpin();return;}
  const dt=Math.min(.15,(now-frameTime)/1000);frameTime=now;
  if((state.running||endDlg.open)&&performance.now()-state.lastSpeedAt<4000){
    wheelAngle=(wheelAngle+(state.lastSpeed||0)*dt*360/7.56)%360;
    crankAngle=(crankAngle+riderCadence(now)*dt*6)%360;
    for(const wheel of studio.querySelectorAll(".wheel"))wheel.setAttribute("transform","rotate("+wheelAngle+")");
    $("crank").setAttribute("transform","rotate("+crankAngle+")");
    studioLegs();
  }
  startSpin();
}
async function setTrainer(t,value){
  if(t.mode==="slope")return setSimulationGrade(value/10);
  if(DEMO)return;
  const packet=new DataView(new ArrayBuffer(2));
  packet.setInt16(0,value,true);
  await sendControl(t.mode==="resistance"?0x04:0x05,[...new Uint8Array(packet.buffer)]);
}
async function trainerTick(){
  const t=state.trainer;
  if(!t||!state.running||commandBusy)return;
  renderTrainer();
  if(t.steps&&planTime(t)>=t.steps.at(-1).end){
    pauseRoute();saveRide();menuDlg.close();endDlg.querySelector("h2").textContent="Koniec planu";
    endDlg.querySelector("div button").hidden=true;endDlg.showModal();return;
  }
  const value=t.value;
  if(state.lastCommand===value)return;
  commandBusy=true;
  try{
    checkTrainer(t);await setTrainer(t,value);
    if(t===state.trainer){state.lastCommand=value;state.lastControlError="";}
  }catch(e){
    state.lastControlError=e.message;pauseRoute();saveRide();
  }finally{commandBusy=false;if(t===state.trainer)renderTrainer();}
}
async function easeOff(){
  const t=state.trainer;
  if(!state.free||!t)return;
  state.lastCommand=null;
  if(DEMO||!state.controlGranted||!state.device?.gatt?.connected)return;
  while(commandBusy&&state.controlGranted&&!state.running)await new Promise(ok=>setTimeout(ok,100));
  if(!state.controlGranted||state.running||state.trainer!==t)return;
  const r=targetRange(t.mode);if(!r)return;
  commandBusy=true;
  try{await setTrainer(t,r.min);}
  catch(e){alert("Trenażer nie potwierdził zmniejszenia obciążenia. Sprawdź urządzenie.");}
  finally{commandBusy=false;}
}

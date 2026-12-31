/* ELITE TRAIN — główny panel jazdy (moc w środku) i płynne śledzenie mapy */
const hudTop=document.createElement("div");hudTop.id="hudTop";
hudTop.innerHTML=`<div class="hud-main"><div class="hud-side heart"><small>♥ TĘTNO</small></div>
<div class="hud-power"><small>MOC</small><div class="hud-watts"></div><span id="hudZone">—</span></div><div class="hud-side cad"><small>KADENCJA</small></div></div>
<div class="hud-sub"><span class="hud-speed"></span><span id="hudZones"></span><span><b id="hudLeft">—</b> <small id="hudDone"></small></span></div>`;
hud.prepend(hudTop);
// Przenosimy istniejące pola, więc ich odświeżanie działa bez zmian.
const place=(id,box,unit)=>{box.append($(id));box.insertAdjacentHTML("beforeend",`<em>${unit}</em>`);};
place("heartRate",hudTop.querySelector(".heart"),"bpm");place("cadence",hudTop.querySelector(".cad"),"rpm");
place("power",hudTop.querySelector(".hud-watts"),"W");place("speed",hudTop.querySelector(".hud-speed"),"km/h");
document.querySelector(".ride-overlay").hidden=true;
$("hudZones").innerHTML=POWER_ZONES.map(z=>`<i style="--c:${z.color}">${z.name}</i>`).join("");
function updateZoneStrip(){
  const zone=currentPowerZone(state.lastPower);
  hudTop.querySelector(".hud-power").style.background=zone?zone.color:"";
  $("hudZone").textContent=zone?`${zone.name} · ${zone.label}`:state.ftp?"—":"ustaw FTP";
  for(const [i,c] of [...$("hudZones").children].entries()){
    const z=POWER_ZONES[i],active=z===zone;
    c.classList.toggle("on",active);
    if(active){
      const high=Number.isFinite(z.max)?z.max:2;
      const pct=Math.min(100,Math.max(0,100*(state.lastPower/state.ftp-z.min)/(high-z.min)));
      c.style.setProperty("--within",pct+"%");
      $("hudZones").ariaLabel=z.name+" · "+Math.round(state.lastPower)+" W · "+Math.round(pct)+"% skali strefy";
    }
  }
  if(!zone)$("hudZones").ariaLabel="Strefy mocy · brak danych lub FTP";
}
function updateHudTop(){
  const left=Math.max(0,state.totalM-state.positionM),ridden=state.positionM-state.startM,time=getElapsed();
  $("hudLeft").textContent=state.free?"bez trasy":fmtKm(left);
  // Czas do mety ze średniej prędkości od startu (po 200 m).
  const eta=!state.free&&!state.extraM&&ridden>200?` · ~${formatTime(left*time/ridden)}`:"";
  $("hudDone").textContent=state.free?"":`${Math.round(100*state.positionM/(state.totalM||1))}% trasy${eta}`;
  if(state.roam){$("hudLeft").textContent=fmtKm(ridden);$("hudDone").textContent="przejechano";}
  updateZoneStrip();
}

/* --- Rower w środku widocznej części mapy --- */
let touching=false;
for(const [ev,on] of [["touchstart",true],["touchend",false],["touchcancel",false]])$("map").addEventListener(ev,e=>touching=on&&e.touches.length>0,{passive:true});
function smoothPosition(){
  const age=state.running?Math.min(1.5,Math.max(0,(performance.now()-state.lastPositionAt)/1000)):0;
  const d=state.positionM+(age&&performance.now()-state.lastSpeedAt<1500&&Number.isFinite(state.lastSpeed)?state.lastSpeed/3.6*age:0);
  return state.free?d:Math.min(state.totalM,d);
}
setInterval(()=>{
  const map=state.map;
  if(state.free||!map||!state.running||!state.followMap||touching||document.hidden)return;
  if(map.isZooming()||map.isMoving())return;
  followPosition(smoothPosition());
},100);

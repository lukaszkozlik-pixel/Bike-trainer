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
  [...$("hudZones").children].forEach((c,i)=>c.classList.toggle("on",POWER_ZONES[i]===zone));
}
function updateHudTop(){
  const left=Math.max(0,state.totalM-state.positionM),ridden=state.positionM-state.startM,time=getElapsed();
  $("hudLeft").textContent=state.free?"bez trasy":fmtKm(left);
  // Czas do mety ze średniej prędkości od startu (po 200 m).
  const eta=!state.free&&!state.extraM&&ridden>200?` · ~${formatTime(left*time/ridden)}`:"";
  $("hudDone").textContent=state.free?"":`${Math.round(100*state.positionM/(state.totalM||1))}% trasy${eta}`;
  updateZoneStrip();
}

/* --- Rower w środku widocznej części mapy --- */
let touching=false;
for(const [ev,on] of [["touchstart",true],["touchend",false],["touchcancel",false]])$("map").addEventListener(ev,e=>touching=on&&e.touches.length>0,{passive:true});
function smoothPosition(){
  const age=state.running?Math.min(1.5,Math.max(0,(performance.now()-state.lastPositionAt)/1000)):0;
  const d=state.positionM+(age&&Number.isFinite(state.lastSpeed)?state.lastSpeed/3.6*age:0);
  return state.free?d:Math.min(state.totalM,d);
}
setInterval(()=>{
  const map=state.map;
  if(!map||!state.running||!state.followMap||touching||map._animatingZoom||document.hidden)return;
  const p=pointAt(smoothPosition());if(!p)return;
  const ll=L.latLng(p.lat,p.lon);state.positionMarker.setLatLng(ll);
  const box=map.getContainer().getBoundingClientRect(),panel=document.querySelector(".ride-bottom").getBoundingClientRect(),over=hud.getBoundingClientRect();
  const wide=panel.right<box.right-60; // poziomo: panele stoją z boku
  const x=box.width/2,y=wide?box.height/2:(Math.max(box.top,over.bottom)+Math.min(box.bottom,panel.top))/2-box.top;
  const off=map.latLngToContainerPoint(ll).subtract([x,y]).round();
  if(off.x||off.y)map.panBy(off,{animate:false});
},100);

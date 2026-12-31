/* ELITE TRAIN — pamięć i status urządzeń Bluetooth */
const DEVICES_KEY="eliteTrainDevices";
const savedDevices=()=>{try{return JSON.parse(preferences.getItem(DEVICES_KEY))||{};}catch(e){return {};}};
function rememberDevice(kind,device){
  try{preferences.setItem(DEVICES_KEY,JSON.stringify({...savedDevices(),[kind]:{id:device.id,name:device.name||""}}));}catch(e){console.warn(e);}
}
let hrBattery=null,reconnecting=false;
async function reconnectDevices(){
  if(state.simulating||DEMO||reconnecting||!navigator.bluetooth?.getDevices)return;
  reconnecting=true;
  try{
    const known=await navigator.bluetooth.getDevices(),saved=savedDevices();
    for(const [kind,connect,current] of [["trainer",connectTrainer,()=>state.device],["hr",connectHeartRate,()=>state.hrDevice]]){
      const d=known.find(k=>k.id===saved[kind]?.id);
      if(d&&!current()?.gatt?.connected)await connect(d);
    }
  }catch(e){console.warn("Automatyczne łączenie nieudane",e);}
  reconnecting=false;renderDeviceStatus();
}
const sensorPanel=$("connectBtn").closest(".card");
sensorPanel.id="sensorPanel";
sensorPanel.querySelector("h3").textContent="Sprzęt";
const equipmentGrid=document.createElement("div");
equipmentGrid.id="deviceStatus";
sensorPanel.querySelector("h3").after(equipmentGrid);
const sensorIcons={
  connectBtn:SPORT_ICONS.bike,
  connectHrBtn:"M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7ZM3 12h5l2-3 3 6 2-3h6",
  readPower:"M14 2 4 14h7l-1 8 10-12h-7Z",
  readCadence:"M5 5a10 10 0 1 1-2 12M5 5v5M5 5h5M12 12l5 4M16 16h3M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  readSpeed:"M3 19a10 10 0 1 1 18 0ZM12 15l5-6M6 13h1m10 0h1M12 7v1"
};
for(const [id,title] of Object.entries({connectBtn:"Trenażer",connectHrBtn:"Pulsometr",readPower:"Moc",readCadence:"Kadencja",readSpeed:"Prędkość"})){
  const el=$(id)||document.createElement("div");
  el.id=id;el.className="sensor";
  el.innerHTML=svgIcon(sensorIcons[id])+'<b>'+title+'</b><strong></strong><small></small>';
  equipmentGrid.append(el);
}
sensorPanel.querySelector(".hr-connect-row").hidden=true;
function renderDeviceStatus(){
  const saved=savedDevices(),now=performance.now();
  const trainer=!!state.device?.gatt?.connected,hr=!!state.hrDevice?.gatt?.connected;
  const ready=trainer&&state.controlGranted&&!!(state.controlMode||state.ranges?.power||state.ranges?.resistance);
  const recent=t=>Number.isFinite(t)&&now-t<5000;
  function show(id,level,main,info){
    const el=$(id);
    el.dataset.status=level;
    const value=el.querySelector("strong"),note=el.querySelector("small");
    if(value.textContent!==main)value.textContent=main;
    if(note.textContent!==info)note.textContent=info;
    if(el.tagName==="BUTTON")el.disabled=!!state.simulating;
  }
  const linkName=(device,last)=>device?.name||last?.name||"Bluetooth LE";
  const hasHr=hr&&state.hrCharacteristic&&recent(state.hrSampleAt)&&Number.isFinite(state.hrBpm)&&state.hrBpm>0;
  if(state.simulating){
    for(const id of Object.keys(sensorIcons))show(id,"off","—","Tryb symulacji");
  }else{
    show("connectBtn",ready?"ok":trainer?"wait":"off",
      ready?(state.controlMode?"Połączono":state.ranges.power?"Sterowanie ERG":"Sterowanie oporem"):trainer?"Brak sterowania":"Połącz",
      linkName(state.device,saved.trainer));
    show("connectHrBtn",hasHr?"ok":hr?"wait":"off",
      hasHr?state.hrBpm+" bpm":hr?"Brak odczytu":$("hrStatus").classList.contains("searching")?"Łączenie…":"Połącz",
      linkName(state.hrDevice,saved.hr)+(hr&&hrBattery!=null?" · "+hrBattery+"%":""));
    for(const [id,time,value,unit] of [
      ["readPower",state.powerAt,state.lastPower,"W"],
      ["readCadence",state.cadenceAt,state.lastCadence,"rpm"],
      ["readSpeed",state.sensorAt,state.sensorSpeed,"km/h"]]){
      const live=trainer&&recent(time)&&Number.isFinite(value);
      show(id,live?"ok":trainer?"wait":"off",live?value.toLocaleString("pl-PL",{maximumFractionDigits:id==="readSpeed"?1:0}):"—",
        live?unit:trainer?"Brak danych":unit);
    }
  }
  $("reconnectBtn").disabled=!!state.simulating||reconnecting;
}
async function readHrBattery(){
  hrBattery=null;
  try{const s=await state.hrServer.getPrimaryService("battery_service"),c=await s.getCharacteristic("battery_level");hrBattery=(await c.readValue()).getUint8(0);}catch(e){/* nie każdy pulsometr podaje baterię */}
}
sensorPanel.insertAdjacentHTML("beforeend",'<button id="reconnectBtn" type="button" class="secondary">Połącz zapamiętane</button><p id="deviceHint"></p>');
if(navigator.bluetooth?.getDevices)$("reconnectBtn").onclick=reconnectDevices;
else{$("reconnectBtn").hidden=true;$("deviceHint").textContent="Dotknij kafelka trenażera lub pulsometru, żeby połączyć sprzęt.";}
new MutationObserver(()=>{if(settingsDlg.open)renderDeviceStatus();}).observe(settingsDlg,{attributes:true,attributeFilter:["open"]});
setInterval(()=>{if(settingsDlg.open)renderDeviceStatus();},1000);
renderDeviceStatus();setTimeout(reconnectDevices,800);

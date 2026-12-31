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
function renderDeviceStatus(){
  const saved=savedDevices(),name=(d,s)=>d?.name||s?.name||"brak zapisanego";
  const trainer=state.device?.gatt?.connected,hr=state.hrDevice?.gatt?.connected;
  $("deviceStatus").textContent=[
    `Trenażer: ${name(state.device,saved.trainer)} — ${trainer?"połączony":"rozłączony"}`,
    trainer?`Sterowanie: ${state.controlGranted?"przyznane":"brak"} • tryb: ${state.controlMode||"nierozpoznany"}`:"",
    trainer&&Number.isFinite(state.lastPower)?`Odczyt: ${state.lastPower} W`:"",
    `Pulsometr: ${name(state.hrDevice,saved.hr)} — ${hr?"połączony":"rozłączony"}`,
    hr?`Tętno: ${state.hrBpm??"—"} bpm • bateria: ${hrBattery??"brak danych"}${hrBattery===null?"":"%"}`:""
  ].filter(Boolean).join("\n");
}
async function readHrBattery(){
  hrBattery=null;
  try{const s=await state.hrServer.getPrimaryService("battery_service"),c=await s.getCharacteristic("battery_level");hrBattery=(await c.readValue()).getUint8(0);}catch(e){/* nie każdy pulsometr podaje baterię */}
}
settingsDlg.querySelector(".card").insertAdjacentHTML("beforeend",'<p id="deviceStatus" role="status"></p><button id="reconnectBtn" type="button" class="secondary">Połącz zapamiętane</button><p id="deviceHint"></p>');
if(navigator.bluetooth?.getDevices)$("reconnectBtn").onclick=reconnectDevices;
else{$("reconnectBtn").hidden=true;$("deviceHint").textContent="Ta przeglądarka nie pozwala łączyć zapamiętanych urządzeń bez listy wyboru.";}
setInterval(()=>{if(settingsDlg.open)renderDeviceStatus();},1000);
renderDeviceStatus();setTimeout(reconnectDevices,800);

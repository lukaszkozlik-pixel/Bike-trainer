/* Osobne preferencje tras i trenażera. Przełączenie widoku nie zmienia sesji. */
const layouts={classic:"Klasyczny",map:"Mapa",sport:"Sportowy",erg:"ERG",minimal:"Minimalistyczny",climb:"Podjazd"};
const fieldInfo={
  watts:["Moc","W"],heart:["Tętno","bpm"],cad:["Kadencja","rpm"],time:["Czas",""],
  speed:["Prędkość","km/h"],dist:["Przejechane","km"],grade:["Nachylenie","%"],height:["Wysokość","m"],
  left:["Zostało","km"],avg:["Śr. prędkość","km/h"],zone:["Strefa mocy",""],target:["Cel ERG","W"]
};
const defaultFields={
  map:["watts","speed","grade"],sport:["watts","heart","cad","time","speed","dist"],
  erg:["watts","cad","heart","time"],minimal:["watts","heart","cad","time"],climb:["watts","grade","heart","cad"]
};
const views={route:"classic",trainer:"classic",auto:false,night:false,from:"21:00",until:"06:00",fields:{}};
try{
  const saved=JSON.parse(preferences.getItem("eliteTrainViews")||"{}");
  for(const key of ["route","trainer"])if(availableLayouts(key==="trainer").includes(saved[key]))views[key]=saved[key];
  for(const key of ["night","auto"])views[key]=saved[key]===true;
  for(const key of ["from","until"])if(/^([01]\d|2[0-3]):[0-5]\d$/.test(saved[key]))views[key]=saved[key];
  for(const [key,def] of Object.entries(defaultFields)){
    const a=saved.fields?.[key];
    if(Array.isArray(a)&&a.length===def.length&&a.every(k=>Object.hasOwn(fieldInfo,k)))views.fields[key]=a;
  }
}catch{}
for(const [key,def] of Object.entries(defaultFields)){
  const fields=views.fields[key]??=def.slice();
  fields.forEach((v,i)=>{if(fields.indexOf(v)!==i)fields[i]=def.find(k=>!fields.includes(k));});
}
function availableLayouts(indoor){
  return indoor?["classic","erg","sport","minimal"]:["classic","map","sport","minimal","climb"];
}
function scheduledNight(now=new Date()){
  const time=String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");
  return views.night&&(views.from>views.until?time>=views.from||time<views.until:time>=views.from&&time<views.until);
}
function refreshNight(){
  const night=scheduledNight();
  if(document.documentElement.classList.contains("nightRide")!==night){
    document.documentElement.classList.toggle("nightRide",night);applyTheme();
  }
}
setInterval(refreshNight,30000);document.addEventListener("visibilitychange",refreshNight);refreshNight();
const viewCard=document.createElement("section");viewCard.className="card";viewCard.id="viewCard";
viewCard.innerHTML=`<h3>Ekran jazdy</h3>
<label>Na trasie<select id="routeLayout"></select></label>
<label>Rower / ERG<select id="trainerLayout"></select></label>
<label>Przełącz na podjazd automatycznie<input type="checkbox" id="climbAuto"></label>
<small>Na wykrytym podjeździe od 300 m i średnio 3% pokażemy jego profil. Po szczycie wróci poprzedni widok.</small>
<details><summary>Pola danych</summary>
<label>Edytowany widok<select id="fieldLayout"></select></label>
<div id="fieldSlots"></div><button class="secondary" id="resetFields">Przywróć domyślne pola</button></details>
<label>Noc według zegara<input id="nightClock" type="checkbox"></label>
<div id="nightHours"><label>Od<input type="time" id="nightFrom"></label><label>Do<input type="time" id="nightUntil"></label></div>
<small>Tryb nocny włącza ciemny motyw i przyciemnia mapę. Poza tymi godzinami obowiązuje motyw z ustawień wyglądu.</small>`;
rideSettings.after(viewCard);
$("rideOptions").insertAdjacentHTML("afterbegin",'<label id="viewSwitch">Widok jazdy<select id="liveLayout"></select></label>');
const stage=$("rideStage"),dashboard=document.createElement("section");
dashboard.id="dashboard";
dashboard.innerHTML=`<div id="metricGrid"></div><section id="climbPanel"><div><b id="ascentName"></b><span id="ascentLeft"></span><button id="leaveClimb" aria-label="Zamknij podjazd">✕</button></div><div id="ascentLive"></div><canvas id="ascentGraph" aria-label="Profil podjazdu"></canvas><div><span id="ascentGain"></span><span id="ascentGrade"></span></div></section><div id="ergQueue"></div>`;
stage.append(dashboard);
$("hudClimb").insertAdjacentHTML("afterend",'<small id="liveSurface"></small>');
function fillLayouts(sel,keys,val){
  sel.replaceChildren(...keys.map(k=>new Option(layouts[k],k)));sel.value=val;
}
let lastLayout="",ignoredClimb=null,activeClimb=null,overrideView=false,previousRouteLayout="classic";
function saveViews(){
  preferences.setItem("eliteTrainViews",JSON.stringify(views));
  refreshNight();updateDashboard(true);
}
function pickLayout(key,value){
  if(key==="route"&&value==="climb"&&views.route!=="climb")previousRouteLayout=views.route;
  views[key]=value;$(key+"Layout").value=value;
  if((state.free?"trainer":"route")===key){
    ignoredClimb=activeClimb;overrideView=false;
  }
  saveViews();
}
for(const key of ["route","trainer"]){
  const sel=$(key+"Layout");fillLayouts(sel,availableLayouts(key==="trainer"),views[key]);
  sel.onchange=()=>pickLayout(key,sel.value);
}
$("liveLayout").onchange=e=>pickLayout(state.free?"trainer":"route",e.target.value);
$("climbAuto").checked=views.auto;
$("climbAuto").onchange=e=>{views.auto=e.target.checked;ignoredClimb=null;saveViews();};
$("nightClock").checked=views.night;$("nightHours").hidden=!views.night;
$("nightClock").onchange=e=>{views.night=e.target.checked;$("nightHours").hidden=!views.night;saveViews();};
for(const key of ["from","until"]){
  const el=key==="from"?$("nightFrom"):$("nightUntil");el.value=views[key];
  el.onchange=()=>{if(!el.value){el.value=views[key];return;}views[key]=el.value;saveViews();};
}
fillLayouts($("fieldLayout"),Object.keys(defaultFields),"sport");
function editFields(){
  const mode=$("fieldLayout").value,box=$("fieldSlots");box.replaceChildren();
  views.fields[mode].forEach((key,i)=>{
    const label=document.createElement("label"),sel=document.createElement("select");
    label.append("Pole "+(i+1),sel);
    for(const [id,[name]] of Object.entries(fieldInfo))sel.add(new Option(name,id));
    sel.value=key;
    sel.onchange=()=>{
      const fields=views.fields[mode],other=fields.indexOf(sel.value);
      if(other>=0)fields[other]=fields[i];
      fields[i]=sel.value;saveViews();editFields();
    };
    box.append(label);
  });
}
$("fieldLayout").onchange=editFields;editFields();
$("resetFields").onclick=()=>{const key=$("fieldLayout").value;views.fields[key]=defaultFields[key].slice();editFields();saveViews();};
$("leaveClimb").onclick=()=>{
  ignoredClimb=activeClimb;
  if(views.route==="climb")pickLayout("route",previousRouteLayout);else updateDashboard(true);
};
function renderAscent(){
  $("ascentLive").textContent="Czas "+formatTime(getElapsed())+" · "+(state.lastSpeed??0).toFixed(1).replace(".",",")+" km/h";
  const pos=state.positionM,c=hudPoints===state.points?climbs.find(c=>c.to>pos):null;
  if(!hasElevations()){
    $("ascentName").textContent="Brak danych wysokości";
    for(const id of ["ascentLeft","ascentGain","ascentGrade"])$(id).textContent="";
    $("ascentGraph").width=960;return;
  }
  const a=c?.from??pos,b=c?.to??Math.min(state.totalM,pos+1000);
  $("ascentName").textContent=!c?"Profil przed Tobą":a>pos?"Podjazd za "+fmtKm(a-pos):"Do szczytu";
  $("ascentLeft").textContent=fmtKm(b-Math.max(a,pos));
  const remain=Math.max(pos,a),delta=elevationAt(b)-elevationAt(remain);
  $("ascentGain").textContent=(delta>0?"+":"")+Math.round(delta)+" m";
  $("ascentGrade").textContent="Średnio "+(100*delta/Math.max(1,b-remain)).toFixed(1).replace(".",",")+"%";
  const canvas=$("ascentGraph"),ctx=canvas.getContext("2d"),w=canvas.width=960,h=canvas.height=240;
  const e=Array.from({length:121},(_,i)=>elevationAt(a+(b-a)*i/120)),lo=Math.min(...e),span=Math.max(2,Math.max(...e)-lo);
  const y=i=>h-12-(e[i]-lo)/span*(h-35);
  for(let i=0;i<120;i++){
    ctx.fillStyle=slopeColor(12000*(e[i+1]-e[i])/Math.max(1,b-a));ctx.beginPath();
    ctx.moveTo(i*8,h);ctx.lineTo(i*8,y(i));ctx.lineTo(i*8+9,y(i+1));ctx.lineTo(i*8+9,h);ctx.fill();
  }
  if(pos>=a){
    const x=Math.min(w-3,Math.max(3,(pos-a)*w/Math.max(1,b-a)));
    ctx.fillStyle="#08131c91";ctx.fillRect(0,0,x,h);ctx.fillStyle="#fff";ctx.fillRect(x-3,0,6,h);
  }
}
function nextIntervals(){
  const t=state.trainer,steps=t?.steps,box=$("ergQueue");
  if(!steps){box.textContent="Sterowanie ręczne · "+$("target").textContent;return;}
  const sec=planTime(t),i=steps.findIndex(s=>s.end>sec);
  if(i<0){box.textContent="Koniec planu";return;}
  box.replaceChildren(...steps.slice(i,i+3).map((s,k)=>{
    const row=document.createElement("div"),factor=(t.intensity||100)/100;
    row.textContent=(k?"Etap "+(i+k+1):"Teraz")+" · "+Math.round(s.watts*factor)+(s.to!=null?" → "+Math.round(s.to*factor):"")+" W · "+formatTime(Math.ceil(k?s.seconds:s.end-sec))+(s.cad?" · "+s.cad+" rpm":"");
    return row;
  }));
}
function updateDashboard(force=false){
  if(!document.body.classList.contains("ride-mode")||viewing)return;
  const onRoad=!state.free&&state.points.length>1;
  if(!onRoad&&!state.free)return;
  const d=state.positionM;
  activeClimb=onRoad&&hudPoints===state.points?climbs.find(c=>c.from<=d&&c.to>d):null;
  if(!activeClimb)ignoredClimb=null;
  overrideView=!!(views.auto&&activeClimb&&activeClimb!==ignoredClimb);
  const mode=overrideView?"climb":state.free?views.trainer:views.route;
  const key=mode+"-"+state.free;
  if(force||lastLayout!==key){
    lastLayout=key;stage.dataset.layout=mode;
    fillLayouts($("liveLayout"),availableLayouts(state.free),mode);
    $("viewSwitch").firstChild.nodeValue=overrideView?"Widok · auto":"Widok jazdy";
    $("metricGrid").replaceChildren(...(views.fields[mode]||[]).map(k=>{
      const el=document.createElement("div");el.dataset.metric=k;
      el.innerHTML="<small>"+fieldInfo[k][0]+"</small><b></b><span>"+fieldInfo[k][1]+"</span>";
      return el;
    }));
    requestAnimationFrame(()=>{state.map?.resize();drawPerformanceChart();if(onRoad)drawProfile();});
  }
  $("liveSurface").textContent="";
  if(mode==="classic")return;
  const time=getElapsed(),dist=Math.max(0,state.extraM+d-state.startM),num=v=>Number.isFinite(v)?v.toFixed(1).replace(".",","):"—";
  const data={watts:state.lastPower,heart:state.simulating||state.hrDevice?.gatt?.connected?state.hrBpm:null,cad:state.lastCadence==null?null:Math.round(state.lastCadence),time:formatTime(time),
    speed:num(state.lastSpeed),dist:num(dist/1000),grade:onRoad?num(gradeAt(d)):"—",height:onRoad&&hasElevations()?Math.round(elevationAt(d)):"—",
    left:onRoad&&!state.roam?num((state.totalM-d)/1000):"—",avg:time?num(dist*3.6/time):"—",zone:currentPowerZone(state.lastPower)?.name,target:state.trainer?.mode==="power"||state.trainer?.steps?state.trainer.value:null};
  for(const tile of $("metricGrid").children){
    const value=String(data[tile.dataset.metric]??"—"),el=tile.querySelector("b");
    if(tile.dataset.metric==="watts"){
      const zone=currentPowerZone(state.lastPower);
      tile.style.backgroundColor=zone?.color||"";
      tile.classList.toggle("inZone",!!zone);
      tile.style.color=zone?"#081626":"";
    }
    if(el.textContent===value)continue;
    el.textContent=value;
    el.style.maxWidth="100%";
    el.style.fontSize="";
    if(value.length>4&&el.scrollWidth>tile.clientWidth-6){
      el.style.fontSize=Math.floor(parseFloat(getComputedStyle(el).fontSize)*(tile.clientWidth-8)/el.scrollWidth)+"px";
    }
  }
  if(mode==="climb")renderAscent();
  if(mode==="erg")nextIntervals();
}
setInterval(()=>{if(!document.hidden)updateDashboard();},400);

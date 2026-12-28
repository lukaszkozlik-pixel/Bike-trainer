/* ELITE TRAIN — przepływ: ekran główny → trasy → podgląd → jazda */
const home=document.createElement("section");home.id="home";
home.innerHTML=`<h1>ELITE <em>TRAIN</em></h1><button id="resumeTile" class="wide" hidden>▶ Wróć do treningu</button>
<div class="tiles"><button data-go="routes"><i></i>Rower</button><button data-go="history"><i>📋</i>Historia treningów</button><button data-go="settings"><i>⚙️</i>Ustawienia</button></div><p id="homeStatus" role="status"></p>`;
document.body.append(home);
const routesDlg=sheet("routesDlg","Rower — trasy"),routeDlg=sheet("routeDlg","Trasa");
document.querySelectorAll(".sheet:not(#menuDlg) header button").forEach(b=>{b.textContent="←";b.setAttribute("aria-label","Wstecz");b.parentElement.prepend(b);});
// Ustawienia w dwóch opisanych kartach.
{const box=settingsDlg.lastElementChild,parts=[...box.children],card=(title,els)=>{const c=document.createElement("div");c.className="card";c.innerHTML=`<h3>${title}</h3>`;c.append(...els);box.append(c);};card("Urządzenia",parts.slice(0,2));card("Trening",parts.slice(2));}

const activeRide=()=>state.rec.length>0&&state.done!==state.rec[0].ts;
function goHome(){
  if(state.running){pauseRoute();saveRide();}
  if(document.body.classList.contains("ride-mode"))toggleRideMode();
  home.hidden=false;$("resumeTile").hidden=!activeRide();$("homeStatus").textContent="";setTimeout(refreshResume,400);
}
const goRide=()=>{home.hidden=true;if(!document.body.classList.contains("ride-mode"))toggleRideMode();window.scrollTo(0,0);setTimeout(()=>{updateHud();state.map?.invalidateSize();drawProfile();drawPerformanceChart();});};
const mayLeave=async()=>{if(!activeRide())return true;if(!confirm("Masz niezakończony trening. Zostanie w historii. Wybrać nową trasę?"))return false;await saveRide();return true;};

async function showRoutes(){
  const box=routesDlg.lastElementChild;box.textContent="Wczytywanie…";routesDlg.showModal();
  let all;try{all=await dbRequest("readonly",s=>s.getAll())||[];}catch(e){box.textContent="Nie można odczytać tras. Spróbuj ponownie.";return;}
  box.textContent=all.length?"":"Brak tras. Dodaj pierwszą z pliku GPX.";
  const add=document.createElement("button");add.id="addGpxBtn";add.type="button";add.className="primary";add.textContent="➕ Dodaj z GPX";
  add.onclick=async()=>{if(await mayLeave()){routesDlg.close();$("gpxInput").value="";$("gpxInput").click();}};box.prepend(add);
  const gen=document.createElement("button");gen.id="genBtn";gen.type="button";gen.className="secondary";gen.textContent="🧭 Generuj trasę";gen.onclick=openGenerator;add.after(gen);
  const seen=new Set();
  for(const r of all.sort((a,b)=>!!b.fav-!!a.fav||b.savedAt-a.savedAt)){
    const key=routeKey(r.points);if(seen.has(key))continue;seen.add(key);
    const b=document.createElement("button");b.className="card route";b.innerHTML="<b></b><small></small>";
    b.firstChild.textContent=r.name.replace(/\.gpx$/i,"").replace(/_+/g," ");
    b.lastChild.textContent=fmtKm(r.totalM);
    b.onclick=async()=>{if(!await mayLeave())return;await loadSavedRoute(r.id);$("savedRoutes").value=r.id;routesDlg.close();openRoute();};
    const star=document.createElement("button");star.type="button";star.className="fav";
    star.textContent=r.fav?"★":"☆";star.setAttribute("aria-label",r.fav?"Usuń z ulubionych":"Dodaj do ulubionych");
    star.onclick=async()=>{await toggleFav(r.id);routesDlg.close();showRoutes();};
    const row=document.createElement("div");row.className="route-row";row.append(b,star);box.append(row);
  }
}
let previewMap=null;
async function openRoute(){
  const box=routeDlg.lastElementChild,el=state.points.map(p=>p.ele);let up=0;for(let i=1;i<el.length;i++)up+=Math.max(0,el[i]-el[i-1]);
  routeDlg.querySelector("h2").textContent=state.routeName.replace(/\.gpx$/i,"").replace(/_+/g," ");
  const stat=(v,l)=>`<div><b>${v}</b><small>${l}</small></div>`;
  box.innerHTML=`<div id="previewMap"></div><div class="sum-grid">${stat(fmtKm(state.totalM),"Długość")}${stat(Math.round(up)+" m","Przewyższenie")}${stat(Math.round(el.reduce((a,b)=>Math.max(a,b)))+" m","Najwyższy punkt")}</div><canvas id="previewProfile"></canvas><p class="route-meta">${state.points.length} punktów • wysokości: <span id="previewSource"></span></p><p id="previewTime">Sprawdzam historię…</p><div class="go"><button id="goBtn" class="primary">JEDŹ ▶</button><button id="delRoute" class="secondary">Usuń trasę</button></div>`;
  $("previewSource").textContent=state.elevationSource;routeDlg.showModal();drawSummaryProfile(0,$("previewProfile"));
  if(window.L){previewMap=L.map("previewMap",{dragging:false,touchZoom:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,zoomControl:false,tap:false});setBaseLayer(previewMap);$("previewMap").after(layerButton(()=>previewMap));const line=L.polyline(state.points.map(p=>[p.lat,p.lon]),{color:"#e5484d",weight:5}).addTo(previewMap);previewMap.fitBounds(line.getBounds(),{padding:[16,16]});}
  $("delRoute").onclick=async()=>{if(!confirm("Usunąć tę trasę? Historia treningów zostanie."))return;await deleteSavedRoute();routeDlg.close();showRoutes();};
  const startAt=addStartPicker();
  $("goBtn").onclick=()=>{if($("startBtn").disabled){$("previewTime").textContent="Połącz Direto, zamknij ustawienia i naciśnij JEDŹ jeszcze raz.";settingsDlg.showModal();return;}if(!state.hrDevice?.gatt?.connected&&!confirm("Pulsometr nie jest połączony. Jechać bez tętna?")){settingsDlg.showModal();return;}state.startM=startAt();state.positionM=state.startM;routeDlg.close();goRide();updateLive();$("startBtn").click();};
  try{
    const key=routeKey(state.points),same=(await rideTx("readonly",s=>s.getAll())).filter(r=>routeKey(r.points)===key),full=same.filter(r=>!r.startM&&r.dist>=state.totalM*.98);
    $("previewTime").textContent=full.length?`Najlepszy czas: ${formatTime(Math.min(...full.map(r=>r.routeTime??r.elapsed)))} • przejazdów: ${full.length}`:same.length?`Ostatnio: ${fmtKm(same[same.length-1].dist)} w ${formatTime(same[same.length-1].elapsed)}`:"Jeszcze nie jechana.";
    showClimbRecords(same);
  }catch(e){$("previewTime").textContent="";}
}
routeDlg.addEventListener("close",()=>{previewMap?.remove();previewMap=null;});

home.onclick=async e=>{
  const go=e.target.closest("button")?.dataset.go;
  if(e.target.id==="resumeTile")goRide();
  else if(go==="routes")showRoutes();
  else if(go==="history"){renderHistory();historyDlg.showModal();}
  else if(go==="settings")settingsDlg.showModal();
};
// Po wczytaniu i zapisaniu GPX od razu podgląd trasy.
function afterRouteSaved(){if(!home.hidden){$("homeStatus").textContent="";openRoute();}}
new MutationObserver(()=>{if(!home.hidden){const t=$("routeInfo").textContent;$("homeStatus").textContent=t.includes("pobieranie")?t:"";}}).observe($("routeInfo"),{childList:true,characterData:true,subtree:true});

$("finishBtn").addEventListener("click",()=>{if(!$("summary").hidden)state.done=state.rec[0].ts;});
document.addEventListener("click",e=>{if(e.target.id!=="closeSumBtn")return;const fromHistory=!!viewing;setTimeout(()=>{if(fromHistory){renderHistory();historyDlg.showModal();}else goHome();});},true);

/* --- Wznawianie (do godziny od przerwania) --- */
const resumable=r=>!r.finished&&r.rec.length&&Date.now()-r.rec[r.rec.length-1].ts<=RESUME_MS;
async function resumeRide(r){
  if(state.running)return;
  if(!resumable(r)){alert("Nie można wznowić: minęła ponad godzina od przerwania.");return;}
  Object.assign(state,{points:r.points,routeName:r.name,title:r.title||"",startM:r.startM||0,extraM:r.extraM||0,free:!!r.free,routeTime:r.routeTime??null,elapsedBase:r.elapsed,done:null,lastCommand:null,lastPositionAt:0,lastHrChartAt:-Infinity,rec:r.rec,
    powerLog:[],hrLog:[]});
  for(const s of r.rec){const sec=Math.floor(s.t??0);if(Number.isFinite(s.power))state.powerLog[sec]={sum:s.power,n:1};state.hrLog.push({t:sec,hr:s.hr});}
  buildDistances();updateRouteUI();state.positionM=Math.min(state.free?Infinity:state.totalM,state.startM+r.dist-state.extraM);
  $("finishBtn").disabled=false;$("startBtn").disabled=!state.controlGranted;document.body.classList.add("paused");
  historyDlg.close();goRide();drawMap();updateLive();drawPerformanceChart();
  if(!state.controlGranted)settingsDlg.showModal();
}
async function refreshResume(){
  let last=null;
  if(!activeRide())try{last=(await rideTx("readonly",s=>s.getAll())).filter(resumable).pop()||null;}catch(e){console.warn(e);}
  const tile=$("resumeTile");tile.hidden=!activeRide()&&!last;
  tile.textContent=last?"▶ Wznów przerwany trening":"▶ Wróć do treningu";
  tile.onclick=e=>{e.stopPropagation();if(last)resumeRide(last);else goRide();};
}
refreshResume();

/* --- Punkt startu na trasie --- */
function addStartPicker(){
  let startIdx=0;
  $("previewProfile").insertAdjacentHTML("afterend",`<label class="start-pick"><span id="startLabel">Start: początek trasy</span><input id="startRange" type="range" min="0" max="${state.points.length-2}" value="0"><small>Przesuń suwak albo dotknij trasy na mapie.</small></label>`);
  let mark=null;
  const pick=i=>{
    startIdx=Math.max(0,Math.min(state.points.length-2,i));$("startRange").value=startIdx;
    $("startLabel").textContent=startIdx?`Start: ${fmtKm(state.distances[startIdx])} • zostaje ${fmtKm(state.totalM-state.distances[startIdx])}`:"Start: początek trasy";
    const p=state.points[startIdx];
    if(previewMap){mark||=L.circleMarker([p.lat,p.lon],{radius:9,color:"#fff",weight:3,fillColor:"#1a9c5b",fillOpacity:1}).addTo(previewMap);mark.setLatLng([p.lat,p.lon]);}
  };
  $("startRange").oninput=e=>pick(Number(e.target.value));
  previewMap?.on("click",e=>{const k=Math.cos(e.latlng.lat*Math.PI/180);let best=0,min=Infinity;state.points.forEach((p,i)=>{const d=(p.lat-e.latlng.lat)**2+((p.lon-e.latlng.lng)*k)**2;if(d<min){min=d;best=i;}});pick(best);});
  pick(0);
  return ()=>state.distances[startIdx];
}

/* --- Ulubione i dodawanie GPX z listy tras --- */
async function toggleFav(id){
  const r=(await dbRequest("readonly",s=>s.getAll())).find(x=>x.id===id);if(!r)return;
  r.fav=!r.fav;await dbRequest("readwrite",s=>s.put(r));return r.fav;
}

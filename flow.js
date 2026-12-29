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
  cancelWait();
  leaveMusic();
  if(state.running){pauseRoute();saveRide();}
  if(document.body.classList.contains("ride-mode"))toggleRideMode();
  home.hidden=false;$("resumeTile").hidden=!activeRide();$("homeStatus").textContent="";setTimeout(refreshResume,400);
}
const goRide=()=>{home.hidden=true;if(!document.body.classList.contains("ride-mode"))toggleRideMode();showStudio();if(!state.free&&!state.map)initMap();window.scrollTo(0,0);setTimeout(()=>{updateHud();state.map?.resize();drawProfile();drawPerformanceChart();});};
const mayLeave=async()=>{if(!activeRide())return true;if(!confirm("Masz niezakończony trening. Zostanie w historii. Wybrać nową trasę?"))return false;await saveRide();return true;};

async function showRoutes(){
  const box=routesDlg.lastElementChild;box.textContent="Wczytywanie…";routesDlg.showModal();
  let all;try{await appReady;all=state.db?await dbRequest("readonly",s=>s.getAll()):[];}catch(e){box.textContent="Nie można odczytać tras. Spróbuj ponownie.";return;}
  box.textContent=all.length?"":"Brak tras. Dodaj pierwszą z pliku GPX.";
  const add=document.createElement("button");add.id="addGpxBtn";add.type="button";add.className="primary";add.textContent="➕ Dodaj z GPX";
  add.onclick=async()=>{if(await mayLeave()){routesDlg.close();$("gpxInput").value="";$("gpxInput").click();}};box.prepend(add);

  const cached=new Set(await packTx("readonly",s=>s.getAllKeys()).catch(()=>[]));
  const seen=new Set();
  for(const r of all.sort((a,b)=>!!b.fav-!!a.fav||b.savedAt-a.savedAt)){
    const key=routeKey(r.points);if(seen.has(key))continue;seen.add(key);
    const b=document.createElement("button");b.className="card route";b.innerHTML="<b></b><small></small>";
    b.firstChild.textContent=r.name.replace(/\.gpx$/i,"").replace(/_+/g," ");
    b.lastChild.textContent=fmtKm(r.totalM)+(cached.has(r.id)?" · ✓ Offline":"");
    b.onclick=async()=>{if(!await mayLeave())return;await loadSavedRoute(r.id);$("savedRoutes").value=r.id;routesDlg.close();openRoute();};
    const star=document.createElement("button");star.type="button";star.className="fav";
    star.textContent=r.fav?"★":"☆";star.setAttribute("aria-label",r.fav?"Usuń z ulubionych":"Dodaj do ulubionych");
    star.onclick=async()=>{await toggleFav(r.id);routesDlg.close();showRoutes();};
    const row=document.createElement("div");row.className="route-row";row.append(b,star);box.append(row);
  }
}
let previewMap=null;
const previewBox=routeDlg.querySelector(":scope > div");
function openRoute(){
  previewMap?.remove();
  const original=state.points,name=state.routeName,source=state.elevationSource;
  const title=routeDlg.querySelector("h2");
  title.textContent=name.replace(/\.gpx$/i,"").replace(/_+/g," ");
  // Cały podgląd, w tym pojedynczy suwak, ma jeden stały kontener.
  previewBox.innerHTML=`
    <div id="previewMap"></div>
    ${slopeLegend()}
    <div class="sum-grid">
      <div><b id="previewLength"></b><small>Długość</small></div>
      <div><b id="previewGain"></b><small>Przewyższenie</small></div>
      <div><b id="previewMax"></b><small>Najwyższy punkt</small></div>
    </div>
    <div class="seg" role="group" aria-label="Kierunek jazdy" id="direction">
      <button type="button" id="forwardBtn" aria-pressed="true">Od początku</button>
      <button type="button" id="reverseBtn" aria-pressed="false">Od końca</button>
    </div>
    <canvas id="previewProfile"></canvas>
    <label class="start-pick"><span id="startLabel"></span>
      <input id="startRange" type="range" min="0" max="${original.length-2}" value="0">
      <small>Przesuń suwak albo dotknij trasy na mapie.</small>
    </label>
    <p class="route-meta">${original.length} punktów • wysokości: <span id="previewSource"></span></p>
    <p id="previewTime"></p>
    <div class="go"><div class="routeActions"><button id="goBtn" class="primary">JEDŹ ▶</button><button type="button" class="secondary" id="simBtn">Symulacja</button></div><button id="trackDownload" class="secondary">Pobierz GPX</button><button id="delRoute" class="secondary">Usuń trasę</button></div>`;
  previewBox.querySelector(".slopeLegend").hidden=!mapOptions.bands;
  $("previewSource").textContent=source;
  routeDlg.showModal();routeDlg.scrollTop=0;
  let picker,reversed=false;
  function redrawPreview(){
    const idx=+$("startRange").value;
    previewMap?.remove();previewBox.querySelector(".layer-btn")?.remove();
    previewMap=createMap("previewMap",{points:state.points,interactive:false});
    if(previewMap&&allowRaster(previewMap))$("previewMap").after(layerButton());
    picker=bindStartPicker();picker.reset(reversed);
    $("startRange").value=idx;$("startRange").dispatchEvent(new Event("input"));
  }
  redrawPreview();
  offlinePanel($("savedRoutes").value,original,redrawPreview);
  $("trackDownload").onclick=()=>downloadTrack(name,original);
  $("delRoute").hidden=!$("savedRoutes").value;
  $("delRoute").onclick=async()=>{if(!confirm("Usunąć tę trasę? Historia treningów zostanie."))return;await deleteSavedRoute();routeDlg.close();showRoutes();};

  function refresh(){
    let up=0,highest=-Infinity;
    state.points.forEach((p,i)=>{
      highest=Math.max(highest,p.ele);
      if(i)up+=Math.max(0,p.ele-state.points[i-1].ele);
    });
    $("previewLength").textContent=fmtKm(state.totalM);
    $("previewGain").textContent=Math.round(up)+" m";
    $("previewMax").textContent=Math.round(highest)+" m";
    $("forwardBtn").setAttribute("aria-pressed",String(!reversed));
    $("reverseBtn").setAttribute("aria-pressed",String(reversed));
    drawSummaryProfile(0,$("previewProfile"));
    picker.reset(reversed);
    $("climbList")?.remove();$("previewTime").textContent="Sprawdzam historię…";
    previewHistory();
  }
  function changeDirection(reverse){
    if(reversed===reverse)return;
    reversed=reverse;
    const points=reverse?original.slice().reverse():original;
    if(routePacks.has(original))routePacks.set(points,routePacks.get(original));
    selectRoute({points,
      name:reverse?title.textContent+" • od końca":name,elevationSource:source});
    if(previewMap){
      const m=previewMap,apply=()=>m.getSource("route")?.setData(routeData(state.points,[]));
      if(m.getSource("route"))apply();else m.once("load",apply);
    }
    refresh();
  }
  $("forwardBtn").onclick=()=>changeDirection(false);
  $("reverseBtn").onclick=()=>changeDirection(true);
  refresh();
  $("simBtn").onclick=()=>simulateRoute(picker.distance());
  $("goBtn").onclick=()=>{if($("startBtn").disabled){$("previewTime").textContent="Połącz Direto, zamknij ustawienia i naciśnij JEDŹ jeszcze raz.";settingsDlg.showModal();return;}if(!state.hrDevice?.gatt?.connected&&!confirm("Pulsometr nie jest połączony. Jechać bez tętna?")){settingsDlg.showModal();return;}state.startM=picker.distance();state.positionM=state.startM;routeDlg.close();goRide();updateLive();waitForPedals();};
}
async function previewHistory(){
  const time=$("previewTime");
  try{
    const points=state.points,key=routeKey(points);
    const rides=await rideTx("readonly",s=>s.getAll());
    if(!routeDlg.open||points!==state.points)return;
    const same=rides.filter(r=>routeKey(r.points)===key),full=same.filter(r=>!r.startM&&r.dist>=state.totalM*.98);
    $("previewTime").textContent=full.length?`Najlepszy czas: ${formatTime(Math.min(...full.map(r=>r.routeTime??r.elapsed)))} • przejazdów: ${full.length}`:same.length?`Ostatnio: ${fmtKm(same[same.length-1].dist)} w ${formatTime(same[same.length-1].elapsed)}`:"Jeszcze nie jechana.";
    showClimbRecords(same);
  }catch(e){time.textContent="";}
}
routeDlg.addEventListener("close",()=>{if(routeDlg.open)return;previewMap?.remove();previewMap=null;});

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


document.addEventListener("click",e=>{if(e.target.id!=="closeSumBtn")return;const fromHistory=!!viewing;setTimeout(()=>{if(fromHistory){renderHistory();historyDlg.showModal();}else goHome();});},true);

/* --- Wznawianie (do godziny od przerwania) --- */
const resumable=r=>!r.finished&&r.rec.length&&Date.now()-r.rec[r.rec.length-1].ts<=RESUME_MS;
async function resumeRide(r){
  if(state.running)return;
  if(!resumable(r)){alert("Nie można wznowić: minęła ponad godzina od przerwania.");return;}
  await bindPack(r.packId,r.points);releaseRideMap();clearRoad();if(r.roam)state.roam=roamSession(r.roam.junctions);
  Object.assign(state,{trainer:r.trainer||null,lastControlError:"",points:r.points,routeName:r.name,title:r.title||"",startM:r.startM||0,extraM:r.extraM||0,free:!!r.free,routeTime:r.routeTime??null,elapsedBase:r.elapsed,done:null,lastCommand:null,lastPositionAt:0,lastHrChartAt:-Infinity,rec:r.rec,
    powerLog:[],hrLog:[]});
  for(const s of r.rec){const sec=Math.floor(s.t??0);if(Number.isFinite(s.power))state.powerLog[sec]={sum:s.power,n:1};state.hrLog.push({t:sec,hr:s.hr});}
  buildDistances();state.positionM=Math.min(state.free?Infinity:state.totalM,state.startM+r.dist-state.extraM);
  $("finishBtn").disabled=false;$("startBtn").disabled=!state.controlGranted;document.body.classList.add("paused");
  historyDlg.close();updateRouteUI();goRide();updateLive();drawPerformanceChart();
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
function bindStartPicker(){
  let startIdx=0,reversed=false;
  let mark=null;
  const pick=i=>{
    startIdx=Math.max(0,Math.min(state.points.length-2,i));$("startRange").value=startIdx;
    $("startLabel").textContent=startIdx?`Start: ${fmtKm(state.distances[startIdx])} • zostaje ${fmtKm(state.totalM-state.distances[startIdx])}`:reversed?"Start: koniec trasy":"Start: początek trasy";
    showRoutePass(previewMap,state.points,state.distances[startIdx]);
    const p=state.points[startIdx];
    if(previewMap){mark||=createDotMarker(previewMap,p,"#1a9c5b",19);mark.setLngLat(coordsOf(p));}
  };
  $("startRange").oninput=e=>pick(Number(e.target.value));
  previewMap?.on("click",e=>{const k=Math.cos(e.lngLat.lat*Math.PI/180);let best=0,min=Infinity;state.points.forEach((p,i)=>{const d=(p.lat-e.lngLat.lat)**2+((p.lon-e.lngLat.lng)*k)**2;if(d<min){min=d;best=i;}});pick(best);});
  return {reset(reverse){reversed=reverse;pick(0);},distance:()=>state.distances[startIdx]};
}

/* --- Ulubione i dodawanie GPX z listy tras --- */
async function toggleFav(id){
  const r=(await dbRequest("readonly",s=>s.getAll())).find(x=>x.id===id);if(!r)return;
  r.fav=!r.fav;await dbRequest("readwrite",s=>s.put(r));return r.fav;
}

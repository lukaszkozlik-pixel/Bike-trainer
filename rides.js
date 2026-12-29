/* ELITE TRAIN — menu, ustawienia, historia, autozapis, eksport PNG */
const sheet=(id,title)=>{const d=document.createElement("dialog");d.id=id;d.className="sheet";d.innerHTML=`<header><h2>${title}</h2><button class="secondary" aria-label="Zamknij">✕</button></header><div></div>`;d.querySelector("header button").onclick=()=>d.close();document.body.append(d);return d;};
const settingsDlg=sheet("settingsDlg","Ustawienia"),historyDlg=sheet("historyDlg","Historia treningów");
// Przenosimy istniejące kontrolki (ich obsługa zostaje bez zmian).
settingsDlg.lastElementChild.append($("connectBtn"),document.querySelector(".hr-connect-row"),document.querySelector(".ftp-settings"),...["difficultyValue","difficulty","smoothingValue","smoothing"].map(id=>id.endsWith("Value")?$(id).closest("label"):$(id)));

/* --- Baza treningów --- */
const ridesDB=new Promise((ok,no)=>{const q=indexedDB.open(DEMO?"elite-train-demo-rides":"elite-train-rides",1);q.onupgradeneeded=()=>q.result.createObjectStore("rides",{keyPath:"id"});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
async function rideTx(mode,fn){const db=await ridesDB;return new Promise((ok,no)=>{const t=db.transaction("rides",mode),q=fn(t.objectStore("rides"));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error);});}
let viewing=null,saveWarned=false;
async function saveRide(finished=false){
  if(viewing||!state.rec.length)return;
  // Zrób migawkę przed pierwszym await. W międzyczasie może nastąpić reset trasy.
  const rec=state.rec.slice(),id=rec[0].ts;
  const ride={id,packId:routePacks.get(state.points)?.id,roam:roadSnapshot(),trainer:state.trainer,name:state.routeName,title:state.title,ftp:state.ftp,elapsed:getElapsed(),
    startM:state.startM||0,extraM:state.extraM||0,free:!!state.free,routeTime:state.routeTime,
    finished:finished||state.done===id,dist:rec.at(-1).dist,rec,points:state.points};
  try{
    // Odczyt i zapis w jednej transakcji, żeby autozapis nie cofnął zakończenia jazdy.
    await rideTx("readwrite",store=>{
      const q=store.get(id);
      q.onsuccess=()=>{
        ride.finished=ride.finished||!!q.result?.finished;
        ride.title=ride.title||q.result?.title||"";
        store.put(ride);
      };
      return q;
    });
  }catch(e){console.warn("Zapis treningu nieudany",e);if(!saveWarned){saveWarned=true;alert("Nie można zapisać treningu w pamięci telefonu. Pobierz FIT przed zamknięciem aplikacji.");}}
}
setInterval(()=>{if(state.running)saveRide();},10000);
let wakeLock=null;
const keepAwake=async()=>{try{if(state.running&&document.visibilityState==="visible")wakeLock=await navigator.wakeLock?.request("screen");}catch(e){}};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")saveRide();else keepAwake();});
$("startBtn").addEventListener("click",keepAwake);
$("pauseBtn").addEventListener("click",()=>{saveRide();});

/* --- Historia --- */
function historyCard(kind,title,id,info){
  const card=document.createElement("div");card.className="hist "+kind;
  card.innerHTML=`<button type="button" class="hist-open"><i>${svgIcon(SPORT_ICONS[kind])}</i><span><b></b><small></small><em></em></span></button><div class="hist-actions"></div>`;
  card.querySelector("b").textContent=title;
  card.querySelector("small").textContent=new Date(id).toLocaleString("pl-PL",{weekday:"short",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"});
  card.querySelector("em").textContent=info;
  return card;
}
function cardButton(card,label,cls,action){const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.onclick=action;card.querySelector(".hist-actions").append(b);}
async function renderHistory(){
  const box=historyDlg.lastElementChild;box.textContent="Wczytywanie…";
  let rides,acts;try{rides=await rideTx("readonly",s=>s.getAll());acts=await actTx("readonly",s=>s.getAll());}catch(e){box.textContent="Nie można odczytać historii.";return;}
  const items=[];
  for(const r of rides){
    const card=historyCard("bike",r.title||r.name.replace(/\.gpx$/i,"").replace(/_+/g," ")||"Trening",r.id,`${fmtKm(r.dist)} • ${formatTime(r.elapsed)} • ${kcalText(bikeCalories(r.rec))}${r.finished?"":" • niezakończony"}`);
    card.querySelector(".hist-open").onclick=()=>openRide(r);
    if(resumable(r)&&state.rec[0]?.ts!==r.id)cardButton(card,"▶ Wznów","primary",()=>resumeRide(r));
    cardButton(card,"Usuń","secondary",async()=>{if(!confirm("Usunąć ten trening?"))return;if(state.rec[0]?.ts===r.id){state.rec=[];$("finishBtn").disabled=true;document.body.classList.remove("paused");}await rideTx("readwrite",s=>s.delete(r.id));renderHistory();});
    items.push([r.id,card]);
  }
  for(const a of acts)items.push([a.id,activityCard(a)]);
  box.textContent=items.length?"":"Brak treningów.";
  for(const [,card] of items.sort((a,b)=>b[0]-a[0]))box.append(card);
}
const SWAP=["roam","rec","points","distances","totalM","ftp","routeName","title","startM","extraM","free","routeTime","elapsedBase","powerLog","hrLog","lastPower"];
async function openRide(r){
  if(state.running){alert("Najpierw wstrzymaj jazdę.");return;}
  await bindPack(r.packId,r.points);historyDlg.close();
  viewing=Object.fromEntries(SWAP.map(k=>[k,state[k]]));
  Object.assign(state,{roam:null,rec:r.rec,points:r.points,ftp:r.ftp,routeName:r.name,title:r.title||"",startM:r.startM||0,extraM:r.extraM||0,free:!!r.free,routeTime:r.routeTime??null,elapsedBase:r.elapsed,lastPower:null,
    powerLog:r.rec.map(s=>Number.isFinite(s.power)?{sum:s.power,n:1}:undefined),hrLog:r.rec.filter((s,i)=>i%2===0).map((s,i)=>({t:i*2,hr:s.hr}))});
  buildDistances();showSummary();
}
function restoreRide(){if(viewing){Object.assign(state,viewing);viewing=null;drawPerformanceChart();}}

/* --- Menu na pełnym ekranie --- */
const menuBtn=document.createElement("button");menuBtn.id="menuBtn";menuBtn.type="button";menuBtn.className="primary";menuBtn.textContent="☰ Menu";
document.querySelector(".ride-top-controls").append(menuBtn);
const menuDlg=sheet("menuDlg","Menu");
const item=(label,cls,action)=>{const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.onclick=()=>{menuDlg.close();action();};menuDlg.lastElementChild.append(b);return b;};
const mStart=item("▶ Start / wznów","primary",()=>$("startBtn").click());
const mPause=item("⏸ Pauza","secondary",()=>$("pauseBtn").click());
const mFinish=item("⏹ Zakończ trening","secondary",()=>$("finishBtn").click());
item("⚙️ Ustawienia","secondary",()=>settingsDlg.showModal());
item("⏏ Menu główne (pauza)","secondary",()=>goHome());
menuBtn.onclick=()=>{menuDlg.classList.remove("musicOnly");menuDlg.querySelector("h2").textContent="Menu";mStart.textContent=state.waiting?"▶ Zacznij teraz":"▶ Start / wznów";mStart.disabled=$("startBtn").disabled;mPause.disabled=$("pauseBtn").disabled;mFinish.disabled=$("finishBtn").disabled;menuDlg.showModal();menuDlg.scrollTop=0;};

// Start włącza pełny ekran (tylko gdy jazda faktycznie ruszyła).
$("startBtn").addEventListener("click",()=>{if(state.running&&!document.body.classList.contains("ride-mode"))toggleRideMode();});

/* Przyciski w prawym dolnym rogu mapy (nad panelem z wykresem). */
const mapButtons=document.createElement("div");mapButtons.id="mapButtons";
mapButtons.append($("followMapBtn"),menuBtn);$("rideStage").append(mapButtons);
const rideLayerBtn=layerButton();mapButtons.prepend(rideLayerBtn);
mapButtons.prepend($("perspectiveBtn"));

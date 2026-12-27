/* ELITE TRAIN — menu, ustawienia, historia, autozapis, eksport PNG */
const sheet=(id,title)=>{const d=document.createElement("dialog");d.id=id;d.className="sheet";d.innerHTML=`<header><h2>${title}</h2><button class="secondary" aria-label="Zamknij">✕</button></header><div></div>`;d.querySelector("header button").onclick=()=>d.close();document.body.append(d);return d;};
const settingsDlg=sheet("settingsDlg","Ustawienia"),historyDlg=sheet("historyDlg","Historia treningów");
// Przenosimy istniejące kontrolki (ich obsługa zostaje bez zmian).
settingsDlg.lastElementChild.append($("connectBtn"),document.querySelector(".hr-connect-row"),document.querySelector(".ftp-settings"),...["difficultyValue","difficulty","smoothingValue","smoothing"].map(id=>id.endsWith("Value")?$(id).closest("label"):$(id)));

/* --- Baza treningów --- */
const ridesDB=new Promise((ok,no)=>{const q=indexedDB.open("elite-train-rides",1);q.onupgradeneeded=()=>q.result.createObjectStore("rides",{keyPath:"id"});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
async function rideTx(mode,fn){const db=await ridesDB;return new Promise((ok,no)=>{const t=db.transaction("rides",mode),q=fn(t.objectStore("rides"));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error);});}
let viewing=null,saveWarned=false;
async function saveRide(finished=false){
  if(viewing||!state.rec.length)return;
  const id=state.rec[0].ts;
  try{
    const old=await rideTx("readonly",s=>s.get(id));
    await rideTx("readwrite",s=>s.put({id,name:state.routeName,title:state.title||old?.title||"",ftp:state.ftp,elapsed:getElapsed(),startM:state.startM||0,finished:finished||!!old?.finished,dist:state.rec[state.rec.length-1].dist,rec:state.rec,points:state.points.map(p=>({lat:p.lat,lon:p.lon,ele:p.ele}))}));
  }catch(e){console.warn("Zapis treningu nieudany",e);if(!saveWarned){saveWarned=true;alert("Nie można zapisać treningu w pamięci telefonu. Pobierz FIT przed zamknięciem aplikacji.");}}
}
setInterval(()=>{if(state.running)saveRide();},10000);
let wakeLock=null;
const keepAwake=async()=>{try{if(state.running&&document.visibilityState==="visible")wakeLock=await navigator.wakeLock?.request("screen");}catch(e){}};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")saveRide();else keepAwake();});
$("startBtn").addEventListener("click",keepAwake);
$("pauseBtn").addEventListener("click",()=>{saveRide();wakeLock?.release();});

/* --- Historia --- */
async function renderHistory(){
  const box=historyDlg.lastElementChild;box.textContent="Wczytywanie…";
  let rides;try{rides=await rideTx("readonly",s=>s.getAll());}catch(e){box.textContent="Nie można odczytać historii.";return;}
  box.textContent=rides.length?"":"Brak treningów. Pierwszy pojawi się tu po naciśnięciu „Start”.";
  for(const r of rides.reverse()){
    const row=document.createElement("div");row.className="ride-row";
    row.innerHTML=`<button class="secondary open"><b></b><small>${new Date(r.id).toLocaleString("pl-PL")} • ${(r.dist/1000).toFixed(1)} km • ${formatTime(r.elapsed)}${r.finished?"":" • niezakończony"}</small></button><button class="secondary" aria-label="Usuń">🗑</button>`;
    row.querySelector("b").textContent=r.title||r.name.replace(/\.gpx$/i,"").replace(/_+/g," ")||"Trening";
    row.firstElementChild.onclick=()=>openRide(r);
    row.lastElementChild.onclick=async()=>{if(confirm("Usunąć ten trening?")){if(state.rec[0]?.ts===r.id){state.rec=[];$("finishBtn").disabled=true;document.body.classList.remove("paused");}await rideTx("readwrite",s=>s.delete(r.id));renderHistory();}};
    if(resumable(r)&&state.rec[0]?.ts!==r.id){const b=document.createElement("button");b.className="resume";b.textContent="▶ Wznów";b.onclick=()=>resumeRide(r);row.insertBefore(b,row.lastElementChild);}
    box.append(row);
  }
}
const SWAP=["rec","points","distances","totalM","ftp","routeName","title","startM","elapsedBase","powerLog","hrLog","lastPower"];
function openRide(r){
  if(state.running){alert("Najpierw wstrzymaj jazdę.");return;}
  historyDlg.close();
  viewing=Object.fromEntries(SWAP.map(k=>[k,state[k]]));
  Object.assign(state,{rec:r.rec,points:r.points,ftp:r.ftp,routeName:r.name,title:r.title||"",startM:r.startM||0,elapsedBase:r.elapsed,lastPower:null,
    powerLog:r.rec.map(s=>Number.isFinite(s.power)?{sum:s.power,n:1}:undefined),hrLog:r.rec.filter((s,i)=>i%2===0).map((s,i)=>({t:i*2,hr:s.hr}))});
  buildDistances();showSummary();
}
function restoreRide(){if(viewing){Object.assign(state,viewing);viewing=null;drawPerformanceChart();}}

/* --- Menu na pełnym ekranie --- */
const menuBtn=document.createElement("button");menuBtn.id="menuBtn";menuBtn.type="button";menuBtn.className="primary";menuBtn.textContent="☰ Menu";
document.querySelector(".ride-top-controls").append(menuBtn);
const menuDlg=sheet("menuDlg","Menu");
const item=(label,cls,action)=>{const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.onclick=()=>{menuDlg.close();action();};menuDlg.lastElementChild.append(b);return b;};
const mStart=item("▶ Start / wznów","primary",()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});$("startBtn").click();});
const mPause=item("⏸ Pauza","secondary",()=>$("pauseBtn").click());
const mFinish=item("⏹ Zakończ trening","secondary",()=>$("finishBtn").click());
item("⚙️ Ustawienia","secondary",()=>settingsDlg.showModal());
item("⏏ Menu główne (pauza)","secondary",()=>goHome());
menuBtn.onclick=()=>{mStart.disabled=$("startBtn").disabled;mPause.disabled=$("pauseBtn").disabled;mFinish.disabled=$("finishBtn").disabled;menuDlg.showModal();};

// Start włącza pełny ekran (tylko gdy jazda faktycznie ruszyła).
$("startBtn").addEventListener("click",()=>{if(state.running&&!document.body.classList.contains("ride-mode"))toggleRideMode();});

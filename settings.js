/* ELITE TRAIN — wersja w stopce, eksport bazy, ikony M3 */
home.insertAdjacentHTML("beforeend",`<footer id="homeFooter">ELITE TRAIN • wersja ${APP_VERSION}</footer>`);
const svgIcon=d=>`<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const SPORT_ICONS={
  bike:"M2 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M14 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M6 16l4-7h7l-5 7H6M9 6h3M10 9l2 7M17 9l1 7M17 9l-1-3h3",
  run:"M14 4a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M7 9l4-2 3 1 2 4 3 1M13 8l-3 6 4 3-1 5M10 14l-2 3-5 1",
  gym:"M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"};
const ICONS={routes:SPORT_ICONS.bike,history:"M4 12a8 8 0 1 0 2.5-5.8L4 8m0-4v4h4m4 0v5l3 2"};
for(const [key,d] of Object.entries(ICONS))home.querySelector(`[data-go="${key}"] i`).innerHTML=svgIcon(d);

async function exportAll(){
  const status=$("exportStatus");status.textContent="Przygotowuję plik…";
  try{
    // Błąd odczytu przerywa eksport: lepiej brak pliku niż niepełna kopia.
    const routes=await dbRequest("readonly",s=>s.getAll());
    if(!routes)throw new Error("baza tras nie jest jeszcze gotowa");
    const rides=await rideTx("readonly",s=>s.getAll());
    const settings=preferences.export();
    const activities=await actTx("readonly",s=>s.getAll());
    delete settings[gymStorage];
    const data={gymPlans:gymLibrary(),plans:await planTx("readonly",s=>s.getAll()),activities,app:"ELITE TRAIN",format:1,version:APP_VERSION,exportedAt:new Date().toISOString(),settings,routes,rides};
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
    a.download=`elite-train-baza_${new Date().toLocaleDateString("sv-SE")}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    status.textContent=`Wyeksportowano: trasy ${routes.length}, treningi ${rides.length}.`;
  }catch(e){console.warn(e);status.textContent="Eksport nieudany: "+e.message;}
}
settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",'<div class="card"><h3>Dane</h3><button id="exportBtn" type="button" class="secondary">Eksportuj bazę (JSON)</button><p id="exportStatus" role="status">Trasy, plany ERG, zestawy siłowe, historia treningów i ustawienia w jednym pliku.</p></div>');
$("exportBtn").onclick=exportAll;

/* --- Waga pod FTP --- */
document.querySelector(".ftp-settings").insertAdjacentHTML("afterend",'<label class="weight-row">Waga (kg) <input id="weightInput" type="number" inputmode="decimal" min="30" max="200" step="0.1"></label><p id="weightStatus" role="status">Do obliczeń W/kg i szacowania kcal podczas biegania i ćwiczeń siłowych.</p>');
$("weightInput").value=preferences.getItem("eliteTrainKg")||"";
$("weightInput").onchange=e=>{const v=Number(e.target.value.replace(",","."));
  if(v>=30&&v<=200){preferences.setItem("eliteTrainKg",v);$("weightStatus").textContent=`Zapisano: ${v} kg.`;}
  else $("weightStatus").textContent="Nie zapisano: podaj wagę od 30 do 200 kg.";};

/* --- Import: dodaje brakujące dane, niczego nie kasuje --- */
function checkBackup(d){
  const num=Number.isFinite,pts=a=>Array.isArray(a)&&a.length>1&&a.every(p=>num(p?.lat)&&num(p?.lon));
  if(d?.app!=="ELITE TRAIN"||d.format!==1||!Array.isArray(d.routes)||!Array.isArray(d.rides))throw new Error("to nie jest kopia bazy ELITE TRAIN");
  if(d.gymPlans!==undefined&&(!Array.isArray(d.gymPlans)||!d.gymPlans.every(gymValid)))throw Error("uszkodzone zestawy siłowe");
  if(d.plans!==undefined&&(!Array.isArray(d.plans)||!d.plans.every(validPlan)))throw new Error("uszkodzone plany ERG");
  if(!d.routes.every(r=>r?.id&&typeof r.name==="string"&&pts(r.points)))throw new Error("uszkodzone dane trasy");
  if(!d.rides.every(r=>num(r?.id)&&typeof r.name==="string"&&num(r.dist)&&num(r.elapsed)&&Array.isArray(r.rec)&&r.rec.length&&(pts(r.points)||(r.free&&r.trainer&&Array.isArray(r.points)&&!r.points.length))))throw new Error("uszkodzone dane treningu");
}
async function importAll(file){
  const status=$("exportStatus");
  if(activeRide()){status.textContent="Najpierw zakończ bieżący trening.";return;}
  try{
    status.textContent="Sprawdzam plik…";
    const d=JSON.parse(await file.text());checkBackup(d);
    if(!await confirmAction(`Zaimportować kopię? Zestawy siłowe ${d.gymPlans?.length||0}, plany ERG ${d.plans?.length||0}, trasy ${d.routes.length}, treningi ${d.rides.length}? Obecne dane zostaną, a FTP i waga zostaną wzięte z pliku.`,"Importuj")){status.textContent="Import anulowany.";return;}
    const have=await dbRequest("readonly",s=>s.getAll());if(!have)throw new Error("baza tras nie jest jeszcze gotowa");
    const ids=new Set(have.map(r=>r.id)),keys=new Set(have.map(r=>routeKey(r.points)));let nr=0,nt=0;
    for(const r of d.routes){const key=routeKey(r.points);if(ids.has(r.id)||keys.has(key))continue;await dbRequest("readwrite",s=>s.put(r));ids.add(r.id);keys.add(key);nr++;}
    const rideIds=new Set((await rideTx("readonly",s=>s.getAll())).map(r=>r.id));
    for(const r of d.rides){if(rideIds.has(r.id))continue;await rideTx("readwrite",s=>s.put(r));rideIds.add(r.id);nt++;}
    await mergePlans(d.plans||[]);mergeGymPlans(d.gymPlans||[]);
    for(const a of d.activities||[])if(Number.isFinite(a?.id)&&Array.isArray(a.rec))await actTx("readwrite",s=>s.put(a));
    for(const k of ["eliteTrainFTP","eliteTrainKg","eliteTrainHrMax"]){const v=Number(d.settings?.[k]);if(v>0)preferences.setItem(k,String(v));}
    for(const k of [...Object.keys(detailLabels).map(k=>"eliteTrainGfx-"+k),"eliteTrainGfx-daytime","eliteTrainGfx-fps","eliteTrainGfx-quality","eliteTrainGfx-trees","eliteTrainGfx-range","eliteTrainHiddenTiles","eliteTrainStations","eliteTrainGymPacks","eliteTrainGymStars","eliteTrainViews",...Object.keys(motionDefaults).map(id=>id==="showSim"?"eliteTrain_simEnabled270":"eliteTrain_"+id),"eliteTrainTheme","eliteTrainAccent","eliteTrainMusic","eliteTrainIndoor","eliteTerrainScale","eliteTerrain","eliteCamera","eliteShade","eliteSource","eliteBands"])if(typeof d.settings?.[k]==="string")preferences.setItem(k,d.settings[k]);
    alert(`Zaimportowano: nowe trasy ${nr}, nowe treningi ${nt}. Aplikacja uruchomi się ponownie.`);location.reload();
  }catch(e){console.warn(e);status.textContent="Import nieudany: "+e.message;}
}
$("exportBtn").insertAdjacentHTML("afterend",'<button id="importBtn" type="button" class="secondary">Importuj bazę (JSON)</button><input id="importInput" type="file" accept=".json,application/json" hidden>');
$("importBtn").onclick=()=>{$("importInput").value="";$("importInput").click();};
$("importInput").onchange=e=>{const f=e.target.files[0];if(f)importAll(f);};


$("appVersion").textContent=APP_VERSION;

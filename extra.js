/* ELITE TRAIN — wersja w stopce, eksport bazy, ikony M3 */
const APP_VERSION="1.1.5";
home.insertAdjacentHTML("beforeend",`<footer id="homeFooter">ELITE TRAIN • wersja ${APP_VERSION}</footer>`);
const ICONS={routes:"M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14",gpx:"M12 5v14M5 12h14",history:"M4 12a8 8 0 1 0 2.5-5.8L4 8m0-4v4h4m4 0v5l3 2",settings:"M4 7h9m4 0h3M4 17h3m4 0h9M15 4v6M9 14v6"};
for(const [key,d] of Object.entries(ICONS))home.querySelector(`[data-go="${key}"] i`).innerHTML=`<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

async function exportAll(){
  const status=$("exportStatus");status.textContent="Przygotowuję plik…";
  try{
    // Błąd odczytu przerywa eksport: lepiej brak pliku niż niepełna kopia.
    const routes=await dbRequest("readonly",s=>s.getAll());
    if(!routes)throw new Error("baza tras nie jest jeszcze gotowa");
    const rides=await rideTx("readonly",s=>s.getAll());
    const settings=Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith("eliteTrain")).map(k=>[k,localStorage.getItem(k)]));
    const data={app:"ELITE TRAIN",format:1,version:APP_VERSION,exportedAt:new Date().toISOString(),settings,routes,rides};
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
    a.download=`elite-train-baza_${new Date().toLocaleDateString("sv-SE")}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    status.textContent=`Wyeksportowano: trasy ${routes.length}, treningi ${rides.length}.`;
  }catch(e){console.warn(e);status.textContent="Eksport nieudany: "+e.message;}
}
settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",'<div class="card"><h3>Dane</h3><button id="exportBtn" type="button" class="secondary">Eksportuj bazę (JSON)</button><p id="exportStatus" role="status">Trasy, historia treningów i ustawienia w jednym pliku.</p></div>');
$("exportBtn").onclick=exportAll;

/* --- Waga pod FTP --- */
document.querySelector(".ftp-settings").insertAdjacentHTML("afterend",'<label class="weight-row">Waga (kg) <input id="weightInput" type="number" inputmode="decimal" min="30" max="200" step="0.1"></label><p id="weightStatus" role="status">Służy do liczenia W/kg.</p>');
$("weightInput").value=localStorage.getItem("eliteTrainKg")||"";
$("weightInput").onchange=e=>{const v=Number(e.target.value.replace(",","."));
  if(v>=30&&v<=200){localStorage.setItem("eliteTrainKg",v);$("weightStatus").textContent=`Zapisano: ${v} kg.`;}
  else $("weightStatus").textContent="Nie zapisano: podaj wagę od 30 do 200 kg.";};

/* --- Import: dodaje brakujące dane, niczego nie kasuje --- */
function checkBackup(d){
  const num=Number.isFinite,pts=a=>Array.isArray(a)&&a.length>1&&a.every(p=>num(p?.lat)&&num(p?.lon));
  if(d?.app!=="ELITE TRAIN"||d.format!==1||!Array.isArray(d.routes)||!Array.isArray(d.rides))throw new Error("to nie jest kopia bazy ELITE TRAIN");
  if(!d.routes.every(r=>r?.id&&typeof r.name==="string"&&pts(r.points)))throw new Error("uszkodzone dane trasy");
  if(!d.rides.every(r=>num(r?.id)&&typeof r.name==="string"&&num(r.dist)&&num(r.elapsed)&&Array.isArray(r.rec)&&r.rec.length&&pts(r.points)))throw new Error("uszkodzone dane treningu");
}
async function importAll(file){
  const status=$("exportStatus");
  if(activeRide()){status.textContent="Najpierw zakończ bieżący trening.";return;}
  try{
    status.textContent="Sprawdzam plik…";
    const d=JSON.parse(await file.text());checkBackup(d);
    if(!confirm(`Zaimportować kopię: trasy ${d.routes.length}, treningi ${d.rides.length}? Obecne dane zostaną, a FTP i waga zostaną wzięte z pliku.`)){status.textContent="Import anulowany.";return;}
    const have=await dbRequest("readonly",s=>s.getAll());if(!have)throw new Error("baza tras nie jest jeszcze gotowa");
    const ids=new Set(have.map(r=>r.id)),keys=new Set(have.map(r=>routeKey(r.points)));let nr=0,nt=0;
    for(const r of d.routes){const key=routeKey(r.points);if(ids.has(r.id)||keys.has(key))continue;await dbRequest("readwrite",s=>s.put(r));ids.add(r.id);keys.add(key);nr++;}
    const rideIds=new Set((await rideTx("readonly",s=>s.getAll())).map(r=>r.id));
    for(const r of d.rides){if(rideIds.has(r.id))continue;await rideTx("readwrite",s=>s.put(r));rideIds.add(r.id);nt++;}
    for(const k of ["eliteTrainFTP","eliteTrainKg"]){const v=Number(d.settings?.[k]);if(v>0)localStorage.setItem(k,String(v));}
    for(const k of ["eliteTrainTheme","eliteTrainAccent"])if(typeof d.settings?.[k]==="string")localStorage.setItem(k,d.settings[k]);
    alert(`Zaimportowano: nowe trasy ${nr}, nowe treningi ${nt}. Aplikacja uruchomi się ponownie.`);location.reload();
  }catch(e){console.warn(e);status.textContent="Import nieudany: "+e.message;}
}
$("exportBtn").insertAdjacentHTML("afterend",'<button id="importBtn" type="button" class="secondary">Importuj bazę (JSON)</button><input id="importInput" type="file" accept=".json,application/json" hidden>');
$("importBtn").onclick=()=>{$("importInput").value="";$("importInput").click();};
$("importInput").onchange=e=>{const f=e.target.files[0];if(f)importAll(f);};

/* --- Motywy --- */
const HUES={green:["Zielony",152],blue:["Niebieski",212],violet:["Fioletowy",265],orange:["Pomarańczowy",28]};
const darkQuery=matchMedia("(prefers-color-scheme: dark)");
const pref=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch(e){return fallback;}};
let themeMode=pref("eliteTrainTheme","system"),accent=pref("eliteTrainAccent","green");
function applyTheme(){
  const theme=themeMode==="system"?(darkQuery.matches?"dark":"light"):themeMode,root=document.documentElement;
  root.dataset.theme=theme;root.style.setProperty("--h",(HUES[accent]||HUES.green)[1]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",theme==="dark"?"#0f1512":"#f6faf7");
  for(const b of document.querySelectorAll("[data-mode],[data-accent]"))b.setAttribute("aria-pressed",b.dataset.mode===themeMode||b.dataset.accent===accent);
}
settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",`<div class="card" id="themeCard"><h3>Wygląd</h3><div class="seg">${[["system","System"],["light","Jasny"],["dark","Ciemny"]].map(([k,n])=>`<button type="button" data-mode="${k}">${n}</button>`).join("")}</div><div class="swatches">${Object.entries(HUES).map(([k,[n,h]])=>`<button type="button" data-accent="${k}" aria-label="${n}" title="${n}" style="background:hsl(${h} 55% 55%)"></button>`).join("")}</div></div>`);
$("themeCard").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.mode){themeMode=b.dataset.mode;localStorage.setItem("eliteTrainTheme",themeMode);}
  else{accent=b.dataset.accent;localStorage.setItem("eliteTrainAccent",accent);}
  applyTheme();};
darkQuery.addEventListener("change",applyTheme);applyTheme();

/* --- Generowane tło: góry i droga w kolorze motywu --- */
const artSeed=Math.floor(Math.random()*1e6);
function drawArt(){
  const root=document.documentElement,h=(HUES[accent]||HUES.green)[1],light=root.dataset.theme==="light";
  let seed=artSeed;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320" preserveAspectRatio="xMidYMax slice">';
  [light?[84,77,69]:[13,17,21]][0].forEach((l,i)=>{ // trzy pasma, od najdalszego
    let d=`M0 320V${130+i*55}`;for(let x=40;x<=400;x+=40)d+=`L${x} ${90+i*60+rnd()*(90-i*15)}`;
    svg+=`<path d="${d}V320Z" fill="hsl(${h},${light?40:30}%,${l}%)"/>`;
  });
  svg+=`<path d="M190 320C260 290 130 275 215 255S230 232 205 222" fill="none" stroke="hsl(${h},70%,${light?45:55}%)" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/></svg>`;
  root.style.setProperty("--bg-art",`url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
const baseTheme=applyTheme;applyTheme=()=>{baseTheme();drawArt();};
darkQuery.removeEventListener("change",baseTheme);darkQuery.addEventListener("change",applyTheme);drawArt();

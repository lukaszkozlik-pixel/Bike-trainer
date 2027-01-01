/* ELITE TRAIN — bieganie (puls + GPS) i trening siłowy (puls) */
const actDlg=sheet("actDlg","Trening");
const actDB=new Promise((ok,no)=>{const q=indexedDB.open(DEMO?"elite-train-demo-activities":"elite-train-activities",1);q.onupgradeneeded=()=>q.result.createObjectStore("a",{keyPath:"id"});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
async function actTx(mode,fn){const db=await actDB;return new Promise((ok,no)=>{const t=db.transaction("a",mode),q=fn(t.objectStore("a"));t.oncomplete=()=>ok(q.result);t.onerror=()=>no(t.error);});}
let act=null,actTimer=null,watch=null,lock=null,steps=0,lastStep=0,lastFix=null,lastTick=0;
const hrMaxSaved=()=>Number(preferences.getItem("eliteTrainHrMax"))||0;
const paceText=(m,s)=>m>50?formatTime(s/(m/1000))+" /km":"—";
function activityEnergy(a){
  const kg=a.kg??Number(preferences.getItem("eliteTrainKg"));
  if(!(kg>=30&&kg<=200))return null;
  if(a.kind==="run")return a.dist>0?kg*a.dist/1000:null;
  return 3.5*kg*a.elapsed/3600;
}
function actStats(a){
  const hr=a.rec.map(r=>r.hr).filter(Number.isFinite),max=hrMaxSaved(),zones=[0,0,0,0,0];
  if(max)for(const v of hr)zones[Math.max(0,Math.min(4,Math.floor((v/max-.5)*10)))]++;
  return {hr:hr.length?Math.round(hr.reduce((x,y)=>x+y,0)/hr.length):"—",max:hr.length?Math.max(...hr):"—",zones,dist:a.dist,
    spm:a.elapsed&&a.steps?Math.round(a.steps/a.elapsed*60):"—",stride:a.steps>20&&a.dist?(a.dist/a.steps).toFixed(2).replace(".",",")+" m":"—"};
}
const runDistance=a=>a.indoor?(a.dist?(a.dist/1000).toLocaleString("pl-PL",{maximumFractionDigits:3})+" km":"—"):fmtKm(a.dist);
function actHTML(a){
  const s=actStats(a),t=(v,l)=>`<div><b>${v}</b><small>${l}</small></div>`;
  return `<div class="sum-grid">${t(formatTime(a.elapsed),"Czas")}${t(kcalText(activityEnergy(a)),activityEnergy(a)!=null?"Spalone kalorie (szac.)":a.kind==="run"&&!a.dist?"Brak dystansu":"Ustaw wagę dla kcal")}${t(state.hrBpm&&act===a?state.hrBpm:"—","Tętno teraz")}${t(s.hr,"Śr. tętno")}${t(s.max,"Maks. tętno")}${a.kind==="run"?t(runDistance(a),"Dystans")+t(paceText(a.dist,a.elapsed),"Śr. tempo")+t(s.spm,"Kadencja (szac.)")+t(s.stride,"Dł. kroku (szac.)")+(a.indoor?t("Bez GPS","Tryb"):t(Math.round(a.up)+" m ↑ / "+Math.round(a.down)+" m ↓","Przewyższenie")):""}</div>`+
    (hrMaxSaved()?`<p>Strefy tętna: ${s.zones.map((v,i)=>`Z${i+1} ${formatTime(v)}`).join(" • ")}</p>`:"");
}
function onMotion(e){const g=e.accelerationIncludingGravity;if(!act?.running||!g)return;const now=performance.now();if(Math.hypot(g.x,g.y,g.z)>13&&now-lastStep>280){steps++;lastStep=now;}}
function onFix(p){
  const c=p.coords;if(act?.kind!=="run"||!act.running||act.indoor||c.accuracy>30)return;
  const fix={lat:c.latitude,lon:c.longitude,ele:c.altitude};
  if(lastFix){const d=Math.hypot(fix.lat-lastFix.lat,(fix.lon-lastFix.lon)*Math.cos(fix.lat*Math.PI/180))*111195;if(d<3)return;if(d<100)act.dist+=d;
    if(Number.isFinite(fix.ele)&&Number.isFinite(lastFix.ele)){const h=fix.ele-lastFix.ele;if(Math.abs(h)<4)fix.ele=lastFix.ele;else act[h>0?"up":"down"]+=Math.abs(h);}}
  lastFix=fix;
}
const saveAct=()=>act?.rec.length&&actTx("readwrite",s=>s.put({...act,running:false})).catch(e=>console.warn(e));
function actTick(){
  const now=Date.now();if(!act.running){lastTick=now;return;}
  act.elapsed+=(now-lastTick)/1000;lastTick=now;act.steps=steps;
  act.rec.push({ts:now,t:act.elapsed,dist:act.dist,speed:act.elapsed?act.dist/act.elapsed*3.6:null,power:null,hr:state.hrDevice?.gatt?.connected?state.hrBpm:null,cad:act.kind==="run"&&act.elapsed>10?Math.round(steps/act.elapsed*30):null,lat:lastFix?.lat,lon:lastFix?.lon,ele:lastFix?.ele??undefined});
  if(act.rec.length%10===0)saveAct();
  drawAct();
}
function drawAct(){if(act.kind==="gym")drawStrength();$("actHrState").textContent=state.hrDevice?.gatt?.connected?"♥ Pulsometr połączony":"Pulsometr rozłączony — połączysz go w Ustawieniach.";$("actLive").innerHTML=actHTML(act);$("actToggle").textContent=act.running?"⏸ Pauza":act.rec.length?"▶ Wznów":"▶ Start";$("actEnd").hidden=!act.rec.length;actDlg.querySelector("header button").hidden=act.rec.length>0||act.running;
  if(act.kind==="gym")syncCoach();}
function openActivity(kind){
  if(state.running)return;
  act={id:Date.now(),kg:Number(preferences.getItem("eliteTrainKg"))||null,kind,title:kind==="run"?"Bieg":"Trening siłowy",elapsed:0,dist:0,up:0,down:0,steps:0,rec:[],running:false};steps=0;lastFix=null;
  actDlg.classList.toggle("strengthMode",kind==="gym");delete actDlg.dataset.phase;
  actDlg.querySelector("h2").textContent=act.title;
  actDlg.lastElementChild.innerHTML=`${kind==="run"?'<div class="card"><label><input id="noGPS" type="checkbox"> Bieg bez GPS</label><label id="manualKmBox" hidden>Dystans z bieżni w km (opcjonalnie)<input type="text" inputmode="decimal" id="manualKm" placeholder="np. 5,25"><small>Wpisz łączny dystans przed zakończeniem biegu.</small></label></div>':""}<div id="actLive"></div><p id="actHrState"></p><button id="actToggle" type="button" class="primary"></button><button id="actEnd" type="button" class="secondary">⏹ Zakończ trening</button><p>Nie wygaszaj ekranu: po zablokowaniu telefonu GPS i czujniki mogą przestać działać.</p>`;
  if(kind==="run"){
    const check=$("noGPS"),km=$("manualKm");
    check.checked=preferences.getItem("eliteTrainIndoor")==="1";
    check.onchange=()=>{
      act.indoor=check.checked;act.title=act.indoor?"Bieg bez GPS":"Bieg";
      actDlg.querySelector("h2").textContent=act.title;
      $("manualKmBox").hidden=!act.indoor;act.dist=0;km.value="";
      preferences.setItem("eliteTrainIndoor",act.indoor?"1":"0");drawAct();
    };
    check.onchange();
    km.oninput=()=>{
      const v=km.value.trim().replace(",",".");
      const ok=!v||(/^\d*\.?\d+$/.test(v)&&Number(v)>0&&Number(v)<1000);
      km.setCustomValidity(ok?"":"Wpisz dodatni dystans w kilometrach lub zostaw puste pole.");
      act.dist=ok?Math.round(Number(v)*1000):0;drawAct();
    };
  }
  if(kind==="gym")setupStrength();
  $("actToggle").onclick=async()=>{
    if(kind==="run")$("noGPS").disabled=true;
    if(act.running)actTick();
    act.running=!act.running;lastTick=Date.now();lastFix=null;
    if(act.running){const current=act; navigator.wakeLock?.request("screen").then(w=>{if(act===current&&act.running)lock=w;else w.release();}).catch(()=>{});
      if(kind==="run"){if(!act.indoor&&navigator.geolocation)watch??=navigator.geolocation.watchPosition(onFix,()=>alert("Brak dostępu do GPS — dystans nie będzie liczony."),{enableHighAccuracy:true});addEventListener("devicemotion",onMotion);}}
    else {lock?.release();lock=null;if(watch!=null)navigator.geolocation.clearWatch(watch);watch=null;saveAct();}
    actTimer??=setInterval(actTick,1000);drawAct();
  };
  $("actEnd").onclick=async()=>{if(act.indoor&&!$("manualKm").reportValidity())return;
    if($("shortWorkout"))return;
    const seconds=act.elapsed+(act.running?(Date.now()-lastTick)/1000:0);
    if(seconds<=shortWorkoutLimit){
      if(act.running)$("actToggle").click();
      const id=act.id;
      const choice=await shortWorkoutChoice(act.elapsed,false,()=>actTx("readwrite",s=>s.delete(id)));
      if(choice==="back")return;
      if(choice==="discard"){leaveMusic();stopActivity();actDlg.close();return;}
    }else{
      if(act.running)actTick();
      if(!await confirmAction("Zakończyć i zapisać trening?","Zakończ"))return;
    }
    act.running=false;
    if(act.indoor)for(const r of act.rec){r.dist=act.dist*r.t/(act.elapsed||1);r.speed=act.dist?3.6*act.dist/act.elapsed:null;}
    leaveMusic();await saveAct();const rec=act.rec;stopActivity();actDlg.close();await offerHrMax(rec);renderHistory();historyDlg.showModal();};
  drawAct();actDlg.showModal();actTimer??=setInterval(actTick,1000);
}
function stopActivity(){clearInterval(actTimer);actTimer=null;if(watch!=null)navigator.geolocation.clearWatch(watch);watch=null;removeEventListener("devicemotion",onMotion);lock?.release();act=null;}
actDlg.addEventListener("cancel",e=>{if(act?.running||act?.rec.length)e.preventDefault();});
actDlg.addEventListener("close",()=>{if(act&&!act.running&&!act.rec.length)stopActivity();else if(act)actDlg.showModal();});
function activityFIT(a){
  const keep={rec:state.rec,elapsedBase:state.elapsedBase,title:state.title};
  Object.assign(state,{rec:a.rec,elapsedBase:a.elapsed,title:a.title});fitSport=a.kind==="run"?[1,0]:[10,20];
  try{downloadFIT(activityEnergy(a));}finally{Object.assign(state,keep);fitSport=[2,58];}
}
function activityCard(a){
  const s=actStats(a),card=historyCard(a.kind==="run"?"run":"gym",a.title,a.id,`${a.kind==="run"?runDistance(a)+" • ":""}${historyTime(a.elapsed)} • śr. ${s.hr} bpm • ${kcalText(activityEnergy(a))}`);
  const details=document.createElement("div");details.hidden=true;details.innerHTML=actHTML(a)+strengthHistory(a.gym);card.append(details);
  card.querySelector(".hist-open").onclick=()=>details.hidden=!details.hidden;
  cardButton(card,"Pobierz FIT","primary",()=>activityFIT(a));
  cardButton(card,"Usuń","secondary",async()=>{if(await confirmAction("Usunąć ten trening?","Usuń")){await actTx("readwrite",s=>s.delete(a.id));renderHistory();}});
  return card;
}
home.querySelector('[data-go="history"]').insertAdjacentHTML("beforebegin",`<button data-go="run"><i>${svgIcon(SPORT_ICONS.run)}</i>Bieganie</button><button data-go="gym"><i>${svgIcon(SPORT_ICONS.gym)}</i>Trening siłowy</button>`);
home.querySelector(".tiles").addEventListener("click",e=>{const go=e.target.closest("button")?.dataset.go;if(go==="run")openActivity("run");if(go==="gym")openActivity("gym");});

/* --- Rozmiar czcionki --- */
function applyFont(){const z=Number(preferences.getItem("eliteTrainFont"))||1;document.documentElement.style.setProperty("--zoom",z);for(const b of document.querySelectorAll("[data-font]"))b.setAttribute("aria-pressed",Number(b.dataset.font)===z);}
settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",'<div class="card" id="fontCard"><h3>Rozmiar czcionki</h3><div class="seg"><button type="button" data-font="1">Normalna</button><button type="button" data-font="1.12">Większa</button><button type="button" data-font="1.25">Największa</button></div></div>');
$("fontCard").onclick=e=>{const f=e.target.dataset.font;if(f){preferences.setItem("eliteTrainFont",f);applyFont();}};
applyFont();

/* --- Tętno maksymalne: w ustawieniach, z propozycją aktualizacji po treningu --- */
$("weightStatus").insertAdjacentHTML("afterend",'<label class="weight-row">Tętno maks. <input id="hrMaxInput" type="number" min="100" max="230"></label><p id="hrMaxStatus" role="status">Służy do stref tętna.</p>');
$("hrMaxInput").value=hrMaxSaved()||"";
$("hrMaxInput").onchange=e=>{const v=Number(e.target.value);
  if(v>=100&&v<=230){preferences.setItem("eliteTrainHrMax",v);$("hrMaxStatus").textContent=`Zapisano: ${v} bpm.`;}
  else $("hrMaxStatus").textContent="Nie zapisano: podaj od 100 do 230.";};
async function offerHrMax(rec){
  // Najwyższe tętno utrzymane przez 5 próbek, żeby pojedynczy błąd czujnika nie zawyżył wyniku.
  let peak=0;for(let i=4;i<rec.length;i++){const w=rec.slice(i-4,i+1).map(r=>r.hr);if(w.every(Number.isFinite))peak=Math.max(peak,Math.min(...w));}
  const old=hrMaxSaved();
  if(peak>=100&&peak<=230&&peak>old&&await confirmAction(`Tętno w tym treningu doszło do ${peak} bpm${old?` (zapisane maks.: ${old})`:""}. Ustawić ${peak} jako tętno maksymalne?`,"Ustaw")){preferences.setItem("eliteTrainHrMax",peak);$("hrMaxInput").value=peak;}
}

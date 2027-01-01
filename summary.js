/* ELITE TRAIN — zakończenie treningu, podsumowanie i eksport FIT */
function recordSecond(){
  const fresh=(state.simulating||state.device?.gatt?.connected)&&performance.now()-state.lastSpeedAt<5000;
  const hr=(state.simulating||state.hrDevice?.gatt?.connected)&&getElapsed()-(state.hrUpdatedAt??-Infinity)<=5?state.hrBpm:null;
  const p=state.free?null:pointAt(state.positionM);
  state.rec.push({ts:Date.now(),t:getElapsed(),dist:(state.extraM||0)+state.positionM-(state.startM||0),lap:state.extraM||0,speed:fresh?state.lastSpeed:null,power:fresh?state.lastPower:null,cad:fresh?state.lastCadence:null,hr,lat:p?.lat,lon:p?.lon,ele:p?.ele});
  $("finishBtn").disabled=false;mFinish.disabled=false;
  if(!state.roam&&typeof checkClimb==="function")checkClimb();
}
// Szacowana energia metaboliczna z mocy i czasu aktywnej jazdy.
function bikeCalories(rec){
  let joules=0,prev=0,measured=false;
  for(const sample of rec){
    const t=Number.isFinite(sample.t)?sample.t:prev+1;
    if(Number.isFinite(sample.power)){
      measured=true;
      joules+=Math.max(0,sample.power)*Math.max(0,Math.min(t-prev,3));
    }
    prev=t;
  }
  return measured?joules/(4184*0.239):null;
}
function kcalText(k){
  return !Number.isFinite(k)?"—":(k>0&&k<1?"<1":Math.round(k))+" kcal";
}
function rideStats(){
  const r=state.rec,vals=k=>r.map(s=>s[k]).filter(Number.isFinite);
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null,max=a=>a.length?a.reduce((x,y)=>Math.max(x,y)):null;
  const power=vals("power").map(v=>Math.max(0,v)),time=Math.round(getElapsed()),dist=r.length?r[r.length-1].dist:0;
  let ascent=0;for(let i=1;i<r.length;i++)if(r[i].lap===r[i-1].lap&&r[i].ele>r[i-1].ele)ascent+=r[i].ele-r[i-1].ele;
  return {time,dist,ascent,speed:time?dist/time:0,power:avg(power),maxPower:max(power),hr:avg(vals("hr")),maxHr:max(vals("hr")),cad:avg(vals("cad").filter(v=>v>0)),kcal:bikeCalories(r)};
}

const rideTitle=()=>(state.title||routeLabel(state.routeName)).trim()||"Trening";
const fileName=ext=>`${rideTitle().replace(/[\\/:*?"<>|]+/g,"").slice(0,60).trim()||"Trening"} ${new Date(state.rec[0].ts).toLocaleDateString("sv-SE")}.${ext}`;
async function setTitle(value){
  state.title=value.trim().slice(0,60);const id=state.rec[0].ts;
  try{const r=await rideTx("readonly",s=>s.get(id));if(r){r.title=state.title;await rideTx("readwrite",s=>s.put(r));}}catch(e){console.warn("Nie zapisano tytułu",e);}
}

/* --- FIT --- */
let fitSport=[2,58];
function buildFIT(activityEnergy){
  const out=[],s=rideStats(),r=state.rec;
  const T={enum:[0,1,0xFF],u8:[2,1,0xFF],u16:[0x84,2,0xFFFF],s32:[0x85,4,0x7FFFFFFF],u32:[0x86,4,0xFFFFFFFF],str:[7,64,0]};
  const put=(v,n)=>{for(let i=0;i<n;i++)out.push((v>>>(8*i))&255);};
  const defined={};
  // message(numer lokalny, numer globalny, [[pole, typ, wartość]])
  const msg=(local,global,fields)=>{
    if(!defined[local]){defined[local]=true;out.push(0x40|local,0,0);put(global,2);out.push(fields.length);for(const [n,t] of fields)out.push(n,T[t][1],T[t][0]);}
    out.push(local);for(const [,t,v] of fields)if(t==="str"){const b=new TextEncoder().encode(v);let n=Math.min(b.length,63);while(n&&(b[n]&0xC0)===0x80)n--;for(let i=0;i<64;i++)out.push(i<n?b[i]:0);}else put(Number.isFinite(v)?Math.round(v):T[t][2],T[t][1]);
  };
  const time=ms=>Math.floor(ms/1000)-631065600,start=time(r[0].ts),end=time(r[r.length-1].ts),semi=d=>d*(2**31/180);
  const event=(ts,type)=>msg(1,21,[[253,"u32",ts],[0,"enum",0],[1,"enum",type]]);
  msg(0,0,[[0,"enum",4],[1,"u16",255],[2,"u16",0],[4,"u32",start]]);
  msg(6,12,[[0,"enum",fitSport[0]],[1,"enum",fitSport[1]],[3,"str",rideTitle()]]);
  event(start,0);
  r.forEach((p,i)=>{
    if(i&&p.ts-r[i-1].ts>3000){event(time(r[i-1].ts),4);event(time(p.ts),0);}
    msg(2,20,[[253,"u32",time(p.ts)],[0,"s32",semi(p.lat)],[1,"s32",semi(p.lon)],[2,"u16",(p.ele+500)*5],[3,"u8",p.hr],[4,"u8",p.cad??NaN],[5,"u32",p.dist*100],[6,"u16",p.speed==null?NaN:p.speed/3.6*1000],[7,"u16",p.power==null?NaN:Math.max(0,p.power)]]);
  });
  event(end,4);
  const common=[[253,"u32",end],[2,"u32",start],[7,"u32",(end-start)*1000],[8,"u32",s.time*1000],[9,"u32",s.dist*100]];
  msg(3,19,[...common,[0,"enum",9],[1,"enum",1]]);
  msg(4,18,[...common,[0,"enum",8],[1,"enum",1],[5,"enum",fitSport[0]],[6,"enum",fitSport[1]],[11,"u16",fitSport[0]===2?s.kcal:activityEnergy],[14,"u16",s.speed*1000],[16,"u8",s.hr??NaN],[17,"u8",s.maxHr??NaN],[18,"u8",s.cad??NaN],[20,"u16",s.power??NaN],[21,"u16",s.maxPower??NaN],[22,"u16",s.ascent],[25,"u16",0],[26,"u16",1],[110,"str",rideTitle()]]);
  msg(5,34,[[253,"u32",end],[0,"u32",s.time*1000],[1,"u16",1],[2,"enum",0],[3,"enum",26],[4,"enum",1]]);
  const crc=bytes=>{const t=[0,0xCC01,0xD801,0x1400,0xF001,0x3C00,0x2800,0xE401,0xA001,0x6C00,0x7800,0xB401,0x5000,0x9C01,0x8801,0x4400];let c=0;for(const b of bytes){for(const n of [b&15,b>>4])c=((c>>4)&0x0FFF)^t[c&15]^t[n];}return c;};
  const head=[14,0x10,0x54,0x08,...[0,8,16,24].map(k=>(out.length>>>k)&255),46,70,73,84];
  const c1=crc(head);head.push(c1&255,c1>>8);
  const all=head.concat(out),c2=crc(all);all.push(c2&255,c2>>8);
  return new Uint8Array(all);
}
function downloadFIT(activityEnergy){
  const d=new Date(state.rec[0].ts),pad=n=>String(n).padStart(2,"0");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([buildFIT(activityEnergy)],{type:"application/vnd.ant.fit"}));
  a.download=fileName("fit");
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

/* --- Podsumowanie --- */
let summaryMap=null;
function closeSummary(){restoreRide();summaryMap?.remove();summaryMap=null;$("summary").hidden=true;document.body.style.overflow="";}
function showSummary(showTrack=false){
  const s=rideStats(),box=$("summary"),num=(v,d=0)=>v==null?"—":v.toFixed(d).replace(".",",");
  const weight=Number(preferences.getItem("eliteTrainKg"))||null;
  const tile=(v,unit,label)=>`<div><b>${v}</b> <span>${unit}</span><small>${label}</small></div>`;
  const zoneSec=POWER_ZONES.map(z=>state.rec.filter(p=>currentPowerZone(p.power)===z).length),zTotal=zoneSec.reduce((a,b)=>a+b,0)||1;
  const bins={};state.rec.forEach(p=>{if(Number.isFinite(p.hr)){const k=Math.floor(p.hr/10)*10;bins[k]=(bins[k]||0)+1;}});
  const keys=Object.keys(bins).map(Number),top=Math.max(1,...Object.values(bins));
  let hist="";for(let k=Math.min(...keys);keys.length&&k<=Math.max(...keys);k+=10)hist+=`<div><i style="height:${(bins[k]||0)/top*90}px"></i><small>${k}</small></div>`;
  box.innerHTML=`<div id="summaryMap"></div>
<div class="sum-body"><input id="titleInput" class="sum-title" maxlength="60" aria-label="Tytuł treningu" title="Dotknij, aby zmienić tytuł"><p>${new Date(state.rec[0].ts).toLocaleDateString("pl-PL",{dateStyle:"long"})}${state.points.length?(state.ftp?" • kolor śladu = strefa mocy":""):" • trening stacjonarny"}</p>
<div id="energyTotal"><div>Spalone kalorie<small>${s.kcal==null?"Brak pomiaru mocy":"Szacunek z zarejestrowanej mocy"}</small></div><b>${kcalText(s.kcal)}</b></div>
<div class="sum-grid big">${tile(num(s.dist/1000,1),"km","Dystans")}${tile(formatTime(s.time),"","Czas jazdy")}${tile(num(s.speed*3.6,1),"km/h","Śr. prędkość")}${tile(num(s.power),"W","Śr. moc")}</div>
<div class="sum-grid">${tile(num(s.maxPower),"W","Maks. moc")}${tile(weight&&s.power!=null?num(s.power/weight,2):"—","W/kg",weight?"Moc / kg":"Waga: w Ustawieniach")}${tile(num(s.hr),"bpm","Śr. tętno")}${tile(num(s.cad),"rpm","Śr. kadencja")}${tile(num(s.maxHr),"bpm","Maks. tętno")}${tile(num(s.ascent),"m","Przewyższenie")}</div>
<h3>Przebieg jazdy</h3><p class="chartKey">Słupki · moc (W) &nbsp; <span>Linia · tętno (bpm)</span><br>Oś pozioma · czas jazdy (min)</p><canvas id="sumChart"></canvas>
<h3>Czas w strefach mocy</h3>${state.ftp?POWER_ZONES.map((z,i)=>`<div class="sum-zone"><span>${z.name}</span><i><em style="width:${zoneSec[i]/zTotal*100}%;background:${z.color}"></em></i><span>${formatTime(zoneSec[i])} • ${Math.round(zoneSec[i]/zTotal*100)}%</span></div>`).join(""):"<p>Ustaw FTP, aby zobaczyć strefy.</p>"}
<h3>Tętno</h3><p>śr. ${num(s.hr)} • maks. ${num(s.maxHr)} bpm</p><div class="sum-hist">${hist}</div>
<h3>Profil trasy</h3><canvas id="sumProfile"></canvas>
<div class="sum-actions"><button id="fitBtn" class="primary">Pobierz plik FIT</button><button id="pngBtn" class="primary">Pobierz obrazek</button><button id="closeSumBtn" class="secondary">Zamknij</button></div></div>`;
  if(state.ftp&&state.points.length){
    const legend=document.createElement("div");legend.className="summaryLegend";
    legend.innerHTML=POWER_ZONES.map(z=>`<span style="--zone:`+z.color+`">`+z.name+`</span>`).join("");
    box.querySelector(".sum-body p").after(legend);
  }
  addMusicButton(box.querySelector(".sum-actions"),$("closeSumBtn"));
  $("titleInput").value=rideTitle();$("titleInput").oninput=e=>state.title=e.target.value;$("titleInput").onchange=e=>setTitle(e.target.value);
  box.hidden=false;box.scrollTop=0;document.body.style.overflow="hidden";
  $("fitBtn").onclick=downloadFIT;$("pngBtn").onclick=downloadPNG;$("closeSumBtn").onclick=closeSummary;
  if(state.simulating){$("titleInput").readOnly=true;$("titleInput").value="Symulacja · bez zapisu";$("fitBtn").remove();$("pngBtn").remove();}
  drawPerformanceChart($("sumChart"));
  if(!state.points.length){
    $("summaryMap").remove();$("sumProfile").previousElementSibling.remove();$("sumProfile").remove();return;
  }
  if(showTrack&&!state.simulating&&state.points.length>1){
    const btn=document.createElement("button");btn.className="secondary";btn.textContent="Pobierz GPX";
    btn.onclick=()=>downloadTrack(rideTitle(),state.points);$("pngBtn").after(btn);
  }
  drawSummaryProfile((state.startM||0)+s.dist);
  summaryMap=createMap("summaryMap",{points:state.points,rec:state.rec});
}
function drawSummaryProfile(done,target){
  const c=target||$("sumProfile"),x=c.getContext("2d"),w=c.clientWidth,h=c.clientHeight,el=state.points.map(p=>p.ele);
  const k=window.devicePixelRatio||1;c.width=w*k;c.height=h*k;x.scale(k,k);
  const total=state.totalM||1,base=h-20,preview=c.id==="previewProfile";
  const lo=el.reduce((a,b)=>Math.min(a,b),Infinity),hi=el.reduce((a,b)=>Math.max(a,b),-Infinity);
  const X=d=>d/total*w,Y=e=>base-3-(e-lo)/((hi-lo)||1)*Math.max(1,base-22);
  x.beginPath();x.moveTo(0,base);
  state.points.forEach((p,i)=>x.lineTo(X(state.distances[i]),Y(p.ele)));
  x.lineTo(w,base);x.closePath();x.fillStyle="#405879";x.fill();
  x.save();x.clip();x.fillStyle="#70c8aa";
  if(!preview)x.fillRect(X(state.startM||0),0,Math.max(0,X(done)-X(state.startM||0)),base);
  x.restore();x.font="11px system-ui";x.fillStyle="#fff";
  if(Number.isFinite(hi))x.fillText(Math.round(hi)+" m",5,13);
  const ticks=Math.max(1,Math.min(5,Math.floor(w/80)));
  for(let i=0;i<=ticks;i++){
    const d=total*i/ticks;
    x.textAlign=i===0?"left":i===ticks?"right":"center";
    x.fillText(i===0?"0 km":(d/1000).toFixed(total<1000?2:1).replace(".",",")+(i===ticks?" km":""),Math.min(w-3,Math.max(3,X(d))),h-5);
  }
  if(preview){
    const px=Math.max(3,Math.min(w-3,X(state.distances[+$("startRange").value]||0)));
    x.fillStyle="#ffe087";x.fillRect(px-1.5,0,3,base);
    x.beginPath();x.arc(px,6,5,0,Math.PI*2);x.fill();
  }
}
window.addEventListener("resize",()=>{
  if(routeDlg.open&&$("previewProfile"))drawSummaryProfile(0,$("previewProfile"));
  if(!$("summary").hidden&&$("sumChart")){
    drawPerformanceChart($("sumChart"));
    if($("sumProfile"))drawSummaryProfile((state.startM||0)+rideStats().dist);
    summaryMap?.resize();
  }
});
// Jeden wybór dla całej sesji. Zamknięcie okna pozostawia trening na pauzie.
const shortWorkoutLimit=180;
function shortWorkoutChoice(seconds,roaming,removeDraft){
  const dialog=document.createElement("dialog");
  dialog.id="shortWorkout";
  dialog.setAttribute("aria-labelledby","shortQuestion");
  dialog.innerHTML=`<small>KRÓTKI TRENING · ${formatTime(seconds)}</small>
    <h2 id="shortQuestion">Zapisać trening?</h2>
    <p>${roaming?"Zapisz trening w historii i trasę GPX w menu Rower albo odrzuć całość.":"Zapisz trening w historii albo zakończ bez zapisywania."}</p>
    <button class="primary" id="shortSave" autofocus>Zapisz trening</button>
    <button class="secondary" id="shortDiscard">Zakończ bez zapisu</button>
    <button id="shortBack">Wróć do treningu</button>
    <p role="alert" hidden></p>`;
  document.body.append(dialog);
  return new Promise(resolve=>{
    let busy=false;
    dialog.oncancel=e=>{if(busy)e.preventDefault();};
    dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue||"back");};
    $("shortBack").onclick=()=>dialog.close("back");
    $("shortSave").onclick=()=>dialog.close("save");
    $("shortDiscard").onclick=async()=>{
      busy=true;
      for(const b of dialog.querySelectorAll("button"))b.disabled=true;
      try{
        await removeDraft();
        dialog.close("discard");
      }catch(e){
        console.warn(e);
        const error=dialog.querySelector('[role="alert"]');
        error.textContent="Nie udało się usunąć autozapisu. Spróbuj ponownie.";
        error.hidden=false;busy=false;
        for(const b of dialog.querySelectorAll("button"))b.disabled=false;
      }
    };
    dialog.showModal();
  });
}
async function finishRide(){
  if(!state.rec.length||$("shortWorkout"))return;
  const seconds=getElapsed();
  if(!state.simulating&&seconds<=shortWorkoutLimit){
    if(state.running)pauseRoute();
    const id=state.rec[0].ts;
    const choice=await shortWorkoutChoice(seconds,!!state.roam,async()=>{
      state.discarding=true;
      try{await rideTx("readwrite",s=>s.delete(id));}
      catch(e){state.discarding=false;throw e;}
    });
    if(choice==="back")return;
    if(choice==="discard"){
      state.rec=[];state.powerLog=[];state.hrLog=[];state.done=null;
      state.discarding=false;state.elapsedBase=0;state.positionM=0;
      $("finishBtn").disabled=true;
      clearRoad();releaseRideMap();document.body.classList.remove("paused");
      goHome();refreshResume();return;
    }
  }else if(!await confirmAction(state.simulating?"Zakończyć symulację?":"Zakończyć trening i przejść do podsumowania?","Zakończ"))return;
  if(state.running)pauseRoute();
  if(document.body.classList.contains("ride-mode"))toggleRideMode();
  const roaming=!!state.roam,track=roaming?finishRoad():null;
  $("startBtn").disabled=true;
  document.body.classList.remove("paused");
  leaveMusic();state.done=state.rec[0].ts;
  saveRide(true);showSummary(!!track);
  if(state.simulating)return;
  if(track)archiveRoad(track);
  if(typeof offerHrMax==="function")setTimeout(()=>offerHrMax(state.rec),500);
}
$("finishBtn").addEventListener("click",finishRide);

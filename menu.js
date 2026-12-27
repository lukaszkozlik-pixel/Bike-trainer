/* ELITE TRAIN — menu, ustawienia, historia, autozapis, eksport PNG */
const nav=document.createElement("nav");nav.id="tabs";
nav.innerHTML='<button data-tab="ride" class="on">🚴 Jazda</button><button data-tab="history">📋 Historia</button><button data-tab="settings">⚙️ Ustawienia</button>';
const sheet=(id,title)=>{const d=document.createElement("dialog");d.id=id;d.className="sheet";d.innerHTML=`<header><h2>${title}</h2><button class="secondary" aria-label="Zamknij">✕</button></header><div></div>`;d.querySelector("header button").onclick=()=>d.close();d.addEventListener("close",()=>mark("ride"));document.body.append(d);return d;};
const mark=t=>nav.querySelectorAll("button").forEach(b=>b.classList.toggle("on",b.dataset.tab===t));
const settingsDlg=sheet("settingsDlg","Ustawienia"),historyDlg=sheet("historyDlg","Historia treningów");
document.body.append(nav);
// Przenosimy istniejące kontrolki (ich obsługa zostaje bez zmian).
settingsDlg.lastElementChild.append($("connectBtn"),document.querySelector(".hr-connect-row"),document.querySelector(".ftp-settings"),...["difficultyValue","difficulty","smoothingValue","smoothing"].map(id=>id.endsWith("Value")?$(id).closest("label"):$(id)));
nav.onclick=e=>{const t=e.target.closest("button")?.dataset.tab;if(!t)return;settingsDlg.close();historyDlg.close();if(t==="settings")settingsDlg.showModal();if(t==="history"){renderHistory();historyDlg.showModal();}setTimeout(()=>mark(t));};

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

/* --- Obrazek 1080×1920 --- */
function tile(url){return new Promise(ok=>{const i=new Image();i.crossOrigin="anonymous";i.onload=()=>ok(i);i.onerror=()=>ok(null);setTimeout(()=>ok(null),6000);i.src=url;});}
async function drawMapImage(x,W,H){
  const P=state.points,merc=(p,z)=>{const n=256*2**z,s=Math.sin(p.lat*Math.PI/180);return [(p.lon+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n];};
  let z=17,xs,ys;
  for(;;z--){const m=P.map(p=>merc(p,z));xs=m.map(a=>a[0]);ys=m.map(a=>a[1]);var x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);if(z<=2||(x1-x0<W-100&&y1-y0<H-100))break;}
  const ox=(x0+x1-W)/2,oy=(y0+y1-H)/2,jobs=[];
  x.save();x.beginPath();x.rect(0,0,W,H);x.clip(); // kafle nie mogą wyjść pod tytuł
  for(let i=Math.floor(ox/256);i*256<ox+W;i++)for(let j=Math.floor(oy/256);j*256<oy+H;j++)jobs.push(tile(`https://tile.openstreetmap.org/${z}/${i}/${j}.png`).then(im=>im&&x.drawImage(im,i*256-ox,j*256-oy)));
  await Promise.all(jobs);
  const line=(a,b,color,width)=>{const A=merc(a,z),B=merc(b,z);x.strokeStyle=color;x.lineWidth=width;x.lineCap="round";x.beginPath();x.moveTo(A[0]-ox,A[1]-oy);x.lineTo(B[0]-ox,B[1]-oy);x.stroke();};
  for(let i=1;i<P.length;i++)line(P[i-1],P[i],"#26344a",10);
  for(let i=1;i<state.rec.length;i++)line(state.rec[i-1],state.rec[i],currentPowerZone(state.rec[i].power)?.color||"#7f8ea3",8);
  x.restore();
}
async function downloadPNG(){
  const btn=$("pngBtn");btn.disabled=true;btn.textContent="Tworzę obrazek…";
  try{
    const c=document.createElement("canvas");c.width=1080;c.height=1920;const x=c.getContext("2d"),s=rideStats();
    x.fillStyle="#050c1d";x.fillRect(0,0,1080,1920);
    await drawMapImage(x,1080,640);
    const text=(t,px,py,size=28,color="#fff",bold=true)=>{x.font=`${bold?"bold ":""}${size}px system-ui`;x.fillStyle=color;x.fillText(t,px,py);};
    x.fillStyle="#050c1dcc";x.fillRect(0,610,1080,30);text("© OpenStreetMap",850,633,20);
    let title=rideTitle(),size=52;
    const fits=()=>{x.font=`bold ${size}px system-ui`;return x.measureText(title).width<=980;};
    while(!fits()&&size>34)size-=2;
    while(!fits()&&title.length>2)title=title.slice(0,-2)+"…";
    text(title,50,705,size);
    text(`ELITE TRAIN • ${new Date(state.rec[0].ts).toLocaleDateString("pl-PL",{dateStyle:"long"})}`,50,748,26,"#cff412");
    const n=(v,d=0)=>v==null?"—":v.toFixed(d).replace(".",",");
    [[n(s.dist/1000,1)+" km","Dystans"],[formatTime(s.time),"Czas"],[n(s.speed*3.6,1)+" km/h","Śr. prędkość"],[n(s.power)+" W","Śr. moc"],[n(s.maxPower)+" W","Maks. moc"],[n(s.hr)+" bpm","Śr. tętno"],[n(s.cad)+" rpm","Kadencja"],[n(s.ascent)+" m","Przewyższenie"]].forEach(([v,l],i)=>{const px=50+i%4*255,py=835+Math.floor(i/4)*105;text(v,px,py,42);text(l,px,py+34,22,"#9aabb8",false);});
    text("Przebieg jazdy",50,1070);const offscreen=(height,draw)=>{const el=document.createElement("canvas");el.style.cssText=`position:fixed;left:-9999px;top:0;width:490px;height:${height}px`;document.body.append(el);draw(el);el.remove();return el;};
    x.drawImage(offscreen(150,el=>drawPerformanceChart(el)),50,1090,980,300);
    text("Czas w strefach mocy",50,1440);
    const sec=POWER_ZONES.map(z=>state.rec.filter(p=>currentPowerZone(p.power)===z).length),total=sec.reduce((a,b)=>a+b,0)||1;
    let px=50;POWER_ZONES.forEach((z,i)=>{const w=sec[i]/total*980;x.fillStyle=z.color;x.fillRect(px,1460,w,40);px+=w;text(`${z.name} ${formatTime(sec[i])}`,50+i%4*255,1545+Math.floor(i/4)*38,24,z.color);});
    text("Profil trasy",50,1650);x.drawImage(offscreen(100,el=>drawSummaryProfile((state.startM||0)+s.dist,el)),50,1670,980,200);
    const blob=await new Promise(ok=>c.toBlob(ok,"image/png")),a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download=fileName("png");a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }catch(e){console.warn(e);alert("Nie udało się utworzyć obrazka: "+e.message);}
  btn.disabled=false;btn.textContent="Pobierz obrazek";
}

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

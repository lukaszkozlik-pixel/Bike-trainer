/* Edycja wykresu. Skala gestu pozostaje stała aż do zwolnienia wskaźnika. */
const draftCanvas=$("draftChart");
let gesture;
draftCanvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  try{
    const draft=readDraft(),steps=resolveSteps(draft),box=draftCanvas.getBoundingClientRect();
    const sec=(e.clientX-box.left)/box.width*steps.at(-1).end;
    const i=steps.findIndex(s=>s.end>=sec),s=steps[i],row=$("draftRows").children[i];
    const end=s.to!=null&&sec>s.end-s.seconds/2;
    const input=end?row.querySelector(".endPower"):row.children[2];
    const scale=Math.max(200,state.ftp||0,...steps.map(v=>Math.max(v.watts,v.to||0)))*180/(170*box.height);
    gesture={input,i,y:e.clientY,start:+input.value,scale:scale*(draft[i].pct?100/state.ftp:1),pct:!!draft[i].pct};
    draftCanvas.setPointerCapture(e.pointerId);row.classList.add("dragged");
  }catch(err){editError(err.message);}
};
draftCanvas.onpointermove=e=>{
  if(!gesture||!draftCanvas.hasPointerCapture(e.pointerId))return;
  const {input,start,y,scale,pct,i}=gesture;
  input.value=Math.max(1,Math.min(pct?1000:32767,Math.round(start+(y-e.clientY)*scale)));
  dirty=true;previewDraft();$("draftInfo").textContent="Etap "+(i+1)+" · "+input.value+(pct?"% FTP":" W");
};
draftCanvas.onlostpointercapture=()=>{
  gesture=null;editor.querySelector(".dragged")?.classList.remove("dragged");previewDraft();
};
function planTime(t){return getElapsed()+(t.offset||0);}
function rampWatts(s,time){
  const progress=Math.min(1,Math.max(0,1-(s.end-time)/s.seconds));
  return s.watts+((s.to??s.watts)-s.watts)*progress;
}
const stageTools=document.createElement("section");
stageTools.id="stageTools";
stageTools.innerHTML='<b>Interwały ERG</b><div><button data-do="less">−5%</button><button data-do="more">+5%</button><button data-do="extend">+30 s</button></div><div><button data-do="repeat">Powtórz etap</button><button data-do="skip">Pomiń etap</button></div><small role="status"></small>';
actions.prepend(stageTools);
menuBtn.addEventListener("click",()=>{
  stageTools.hidden=!state.trainer?.steps;
  stageTools.querySelector("small").textContent="Zmiany dotyczą tylko tej jazdy.";
});
stageTools.onclick=e=>{if(e.target.dataset.do)adjustStage(e.target.dataset.do);};
function adjustStage(op){
  const t=state.trainer;
  if(!t?.steps)return;
  const time=planTime(t),i=t.steps.findIndex(s=>s.end>time);
  if(i<0)return;
  const next={...t,steps:t.steps.map(p=>({...p}))},s=next.steps[i];
  const info=stageTools.querySelector("small");
  if(op==="less"||op==="more")next.intensity=(t.intensity||100)+(op==="less"?-5:5);
  if(!(next.intensity??100)||next.intensity<5){info.textContent="Minimalna intensywność to 5%.";return;}
  if(op==="extend")s.seconds+=30;
  if(op==="repeat")next.steps.splice(i+1,0,{...s});
  if(op==="skip"){
    if(i===next.steps.length-1){info.textContent="To ostatni etap. Możesz zakończyć trening.";return;}
    next.offset=(t.offset||0)+s.end-time;
  }
  let end=0;
  next.steps.forEach(p=>p.end=end+=p.seconds);
  try{checkTrainer(next);}catch(e){
    info.textContent=e.message;$("trainerNote").textContent=e.message;return;
  }
  Object.assign(t,next);renderTrainer();controlTick();
  info.textContent="Intensywność "+(t.intensity||100)+"% · "+$("stageTitle").textContent;
}

// Wzory otwierają się jako nowe, niezapisane plany.
function templatePlan(kind){
  const step=(seconds,pct,to,cad)=>({seconds,pct,to,cad});
  const blocks=(n,on,power,off,rpm)=>Array.from({length:n},(_,i)=>
    [step(on,power,undefined,rpm),...(i<n-1?[step(off,50)]:[])]).flat();
  const warm=step(600,45,75),cool=step(300,65,40);
  return [
    [step(300,40,52),step(1200,52),step(300,52,40)],
    [warm,step(2700,68),cool],
    [warm,...blocks(3,600,90,150,90),cool],
    [warm,...blocks(2,1200,100,300,90),cool],
    [warm,...blocks(5,180,112,225,95),cool],
    [warm,...blocks(25,30,115,30,100),step(330,65,40)]
  ][kind];
}
$("planNotice").insertAdjacentHTML("beforebegin",`<select id="starter" aria-label="Edytuj gotowy wzór">
<option value="">Utwórz plan ze wzoru (% FTP)…</option>
<option>Regeneracja · 30 min</option><option>Wytrzymałość · 60 min</option>
<option>Sweet Spot 3 × 10 · 50 min</option><option>Próg 2 × 20 · 60 min</option>
<option>VO₂max 5 × 3 · 45 min</option><option>30/30 · 40 min</option></select>`);
$("starter").onchange=e=>{
  const sel=e.target,i=sel.selectedIndex;if(!i)return;
  openEditor({id:planId(),name:sel.value,steps:templatePlan(i-1)});
  sel.selectedIndex=0;
};

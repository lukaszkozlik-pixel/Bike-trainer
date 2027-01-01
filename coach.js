/* Widoki treningu siłowego korzystają z tej samej sesji i zapisanych planów. */
const coachColors=["#b0f3cb","#ffd896","#9bdcff","#d0c3ff","#ffb5a5","#a3e6e9"];
function gymRest(g){
  return Math.max(0,Math.ceil(g.until-act.elapsed-(act.running?(Date.now()-lastTick)/1000:0)));
}
function athlete(n){
  const poses=[
    [76,34,59,68,31,86,17,115,98,68,115,114,52,45,38,28,99,51,122,40],
    [79,37,48,64,28,92,9,114,88,78,79,114,96,55,120,51,68,62,92,72],
    [67,36,68,74,55,94,50,115,81,94,86,115,39,47,25,22,95,47,109,22],
    [72,43,51,79,19,91,9,114,93,78,97,114,91,61,72,64,47,49,26,38],
    [72,31,71,68,45,89,29,115,92,88,111,115,53,18,71,6,95,52,118,55],
    [84,52,50,78,38,96,43,115,79,92,75,115,51,40,66,61,103,71,126,82]
  ];
  const [x,y,h,k,a,b,c,d,e,f,g,i,j,l,m,o,p,q,r,s]=poses[n%6],skin="#d48b5e",ink="#142e34";
  const limb=(u,v,x1,y1,x2,y2,t,col)=>'<path d="M'+u+' '+v+'L'+x1+' '+y1+' '+x2+' '+y2+'" stroke="'+col+'" stroke-width="'+t+'"/>';
  const shoe=(x,y)=>limb(x-3,y,x+2,y,x+10,y+1,7,ink);
  return `<svg class="athlete" aria-hidden="true" viewBox="0 0 142 125" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="70" cy="68" r="52" fill="#ffffff38"/><ellipse cx="70" cy="120" rx="66" ry="3" fill="#12313125"/>
    ${limb(x,y,p,q,r,s,10,"#a65f43")}${limb(h,k,a,b,c,d,15,"#43576b")}${shoe(c,d)}
    ${limb(h,k,e,f,g,i,16,ink)}${shoe(g,i)}
    <path d="M${h} ${k} L${x} ${y}" stroke="#fffaf0" stroke-width="23"/>
    <circle cx="${x+5}" cy="${y-15}" r="11" fill="${skin}"/>
    <path d="M${x-4} ${y-12}q-5 -14 14 -14l6 2 -3 3 -12 3 -3 8z" fill="${ink}"/>
    ${limb(x-4,y,j,l,m,o,10,skin)}
    ${n%6===2||n%6===5?[ [m,o],[r,s] ].map(([u,v])=>'<g transform="translate('+u+' '+v+') rotate(16)" stroke="'+ink+'"><path stroke-width="4" d="M-10 0H10"/><path stroke-width="7" d="M-9 -5V5M9 -5V5"/></g>').join(""):""}
  </svg>`;
}
function gymThumb(key){
  const file=atlasData[key]?.[5].find(f=>f[0].endsWith("webp"));
  if(file)return '<div class="atlasMedia gymThumb"><img alt="" data-file="'+file[0]+'"></div>';
  if(key!=="custom"&&!atlasData[key])return '<div class="gymThumb">'+moveDrawing(key)+'</div>';
  return '<div class="gymThumb">'+athlete(key.length)+'</div>';
}
function chooseRoutine(id){
  const el=$("gymPlan");el.value=id;el.onchange();
}
function mountCoach(){
  const cfg=$("gymConfig"),guide=$("gymGuide");
  cfg.insertAdjacentHTML("afterbegin",`<section id="gymHome"><div id="gymWeek"></div><div id="quickGym"></div><section id="gymSaved"></section>
    <h3>Wybierz trening</h3><div id="focusPlans"></div><div id="planGrid"></div></section>
    <section id="gymPreview"><button id="allPlans" class="secondary">← Wszystkie zestawy</button><div id="planHero"></div><div id="planTools"></div></section>`);
  $("gymPlan").parentElement.hidden=true;
  $("allPlans").onclick=()=>chooseRoutine("");
  guide.insertAdjacentHTML("beforebegin",'<div id="coachStatus"><progress id="setMeter"></progress><div id="nextMove"></div></div>');
  guide.insertAdjacentHTML("afterend",'<div id="gymDock"></div>');
  $("gymDock").append($("actToggle"),$("actEnd"));

  $("gymRun").append($("gymMore"),$("gymUndo"));
  $("gymExample").after($("gymTime"));
  $("gymTime").before(Object.assign(document.createElement("div"),{id:"restDial"}));
  $("gymList").open=true;
  $("gymList").querySelector("summary").textContent="Ćwiczenia w zestawie";
  for(const id of ["gymReps","gymKg"]){
    const input=$(id),wrap=document.createElement("div");wrap.className="gymStepper";
    input.after(wrap);wrap.append(input);
    for(const dir of [-1,1]){
      const btn=document.createElement("button");btn.type="button";btn.textContent=dir>0?"+":"−";
      btn.ariaLabel=(dir>0?"Zwiększ":"Zmniejsz")+(id==="gymKg"?" ciężar":" powtórzenia");
      btn.onclick=e=>{e.preventDefault();const step=id==="gymKg"?.5:1;input.value=Math.max(+input.min,Math.min(+input.max,Math.round(((+input.value||0)+dir*step)*100)/100));};
      if(dir<0)wrap.prepend(btn);else wrap.append(btn);
    }
  }
  const week=$("gymWeek"),today=new Date(),start=new Date(today);
  start.setHours(0,0,0,0);start.setDate(start.getDate()-(start.getDay()+6)%7);
  actTx("readonly",s=>s.getAll()).then(data=>{
    const sessions=data.filter(a=>a.kind==="gym"&&a.id>=+start&&a.id<=+today&&a.elapsed>0);
    week.innerHTML='<div><b>Ten tydzień</b><small>Treningi · '+sessions.length+'   /   '+Math.round(sessions.reduce((a,b)=>a+b.elapsed,0)/60)+' min</small></div><div class="weekDays"></div>';
    ["Pn","Wt","Śr","Cz","Pt","So","Nd"].forEach((label,i)=>{
      const date=new Date(start);date.setDate(start.getDate()+i);
      const done=sessions.some(a=>new Date(a.id).toDateString()===date.toDateString());
      const now=date.toDateString()===today.toDateString();
      week.lastChild.insertAdjacentHTML("beforeend",'<div class="'+(now?"today ":"")+(done?"trained":"")+'">'+label+'<b aria-label="'+(done?"Trening wykonany":date.getDate())+'">'+(done?"✓":date.getDate())+'</b></div>');
    });
  }).catch(()=>{week.hidden=true;});
}
function coachPhase(phase){
  if(actDlg.dataset.phase===phase)return;
  if(phase==="preview")$("gymList").after($("gymDock"));
  else $("gymRun").after($("gymDock"));
  actDlg.dataset.phase=phase;actDlg.scrollTop=0;
  actDlg.querySelector("h2").textContent=phase==="rest"?"Przerwa":phase==="done"?"Podsumowanie":phase==="set"?act.title:"Trening siłowy";
}
actDlg.addEventListener("cancel",e=>{
  if(act?.kind==="gym"&&actDlg.dataset.phase==="preview"){e.preventDefault();chooseRoutine("");}
});
const planArt=[0,1,2,3,4,5,4,3,2,1,0,5],planColor=[0,1,2,4,0,3,3,5,2,4,1,0];
function routineSize(count,series){
  const suffix=series===1?"seria":series%10>=2&&series%10<=4&&!(series%100>=12&&series%100<=14)?"serie":"serii";
  return count+" ćw. · "+series+" "+suffix;
}
function coachHome(){
  $("gymTime").textContent="";
  coachPhase("home");
  $("quickGym").append($("gymCatalog"),$("gymNew"));
  $("gymCatalog").textContent="Biblioteka ćwiczeń siłowych";
  const saved=$("gymSaved"),grid=$("planGrid"),filter=$("focusPlans");
  saved.replaceChildren();grid.replaceChildren();filter.replaceChildren();
  const custom=gymLibrary();
  if(custom.length){
    saved.innerHTML="<h3>Moje zestawy</h3>";
    for(const p of custom){
      const b=document.createElement("button");b.className="myRoutine";b.dataset.plan=p.id;
      b.innerHTML=gymThumb(p.items[0].key)+'<div><b>'+gymText(p.name)+'</b><small>Ćwiczenia · '+p.items.length+'</small></div>›';
      b.onclick=()=>chooseRoutine(p.id);saved.append(b);
    }hydrateAtlas(saved);
  }
  const groups={"Wszystkie":[0,1,6,7,8,9,10,11,2,3,4,5],"Bez sprzętu":[8,6,7,9],"Kolarstwo":[1,6,9,10],"Góra ciała":[2,5,8,11],"Z hantlami":[11]};
  for(const [label,ids] of Object.entries(groups)){
    const chip=document.createElement("button");chip.textContent=label;
    chip.onclick=()=>{
      for(const c of filter.children)c.setAttribute("aria-pressed",String(c===chip));
      grid.replaceChildren();
      for(const id of ids){
        const [name,gear,items,rounds]=gymPrograms[id],b=document.createElement("button");
        b.dataset.plan=id;b.className="routineTile";b.style.setProperty("--tile",coachColors[planColor[id]]);
        b.innerHTML='<b>'+name+'</b><small>'+routineSize(items.length,items.length*rounds)+'</small>'+athlete(planArt[id]);
        b.onclick=()=>chooseRoutine(id);grid.append(b);
      }
    };
    filter.append(chip);
  }
  filter.firstChild.click();
  $("actToggle").textContent="Trening dowolny";
}
function coachPreview(items){
  coachPhase("preview");
  const idx=Number($("gymPlan").value)||0;
  $("planTools").append($("gymEdit"),$("gymDelete"));
  const hero=$("planHero");hero.style.setProperty("--tile",coachColors[planColor[idx]]);
  hero.innerHTML='<div><b>'+gymText(act.title)+'</b><small>'+routineSize(items.length,act.gym.steps.length*act.gym.rounds)+'</small></div>'+athlete(planArt[idx]);
  const list=$("gymList");list.open=true;
  for(const [i,el] of [...list.querySelectorAll("details")].entries()){
    const item=items[i],summary=el.querySelector("summary");
    summary.innerHTML=gymThumb(item.key)+'<div><b>'+gymText(gymItemName(item))+'</b><small>'+item.sets+' × '+gymTarget(item)+'</small></div><i>⌄</i>';
    hydrateAtlas(summary);
  }
  $("actToggle").textContent="Rozpocznij trening";
}
function syncCoach(){
  if(!act.running&&!act.rec.length){
    $("actToggle").textContent=act.gym?"Rozpocznij trening":"Trening dowolny";return;
  }
  const g=act.gym;
  coachPhase(!g?"free":g.finished?"done":gymRest(g)?"rest":"set");
  if(act.running)actDlg.querySelector("header button").hidden=true;
  if(g?.finished)$("actEnd").textContent="Zakończ trening";
  else $("actEnd").textContent="Zakończ";
}
function coachStep(g,item,rest){
  const i=g.log.length,total=g.steps.length*g.rounds;
  $("setMeter").max=total;$("setMeter").value=i;
  const next=g.steps[(i+1)%g.steps.length];
  $("nextMove").textContent=rest?"Następne ćwiczenie":i+1===total?"Ostatnia seria":"Dalej · "+gymItemName(next);
  const box=$("gymExample"),article=box.firstElementChild;
  if(!article.dataset.layout){
    article.dataset.layout="coach";actDlg.scrollTop=0;
    const desc=article.querySelector("p");
    if(desc){
      const details=document.createElement("details");details.innerHTML="<summary>Jak wykonać?</summary>";desc.before(details);details.append(desc);
    }
    const media=article.querySelector(".atlasMedia");
    if(media?.querySelector("video")&&media.querySelector("img")){
      const switcher=document.createElement("button");switcher.className="secondary";switcher.textContent="Pokaż film";
      switcher.onclick=()=>{
        const video=media.querySelector("video"),film=media.classList.toggle("showVideo");
        switcher.textContent=film?"Pokaż ilustracje":"Pokaż film";
        if(film)video.play().catch(()=>{});else video.pause();
      };media.after(switcher);
    }
  }
  if(rest){
    $("restDial").textContent=formatTime(rest);
    $("restDial").style.setProperty("--left",Math.min(1,rest/(g.breakLength||g.rest||1))*360+"deg");
  }
  if(!act.running)box.querySelector("video")?.pause();
  const svg=box.querySelector("article>svg");
  if(svg){
    if(!act.running&&!svg.animationsPaused()){svg.pauseAnimations();svg.dataset.autoPaused="1";}
    if(act.running&&svg.dataset.autoPaused){svg.unpauseAnimations();delete svg.dataset.autoPaused;}
  }
}

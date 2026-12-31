/* Zestawy do samodzielnego wykonania. Zapisujemy tylko potwierdzone serie. */
const gymMoves={
  stand:["Wstawanie z krzesła","5 powtórzeń","Usiądź na brzegu stabilnego krzesła, stopy oprzyj na podłodze. Pochyl tułów lekko do przodu, wstań i powoli usiądź."],
  wall:["Pompki przy ścianie","5 powtórzeń","Oprzyj dłonie o ścianę na wysokości klatki piersiowej. Ugnij łokcie blisko tułowia, zbliż ciało do ściany i odepchnij się. Utrzymuj tułów w jednej linii z nogami."],
  squat:["Płytki przysiad","5 powtórzeń","Przytrzymaj stabilne oparcie. Cofnij biodra i lekko ugnij kolana w kierunku palców stóp. Nie odrywaj pięt. Wróć do pozycji stojącej."],
  calf:["Wspięcia na palce","8 powtórzeń","Oprzyj dłonie na stabilnym krześle. Unieś obie pięty, zatrzymaj na moment i spokojnie opuść. Nie kołysz tułowiem."],
  side:["Unoszenie nogi w bok","5 na każdą stronę","Przytrzymaj się oparcia. Unieś prostą nogę w bok, utrzymując biodra na jednej wysokości. Opuść ją powoli. Po serii zmień stronę."],
  hip:["Wyprost biodra","5 na każdą stronę","Stań prosto, oprzyj dłonie na krześle. Przenieś prostą nogę nieco w tył bez wyginania lędźwi. Wróć i po serii zmień stronę."],
  curl:["Uginanie ramion","8 powtórzeń","Trzymaj lekkie butelki z wodą po bokach ciała. Zostaw łokcie przy tułowiu, zegnij ręce i unieś butelki do barków. Powoli opuść."]
};
const gymPrograms=[
  ["Na dobry początek","Krzesło i ściana",["stand","wall","calf"],1],
  ["Nogi dla rowerzysty","Stabilne krzesło",["squat","hip","calf","side"],2],
  ["Góra ciała","Ściana i dwie lekkie butelki",["wall","curl"],2],
  ["Całe ciało","Krzesło, ściana i dwie lekkie butelki",["stand","wall","hip","curl","calf"],2]
];
gymPrograms.push(
 ["Stabilizacja","Mata",["w1572","w265","w1091","w167"],2],
 ["Brzuch","Mata",["w167","w576","w1105","w1193"],2],
 ["Klatka i ramiona","Bez sprzętu",["lateral","w1086","press","w983"],2],
 ["Nogi i pośladki","Mata",["w1963","w999","w990","w265"],2],
 ["Mobilność po jeździe","Mata i ściana",["w1862","w1867","w1869","w1876","w2687"],1],
 ["Plecy i biceps","Hantle i ławka",["w81","w272","w82","w92"],2]);
function setupStrength(){
  $("actLive").insertAdjacentHTML("beforebegin",`<section id="gymGuide">
    <div id="gymConfig"><button class="secondary" id="gymCatalog">Biblioteka ćwiczeń siłowych</button><label>Zestaw ćwiczeń<select id="gymPlan"><option value="">Trening dowolny</option>${gymPrograms.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join("")}</select></label>
    <div id="gymOptions" hidden><div class="gymOptions"><label>Obwody<select id="gymRounds"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
    <label>Przerwa<select id="gymBreak"><option value="0">Bez przerwy</option>${[30,45,60,90].map(t=>'<option value="'+t+'">'+t+' s</option>').join("")}</select></label></div>
    <p id="gymGear"></p><small>Używaj stabilnego podparcia. Wykonuj ruch w komfortowym zakresie. Jeśli pojawi się ból, przerwij ćwiczenie.</small></div></div>
    <div id="gymExample"></div>
    <div id="gymRun" hidden><p id="gymTime"></p><button class="primary" id="gymDone"></button><button class="secondary" id="gymSkip">Pomiń ćwiczenie</button></div>
    <details id="gymList" hidden><summary>Wszystkie ćwiczenia</summary><div></div></details>
    </section>`);
  $("gymList").addEventListener("toggle",e=>{if(e.target.open)hydrateAtlas(e.target);},true);
  $("gymCatalog").onclick=()=>openExercises();
  $("gymBreak").value="45";
  $("gymRun").insertAdjacentHTML("beforebegin",`<section id="gymEntry" hidden>
    <div class="gymOptions"><label id="gymRepsLabel">Powtórzenia<input id="gymReps" type="number" min="1" max="999" required></label>
    <label>Ciężar łącznie (kg)<input id="gymKg" type="number" min="0" max="2000" step="0.01" required></label></div>
    <small>Wpisz wykonane powtórzenia i cały dodatkowy ciężar. Bez obciążenia wpisz 0.</small></section>
    <p id="gymLast"></p>`);
  $("gymRun").insertAdjacentHTML("afterend",'<div class="gymTools"><button id="gymMore" class="secondary" hidden>+15 s przerwy</button><button id="gymUndo" class="secondary" hidden>Cofnij serię</button></div>');
  function selectGym(){
    const value=$("gymPlan").value,custom=gymLibrary().find(p=>p.id===value);
    const program=gymPrograms[value];
    $("gymEdit").hidden=$("gymDelete").hidden=!custom;
    $("gymOptions").hidden=$("gymList").hidden=!program&&!custom;
    act.title="Trening siłowy";act.gym=null;
    $("gymExample").replaceChildren();$("gymLast").textContent="";
    if(!program&&!custom){coachHome();return;}
    const items=custom?.items||program[2].map(gymDefault);
    act.title=custom?.name||program[0];
    const steps=items.flatMap(item=>Array.from({length:item.sets},(_,i)=>({...item,set:i+1})));
    const rounds=+$("gymRounds").value;
    $("gymGear").textContent=(custom?"Mój zestaw":program[1])+" · ćwiczeń "+items.length+" · serii "+steps.length*rounds;
    act.gym={steps,rounds,rest:+$("gymBreak").value,log:[],until:0};
    $("gymList").querySelector("div").innerHTML=items.map(item=>`<details><summary>${gymText(gymItemName(item))} · ${item.sets} × ${gymTarget(item)}</summary>${item.key==="custom"?"<p>Ćwiczenie własne</p>":moveDrawing(item.key)+"<p>"+gymMoves[item.key][2]+"</p>"}</details>`).join("");
    coachPreview(items);drawStrength();
  }
  $("gymPlan").onchange=()=>{
    $("gymRounds").value=gymPrograms[$("gymPlan").value]?.[3]||1;
    selectGym();
  };
  $("gymRounds").onchange=$("gymBreak").onchange=selectGym;
  $("gymDone").onclick=()=>gymAdvance(false);
  $("gymSkip").onclick=()=>gymAdvance(true);
  $("gymMore").onclick=()=>{act.gym.until+=15;act.gym.breakLength=(act.gym.breakLength||act.gym.rest)+15;drawStrength();};
  $("gymUndo").onclick=()=>{
    const g=act.gym,row=g.log.pop();if(!row)return;
    g.finished=false;g.until=0;$("gymExample").replaceChildren();drawStrength();
    drawAct();
    if(!row.skip){$("gymReps").value=row.entered;$("gymKg").value=row.kg;}
    saveAct();
  };
  $("gymGuide").after($("actToggle"),$("actEnd"));
  mountCoach();gymControls();gymPrevious(act);
}
function gymAdvance(skip){
  const g=act?.gym;
  if(!g||!act.running||g.finished)return;
  if(gymRest(g)){g.until=0;drawStrength();return;}
  const item=g.steps[g.log.length%g.steps.length];
  if(!skip&&(!$("gymReps").reportValidity()||!$("gymKg").reportValidity()))return;
  const entered=+$("gymReps").value,kg=+$("gymKg").value;
  const reps=entered*(oneSideMoves.includes(item.key)?2:1);
  g.log.push({key:item.key,name:gymItemName(item),skip,entered,reps,kg});
  g.finished=g.log.length>=g.steps.length*g.rounds;
  g.breakLength=g.rest;
  g.until=skip||g.finished||!g.rest?0:act.elapsed+(Date.now()-lastTick)/1000+g.rest;
  if(g.finished)$("actToggle").click();
  drawStrength();saveAct();
}
function drawStrength(){
  const g=act.gym,started=act.running||act.rec.length>0;
  $("gymConfig").hidden=started;
  $("actToggle").hidden=!!g?.finished;
  if(act.running||act.rec.length)syncCoach();
  if(!g)return;
  const i=g.log.length,total=g.steps.length*g.rounds,item=g.steps[i%g.steps.length],key=item.key;
  const rest=gymRest(g),box=$("gymExample");
  $("gymRun").hidden=!started;
  $("gymEntry").hidden=!started||g.finished||!!rest;
  $("gymUndo").hidden=!i;$("gymMore").hidden=!rest;
  if(g.finished){
    $("gymSkip").hidden=true;
    $("gymLast").textContent="";
    box.innerHTML='<div class="card"><b>Koniec zestawu</b><p>Wykonane serie: '+g.log.filter(x=>!x.skip).length+' z '+total+'</p>'+gymResult(g)+'</div>';return;
  }
  const stamp=[key,i,g.rounds,rest>0,started].join("/");
  if(box.dataset.step!==stamp||!box.firstChild){
    const name=gymItemName(item),custom=key==="custom";
    box.dataset.step=stamp;
    box.innerHTML=`<article><small>Obwód ${Math.floor(i/g.steps.length)+1} / ${g.rounds} · Seria ${i+1} / ${total}</small>
      <h3>${rest?"Za chwilę · ":""}${gymText(name)}</h3><b>${gymTarget(item)}${item.sets>1?" · "+item.set+" / "+item.sets:""}</b>
      ${custom?"":moveDrawing(key,true)+"<p>"+gymMoves[key][2]+"</p>"}
      <progress value="${i}" max="${total}"></progress></article>`;
    if(!custom&&!atlasData[key]&&matchMedia("(prefers-reduced-motion: reduce)").matches)box.querySelector(".exercisePause").click();
    if(started)hydrateAtlas(box);
    $("gymRepsLabel").firstChild.nodeValue=oneSideMoves.includes(key)?"Powt. na stronę":"Powtórzenia";
    $("gymReps").value=item.reps;$("gymKg").value=item.kg;
  }
  const prev=act.previousSets?.[key==="custom"?item.name:key];
  $("gymLast").textContent=prev?.sets?.length?"Ostatnio ("+new Date(prev.date).toLocaleDateString("pl-PL")+") · "+prev.sets.join(" / "):"";
  $("gymTime").textContent=(act.running?"":"Pauza · ")+(rest?"Odpoczynek "+formatTime(rest):"Czas "+formatTime(act.elapsed))+" · ♥ "+(state.hrDevice?.gatt?.connected&&state.hrBpm?state.hrBpm+" bpm":"—");
  $("gymDone").disabled=$("gymSkip").disabled=!act.running;
  $("gymDone").textContent=rest?"Zakończ przerwę":"✓ Seria wykonana";
  $("gymSkip").textContent="Pomiń serię";$("gymSkip").hidden=!!rest;
  if(started)coachStep(g,item,rest);
}
function strengthHistory(g){
  if(!Array.isArray(g?.log))return "";
  return '<h3>Wykonane serie</h3>'+gymResult(g)+g.log.map((row,i)=>{
    const label=row?.key==="custom"?row.name:gymMoves[row?.key]?.[0];
    if(!label)return "";
    const result=row.skip?"pominięto":Number.isFinite(row.entered)?gymTarget({...row,reps:row.entered}):gymMoves[row.key]?.[1]||"";
    return "<p>"+(i+1)+". "+gymText(label)+" · "+gymText(result)+"</p>";
  }).join("");
}

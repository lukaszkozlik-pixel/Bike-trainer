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
// Schematy pozycji początkowej i końcowej. Współrzędne w lokalnym układzie SVG.
function moveDrawing(key){
  const chair="M74 90V35H80M74 62H97V90",seat="M12 90V37M12 64H52V90";
  const upright=[46,13,"M46 24V52","M46 52L46 71V87H54","M46 27L58 34L74 35"];
  const poses={
    stand:[[39,23,"M37 34L31 60","M31 60H55L55 87H64","M37 36L55 43H72"],[55,13,"M55 24V52","M55 52V87H64","M55 26L58 53"],seat],
    squat:[upright,[40,21,"M39 32L29 58","M29 58L51 67L46 87H54","M39 34L56 40L74 35"],chair],
    calf:[upright,[46,7,"M46 18V46","M46 46L46 65V81L54 87","M46 22L58 31L74 35"],chair],
    hip:[[...upright,"M46 52L40 86H47"],[...upright,"M46 52L22 77H30"],chair],
    side:[[49,13,"M49 24V50","M49 50L40 87H35M49 50L58 87H63","M49 26L35 35H29M49 26L63 35H70"],[49,13,"M49 24V50","M49 50L40 87H35M49 50L84 69H90","M49 26L35 35H29M49 26L63 35H70"],"M28 90V35H70V90M28 61H70"],
    wall:[[40,14,"M40 25L37 53","M37 53L32 87H41","M40 29H82"],[62,19,"M59 30L46 55","M46 55L32 87H41","M59 32L67 49L82 29"],"M84 8V90"],
    curl:[[...upright.slice(0,4),"M46 27L51 43L57 60",null,"M52 60H62"],[...upright.slice(0,4),"M46 27L51 43L62 28",null,"M57 28H67"],""]
  };
  const [a,b,prop]=poses[key];
  const pose=([x,y,body,leg,arm,far,weight],dx)=>`<g transform="translate(${dx} 6)">
    <path d="M5 90H98 ${prop}" stroke="#67828c" stroke-width="3"/>
    <path d="${far||""}" stroke="#638da3" stroke-width="6"/>
    <path d="${leg}" stroke="#8acffa" stroke-width="7"/>
    <path d="${body}" stroke="#e9f6fc" stroke-width="11"/>
    <circle cx="${x}" cy="${y}" r="7" fill="#e9f6fc"/>
    <path d="${arm}" stroke="#70e6b2" stroke-width="6"/>
    <path d="${weight||""}" stroke="#ffc76d" stroke-width="9"/>
    </g>`;
  return `<svg role="img" aria-label="${gymMoves[key][0]} – pozycja początkowa i końcowa" viewBox="0 0 270 106" fill="none" stroke-linecap="round" stroke-linejoin="round">${pose(a,9)}${pose(b,156)}<path d="M122 52H146M138 44L146 52L138 60" stroke="#70e6b2" stroke-width="3"/></svg>`;
}
function setupStrength(){
  $("actLive").insertAdjacentHTML("beforebegin",`<section id="gymGuide">
    <div id="gymConfig"><label>Zestaw ćwiczeń<select id="gymPlan"><option value="">Trening dowolny</option>${gymPrograms.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join("")}</select></label>
    <div id="gymOptions" hidden><div class="gymOptions"><label>Obwody<select id="gymRounds"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
    <label>Przerwa<select id="gymBreak"><option value="0">Bez przerwy</option>${[30,45,60,90].map(t=>'<option value="'+t+'">'+t+' s</option>').join("")}</select></label></div>
    <p id="gymGear"></p><small>Używaj stabilnego podparcia. Wykonuj ruch w komfortowym zakresie. Jeśli pojawi się ból, przerwij ćwiczenie.</small></div></div>
    <div id="gymExample"></div>
    <div id="gymRun" hidden><p id="gymTime"></p><button class="primary" id="gymDone"></button><button class="secondary" id="gymSkip">Pomiń ćwiczenie</button></div>
    <details id="gymList" hidden><summary>Wszystkie ćwiczenia</summary><div></div></details>
    </section>`);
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
    if(!program&&!custom)return;
    const items=custom?.items||program[2].map(gymDefault);
    act.title=custom?.name||program[0];
    const steps=items.flatMap(item=>Array.from({length:item.sets},(_,i)=>({...item,set:i+1})));
    const rounds=+$("gymRounds").value;
    $("gymGear").textContent=(custom?"Mój zestaw":program[1])+" · ćwiczeń "+items.length+" · serii "+steps.length*rounds;
    act.gym={steps,rounds,rest:+$("gymBreak").value,log:[],until:0};
    $("gymList").querySelector("div").innerHTML=items.map(item=>`<details><summary>${gymText(gymItemName(item))} · ${item.sets} × ${gymTarget(item)}</summary>${item.key==="custom"?"<p>Ćwiczenie własne</p>":moveDrawing(item.key)+"<p>"+gymMoves[item.key][2]+"</p>"}</details>`).join("");
    drawStrength();
  }
  $("gymPlan").onchange=()=>{
    $("gymRounds").value=gymPrograms[$("gymPlan").value]?.[3]||1;
    selectGym();
  };
  $("gymRounds").onchange=$("gymBreak").onchange=selectGym;
  $("gymDone").onclick=()=>gymAdvance(false);
  $("gymSkip").onclick=()=>gymAdvance(true);
  $("gymMore").onclick=()=>{act.gym.until+=15;drawStrength();};
  $("gymUndo").onclick=()=>{
    const g=act.gym,row=g.log.pop();if(!row)return;
    g.finished=false;g.until=0;$("gymExample").replaceChildren();drawStrength();
    if(!row.skip){$("gymReps").value=row.entered;$("gymKg").value=row.kg;}
    saveAct();
  };
  $("gymGuide").after($("actToggle"),$("actEnd"));
  gymControls();gymPrevious(act);
}
function gymAdvance(skip){
  const g=act?.gym;
  if(!g||!act.running||g.finished)return;
  if(g.until>act.elapsed){g.until=0;drawStrength();return;}
  const item=g.steps[g.log.length%g.steps.length];
  if(!skip&&(!$("gymReps").reportValidity()||!$("gymKg").reportValidity()))return;
  const entered=+$("gymReps").value,kg=+$("gymKg").value;
  const reps=entered*(["hip","side"].includes(item.key)?2:1);
  g.log.push({key:item.key,name:gymItemName(item),skip,entered,reps,kg});
  g.finished=g.log.length>=g.steps.length*g.rounds;
  g.until=skip||g.finished||!g.rest?0:act.elapsed+(Date.now()-lastTick)/1000+g.rest;
  if(g.finished)$("actToggle").click();
  drawStrength();saveAct();
}
function drawStrength(){
  const g=act.gym,started=act.running||act.rec.length>0;
  $("gymConfig").hidden=started;
  $("actToggle").hidden=!!g?.finished;
  if(!g)return;
  const i=g.log.length,total=g.steps.length*g.rounds,item=g.steps[i%g.steps.length],key=item.key;
  const rest=Math.max(0,Math.ceil(g.until-act.elapsed)),box=$("gymExample");
  $("gymRun").hidden=!started||g.finished;
  $("gymEntry").hidden=!started||g.finished||!!rest;
  $("gymUndo").hidden=!i;$("gymMore").hidden=!rest;
  if(g.finished){
    $("gymLast").textContent="";
    box.innerHTML='<div class="card"><b>Koniec zestawu</b><p>Wykonane serie: '+g.log.filter(x=>!x.skip).length+' z '+total+'</p>'+gymResult(g)+'</div>';return;
  }
  const stamp=[key,i,g.rounds,rest>0].join("/");
  if(box.dataset.step!==stamp||!box.firstChild){
    const name=gymItemName(item),custom=key==="custom";
    box.dataset.step=stamp;
    box.innerHTML=`<article><small>Obwód ${Math.floor(i/g.steps.length)+1} / ${g.rounds} · Seria ${i+1} / ${total}</small>
      <h3>${rest?"Za chwilę · ":""}${gymText(name)}</h3><b>${gymTarget(item)}${item.sets>1?" · "+item.set+" / "+item.sets:""}</b>
      ${custom?"":moveDrawing(key)+"<p>"+gymMoves[key][2]+"</p>"}
      <progress value="${i}" max="${total}"></progress></article>`;
    $("gymRepsLabel").firstChild.nodeValue=["hip","side"].includes(key)?"Powt. na stronę":"Powtórzenia";
    $("gymReps").value=item.reps;$("gymKg").value=item.kg;
  }
  const prev=act.previousSets?.[key==="custom"?item.name:key];
  $("gymLast").textContent=prev?.sets?.length?"Ostatnio ("+new Date(prev.date).toLocaleDateString("pl-PL")+") · "+prev.sets.join(" / "):"";
  $("gymTime").textContent=(act.running?"":"Pauza · ")+(rest?"Odpoczynek "+formatTime(rest):"Czas "+formatTime(act.elapsed))+" · ♥ "+(state.hrDevice?.gatt?.connected&&state.hrBpm?state.hrBpm+" bpm":"—");
  $("gymDone").disabled=$("gymSkip").disabled=!act.running;
  $("gymDone").textContent=rest?"Zakończ przerwę":"✓ Seria wykonana";
  $("gymSkip").textContent="Pomiń serię";$("gymSkip").hidden=!!rest;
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

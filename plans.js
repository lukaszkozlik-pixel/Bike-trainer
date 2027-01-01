/* Biblioteka przechowuje cele względne niezależnie od aktualnego FTP. */
let selectedPlan=null,library=[],planDB;
async function planTx(mode,fn){
  planDB??=new Promise((resolve,reject)=>{
    const q=indexedDB.open(DEMO?"elite-train-demo-plans":"elite-train-plans",1);
    q.onupgradeneeded=()=>q.result.createObjectStore("plans",{keyPath:"id"});
    q.onsuccess=()=>resolve(q.result);
    q.onerror=()=>reject(q.error);
  });
  const db=await planDB;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("plans",mode),req=fn(tx.objectStore("plans"));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error);
  });
}
function validPlan(p){
  let total=0;
  return typeof p?.id==="string"&&p.id.length>0&&typeof p.name==="string"&&p.name.trim().length>0&&
    Array.isArray(p.steps)&&p.steps.length>0&&p.steps.length<=2000&&p.steps.every(s=>
      Number.isFinite(s?.seconds)&&s.seconds>=1&&(s.cad==null||Number.isInteger(s.cad)&&s.cad>0&&s.cad<=250)&&(s.to==null||Number.isFinite(s.to)&&s.to>0&&(s.pct!=null?s.to<=1000:Number.isInteger(s.to)&&s.to<=32767))&&(total+=s.seconds)<=86400&&
      (s.pct!=null?Number.isFinite(s.pct)&&s.pct>0&&s.pct<=1000:Number.isInteger(s.watts)&&s.watts>=1&&s.watts<=32767));
}
const planKey=p=>JSON.stringify([p.name,p.steps.map(s=>[s.seconds,s.pct??null,s.pct==null?s.watts:null,s.to??null,s.cad??null])]);
async function mergePlans(rows){
  const stored=await planTx("readonly",s=>s.getAll()),keys=new Set(stored.map(planKey)),ids=new Set(stored.map(x=>x.id));
  for(const p of rows){
    if(ids.has(p.id)||keys.has(planKey(p)))continue;
    await planTx("readwrite",s=>s.add(p));keys.add(planKey(p));ids.add(p.id);
  }
}
function resolveSteps(steps){
  let end=0;
  return steps.map(s=>{
    if(s.pct!=null&&!state.ftp)throw new Error("Ten plan wymaga ustawienia FTP.");
    const value=n=>s.pct!=null?Math.round(n*state.ftp/100):n;
    return {seconds:s.seconds,watts:value(s.pct??s.watts),to:s.to!=null?value(s.to):undefined,cad:s.cad,end:end+=s.seconds};
  });
}
function plotSteps(canvas,steps){
  const ctx=canvas.getContext("2d"),w=canvas.width=1600,h=canvas.height=180;
  const editing=canvas.id==="draftChart",factor=canvas.id==="planChart"?(state.trainer.intensity||100)/100:1;
  const max=steps.reduce((m,p)=>Math.max(m,p.watts,p.to||0),editing?Math.max(200,state.ftp||0):1),total=steps.at(-1).end;
  let left=0;
  for(const p of steps){
    const right=w*p.end/total,height=Math.max(4,(h-10)*p.watts/max);
    ctx.fillStyle=currentPowerZone(p.watts*factor)?.color||"#84cbbb";
    if(p.to!=null&&p.to!==p.watts&&state.ftp&&right-left>2){
      const gradient=ctx.createLinearGradient(left,0,right,0);
      for(let j=0;j<=32;j++){
        const color=currentPowerZone((p.watts+(p.to-p.watts)*j/32)*factor)?.color||"#84cbbb";
        gradient.addColorStop(j/32,color);
      }
      ctx.fillStyle=gradient;
    }
    const endY=h-Math.max(4,(h-10)*(p.to??p.watts)/max);
    ctx.beginPath();ctx.moveTo(left,h);ctx.lineTo(left,h-height);ctx.lineTo(Math.max(left+0.5,right-1),endY);ctx.lineTo(Math.max(left+0.5,right-1),h);ctx.fill();
    if(canvas.id==="draftChart"){
      ctx.fillStyle="#fff";
      for(const f of p.to==null?[.5]:[.1,.9]){
        ctx.beginPath();ctx.ellipse(left+f*(right-left),(h-height)*(1-f)+endY*f,17,7,0,0,Math.PI*2);ctx.fill();
      }
    }
    left=right;
  }
}
$("performanceChart").insertAdjacentHTML("afterend",`<section id="planLive" hidden>
<div><b id="planNow"></b><span id="planNext"></span></div>
<div class="timeline"><canvas id="planChart" aria-label="Plan treningu według stref mocy"></canvas><i id="planCursor"></i></div>
<div><span id="planElapsed"></span><span id="planRemaining"></span><span id="planTotal"></span></div></section>`);
let plotted=null,plotFTP;
function updateTimeline(steps,time){
  if(!steps.length)return;
  $("planLive").hidden=false;
  const total=steps.at(-1).end;
  time=Math.min(total,time);
  if(plotted!==steps||plotFTP!==state.ftp){
    plotSteps($("planChart"),steps);plotted=steps;plotFTP=state.ftp;
    $("planTotal").textContent=formatTime(total);
  }
  const i=steps.findIndex(s=>s.end>time),p=steps[i],next=i>=0?steps[i+1]:null;
  $("planCursor").style.left=(100*time/total)+"%";
  $("planElapsed").textContent=formatTime(time);
  $("planRemaining").textContent="Zostało "+formatTime(Math.ceil(total-time));
  $("planNow").textContent=p?(currentPowerZone(state.trainer.value)?.name||"Cel")+" · "+state.trainer.value+" W":"Koniec planu";
  $("planNext").textContent=next?"Dalej "+Math.round(next.watts*(state.trainer.intensity||100)/100)+" W · "+formatTime(next.seconds):p?"Ostatni etap":"";
}
$("fitSetup").insertAdjacentHTML("afterbegin",`<label>Moje plany<select id="planList"><option value="">Brak zapisanych planów</option></select></label>
<div class="planTools"><button class="primary" id="newPlan">+ Nowy plan</button></div>
<p id="planNotice" role="status"></p><div id="planManage" hidden><div class="planTools"><button class="secondary" id="editPlan">Edytuj</button><button class="secondary" id="copyPlan">Kopiuj</button><button class="secondary" id="deletePlan">Usuń</button></div>
<canvas id="planPreview" aria-label="Profil planu"></canvas></div>`);
$("fitInput").accept=".fit,.erg,.mrc,.zwo";
$("chooseFit").textContent="Importuj plik";
$("newPlan").parentElement.append($("chooseFit"));
$("planList").onchange=()=>selectPlan(library.find(p=>p.id===$("planList").value));
function selectPlan(p){
  selectedPlan=p||null;plan=null;planTitle=p?.name||"";
  $("planList").value=p?.id||"";
  $("planManage").hidden=!p;
  $("fitSteps").replaceChildren();$("fitInfo").textContent="";
  $("planPreview").hidden=true;
  if(p){
    try{
      plan=resolveSteps(p.steps);
      $("planPreview").hidden=false;plotSteps($("planPreview"),plan);
      $("fitInfo").textContent=formatTime(plan.at(-1).end)+" · Etapy: "+plan.length+(state.ftp?" · FTP "+state.ftp+" W":" · Ustaw FTP, aby zobaczyć strefy");
      const frag=document.createDocumentFragment();
      plan.forEach((s,i)=>{
        const row=document.createElement("div"),z=currentPowerZone(s.watts);
        row.style.borderLeft="5px solid "+(z?.color||"#84cbbb");
        row.textContent=(i+1)+".  "+formatTime(s.seconds)+" · "+s.watts+(s.to!=null?" → "+s.to:"")+" W"+(s.cad?" · "+s.cad+" rpm":"")+(p.steps[i].pct?" ("+p.steps[i].pct+(p.steps[i].to?" → "+p.steps[i].to:"")+"%)":"")+(z?" · "+z.name:"");
        frag.append(row);
      });
      $("fitSteps").append(frag);
    }catch(err){$("fitInfo").textContent=err.message;}
  }
  if(setupMode==="plan")setupTrainer("plan");
}
async function loadPlans(id){
  const rows=await planTx("readonly",s=>s.getAll());
  library=rows.sort((a,b)=>b.updated-a.updated);
  const list=$("planList");
  list.replaceChildren(...library.map(p=>new Option(p.name,p.id)));
  if(!library.length)list.add(new Option("Brak zapisanych planów",""));
  selectPlan(library.find(p=>p.id===(id||selectedPlan?.id))||library[0]);
}
function storageFailure(){ $("planNotice").textContent="Brak dostępu do biblioteki. Sprawdź pamięć przeglądarki."; }
loadPlans().catch(storageFailure);
$("trainerModes").addEventListener("click",e=>{
  if(e.target.dataset.modeId==="plan")selectPlan(selectedPlan);
});
async function storePlan(p){
  if(!validPlan(p))throw new Error("Sprawdź nazwę, czas i moc. Limit wynosi 24 godziny i 2000 etapów.");
  const match=library.find(x=>x.id!==p.id&&planKey(x)===planKey(p));
  if(!match)await planTx("readwrite",s=>s.put(p));
  await loadPlans(match?.id||p.id);
  $("planNotice").textContent=match?"Ten plan jest już na liście.":"Zapisano w bibliotece.";
}
const planId=()=>crypto.randomUUID?.()||Date.now()+"-"+Math.random();
$("fitInput").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value="";$("ergStart").disabled=true;
  $("planNotice").textContent="Wczytywanie…";
  try{
    if(file.size>2097152)throw new Error("Plan przekracza 2 MB.");
    const steps=await importIntervals(file);
    const p={id:planId(),name:file.name.replace(/\.(fit|zwo|erg|mrc)$/i,"")||"Plan",updated:Date.now(),steps};
    if(!validPlan(p))throw Error("Sprawdź czas, moc i kadencję w pliku.");
    try{await storePlan(p);}catch(err){selectPlan(p);$("planNotice").textContent="Nie udało się zapisać. Plan dostępny do zamknięcia strony.";}
  }catch(err){selectPlan(null);$("planNotice").textContent=err.message;}
};
$("deletePlan").onclick=async()=>{
  if(!selectedPlan||!await confirmAction("Usunąć plan „"+selectedPlan.name+"”? Historia treningów zostanie.","Usuń"))return;
  try{await planTx("readwrite",s=>s.delete(selectedPlan.id));await loadPlans();$("planNotice").textContent="Usunięto plan.";}
  catch(e){storageFailure();}
};

const editor=sheet("planEditor","Edytor planu ERG");
editor.lastElementChild.innerHTML=`
<label>Nazwa treningu<input type="text" id="planName" maxlength="160" placeholder="np. Interwały 5 × 3 min"></label>
<div id="draftPreview"><canvas id="draftChart"></canvas><small id="draftInfo"></small></div>
<p class="editTip">Przeciągnij słupek w pionie, aby zmienić moc. Na rampie przeciągnij początek lub koniec. Czas wpisz jako min:ss lub w sekundach.</p>
<div class="rowLegend"><span>#</span><span>Czas</span><span>Moc</span><span>Jednostka</span></div>
<div id="draftRows"></div>
<div class="planTools"><button class="secondary" id="addStep">+ Etap</button><button class="secondary" id="repeatSteps">Powtórz blok</button></div>
<div id="repeatBox" hidden><label>Od etapu<input type="number" id="blockFrom" min="1"></label><label>Do etapu<input type="number" id="blockTo" min="1"></label><label>Dodatkowe kopie<input type="number" id="blockCount" min="1" value="1"></label><button class="secondary" id="applyRepeat">Dodaj kopie</button></div>
<div id="editorFoot"><p role="status" id="editError"></p><button class="primary" id="savePlan">Zapisz plan</button></div>`;
let draftId,dirty=false;
const editError=msg=>$("editError").textContent=msg;
function stepRow(s){
  const row=document.createElement("div");row.className="stepRow";
  row.innerHTML=`<b></b><input type="text" aria-label="Czas etapu" inputmode="text">
  <input type="number" min="0.5" step="0.5" aria-label="Moc">
  <select aria-label="Jednostka"><option value="watts">W</option><option value="pct">% FTP</option></select>
  <div class="extraTargets"><label>Koniec rampy<input type="number" placeholder="Stała moc" min="0.5" step="0.5" class="endPower"></label><label>Kadencja (rpm)<input type="number" placeholder="Dowolna" min="1" max="250" class="cadGoal"></label></div>
  <div><button data-act="up" aria-label="Przesuń wyżej">↑</button><button data-act="down" aria-label="Przesuń niżej">↓</button><button data-act="copy">Kopiuj</button><button data-act="remove">Usuń</button></div>`;
  row.children[1].value=Number.isInteger(s.seconds)?formatTime(s.seconds):s.seconds;
  row.children[2].value=s.pct??s.watts;row.children[3].value=s.pct?"pct":"watts";
  row.querySelector(".endPower").value=s.to??"";row.querySelector(".cadGoal").value=s.cad??"";
  return row;
}
function readDraft(){
  return Array.from($("draftRows").children,(row,i)=>{
    const time=row.children[1].value.trim().replace(",",".");
    const m=/^(\d+):([0-5]?\d)$/.exec(time);
    const seconds=m?Number(m[1])*60+Number(m[2]):Number(time);
    const key=row.children[3].value,value=row.children[2].valueAsNumber;
    if(!Number.isFinite(seconds)||seconds<1||!(value>0)||(key==="watts"?(!Number.isInteger(value)||value>32767):value>1000))
      throw new Error("Etap "+(i+1)+" • sprawdź czas i moc.");
    const to=row.querySelector(".endPower"),cad=row.querySelector(".cadGoal");
    if(to.validity.badInput||cad.validity.badInput||to.value&&(!(to.valueAsNumber>0)||(key==="watts"?(!Number.isInteger(+to.value)||+to.value>32767):+to.value>1000))||cad.value&&(!Number.isInteger(+cad.value)||+cad.value<1||+cad.value>250))
      throw Error("Etap "+(i+1)+" • sprawdź moc końcową i kadencję (1–250 rpm).");
    return {seconds,[key]:value,...(to.value?{to:+to.value}:{}),...(cad.value?{cad:+cad.value}:{})};
  });
}
function previewDraft(){
  const rows=$("draftRows").children;
  Array.from(rows).forEach((r,i)=>{
    r.firstChild.textContent=i+1;r.querySelector('[data-act=up]').disabled=i===0;
    r.querySelector('[data-act=down]').disabled=i===rows.length-1;
    r.querySelector('[data-act=remove]').disabled=rows.length===1;
  });
  editError("");
  try{
    const steps=resolveSteps(readDraft());
    plotSteps($("draftChart"),steps);
    $("draftInfo").textContent="Czas "+formatTime(steps.at(-1).end)+" · Etapy: "+steps.length+" · Maks. "+Math.max(...steps.map(s=>Math.max(s.watts,s.to||0)))+" W";
  }catch(err){$("draftChart").width=1;$("draftInfo").textContent=err.message;}
}
function openEditor(p,copy=false){
  draftId=p&&!copy?p.id:planId();dirty=false;
  $("planName").value=p?p.name+(copy?" • kopia":""):"";
  $("draftRows").replaceChildren(...(p?.steps||[{seconds:300,watts:100}]).map(stepRow));
  $("repeatBox").hidden=true;
  editor.showModal();editor.scrollTop=0;previewDraft();
}
$("newPlan").onclick=()=>openEditor();
$("editPlan").onclick=()=>openEditor(selectedPlan);
$("copyPlan").onclick=()=>openEditor(selectedPlan,true);
async function closePlanEditor(){
  if(!dirty||await confirmAction("Odrzucić zmiany?","Odrzuć"))editor.close();
}
editor.querySelector("header button").onclick=closePlanEditor;
editor.oncancel=e=>{e.preventDefault();closePlanEditor();};
editor.oninput=()=>{dirty=true;previewDraft();};
$("draftRows").onclick=e=>{
  const op=e.target.dataset.act;if(!op)return;
  const row=e.target.closest(".stepRow");
  if(op==="up")row.previousElementSibling.before(row);
  if(op==="down")row.nextElementSibling.after(row);
  if(op==="remove")row.remove();
  if(op==="copy"){
    try{const s=readDraft()[Array.from(row.parentElement.children).indexOf(row)];row.after(stepRow(s));}
    catch(err){return editError(err.message);}
  }
  dirty=true;previewDraft();
};
$("addStep").onclick=()=>{
  const row=stepRow({seconds:60,watts:100});$("draftRows").append(row);
  dirty=true;previewDraft();row.children[1].focus();row.scrollIntoView({block:"center"});
};
$("repeatSteps").onclick=()=>{
  $("repeatBox").hidden=!$("repeatBox").hidden;
  $("blockFrom").value=1;$("blockTo").value=$("draftRows").children.length;
  if(!$("repeatBox").hidden)$("repeatBox").scrollIntoView({block:"center"});
};
$("applyRepeat").onclick=()=>{
  try{
    const steps=readDraft(),[a,b,n]=["blockFrom","blockTo","blockCount"].map(id=>$(id).valueAsNumber);
    if(![a,b,n].every(Number.isInteger)||a<1||a>b||b>steps.length||n<1||steps.length+n*(b-a+1)>2000)
      throw new Error("Sprawdź zakres i liczbę kopii. Maksymalnie 2000 etapów.");
    const frag=document.createDocumentFragment();
    for(let i=0;i<n;i++)for(const s of steps.slice(a-1,b))frag.append(stepRow(s));
    $("draftRows").children[b-1].after(frag);$("repeatBox").hidden=true;dirty=true;previewDraft();
  }catch(err){editError(err.message);}
};
$("savePlan").onclick=async()=>{
  $("savePlan").disabled=true;
  try{
    await storePlan({id:draftId,name:$("planName").value.trim(),steps:readDraft(),updated:Date.now()});
    editor.close();
  }catch(err){editError(err.message);}
  finally{$("savePlan").disabled=false;}
};

/* Własne plany siłowe. Każdy wiersz zawiera osobny cel i liczbę serii. */
const gymStorage="eliteTrainGymPlans";
const gymText=s=>{const el=document.createElement("span");el.textContent=String(s);return el.innerHTML;};
const gymValid=p=>typeof p?.id==="string"&&/^gym-\d+$/.test(p.id)&&typeof p.name==="string"&&p.name.trim()&&p.name.length<=60&&
  Array.isArray(p.items)&&p.items.length>0&&p.items.length<=40&&p.items.every(x=>x&&
  (Object.hasOwn(gymMoves,x.key)||x.key==="custom"&&typeof x.name==="string"&&x.name.trim()&&x.name.length<=60)&&
  Number.isInteger(x.sets)&&x.sets>=1&&x.sets<=20&&Number.isInteger(x.reps)&&x.reps>=1&&x.reps<=999&&Number.isFinite(x.kg)&&x.kg>=0&&x.kg<=2000);
function gymLibrary(){
  const data=JSON.parse(preferences.getItem(gymStorage)||"[]");
  if(!Array.isArray(data)||!data.every(gymValid))throw Error("Nie można odczytać zestawów siłowych.");
  return data;
}
function mergeGymPlans(list){
  if(!list.length)return;
  const all=gymLibrary();
  for(const p of list)if(!all.some(x=>x.id===p.id))all.push(p);
  preferences.setItem(gymStorage,JSON.stringify(all));
}
const gymItemName=item=>item.key==="custom"?item.name:gymMoves[item.key][0];
const gymDefault=key=>({key,sets:1,reps:parseInt(gymMoves[key][1]),kg:0});
const gymTarget=item=>item.reps+(oneSideMoves.includes(item.key)?" na stronę":" powt.")+(item.kg?" · "+String(item.kg).replace(".",",")+" kg":"");
function gymEditor(plan,onSave){
  const dlg=sheet("gymEditor",plan?"Edytuj zestaw":"Nowy zestaw");
  dlg.onclose=()=>dlg.remove();
  dlg.lastElementChild.innerHTML=`<label>Nazwa zestawu<input id="gymName" maxlength="60" placeholder="np. Nogi i plecy" required></label>
    <div id="gymRows"></div><button id="gymBrowse" class="secondary">+ Z biblioteki</button><button id="gymAdd" class="secondary">+ Własne ćwiczenie</button>
    <button id="gymSave" class="primary">Zapisz zestaw</button>`;
  $("gymName").value=plan?.name||"";
  const list=$("gymRows");
  function number(){
    Array.from(list.children).forEach((row,i)=>{
      row.querySelector("b").textContent="Ćwiczenie "+(i+1);
      row.querySelector(".up").disabled=!i;row.querySelector(".down").disabled=i===list.children.length-1;

    });
    $("gymBrowse").disabled=$("gymAdd").disabled=list.children.length>=40;
  }
  function add(item){
    const row=document.createElement("div");row.className="card";
    row.innerHTML=`<div class="gymTools"><b></b><button class="up secondary" aria-label="Przesuń w górę">↑</button><button class="down secondary" aria-label="Przesuń w dół">↓</button><button class="del secondary">Usuń</button></div>
      <select aria-label="Ćwiczenie"></select><input class="custom" maxlength="60" placeholder="Nazwa własnego ćwiczenia" aria-label="Nazwa własnego ćwiczenia" required>
      <div class="gymNumbers"><label>Serie<input type="number" min="1" max="20" required></label><label>Powtórzenia<input type="number" min="1" max="999" required></label><label>Ciężar (kg)<input type="number" min="0" max="2000" step="0.01" required></label></div>`;
    const sel=row.querySelector("select"),name=row.querySelector(".custom"),[sets,reps,kg]=row.querySelectorAll("input[type=number]");
    for(const [key,[label]] of Object.entries(gymMoves))if(key===item.key||(!atlasData[key]&&enabledExercise(key)))sel.add(new Option(label,key));
    sel.add(new Option("Własne ćwiczenie…","custom"));
    sel.value=item.key;name.value=item.name||"";sets.value=item.sets;reps.value=item.reps;kg.value=item.kg;
    const browse=document.createElement("button");browse.className="secondary swapMove";browse.textContent="Wybierz z biblioteki";
    sel.after(browse);
    browse.onclick=()=>openExercises(key=>{
      if(![...sel.options].some(o=>o.value===key))sel.add(new Option(gymMoves[key][0],key));
      sel.value=key;sel.onchange();
    });
    name.disabled=name.hidden=item.key!=="custom";
    sel.onchange=()=>{
      name.disabled=name.hidden=sel.value!=="custom";
      if(name.hidden)reps.value=gymDefault(sel.value).reps;
      kg.value=0;
    };
    row.querySelector(".up").onclick=()=>{list.insertBefore(row,row.previousElementSibling);number();};
    row.querySelector(".down").onclick=()=>{list.insertBefore(row.nextElementSibling,row);number();};
    row.querySelector(".del").onclick=()=>{row.remove();number();};
    row.item=()=>({key:sel.value,name:name.hidden?"":name.value.trim(),sets:+sets.value,reps:+reps.value,kg:+kg.value});
    list.append(row);number();
  }
  (plan?.items||[]).forEach(add);
  $("gymBrowse").onclick=()=>openExercises(key=>{add(gymDefault(key));list.lastChild.scrollIntoView({block:"center"});},40-list.children.length);
  $("gymAdd").onclick=()=>{add({key:"custom",name:"",sets:1,reps:8,kg:0});list.lastChild.scrollIntoView({block:"center"});};
  $("gymSave").onclick=()=>{
    if(!list.children.length){alert("Dodaj co najmniej jedno ćwiczenie.");return;}
    for(const el of dlg.querySelectorAll("input"))if(!el.disabled&&!el.reportValidity())return;
    const p={id:plan?.id||"gym-"+Date.now(),name:$("gymName").value.trim(),items:Array.from(list.children,row=>row.item())};
    if(!gymValid(p)){alert("Sprawdź nazwę zestawu i ćwiczeń oraz wpisane wartości.");return;}
    try{
      const data=gymLibrary().filter(x=>x.id!==p.id);data.push(p);
      preferences.setItem(gymStorage,JSON.stringify(data));
    }catch(e){alert("Nie udało się zapisać zestawu.");return;}
    dlg.close();onSave(p.id);
  };
  dlg.showModal();
}
function gymControls(){
  const sel=$("gymPlan");
  sel.parentElement.insertAdjacentHTML("afterend",`<div class="gymTools"><button class="secondary" id="gymNew">+ Nowy zestaw</button><button class="secondary" id="gymEdit">Edytuj</button><button class="secondary" id="gymDelete">Usuń</button></div>`);
  const reload=id=>{
    sel.querySelector("optgroup")?.remove();
    const group=document.createElement("optgroup");group.label="Moje zestawy";
    for(const p of gymLibrary())group.append(new Option(p.name,p.id));
    if(group.children.length)sel.append(group);
    sel.value=id;sel.onchange();
  };
  $("gymNew").onclick=()=>gymEditor(null,reload);
  $("gymEdit").onclick=()=>gymEditor(gymLibrary().find(x=>x.id===sel.value),reload);
  $("gymDelete").onclick=async()=>{
    if(!await confirmAction("Usunąć zestaw? Zapisane treningi zostaną w historii.","Usuń"))return;
    preferences.setItem(gymStorage,JSON.stringify(gymLibrary().filter(x=>x.id!==sel.value)));reload("");
  };
  reload("");
}
function gymResult(g){
  const rows=g.log.filter(x=>!x.skip&&Number.isFinite(x.reps));
  const reps=rows.reduce((s,x)=>s+x.reps,0),volume=rows.reduce((s,x)=>s+x.reps*x.kg,0);
  return rows.length?'<p>'+reps+' powt. łącznie · '+volume.toLocaleString("pl-PL",{maximumFractionDigits:2})+' kg objętości</p>':"";
}
function gymPrevious(current){
  const last=new Map();
  actTx("readonly",s=>s.getAll()).then(data=>{
    if(act!==current)return;
    for(const a of data.reverse()){
      if(a.kind!=="gym"||a.id===current.id||!Array.isArray(a.gym?.log))continue;
      for(const row of a.gym.log){
        if(!row||row.skip||!Number.isFinite(row.reps)||!Number.isFinite(row.kg))continue;
        const id=row.key==="custom"?row.name:row.key;
        if(!last.has(id))last.set(id,{date:a.id,sets:[]});
        if(last.get(id).date===a.id)last.get(id).sets.push(gymTarget({...row,reps:row.entered}));
      }
    }
    Object.defineProperty(current,"previousSets",{value:Object.fromEntries(last)});
    if(current.gym)drawStrength();
  }).catch(()=>{});
}

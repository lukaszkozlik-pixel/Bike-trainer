/* Katalog jest dostępny niezależnie od multimediów, także w zapisanych zestawach. */
const packNames={base:"Podstawowy",home:"Domowy",bike:"Kolarstwo",dumb:"Hantle",gym:"Siłownia",mobility:"Mobilność",en:"Free Exercise DB · EN"};
const packFile=location.protocol==="file:",atlasCache="exercise-media-230";
function readSelection(name,defaults){
  try{const a=JSON.parse(preferences.getItem(name));if(Array.isArray(a))return new Set(a.filter(k=>typeof k==="string"));}catch{}
  return new Set(defaults);
}
const gymPacks=readSelection("eliteTrainGymPacks",Object.keys(packNames).filter(k=>k!=="en"));
const gymStars=readSelection("eliteTrainGymStars",[]);
const packOf=k=>atlasData[k]?.[0]||"base";
const enabledExercise=k=>packOf(k)==="base"||gymPacks.has(packOf(k));
for(const [key,[pack,name,muscle,gear,info]] of Object.entries(atlasData)){
  gymMoves[key]=[name,pack==="mobility"?"1 cykl":"8 powt.",gymText(info)];
  exerciseGroups[key]=[muscle,gear];
}
oneSideMoves.push("w81","w655");
const packCard=document.createElement("section");
packCard.className="card";packCard.id="packCard";
packCard.innerHTML='<h3>Biblioteka ćwiczeń siłowych</h3><p>Pakiety, ilustracje i filmy do treningu siłowego.</p><button class="secondary" id="managePacks">Zarządzaj pakietami</button>';
$("viewCard").after(packCard);
$("managePacks").onclick=()=>openPacks();
const atlasMB=n=>(n/1048576).toFixed(2).replace(".",",")+" MB";
function openPacks(refresh){
  const dlg=sheet("exercisePacks","Pakiety ćwiczeń"),box=dlg.lastElementChild;
  dlg.onclose=()=>{dlg.remove();refresh?.();};
  box.innerHTML='<p>Włącz pakiety, które chcesz widzieć w bibliotece. Wyłączenie zachowuje ćwiczenia w zapisanych planach i historii.</p><p></p>';
  box.lastElementChild.textContent=packFile?"Wszystkie multimedia są już w folderze atlas. Działają bez sieci.":"Nazwy i instrukcje są częścią aplikacji. Pobierz wybrane multimedia, aby korzystać z nich bez sieci.";
  const all=document.createElement("button");all.className="secondary";all.textContent="Włącz pełny katalog";box.append(all);
  all.onclick=()=>{for(const input of box.querySelectorAll("input"))if(!input.checked)input.click();};
  for(const [pack,label] of Object.entries(packNames)){
    const entries=Object.values(atlasData).filter(e=>e[0]===pack),card=document.createElement("article");
    card.className="card";card.innerHTML='<label><strong></strong><input type="checkbox"></label><small></small>';
    const check=card.querySelector("input");check.dataset.pack=pack;check.disabled=pack==="base";check.checked=check.disabled||gymPacks.has(pack);
    check.onchange=()=>{
      if(check.checked)gymPacks.add(pack);else gymPacks.delete(pack);
      preferences.setItem("eliteTrainGymPacks",JSON.stringify([...gymPacks]));
    };
    card.querySelector("strong").textContent=label;
    card.querySelector("small").textContent=(entries.length||14)+" ćwiczeń · "+(pack==="en"?"angielskie opisy bez zdjęć":pack==="base"?"animacje w aplikacji":"polskie opisy");
    box.append(card);
    for(const video of [false,true]){
      const files=entries.flatMap(e=>e[5]).filter(f=>f[0].endsWith(".mp4")===video);
      if(!files.length)continue;
      const row=document.createElement("div");row.className="assetRow";card.append(row);
      const note=document.createElement("small");row.append(note);
      note.textContent=(video?"Filmy":"Ilustracje")+" · "+files.length+" · "+atlasMB(files.reduce((a,f)=>a+f[1],0));
      if(packFile)continue;
      const status=document.createElement("small");status.role="status";row.append(status);
      const buttons=document.createElement("div");buttons.className="gymTools";row.append(buttons);
      const btn=document.createElement("button"),remove=document.createElement("button");
      btn.className=remove.className="secondary";remove.textContent="Usuń";buttons.append(btn,remove);
      async function inspect(){
        btn.disabled=remove.disabled=true;
        try{
          const cache=await caches.open(atlasCache);
          const stored=await Promise.all(files.map(([path])=>cache.match(path)));
          const n=stored.filter(Boolean).length;
          status.textContent=n===files.length?"Dostępne offline":"Offline "+n+" / "+files.length;
          btn.textContent=n?"Odśwież":"Pobierz";btn.disabled=false;remove.disabled=!n;
        }catch{buttons.hidden=true;status.textContent="Pamięć offline wymaga HTTPS lub localhost.";}
      }
      async function change(deleting){
        btn.disabled=remove.disabled=true;
        let error=false;
        try{
          const cache=await caches.open(atlasCache);
          for(const [i,[path,size]] of files.entries()){
            status.textContent=(deleting?"Usuwanie ":"Pobieranie ")+(i+1)+" / "+files.length;
            if(deleting){await cache.delete(path);continue;}
            const res=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(30000)});
            if(!res.ok||(await res.clone().blob()).size!==size)throw Error();
            await cache.put(path,res);
          }
        }catch{error=true;}
        await inspect();if(error)status.textContent+=" · Nie ukończono, sprawdź sieć i wolne miejsce.";
      }
      btn.onclick=()=>change(false);remove.onclick=()=>change(true);inspect();
    }
  }
  dlg.showModal();
}
function atlasMedia(key,live){
  const files=atlasData[key][5];if(!files.length)return "";
  return '<div class="atlasMedia" data-key="'+key+'">'+files.map(([path],i)=>{
    if(path.endsWith(".mp4"))return live?'<video muted loop playsinline controls preload="metadata" aria-label="Pokaz ruchu" data-file="'+path+'"></video>':"";
    return '<img alt="Przykład ruchu '+(i+1)+'" data-file="'+path+'">';
  }).join("")+'<small hidden>Brak multimediów. Sprawdź pakiety w ustawieniach.</small></div>';
}
const activeMedia=new Map();
new MutationObserver(()=>{
  for(const [el,url] of activeMedia)if(!el.isConnected){URL.revokeObjectURL(url);activeMedia.delete(el);}
}).observe(document.body,{subtree:true,childList:true});
async function hydrateAtlas(box){
  for(const el of box.querySelectorAll(".atlasMedia [data-file]")){
    const path=el.dataset.file;delete el.dataset.file;
    el.onerror=()=>{el.hidden=true;const note=el.parentElement?.querySelector("small");if(note)note.hidden=false;};
    if(!packFile)try{
      const cached=await caches.match(path,{cacheName:atlasCache});
      if(cached){
        const blob=await cached.blob();if(!el.isConnected)continue;
        const url=URL.createObjectURL(blob);activeMedia.set(el,url);el.src=url;continue;
      }
    }catch{}
    el.src=path;
  }
}
function muscleFigure(group){
  const zones={"Uda":[[42,93],[58,93]],"Biceps":[[28,47],[72,47]],"Ramiona":[[28,47],[72,47]],"Triceps":[[28,47],[72,47]],"Przedramiona":[[24,62],[76,62]],"Klatka piersiowa":[[43,41],[57,41]],"Barki":[[33,32],[67,32]],"Plecy":[[43,46],[57,46]],"Łydki":[[40,119],[60,119]],"Nogi":[[42,93],[58,93],[40,119],[60,119]],"Brzuch":[[50,59]],"Tułów":[[41,57],[59,57]],"Pośladki":[[43,75],[57,75]],"Biodra":[[38,69],[62,69]],"Szyja":[[50,23]]};
  const back=["Plecy","Pośladki","Łydki","Triceps"].includes(group);
  return '<svg viewBox="0 0 100 142" aria-label="'+group+'" role="img"><g fill="#7893a3"><circle cx="50" cy="12" r="10"/><path d="M44 21H56L58 26L70 29L62 62L66 82H34L38 62L30 29L42 26Z"/><path stroke="#7893a3" stroke-width="12" stroke-linecap="round" fill="none" d="M32 35L22 75M68 35L78 75M42 77L39 132H35M58 77L61 132H65"/></g>'+(back?'':'<path stroke="#102736" stroke-width="2" d="M45 11h3M52 11h3"/>')+(zones[group]||[]).map(([x,y])=>'<ellipse fill="#ffb360" cx="'+x+'" cy="'+y+'" rx="6" ry="'+(y>85?11:6)+'"/>').join("")+'</svg>';
}
function openExercises(add,limit=0){
  const dlg=sheet("exerciseLibrary","Biblioteka ćwiczeń siłowych");dlg.onclose=()=>dlg.remove();
  dlg.lastElementChild.innerHTML=`<section id="catalogFilters"><div class="gymTools"><button class="secondary" id="browsePacks">Pakiety</button><button class="secondary" id="onlyStars" aria-pressed="false">☆ Ulubione</button></div>
    <label>Szukaj<input type="search" id="exerciseSearch" placeholder="Nazwa ćwiczenia"></label>
    <details id="catalogRefine"><summary>Filtry · partia, sprzęt, pakiet</summary><div class="gymOptions"><label>Partia<select id="muscle"></select></label><label>Sprzęt<select id="equipment"></select></label></div>
    <label>Pakiet<select id="whichPack"></select></label>
    <button id="resetCatalog" class="secondary">Wyczyść filtry</button></details>
    <p id="exerciseCount"></p><select hidden id="exerciseChoice"></select><div id="catalogRows"></div><button id="catalogMore" class="secondary">Pokaż więcej</button></section>
    <button id="catalogBack" class="secondary" hidden>← Wróć do listy</button><article id="exerciseBody" hidden></article><button class="primary" id="catalogApply" hidden></button>`;
  const choice=$("exerciseChoice"),article=$("exerciseBody"),only=$("onlyStars");
  let keys=[],starred=false,offset=0,scroll=0;
  const rows=$("catalogRows"),apply=$("catalogApply"),selected=new Set();
  function showSelection(){
    apply.hidden=!selected.size||!article.hidden;apply.textContent="Dodaj do zestawu ("+selected.size+")";
    for(const btn of rows.querySelectorAll(".pickMove")){
      const picked=selected.has(btn.dataset.id);
      btn.textContent=picked?"✓":"+";btn.disabled=!picked&&selected.size>=limit;
      btn.setAttribute("aria-pressed",String(picked));
    }
  }
  apply.onclick=()=>{dlg.close();for(const key of selected)add(key);};
  function showList(){
    article.replaceChildren();article.hidden=true;$("catalogBack").hidden=true;$("catalogFilters").hidden=false;
    showSelection();dlg.scrollTop=scroll;
  }
  $("catalogBack").onclick=showList;
  dlg.addEventListener("cancel",e=>{if(!article.hidden){e.preventDefault();showList();}});
  function page(){
    const options=[...choice.options].slice(offset,offset+30);
    for(const o of options){
      const key=o.value,line=document.createElement("div"),btn=document.createElement("button");
      line.className="moveRow";btn.className="catalogRow";btn.dataset.move=key;
      btn.innerHTML=gymThumb(key)+'<div><b>'+gymText(o.text)+'</b><small>'+gymText(exerciseGroups[key].join(" · "))+'</small></div><i>'+(gymStars.has(key)?"★":"›")+'</i>';
      btn.onclick=()=>{choice.value=key;display();};line.append(btn);
      if(limit){
        const plus=document.createElement("button");plus.className="pickMove";plus.dataset.id=key;
        plus.ariaLabel="Wybierz "+o.text;plus.onclick=()=>{if(selected.has(key))selected.delete(key);else if(selected.size<limit)selected.add(key);showSelection();};
        line.append(plus);
      }
      rows.append(line);
    }
    offset+=options.length;$("catalogMore").hidden=offset>=choice.length;
    showSelection();hydrateAtlas(rows);
  }
  $("catalogMore").onclick=page;
  $("resetCatalog").onclick=()=>{for(const id of fields)$(id).value="";$("exerciseSearch").value="";starred=false;filter();};
  const stats=new Map();
  actTx("readonly",s=>s.getAll()).then(data=>{
    for(const a of data)if(a.kind==="gym"&&Array.isArray(a.gym?.log))for(const r of a.gym.log){
      if(!r||r.skip||!Number.isFinite(r.kg)||!Number.isFinite(r.reps))continue;
      const t=stats.get(r.key)||{max:0,reps:0};
      if(!t.date||a.id>=t.date){t.date=a.id;t.last=r.kg;t.done=r.entered??r.reps;}
      t.max=Math.max(t.max,r.kg);t.reps=Math.max(t.reps,r.entered??r.reps);stats.set(r.key,t);
    }
    if(dlg.isConnected)performanceText();
  }).catch(()=>{});
  function performanceText(){
    const row=article.querySelector(".gymStats"),t=stats.get(choice.value);
    if(row&&t)row.textContent="Ostatnia seria · "+t.done+" powt. · "+t.last+" kg  |  Rekord · "+t.reps+" powt. · maks. "+t.max+" kg";
  }
  function display(){
    const key=choice.value;
    if(!key){article.textContent=starred?"Brak ulubionych dla tych filtrów.":"Brak ćwiczeń. Zmień filtry.";return;}
    if(article.hidden)scroll=dlg.scrollTop;
    $("catalogFilters").hidden=true;$("catalogBack").hidden=false;article.hidden=false;apply.hidden=true;dlg.scrollTop=0;
    const [group,equipment]=exerciseGroups[key],data=atlasData[key],pack=packOf(key);
    article.innerHTML='<div class="exerciseHead">'+muscleFigure(group)+'<div><strong></strong><small></small></div><button class="secondary" id="starMove" aria-label="Ulubione"></button></div>'+moveDrawing(key,true)+'<p class="instructions"></p><small class="gymStats"></small>';
    article.querySelector("strong").textContent=gymMoves[key][0];
    article.querySelector("small").textContent=group+" · "+equipment+" · "+(data?.[6]||({base:"Podstawowy",mobility:"Podstawowy",gym:"Średni",bike:"Podstawowy",home:"Podstawowy",dumb:"Średni"})[pack]);
    article.querySelector(".instructions").textContent=data?.[4]||gymMoves[key][2];
    const star=$("starMove");
    function paint(){star.textContent=gymStars.has(key)?"★":"☆";star.setAttribute("aria-pressed",String(gymStars.has(key)));}
    star.onclick=()=>{
      if(gymStars.has(key))gymStars.delete(key);else gymStars.add(key);
      preferences.setItem("eliteTrainGymStars",JSON.stringify([...gymStars]));paint();for(const row of rows.querySelectorAll(".catalogRow"))if(row.dataset.move===key)row.querySelector("i").textContent=gymStars.has(key)?"★":"›";
      if(starred&&!gymStars.has(key)){showList();filter();}
    };paint();performanceText();hydrateAtlas(article);
    if(add){
      const btn=document.createElement("button");btn.className="primary";btn.textContent="+ Dodaj do zestawu";
      if(limit&&selected.size){
        btn.textContent=selected.has(key)?"Usuń z wyboru":"Dołącz do wyboru";btn.disabled=!selected.has(key)&&selected.size>=limit;
        btn.onclick=()=>{if(selected.has(key))selected.delete(key);else selected.add(key);showList();};
      }else btn.onclick=()=>{dlg.close();add(key);};
      article.querySelector(".instructions").before(btn);
    }
    const alternatives=keys.filter(k=>k!==key&&exerciseGroups[k][0]===group).sort((a,b)=>Number(exerciseGroups[b][1]===equipment)-Number(exerciseGroups[a][1]===equipment)).slice(0,3);
    if(alternatives.length){
      const title=document.createElement("h4");title.textContent="Inne ćwiczenia na tę partię";article.append(title);
      for(const alt of alternatives){
        const button=document.createElement("button");button.className="secondary";button.textContent=gymMoves[alt][0];
        button.onclick=()=>{
          $("exerciseSearch").value=$("whichPack").value=$("equipment").value="";
          starred=false;filter(alt);display();
        };article.append(button);
      }
    }
    if(data){
      const note=document.createElement("details");note.innerHTML="<summary>Źródła i licencje</summary>";
      function link(label,url){
        const a=document.createElement("a");a.textContent=label;a.href=url;a.target="_blank";a.rel="noopener noreferrer";note.append(a);
      }
      if(pack==="en")link("Free Exercise DB · The Unlicense","https://github.com/yuhonas/free-exercise-db");
      else{
        link("Wger · ćwiczenie "+key.slice(1),"https://wger.de/api/v2/exerciseinfo/"+key.slice(1)+"/");
        for(const [path,,author,license,url,original] of data[5]){
          const row=document.createElement("p");row.textContent=(path.endsWith("mp4")?"Film · zmniejszony, bez audio":"Ilustracja · WebP")+" · "+author;note.append(row);
          link("Oryginał",original);link(license,url);
        }
      }
      article.append(note);
    }
    if(!data&&matchMedia("(prefers-reduced-motion: reduce)").matches)article.querySelector(".exercisePause").click();
  }
  const fields=["muscle","equipment","whichPack"],tags=k=>[...exerciseGroups[k],packOf(k)];
  function filter(target){
    const old=typeof target==="string"?target:choice.value,term=$("exerciseSearch").value.trim().toLowerCase();
    const filters=fields.map(id=>$(id).value);
    only.setAttribute("aria-pressed",String(starred));only.textContent=(starred?"★":"☆")+" Ulubione";
    const options=[];
    for(const key of keys){
      const name=gymMoves[key][0];
      if((!starred||gymStars.has(key))&&name.toLowerCase().includes(term)&&filters.every((v,i)=>!v||v===tags(key)[i]))options.push(new Option(name,key));
    }
    choice.replaceChildren(...options);if(options.some(o=>o.value===old))choice.value=old;
    $("exerciseCount").textContent="Ćwiczenia · "+options.length;
    choice.disabled=!choice.length;offset=0;rows.replaceChildren();page();
    if(!options.length)rows.textContent=starred?"Brak ulubionych dla tych filtrów.":"Brak wyników. Zmień filtry.";
  }
  function refresh(){
    keys=Object.keys(gymMoves).filter(enabledExercise);
    fields.forEach((id,i)=>{
      const el=$(id),old=el.value;el.replaceChildren(new Option("Wszystkie",""));
      for(const tag of new Set(keys.map(k=>tags(k)[i])))el.add(new Option(i===2?packNames[tag]:tag,tag));
      if([...el.options].some(o=>o.value===old))el.value=old;
      el.onchange=filter;
    });filter();
  }
  $("browsePacks").onclick=()=>openPacks(refresh);
  only.onclick=()=>{starred=!starred;filter();};
  choice.onchange=display;$("exerciseSearch").oninput=filter;dlg.showModal();refresh();
}

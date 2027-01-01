/* Pliki pozostają w urządzeniu. Jedno źródło audio na całą sesję. */
const music=document.createElement("section");
music.id="music";
music.innerHTML=`<div class="music-head"><div id="audioTabs"><button id="modeFiles" aria-pressed="true">Muzyka</button><button id="modeRadio" aria-pressed="false">Radio</button></div><small id="trackCount">Lokalnie</small></div>
<div class="now"><div id="cover">♪</div><div><b id="trackName">Wybierz muzykę</b><small id="album">Z folderu lub z plików audio</small></div></div>
<audio id="audio" controls preload="metadata"></audio>
<div id="localPanel"><div class="player-row"><button id="prevTrack" aria-label="Poprzedni utwór">⏮</button>
<select id="playlist" aria-label="Lista utworów"><option>Brak utworów</option></select>
<button id="nextTrack" aria-label="Następny utwór">⏭</button></div>
<div class="player-row"><button class="primary" id="pickFolder">Wybierz folder</button><button class="secondary" id="pickFiles">Dodaj pliki</button></div>
<input hidden id="folder" type="file" webkitdirectory multiple><input hidden id="songs" type="file" accept="audio/*" multiple>
</div><div id="radioPanel" hidden>
<div class="player-row"><select id="stationList" aria-label="Stacja radiowa"></select><button class="primary" id="tune">Słuchaj</button></div>
<details><summary>Moje stacje</summary>
<label>Nazwa<input id="stationName" maxlength="60" placeholder="Nazwa stacji"></label>
<label>Adres strumienia audio HTTPS<input id="stationUrl" type="url" placeholder="https://…" maxlength="1500"></label>
<div class="player-row"><button id="stationAdd" class="secondary">Dodaj</button><button id="stationDelete" class="secondary">Usuń wybraną</button></div>
</details></div>
<small role="status" id="audioInfo">Pliki pozostają na urządzeniu.</small>`;
const actions=menuDlg.lastElementChild;
actions.id="rideOptions";
const menuGrid=document.createElement("div");menuGrid.id="menuGrid";menuDlg.append(menuGrid);const playerColumn=document.createElement("div");playerColumn.id="playerColumn";
playerColumn.append(mPause,music);menuGrid.append(playerColumn,actions);
music.classList.add("emptyPlayer");
const player=$("audio"),list=$("playlist");
let tracks=[],trackIndex=0,trackURL="";
function loadSong(i,play=true){
  if(!tracks.length||radioMode)return;
  trackIndex=(i+tracks.length)%tracks.length;
  const file=tracks[trackIndex];
  player.pause();
  if(trackURL)URL.revokeObjectURL(trackURL);
  player.src=trackURL=URL.createObjectURL(file);
  list.selectedIndex=trackIndex;
  $("trackCount").textContent=(trackIndex+1)+" / "+tracks.length;
  $("trackName").textContent=file.name.replace(/\.[^.]+$/,"");
  $("album").textContent=file.webkitRelativePath?.split("/").slice(0,-1).join(" / ")||"Muzyka lokalna";
  $("audioInfo").textContent="";
  if(play)player.play().catch(e=>{if(e.name!=="AbortError")$("audioInfo").textContent="Naciśnij odtwarzanie lub wybierz inny utwór.";});
}
function musicFiles(input,append){
  const files=Array.from(input.files).filter(f=>f.type.startsWith("audio/")||/\.(mp3|wav|m4a|aac|flac|ogg|opus|oga|weba)$/i.test(f.name));
  input.value="";
  if(!files.length){if(!tracks.length)alert("Nie znaleziono plików audio.");$("audioInfo").textContent="Nie znaleziono plików audio.";return;}
  files.sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,"pl",{numeric:true}));
  const keep=append&&tracks.length;
  tracks=keep?tracks.concat(files):files;music.classList.remove("emptyPlayer");
  list.replaceChildren(...tracks.map((f,i)=>new Option(f.name,String(i))));
  list.selectedIndex=keep?trackIndex:0;
  $("trackCount").textContent=(list.selectedIndex+1)+" / "+tracks.length;
  if(!keep)loadSong(0,false);
}
$("pickFolder").hidden=!("webkitdirectory" in $("folder"));
$("pickFolder").onclick=()=>$("folder").click();
$("pickFiles").onclick=()=>$("songs").click();
$("folder").onchange=e=>musicFiles(e.target,false);
$("songs").onchange=e=>musicFiles(e.target,true);
list.onchange=()=>loadSong(list.selectedIndex);
$("prevTrack").onclick=()=>loadSong(trackIndex-1);
$("nextTrack").onclick=()=>loadSong(trackIndex+1);
player.onended=()=>{if(radioMode)$("audioInfo").textContent="Transmisja zakończona. Wybierz Słuchaj, aby spróbować ponownie.";else loadSong(trackIndex+1);};
player.onerror=()=>$("audioInfo").textContent=radioMode?"Nie udało się połączyć ze stacją. Sprawdź adres lub wybierz inną.":"Nie można odtworzyć pliku. Wybierz inny utwór.";
player.onplaying=()=>music.classList.add("playing");
player.onpause=()=>music.classList.remove("playing");

// Słuchanie jest uruchamiane wyłącznie na żądanie.
const stationKey="eliteTrainStations";
let radioMode=false,stations=[];
const stationSelect=$("stationList"),audioHint=$("audioInfo");
function streamUrl(value){
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&!url.username&&!url.password?url.href:"";
  }catch{return "";}
}
try{
  const saved=preferences.getItem(stationKey);
  if(saved===null)stations.push(["Radio 357","https://stream.radio357.pl/"]);
  const entries=JSON.parse(saved??preferences.getItem("radioStations")??"[]");
  if(Array.isArray(entries))for(const item of entries){
    if(!Array.isArray(item))continue;
    const [name,raw]=item,url=streamUrl(raw);
    if(typeof name==="string"&&name.trim()&&url&&!stations.some(x=>x[1]===url))stations.push([name,url]);
  }
  if(saved===null&&preferences.getItem("radioStations")!==null)preferences.setItem(stationKey,JSON.stringify(stations));
}catch{}
function radioOptions(index=0){
  stationSelect.replaceChildren(...stations.map(([name],i)=>new Option(name,String(i))));
  stationSelect.selectedIndex=index;
  stationSelect.disabled=$("stationDelete").disabled=!stations.length;
  $("tune").disabled=!navigator.onLine||!stations.length;
}
function radioConnection(){
  $("tune").disabled=!navigator.onLine||!stations.length;
  if(!radioMode)return;
  if(!navigator.onLine){player.pause();audioHint.textContent="Radio wymaga internetu. Możesz słuchać lokalnych plików.";}
  else audioHint.textContent=!stations.length?"Dodaj stację w sekcji Moje stacje.":"Wybierz stację i naciśnij Słuchaj.";
}
function audioMode(radio){
  if(radioMode===radio)return;
  music.classList.toggle("emptyPlayer",!radio&&!tracks.length);
  radioMode=radio;player.pause();player.removeAttribute("src");player.load();
  if(trackURL){URL.revokeObjectURL(trackURL);trackURL="";}
  $("modeFiles").setAttribute("aria-pressed",String(!radio));
  $("modeRadio").setAttribute("aria-pressed",String(radio));
  $("localPanel").hidden=radio;$("radioPanel").hidden=!radio;
  $("trackCount").textContent=radio?"Online":"Lokalnie";
  $("trackName").textContent=radio?"Radio internetowe":"Wybierz muzykę";
  $("album").textContent=radio?"Na żywo":"Z folderu lub z plików audio";
  audioHint.textContent="";
  if(radio)radioConnection();else if(tracks.length)loadSong(trackIndex,false);
}
$("modeFiles").onclick=()=>audioMode(false);
$("modeRadio").onclick=()=>audioMode(true);

$("tune").onclick=()=>{
  if(!navigator.onLine||stationSelect.selectedIndex<0)return radioConnection();
  const [name,url]=stations[stationSelect.selectedIndex];
  player.src=url;$("trackName").textContent=name;audioHint.textContent="Łączenie…";
  player.play().then(()=>{if(radioMode)audioHint.textContent="Na żywo";}).catch(e=>{
    if(radioMode&&e.name!=="AbortError")audioHint.textContent="Stacja niedostępna. Sprawdź połączenie lub wybierz inną.";
  });
};
function saveStations(next,i){
  try{preferences.setItem(stationKey,JSON.stringify(next));}
  catch{audioHint.textContent="Nie można zapisać stacji.";return false;}
  stations=next;radioOptions(i);return true;
}
$("stationAdd").onclick=()=>{
  const name=$("stationName").value.trim(),url=streamUrl($("stationUrl").value.trim());
  if(!name||!url){audioHint.textContent="Wpisz nazwę i bezpośredni adres HTTPS strumienia MP3 lub AAC.";return;}
  if(stations.some(s=>streamUrl(s[1])===url)){audioHint.textContent="Ta stacja jest już na liście.";return;}
  if(saveStations([...stations,[name,url]],stations.length)){
    $("stationName").value=$("stationUrl").value="";
    audioHint.textContent="Zapisano stację. Naciśnij Słuchaj.";
  }
};
$("stationDelete").onclick=async()=>{
  const i=stationSelect.selectedIndex;
  if(i<0||!await confirmAction("Usunąć wybraną stację?","Usuń"))return;
  const url=stations[i][1];
  if(saveStations(stations.filter((_,k)=>k!==i),0)){
    if(player.src===url){player.pause();player.removeAttribute("src");player.load();$("trackName").textContent="Radio internetowe";}
    audioHint.textContent=stations.length?"Usunięto stację.":"Dodaj stację w sekcji Moje stacje.";
  }
};
radioOptions();
window.addEventListener("online",radioConnection);
window.addEventListener("offline",radioConnection);

// Tylko na życzenie. Zapisujemy kopie audio, bez automatycznego dostępu
// do folderu i bez uruchamiania dźwięku przy ponownym otwarciu aplikacji.
{
  $("localPanel").insertAdjacentHTML("beforeend",'<div id="rememberSongs"><button id="keepSongs" class="secondary">Zapamiętaj listę</button><button id="forgetSongs" hidden class="secondary">Usuń zapisane kopie</button></div>');
  const keep=$("keepSongs"),forget=$("forgetSongs");
  const db=new Promise((ok,no)=>{
    const req=indexedDB.open(DEMO?"elite-demo-playlist":"elite-playlist",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("audio");
    req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);
  });
  async function audioStore(op,files){
    const base=await db;
    return new Promise((ok,no)=>{
      const tx=base.transaction("audio",op==="get"?"readonly":"readwrite");
      const store=tx.objectStore("audio");
      const job=op==="get"?store.get("list"):op==="put"?store.put(files,"list"):store.delete("list");
      tx.oncomplete=()=>ok(job.result);tx.onabort=()=>no(tx.error);
    });
  }
  async function remember(save){
    const mb=(tracks.reduce((a,f)=>a+f.size,0)/1048576).toLocaleString("pl-PL",{maximumFractionDigits:1});
    if(!await confirmAction(save?"Zapisać kopie utworów w tej przeglądarce ("+mb+" MB)? Zastąpią poprzednią listę.":"Usunąć zapisane kopie? Oryginały i bieżąca kolejka pozostaną bez zmian.",save?"Zapisz":"Usuń"))return;
    keep.disabled=forget.disabled=true;
    try{
      await audioStore(save?"put":"delete",tracks);
      forget.hidden=!save;
      audioHint.textContent=save?"Lista wróci po uruchomieniu aplikacji.":"Usunięto kopie z pamięci przeglądarki.";
    }catch{audioHint.textContent="Nie udało się zmienić listy. Sprawdź wolne miejsce w przeglądarce.";}
    finally{keep.disabled=forget.disabled=false;}
  }
  keep.onclick=()=>remember(true);forget.onclick=()=>remember(false);
  audioStore("get").then(files=>{
    if(!files?.length)return;
    forget.hidden=false;
    if(tracks.length)return;
    tracks=files;
    list.replaceChildren(...tracks.map((f,i)=>new Option(f.name,String(i))));
    music.classList.remove("emptyPlayer");
    if(!radioMode)loadSong(0,false);
  }).catch(()=>{keep.hidden=true;});
}

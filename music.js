/* Pliki pozostają w urządzeniu. Jedno źródło audio na całą sesję. */
const music=document.createElement("section");
music.id="music";
music.innerHTML=`<div class="music-head"><strong>♫ Muzyka</strong><small id="trackCount">Lokalnie</small></div>
<div class="now"><div id="cover">♪</div><div><b id="trackName">Wybierz muzykę</b><small id="album">Z folderu lub z plików audio</small></div></div>
<audio id="audio" controls preload="metadata"></audio>
<div class="player-row"><button id="prevTrack" aria-label="Poprzedni utwór">⏮</button>
<select id="playlist" aria-label="Lista utworów"><option>Brak utworów</option></select>
<button id="nextTrack" aria-label="Następny utwór">⏭</button></div>
<div class="player-row"><button class="primary" id="pickFolder">Wybierz folder</button><button class="secondary" id="pickFiles">Dodaj pliki</button></div>
<input hidden id="folder" type="file" webkitdirectory multiple><input hidden id="songs" type="file" accept="audio/*" multiple>
<small role="status" id="audioInfo">Pliki pozostają na urządzeniu.</small>`;
const actions=menuDlg.lastElementChild;
actions.id="rideOptions";
const menuGrid=document.createElement("div");menuGrid.id="menuGrid";menuDlg.append(menuGrid);menuGrid.append(music,actions);
const player=$("audio"),list=$("playlist");
let tracks=[],trackIndex=0,trackURL="";
function loadSong(i,play=true){
  if(!tracks.length)return;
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
  if(!files.length){$("audioInfo").textContent="Nie znaleziono plików audio.";return;}
  files.sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,"pl",{numeric:true}));
  const keep=append&&tracks.length;
  tracks=keep?tracks.concat(files):files;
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
player.onended=()=>loadSong(trackIndex+1);
player.onerror=()=>$("audioInfo").textContent="Nie można odtworzyć pliku. Wybierz inny utwór.";
player.onplaying=()=>music.classList.add("playing");
player.onpause=()=>music.classList.remove("playing");

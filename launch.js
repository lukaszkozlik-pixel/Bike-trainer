/* Oczekiwanie nie uruchamia zegara, zapisu ani wysyłania obciążenia. */
$("mapButtons").insertAdjacentHTML("beforebegin",'<div id="pedals" hidden><span>Zacznij pedałować, aby ruszyć</span><button class="primary" id="simulatePedals">Kręć korbami</button></div>');
$("simulatePedals").hidden=!DEMO;
$("simulatePedals").onclick=()=>{if(DEMO&&state.waiting)state.demoPedaling=true;};
function waitForPedals(){
  state.waiting=true;state.demoPedaling=false;$("pedals").hidden=false;
  $("startBtn").disabled=false;
  $("hudTime").textContent="00:00";
  if(!state.free){state.followMap=true;updateFollowButton();followPosition(state.positionM,true);}
}
function cancelWait(){
  state.waiting=false;state.demoPedaling=false;
  $("pedals").hidden=true;
}
function beginPedaling(){
  if(!state.waiting||!home.hidden||document.hidden||state.roam&&!navigator.onLine)return;
  $("startBtn").click();
  if(menuDlg.open){mStart.disabled=state.running;mPause.disabled=!state.running;}
}
settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",'<div class="card"><h3>Muzyka</h3><label><input type="checkbox" id="keepMusic"> Odtwarzaj muzykę także po wyjściu z treningu</label><p>Muzyka gra do ręcznego zatrzymania lub zamknięcia aplikacji.</p></div>');
const keepMusic=$("keepMusic");
keepMusic.checked=preferences.getItem("eliteTrainMusic")==="1";
keepMusic.onchange=()=>{preferences.setItem("eliteTrainMusic",keepMusic.checked?"1":"0");if(!keepMusic.checked&&!home.hidden)player.pause();};
function leaveMusic(){if(!keepMusic.checked)player.pause();}
function openMusic(){
  menuDlg.classList.add("musicOnly");
  menuDlg.querySelector("h2").textContent="Odtwarzacz";
  menuDlg.showModal();menuDlg.scrollTop=0;
}
function addMusicButton(parent,before){
  const btn=document.createElement("button");
  btn.className="secondary musicLink";btn.type="button";btn.textContent="♫";
  if(parent.classList.contains("sum-actions"))btn.textContent="♫ Odtwarzacz";
  btn.setAttribute("aria-label","Otwórz odtwarzacz");btn.onclick=openMusic;parent.insertBefore(btn,before);
}
addMusicButton(home.querySelector("h1"),null);
for(const d of document.querySelectorAll("dialog.sheet:not(#menuDlg):not(#endDlg)")){
  const head=d.querySelector("header");addMusicButton(head,null);
}
Promise.allSettled([appReady,document.fonts.ready]).then(()=>requestAnimationFrame(()=>{
  $("boot")?.remove();
}));

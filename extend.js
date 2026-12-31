/* ELITE TRAIN — dalsza jazda po końcu trasy i rekordy podjazdów */
const endDlg=sheet("endDlg","Koniec trasy");
function endChoice(label,cls,action){const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.onclick=()=>{endDlg.close();action();};endDlg.lastElementChild.append(b);}
endChoice("🔁 Jedź od początku","primary",()=>{state.free=false;state.trainer=null;showStudio();state.extraM+=state.positionM-state.startM;state.lapStarted=getElapsed();state.startM=0;state.positionM=0;state.lastCommand=null;loadGhost();updateLive();$("startBtn").click();});
endChoice("Dalej • ręczna regulacja","secondary",()=>{state.free=true;state.trainer=afterFinishMode();showStudio();state.lastCommand=null;$("startBtn").click();});
endChoice("⏹ Zakończ trening","secondary",()=>$("finishBtn").click());
function routeEnd(){
  if(!state.startM&&!state.extraM&&state.routeTime==null){state.routeTime=getElapsed();saveRide();}
  menuDlg.close();endDlg.querySelector("h2").textContent="Koniec trasy";
  endDlg.querySelector("div button").hidden=false;
  state.free=true;state.trainer=afterFinishMode();showStudio();saveRide();easeOff();
  endDlg.showModal();
}

/* Czas w obrębie jednego okrążenia. */
function climbTime(rec,startM,c){
  if((startM||0)>c.from)return null;
  const at=d=>rec.findIndex(s=>!s.lap&&(startM||0)+s.dist>=d),a=at(c.from),b=at(c.to);
  return a<0||b<0?null:(rec[b].t??b+1)-(rec[a].t??a+1);
}
function climbTimes(laps,c){
  return laps.map(r=>climbTime(r.rec,r.startM,c)).filter(v=>v>0);
}
function climbResult(time,times){
  const rank=1+times.filter(t=>t<time).length;
  const color=["","#ffd04a","#d9e3ed","#db9058"][rank];
  const crown=color?'<svg aria-hidden="true" viewBox="0 0 32 26" fill="'+color+'"><path d="M2 5l8 6 6-10 6 10 8-6-4 15H6zm4 17h20v3H6z"/></svg>':"";
  const best=times.length?Math.min(...times):null;
  return crown+rank+". miejsce · Podjazd "+formatTime(time)+(best===null?" · pierwszy czas":time<best?" · REKORD!":" · rekord "+formatTime(best));
}

function showClimbRecords(rides){
  $("climbList")?.remove();
  const list=findClimbs();if(!list.length)return;
  const laps=rides.flatMap(rideLaps);
  const rows=list.map((c,i)=>{const times=climbTimes(laps,c),best=times.length?Math.min(...times):null,g=100*(elevationAt(c.to)-elevationAt(c.from))/(c.to-c.from);
    return `<div>⛰ ${i+1}. od ${fmtKm(c.from)} • ${fmtKm(c.to-c.from)} • ${g.toFixed(1).replace(".",",")}% — <b>${best?formatTime(best):"brak czasu"}</b></div>`;}).join("");
  $("previewTime").insertAdjacentHTML("afterend",`<div id="climbList" class="card"><h3>Podjazdy i rekordy</h3>${rows}</div>`);
}
const toast=document.createElement("div");toast.id="toast";toast.hidden=true;$("rideStage").append(toast);
let toastTimer=null;
async function checkClimb(){
  const r=state.rec;if(r.length<2||state.free)return;
  const offset=state.extraM||0,start=state.startM||0;
  const prev=r.at(-2).lap===offset?start+r.at(-2).dist-offset:start,pos=state.positionM;
  for(const c of climbs){
    if(!(prev<c.to&&pos>=c.to))continue;
    const laps=rideLaps(state),last=laps.pop(),time=climbTime(last.rec,last.startM,c);
    if(!(time>0))continue;
    try{
      const pts=state.points,key=routeKey(pts),others=(await rideTx("readonly",s=>s.getAll())).filter(o=>o.id!==r[0].ts&&o.points?.length&&routeKey(o.points)===key);
      if(state.rec!==r||state.points!==pts)return;
      toast.innerHTML=climbResult(time,climbTimes(laps.concat(others.flatMap(rideLaps)),c));
      toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,8000);
    }catch(e){console.warn(e);}
  }
}

/* ELITE TRAIN — dalsza jazda po końcu trasy i rekordy podjazdów */
const endDlg=sheet("endDlg","Koniec trasy");
function endChoice(label,cls,action){const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.onclick=()=>{endDlg.close();action();};endDlg.lastElementChild.append(b);}
endChoice("🔁 Jedź od początku","primary",()=>{state.free=false;state.trainer=null;showStudio();state.extraM+=state.positionM-state.startM;state.startM=0;state.positionM=0;state.lastCommand=null;$("startBtn").click();});
endChoice("Dalej • ręczna regulacja","secondary",()=>{state.free=true;state.trainer=afterFinishMode();showStudio();state.lastCommand=null;$("startBtn").click();});
endChoice("⏹ Zakończ trening","secondary",()=>$("finishBtn").click());
function routeEnd(){
  if(!state.startM&&!state.extraM&&state.routeTime==null){state.routeTime=getElapsed();saveRide();}
  menuDlg.close();endDlg.querySelector("h2").textContent="Koniec trasy";
  endDlg.querySelector("div button").hidden=false;
  state.free=true;state.trainer=afterFinishMode();showStudio();saveRide();easeOff();
  endDlg.showModal();
}

/* Czas podjazdu z pierwszego okrążenia; null, gdy nie przejechany w całości. */
function climbTime(rec,startM,c){
  if((startM||0)>c.from)return null;
  const at=d=>rec.findIndex(s=>!s.lap&&(startM||0)+s.dist>=d),a=at(c.from),b=at(c.to);
  return a<0||b<0?null:(rec[b].t??b+1)-(rec[a].t??a+1);
}
const bestClimb=(rides,c)=>{const t=rides.map(r=>climbTime(r.rec,r.startM,c)).filter(v=>v>0);return t.length?Math.min(...t):null;};
function showClimbRecords(rides){
  $("climbList")?.remove();
  const list=findClimbs();if(!list.length)return;
  const rows=list.map((c,i)=>{const best=bestClimb(rides,c),g=100*(elevationAt(c.to)-elevationAt(c.from))/(c.to-c.from);
    return `<div>⛰ ${i+1}. od ${fmtKm(c.from)} • ${fmtKm(c.to-c.from)} • ${g.toFixed(1).replace(".",",")}% — <b>${best?formatTime(best):"brak czasu"}</b></div>`;}).join("");
  $("previewTime").insertAdjacentHTML("afterend",`<div id="climbList" class="card"><h3>Podjazdy i rekordy</h3>${rows}</div>`);
}
const toast=document.createElement("div");toast.id="toast";toast.hidden=true;$("rideStage").append(toast);
let toastTimer=null;
async function checkClimb(){
  const r=state.rec;if(r.length<2||state.free||state.extraM)return;
  const prev=state.startM+r[r.length-2].dist,pos=state.startM+r[r.length-1].dist;
  for(const c of climbs){
    if(!(prev<c.to&&pos>=c.to))continue;
    const time=climbTime(r,state.startM,c);if(!(time>0))continue;
    try{
      const key=routeKey(state.points),others=(await rideTx("readonly",s=>s.getAll())).filter(o=>o.id!==r[0].ts&&routeKey(o.points)===key),best=bestClimb(others,c);
      toast.textContent=`⛰ Podjazd: ${formatTime(time)}`+(best===null?" (pierwszy czas)":time<best?` — REKORD! (o ${Math.round(best-time)} s)`:` • rekord ${formatTime(best)}`);
      toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,8000);
    }catch(e){console.warn(e);}
  }
}

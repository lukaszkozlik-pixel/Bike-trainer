/* ELITE TRAIN — czas, duch i podjazd na ekranie jazdy */
const hud=document.createElement("div");hud.id="hud";
hud.innerHTML='<div class="hud-row"><b id="hudTime">00:00</b><span id="hudGhost"></span></div><div id="hudClimb"></div><canvas id="hudProfile"></canvas>';
$("rideStage").append(hud);
let hudPoints=null,climbs=[],ghost=null,ghostMarker=null;
function findClimbs(){
  const step=50,n=Math.floor(state.totalM/step)+1,e=Array.from({length:n},(_,i)=>elevationAt(i*step)),out=[];
  const push=(a,b)=>{
    while(a+2<b&&e[a+2]-e[a]<2)a++;while(b-2>a&&e[b]-e[b-2]<2)b--; // odcinamy płaskie dojazdy (<2%)
    const len=(b-a)*step;if(len>=300&&(e[b]-e[a])/len>=.03)out.push({from:a*step,to:b*step});
  };
  let lo=0,hi=0;
  for(let i=1;i<n;i++){
    if(e[i]>e[hi])hi=i;
    if(e[hi]-e[i]>10||e[i]<e[lo]){push(lo,hi);lo=hi=i;}
  }
  push(lo,hi);return out;
}
async function loadGhost(){
  const pts=state.points,key=routeKey(pts),total=state.totalM;ghost=null;ghostMarker?.remove();ghostMarker=null;
  try{
    const all=await rideTx("readonly",s=>s.getAll());
    if(pts!==state.points)return;
    ghost=all.filter(r=>!r.startM&&r.id!==state.rec[0]?.ts&&r.dist>=total*.98&&routeKey(r.points)===key).sort((a,b)=>a.elapsed-b.elapsed)[0]||null;
    updateHud();
  }catch(e){console.warn("Duch niedostępny",e);}
}
const ghostT=(s,i)=>s.t??i+1;
function ghostTimeAt(d){ // po ilu sekundach duch był na tym dystansie
  const r=ghost.rec,i=r.findIndex(s=>s.dist>=d);if(i<0)return ghost.elapsed;
  const d0=i?r[i-1].dist:0,t0=i?ghostT(r[i-1],i-1):0;
  return t0+(ghostT(r[i],i)-t0)*((d-d0)/((r[i].dist-d0)||1));
}
const slopeColor=g=>g<0?"#3b8be0":g<3?"#35b56a":g<6?"#e6c229":g<9?"#f28c28":"#e5484d";
function updateHud(){
  if(!state.points.length||!hasElevations())return;
  if(hudPoints!==state.points){hudPoints=state.points;climbs=findClimbs();loadGhost();}
  const pos=state.positionM,t=getElapsed(),info=$("hudGhost");
  $("hudTime").textContent=formatTime(t);
  if(!ghost||state.startM){info.textContent=state.startM?"Duch: tylko od początku trasy":"Duch: brak pełnego przejazdu";ghostMarker?.remove();ghostMarker=null;info.style.color="#9aabb8";}
  else{
    const lead=pos>1?Math.round(ghostTimeAt(pos)-t):0;
    info.textContent=lead>=0?`▲ ${lead} s przed duchem`:`▼ ${-lead} s za duchem`;info.style.color=lead>=0?"#56d39b":"#ff6b78";
    let i=ghost.rec.findIndex((s,k)=>ghostT(s,k)>t);if(i<0)i=ghost.rec.length;
    const p=pointAt(i?ghost.rec[i-1].dist:0);
    if(p&&state.map){ghostMarker||=L.circleMarker([p.lat,p.lon],{radius:8,color:"#fff",weight:2,fillColor:"#8b5cf6",fillOpacity:.85}).addTo(state.map);ghostMarker.setLatLng([p.lat,p.lon]);}
  }
  const c=climbs.find(c=>c.to>pos+20),grade=(a,b)=>100*(elevationAt(b)-elevationAt(a))/((b-a)||1),pc=v=>v.toFixed(1).replace(".",",")+"%";
  $("hudClimb").textContent=!c?"Brak dalszych podjazdów":pos>=c.from?`⛰ Do szczytu ${fmtKm(c.to-pos)} • śr. ${pc(grade(pos,c.to))}`:`Podjazd za ${fmtKm(c.from-pos)} (${fmtKm(c.to-c.from)}, śr. ${pc(grade(c.from,c.to))})`;
  // Najbliższy kilometr: 10 odcinków po 100 m.
  const cv=$("hudProfile"),w=cv.clientWidth,h=cv.clientHeight;if(!w)return;
  const k=window.devicePixelRatio||1,x=cv.getContext("2d");cv.width=w*k;cv.height=h*k;x.scale(k,k);
  const at=i=>Math.min(state.totalM,pos+i*100),el=Array.from({length:11},(_,i)=>elevationAt(at(i))),min=Math.min(...el),span=Math.max(20,Math.max(...el)-min),y=v=>h-14-(v-min)/span*(h-22);
  for(let i=0;i<10&&at(i+1)>at(i);i++){
    const x0=(at(i)-pos)/1000*w,x1=(at(i+1)-pos)/1000*w,g=grade(at(i),at(i+1));
    x.fillStyle=slopeColor(g);x.beginPath();x.moveTo(x0,h-14);x.lineTo(x0,y(el[i]));x.lineTo(x1-1,y(el[i+1]));x.lineTo(x1-1,h-14);x.fill();
    x.fillStyle="#fff";x.font="9px system-ui";x.textAlign="center";x.fillText(Math.round(g)+"%",(x0+x1)/2,h-3);
  }
}
const liveUpdate=updateLive;updateLive=()=>{liveUpdate();updateHud();};

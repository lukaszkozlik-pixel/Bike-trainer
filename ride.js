/* ELITE TRAIN — czas, duch i podjazd na ekranie jazdy */
const hud=document.createElement("div");hud.id="hud";
hud.innerHTML='<div class="hud-row"><b id="hudTime">00:00</b><span id="slopeNow" aria-label="Nachylenie"></span><span id="hudGhost"></span></div><div id="hudClimb"></div><canvas id="hudProfile"></canvas>';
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
    ghost=all.filter(r=>!r.startM&&r.id!==state.rec[0]?.ts&&r.dist>=total*.98&&routeKey(r.points)===key).sort((a,b)=>(a.routeTime??a.elapsed)-(b.routeTime??b.elapsed))[0]||null;
    updateHud();
  }catch(e){console.warn("Duch niedostępny",e);}
}
const ghostT=(s,i)=>s.t??i+1;
function ghostTimeAt(d){ // po ilu sekundach duch był na tym dystansie
  const r=ghost.rec,i=r.findIndex(s=>s.dist>=d);if(i<0)return ghost.elapsed;
  const d0=i?r[i-1].dist:0,t0=i?ghostT(r[i-1],i-1):0;
  return t0+(ghostT(r[i],i)-t0)*((d-d0)/((r[i].dist-d0)||1));
}

function updateHud(){
  if(typeof updateHudTop==="function")updateHudTop();
  const badge=$("slopeNow"),g=state.free?null:gradeAt(state.positionM);
  badge.hidden=g===null;
  if(g!==null){
    badge.textContent=(g>=.05?"+":g<=-.05?"−":"")+Math.abs(g).toFixed(1).replace(".",",")+"%";
    badge.dataset.dir=g>=.05?"up":g<=-.05?"down":"flat";
    badge.style.background=slopeColor(g);
  }
  if(state.free){renderTrainer();return;}
  if(!state.points.length||!hasElevations())return;
  if(hudPoints!==state.points){hudPoints=state.points;climbs=findClimbs();if(state.roam){ghost=null;ghostMarker?.remove();ghostMarker=null;}else loadGhost();}
  const pos=state.positionM,t=getElapsed(),info=$("hudGhost");
  $("hudTime").textContent=formatTime(t);
  if(state.roam){info.textContent="Swobodna jazda";info.style.color="#8de3c0";}
  else if(!ghost||state.startM||state.extraM||state.free){info.textContent=state.extraM||state.free?"Duch: meta osiągnięta":state.startM?"Duch: tylko od początku trasy":"Duch: brak pełnego przejazdu";ghostMarker?.remove();ghostMarker=null;info.style.color="#c2d0db";}
  else{
    const lead=pos>1?Math.round(ghostTimeAt(pos)-t):0;
    info.textContent=lead>=0?`▲ ${lead} s przed duchem`:`▼ ${-lead} s za duchem`;info.style.color=lead>=0?"#56d39b":"#ff6b78";
    let i=ghost.rec.findIndex((s,k)=>ghostT(s,k)>t);if(i<0)i=ghost.rec.length;
    const distance=Math.min(state.totalM,i?ghost.rec[i-1].dist:0),p=pointAt(distance);
    if(p&&state.map){
      if(!ghostMarker){
        const el=document.createElement("div");el.className="ghostBike";
        const label=document.createElement("b");label.textContent="Duch";
        const canvas=bikeElement();canvas.setAttribute("aria-label","Duch poprzedniego przejazdu");
        el.append(canvas,label);
        ghostMarker=new maplibregl.Marker({element:el,anchor:"center",pitchAlignment:"viewport",rotationAlignment:"viewport"})
          .setLngLat(coordsOf(p)).addTo(state.map);
      }
      ghostMarker.setLngLat(coordsOf(p));turnBike(distance,state.map,ghostMarker);
    }
  }
  const c=climbs.find(c=>c.to>pos+20),grade=(a,b)=>100*(elevationAt(b)-elevationAt(a))/((b-a)||1),pc=v=>v.toFixed(1).replace(".",",")+"%";
  $("hudClimb").textContent=!c?(state.roam?"Profil najbliższego odcinka":"Brak dalszych podjazdów"):pos>=c.from?`⛰ Do szczytu ${fmtKm(c.to-pos)} • śr. ${pc(grade(pos,c.to))}`:`Podjazd za ${fmtKm(c.from-pos)} (${fmtKm(c.to-c.from)}, śr. ${pc(grade(c.from,c.to))})`;
  // Odcinki po 100 m przypięte do trasy, więc ich kolor się nie zmienia; przesuwa się tylko widok.
  const cv=$("hudProfile"),w=cv.clientWidth,h=cv.clientHeight;if(!w)return;
  const k=window.devicePixelRatio||1,x=cv.getContext("2d");cv.width=w*k;cv.height=h*k;x.scale(k,k);
  const from=pos-100,first=Math.floor(from/100),clamp=d=>Math.max(0,Math.min(state.totalM,d)),xAt=d=>(d-from)/1000*w;
  const parts=Array.from({length:11},(_,i)=>({a:clamp((first+i)*100),b:clamp((first+i+1)*100)})).filter(s=>s.b>s.a);
  const el=parts.flatMap(s=>[elevationAt(s.a),elevationAt(s.b)]),min=Math.min(...el),span=Math.max(20,Math.max(...el)-min),y=v=>h-14-(v-min)/span*(h-22);
  for(const s of parts){
    const x0=xAt(s.a),x1=xAt(s.b),g=grade(s.a,s.b);
    x.fillStyle=slopeColor(g);x.beginPath();x.moveTo(x0,h-14);x.lineTo(x0,y(elevationAt(s.a)));x.lineTo(x1-1,y(elevationAt(s.b)));x.lineTo(x1-1,h-14);x.fill();
    const mid=(x0+x1)/2;
    if(mid>10&&mid<w-10){x.fillStyle="#fff";x.font="600 "+(w<310?9:11)+"px system-ui";x.textAlign="center";x.fillText(Math.round(g)+"%",mid,h-2);}
  }
  const me=xAt(pos); // tu jesteś
  x.strokeStyle="#000a";x.lineWidth=5;x.beginPath();x.moveTo(me,0);x.lineTo(me,h-12);x.stroke();
  x.strokeStyle="#fff";x.lineWidth=2;x.stroke();
  x.fillStyle="#fff";x.beginPath();x.moveTo(me-6,0);x.lineTo(me+6,0);x.lineTo(me,8);x.fill();
}

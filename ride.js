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
// Oddzielamy dystans i czas okrążenia od sum dla całego treningu.
function rideLaps(ride){
  const laps=[];let lap,previous=0;
  for(const [i,s] of (ride.rec||[]).entries()){
    const offset=s.lap||0,t=s.t??i+1;
    if(!lap||offset!==lap.offset){
      lap={offset,startM:offset?0:ride.startM||0,base:offset?previous:0,rec:[]};laps.push(lap);
    }
    previous=t;
    if(s.lat===null&&ride.free)continue;
    lap.rec.push({dist:s.dist-offset,t:t-lap.base});
  }
  return laps;
}
let ghostRequest=0;
async function loadGhost(){
  const request=++ghostRequest,pts=state.points,key=routeKey(pts),total=state.totalM;ghost=null;ghostMarker?.remove();ghostMarker=null;
  try{
    const all=await rideTx("readonly",s=>s.getAll());
    if(request!==ghostRequest||pts!==state.points||state.free||state.roam)return;
    const rides=all.filter(r=>r.id!==state.rec[0]?.ts&&r.points?.length&&routeKey(r.points)===key);
    if(state.extraM)rides.push({rec:state.rec,startM:0,current:true});
    for(const ride of rides)for(const lap of rideLaps(ride)){
      if(lap.startM||ride.current&&lap.offset>=state.extraM)continue;
      const end=lap.rec.findIndex(s=>s.dist>=total-.1);
      if(end<0||lap.rec[end].t<=0)continue;
      const elapsed=lap.rec[end].t;
      if(!ghost||elapsed<ghost.elapsed)ghost={rec:lap.rec.slice(0,end+1),elapsed};
    }
    updateHud();
  }catch(e){console.warn("Duch niedostępny",e);}
}
const ghostT=(s,i)=>s.t??i+1;
function ghostTimeAt(d){ // po ilu sekundach duch był na tym dystansie
  const r=ghost.rec,i=r.findIndex(s=>s.dist>=d);if(i<0)return ghost.elapsed;
  const d0=i?r[i-1].dist:0,t0=i?ghostT(r[i-1],i-1):0;
  return t0+(ghostT(r[i],i)-t0)*((d-d0)/((r[i].dist-d0)||1));
}

function ghostGap(seconds){
  return (seconds>=0?"▲ ":"▼ ")+formatTime(Math.abs(seconds))+(seconds>=0?" przed duchem":" za duchem");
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
  else if(!ghost||state.startM||state.free){info.textContent="";ghostMarker?.remove();ghostMarker=null;info.style.color="#c2d0db";}
  else{
    const lapTime=Math.max(0,t-(state.extraM?state.lapStarted||0:0));
    const lead=Math.round(ghostTimeAt(pos)-lapTime);
    info.textContent=ghostGap(lead);info.style.color=lead>=0?"#56d39b":"#ff6b78";
    let i=ghost.rec.findIndex((s,k)=>ghostT(s,k)>lapTime);if(i<0)i=ghost.rec.length;
    const a=i?ghost.rec[i-1]:{dist:0,t:0},b=ghost.rec[i]||a;
    const f=Math.min(1,Math.max(0,(lapTime-(a.t??i))/(((b.t??i+1)-(a.t??i))||1)));
    const distance=Math.min(state.totalM,a.dist+(b.dist-a.dist)*f),p=pointAt(distance);
    if(p&&state.map){
      if(!ghostMarker){
        const el=document.createElement("div");el.className="ghostBike";
        const label=document.createElement("b");label.textContent="Duch";
        const canvas=bikeElement();canvas.setAttribute("aria-label","Duch poprzedniego przejazdu");
        el.append(canvas,label);
        ghostMarker=new maplibregl.Marker({element:el,anchor:"center",pitchAlignment:"viewport",rotationAlignment:"viewport"})
          .setLngLat(coordsOf(p)).addTo(state.map);
      }
      ghostMarker.routeM=distance;ghostMarker.setLngLat(riderCoords(distance,state.map));turnBike(distance,state.map,ghostMarker);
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
    const label=Math.round(g)+"%";
    x.font="600 "+(w<310?9:11)+"px system-ui";
    const half=x.measureText(label).width/2+1;
    if(mid>=half&&mid<=w-half){x.fillStyle="#fff";x.textAlign="center";x.textBaseline="bottom";x.fillText(label,mid,h-1,x1-x0-1);}
  }
  const me=xAt(pos); // tu jesteś
  x.strokeStyle="#000a";x.lineWidth=5;x.beginPath();x.moveTo(me,0);x.lineTo(me,h-12);x.stroke();
  x.strokeStyle="#fff";x.lineWidth=2;x.stroke();
  x.fillStyle="#fff";x.beginPath();x.moveTo(me-6,0);x.lineTo(me+6,0);x.lineTo(me,8);x.fill();
}

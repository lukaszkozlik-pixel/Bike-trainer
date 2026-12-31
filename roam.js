/* Swobodna jazda. Do historii i GPX trafia wyłącznie pokonana część śladu. */
const roamTile=document.createElement("button");
roamTile.dataset.go="roam";
roamTile.innerHTML='<i>'+svgIcon("M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-2.5 5.5L8 16l2.5-5.5Z")+'</i><span>Swobodna jazda<small></small></span>';
home.querySelector('[data-go=routes]').after(roamTile);
const genDlg=sheet("genDlg","Swobodna jazda");
genDlg.lastElementChild.innerHTML=`
<p>Dotknij drogi na mapie. Aplikacja dopasuje start do najbliższej drogi dla roweru.</p>
<div id="genMap"></div><button id="genHere" class="secondary">Moja pozycja</button>
<p id="genLocation"></p><label id="headingBox" hidden>Kierunek startu<select id="roadDirection"></select></label>
<p id="genStatus" role="status"></p><button class="primary" id="genGo">Znajdź drogi</button>
<small>Online · Drogi © OpenStreetMap contributors. Współrzędne okolicy trafiają do Overpass API, a punkty trasy do Open-Meteo w celu pobrania wysokości.</small>`;
const turns=document.createElement("div");
turns.id="roadTurns";turns.hidden=true;
turns.innerHTML='<b id="roadMessage" role="status"></b><div id="roadChoices"></div>';
$("rideStage").append(turns);
let genMap,genMark,genStart,roadSetup,roadRequest;
function resetRoadSetup(){
  roadRequest?.abort();roadSetup=null;$("headingBox").hidden=true;
  $("genGo").textContent="Znajdź drogi";$("genGo").disabled=!navigator.onLine||!genStart;
  $("genStatus").textContent=navigator.onLine?"":"Potrzebne jest połączenie z internetem.";
}
function pinRoad(p){
  genStart=p;resetRoadSetup();
  $("genLocation").textContent="Start · "+p.lat.toFixed(5)+", "+p.lon.toFixed(5);
  if(genMap){
    genMark||=createDotMarker(genMap,p,"#14785b",18);
    genMark.setLngLat(coordsOf(p));
  }
}
roamTile.onclick=()=>{
  if(!navigator.onLine)return;
  resetRoadSetup();genDlg.showModal();
  genMap=createMap("genMap",{center:genStart?coordsOf(genStart):[18.77,49.92],zoom:genStart?15:12});
  genMap?.on("click",e=>pinRoad({lat:e.lngLat.lat,lon:e.lngLat.wrap().lng}));
  if(genStart)pinRoad(genStart);
};
genDlg.addEventListener("close",()=>{resetRoadSetup();genMap?.remove();genMap=genMark=null;});
$("genHere").onclick=()=>{
  const fail=()=>$("genStatus").textContent="Brak dostępu do lokalizacji. Wskaż punkt na mapie.";
  if(!navigator.geolocation)return fail();
  navigator.geolocation.getCurrentPosition(p=>{
    if(!genDlg.open)return;
    pinRoad({lat:p.coords.latitude,lon:p.coords.longitude});
    genMap?.jumpTo({center:coordsOf(genStart),zoom:15});
  },fail,{timeout:10000});
};
function roamSession(junctions=[],graph=null,cache=new Map()){
  return {junctions,graph,cache,job:null,error:""};
}
$("genGo").onclick=async()=>{
  if(!genStart||!navigator.onLine)return;
  const req=roadRequest=new AbortController(),status=$("genStatus");
  $("genGo").disabled=true;
  try{
    if(!roadSetup){
      status.textContent="Szukam dróg…";
      const graph=await getRoads(genStart,req.signal);
      if(req.signal.aborted)return;
      const match=roadStart(graph,genStart);
      roadSetup={graph,...match};
      genMark?.setLngLat(coordsOf(match.point));genMap?.jumpTo({center:coordsOf(match.point),zoom:16});
      $("roadDirection").replaceChildren(...match.options.map((e,i)=>new Option(compass(e.angle)+" · "+(e.name||"Droga bez nazwy")+" ("+Math.round(e.angle)+"°)",i)));
      $("headingBox").hidden=false;$("genGo").textContent="JEDŹ ▶";status.textContent="Wybierz kierunek jazdy.";
      $("genGo").scrollIntoView({block:"nearest"});return;
    }
    if(!$("showSim").checked&&(!state.controlGranted||!state.controlMode)){status.textContent="Połącz trenażer z obsługą nachylenia.";settingsDlg.showModal();return;}
    if(!await mayLeave()||req.signal.aborted)return;
    status.textContent="Pobieram profil wysokości…";
    const {graph,point,options}=roadSetup,cache=new Map();
    const leg=await roadHeights(roadLeg(graph,point,options[+$("roadDirection").value]),cache);
    if(req.signal.aborted||!navigator.onLine)return;
    const name="Swobodna jazda "+new Date().toLocaleString("pl-PL",{dateStyle:"short",timeStyle:"short"});
    selectRoute({name,points:leg.points,elevationSource:"Open-Meteo",roam:roamSession(leg.junctions,graph,cache)});
    $("savedRoutes").value="";genDlg.close();if($("showSim").checked)simulateRoute(0);else{goRide();waitForPedals();updateLive();}
  }catch(e){if(!req.signal.aborted)status.textContent=e.message;}
  finally{if(!req.signal.aborted)$("genGo").disabled=false;}
};
function roadNetwork(){
  roamTile.disabled=!navigator.onLine;
  roamTile.querySelector("small").textContent=navigator.onLine?"Tylko online":"Brak internetu";
  if(genDlg.open)resetRoadSetup();
  if(state.roam&&!viewing){
    if(!navigator.onLine){
      state.roam.turn?.abort();state.roam.job?.abort();state.roam.job=null;
      if(state.running){state.roam.waiting=true;pauseRoute();saveRide();}
    }
    roadTick();
  }
}
window.addEventListener("online",roadNetwork);window.addEventListener("offline",roadNetwork);
function clearRoad(){
  state.roam?.turn?.abort();reversePanel.hidden=true;turnInfo("");$("turnBack").lastChild.textContent=" Zawróć";
  state.roam?.job?.abort();state.roam=null;turns.hidden=true;turns.current=undefined;
}
function roadSnapshot(){
  if(!state.roam)return null;
  return {junctions:state.roam.junctions.filter(j=>state.distances[j.index]>=state.positionM)};
}
async function growRoad(s,junction=null,edge=null){
  s.job?.abort();
  const job=s.job=new AbortController();
  s.error="";
  const index=junction?.index??state.points.length-1,anchor=state.points[index];
  if(junction){
    s.turn?.abort();
    junction.chosen=edge.id;junction.choiceKey=exitKey(edge);
    s.junctions=s.junctions.filter(j=>j.index<=index);
    state.points=state.points.slice(0,index+1);buildDistances();
    turns.current=undefined;drawMap();roadTick();
  }
  try{
    let graph=s.graph;
    if(!graph||haversine(anchor,graph.center)>roadRadius-100||!graph.nodes.has(anchor.id))
      graph=await getRoads(anchor,job.signal);
    if(job.signal.aborted)return;
    const last=s.junctions.find(j=>j.index===index);
    const selected=edge||last?.options.find(e=>last.choiceKey?exitKey(e)===last.choiceKey:e.id===last.chosen);
    const leg=await roadHeights(roadLeg(graph,anchor,selected),s.cache);
    if(job.signal.aborted||s!==state.roam||viewing)return;
    s.graph=graph;
    state.points=state.points.concat(leg.points.slice(1));
    s.junctions.push(...leg.junctions.map(j=>({...j,index:j.index+index})));
    buildDistances();drawMap();
  }catch(e){if(!job.signal.aborted)s.error=e.message;}
  finally{if(s.job===job){s.job=null;if(state.roam===s&&!viewing)roadTick();}}
}
function roadTick(){
  const s=state.roam;
  reversePanel.hidden=!s||!!viewing||state.positionM<1;
  $("turnBack").disabled=!navigator.onLine||!!s?.turn;
  if(!s||viewing){turns.hidden=true;return;}
  while(s.junctions.length&&state.distances[s.junctions[0].index]<state.positionM)s.junctions.shift();
  const j=s.junctions[0],distance=j?state.distances[j.index]-state.positionM:Infinity;
  const left=state.totalM-state.positionM;
  if(navigator.onLine&&state.running&&left<370&&!s.job&&!s.error)growRoad(s);
  if(state.running&&left<=0){s.waiting=true;pauseRoute();saveRide();}
  const offline=!navigator.onLine;
  const problem=offline?"Brak internetu · jazda wstrzymana":s.error&&left<110?s.error+" Wznów w menu.":left<=0?(s.job?"Pobieram dalszą drogę…":"Wznów w menu, aby pobrać dalszą drogę."):!state.running&&s.waiting?"Droga gotowa · wznów jazdę w menu":"";
  const visible=distance<=Math.min(220,Math.max(j?.grouped?145:100,(state.lastSpeed||0)*10/3.6))&&!offline;
  turns.hidden=!visible&&!problem;
  if(turns.hidden){turns.current=undefined;return;}
  $("roadMessage").textContent=problem||(j.back?"Ślepa uliczka · zawracamy za ":j.grouped?"Bliskie skrzyżowania za ":"Skrzyżowanie za ")+Math.ceil(distance)+" m";
  const key=visible&&!j.back?j:null;
  if(turns.current===key)return;
  turns.current=key;$("roadChoices").replaceChildren();
  if(!key)return;
  $("roadChoices").classList.toggle("many",j.options.length>4);
  for(const e of j.options){
    const b=document.createElement("button"),label=document.createElement("span"),sub=document.createElement("small");
    const angle=e.exitTurn??e.turn,straight=Math.abs(angle)<28;
    label.innerHTML=svgIcon(straight?"M12 21V3M5 10l7-7 7 7":angle<0?"M19 21v-7q0-5-5-5H4m6-6L4 9l6 6":"M5 21v-7q0-5 5-5h10M14 3l6 6-6 6");
    label.append(straight?"Prosto":angle<0?"W lewo":"W prawo");
    const via=e.via?.some(a=>Math.abs(a)>=28)?e.via.map(a=>Math.abs(a)<28?"↑":a<0?"↰":"↱").join(" ")+" ":"";
    if(via)label.prepend(via);
    sub.textContent=(e.exitName||e.name||compass(e.angle))+(e.after?" · +"+e.after+" m":"");
    b.append(label,sub);b.title=sub.textContent;
    const selected=j.choiceKey?exitKey(e)===j.choiceKey:e.id===j.chosen;
    b.setAttribute("aria-pressed",String(selected));
    b.onclick=()=>{
      if(s!==state.roam||state.positionM>state.distances[j.index]||!navigator.onLine||j!==s.junctions[0])return;
      if(!selected||s.error)growRoad(s,j,e);
    };
    $("roadChoices").append(b);
  }
}
function canResumeRoad(){
  const s=state.roam;
  if(!navigator.onLine){roadTick();return false;}
  s.error="";
  if(state.positionM<state.totalM){s.waiting=false;return true;}
  s.waiting=true;
  if(!s.job)growRoad(s);
  roadTick();return false;
}
function downloadTrack(name,points){
  const body=points.map(p=>'<trkpt lat="'+p.lat+'" lon="'+p.lon+'">'+(Number.isFinite(p.ele)?'<ele>'+p.ele+'</ele>':'')+'</trkpt>').join('\n');
  const xml='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Elite Train" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>'+body+'</trkseg></trk></gpx>';
  const a=document.createElement("a");
  a.download=name.replace(/\.gpx$/i,"").replace(/[\\/:*?"<>|]/g,"-")+".gpx";
  a.href=URL.createObjectURL(new Blob([xml],{type:"application/gpx+xml"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function finishRoad(){
  const end=pointAt(state.positionM);
  const points=state.points.slice(0,lowerBound(state.distances,state.positionM)).map(({lat,lon,ele})=>({lat,lon,ele}));
  points.push({lat:end.lat,lon:end.lon,ele:end.ele});
  clearRoad();
  if(points.length<2){state.points=[];buildDistances();return null;}
  state.points=points;buildDistances();state.positionM=state.totalM;
  if(state.rec.at(-1).dist<state.positionM)recordSecond();
  return {points,name:state.routeName+".gpx",totalM:state.totalM,elevationSource:"GPX · Open-Meteo"};
}
async function archiveRoad(track){
  const message=document.createElement("p");
  $("energyTotal").before(message);
  if(!track){message.textContent="Brak przejechanego odcinka do zapisania.";return;}
  message.textContent="Zapisywanie GPX…";
  try{
    if(!state.db)throw Error();
    await saveRoute(track);message.textContent="Zapisano ślad GPX w menu Rower.";
  }catch(e){message.textContent="Nie udało się zapisać trasy w przeglądarce. Pobierz GPX poniżej.";}
}

/* Odwracamy kierunek na bieżącej krawędzi. Przebyty ślad pozostaje bez zmian. */
const reversePanel=document.createElement("div");
reversePanel.id="reversePanel";reversePanel.hidden=true;
reversePanel.innerHTML='<button id="turnBack" type="button">'+svgIcon("M19 21V9a7 7 0 0 0-14 0v8m-4-4 4 4 4-4")+' Zawróć</button><span role="status"></span>';
$("rideStage").append(reversePanel);
let reverseNotice;
function turnInfo(text){
  const el=reversePanel.querySelector("span");
  el.textContent=text;clearTimeout(reverseNotice);
  if(text)reverseNotice=setTimeout(()=>el.textContent="",4500);
}
function travelEdge(){
  let i=lowerBound(state.distances,state.positionM);
  // Punkty pomiędzy węzłami OSM służą tylko do wyliczenia wysokości.
  while(i<state.points.length&&state.points[i].prev==null)i++;
  return state.points[i];
}
async function turnAround(){
  const s=state.roam;
  if(!s||s.turn||!navigator.onLine||state.positionM<=0||viewing)return;
  const job=s.turn=new AbortController();
  $("turnBack").disabled=true;$("turnBack").lastChild.textContent=" Chwila…";
  try{
    let graph=s.graph;
    const here=pointAt(state.positionM),edge=travelEdge();
    if(!graph||haversine(here,graph.center)>roadRadius-250||!graph.nodes.has(edge?.id))
      graph=await getRoads(here,job.signal);
    if(job.signal.aborted||state.roam!==s||viewing||!home.hidden)return;
    const dest=travelEdge(),node=graph.nodes.get(dest?.id);
    if(!node||!graph.nodes.has(dest.prev))throw Error("Brak danych o odcinku. Spróbuj za chwilę.");
    const reverse=node.out.find(e=>e.id===dest.prev);
    if(!reverse)throw Error("Droga jednokierunkowa. Zawróć na kolejnym odcinku.");
    if(state.distances[lowerBound(state.distances,state.positionM)]===state.positionM&&
       haversine(pointAt(state.positionM),node)<1&&
       graph.rules.get(node.id)?.some(r=>r.rule==="no_u_turn"&&r.from.includes(dest.way)))
      throw Error("Zakaz zawracania na tym skrzyżowaniu.");
    const target=graph.nodes.get(dest.prev);
    const pivot=pointAt(state.positionM);
    if(haversine(pivot,target)<.1)throw Error("Przejedź jeszcze kilka metrów.");
    const leg=roadLeg(graph,{lat:pivot.lat,lon:pivot.lon,ele:pivot.ele},{...reverse,from:dest.id});
    // Wczytaj profil przed zmianą trasy. W razie błędu można kontynuować jazdę.
    await roadHeights(leg,s.cache);
    if(job.signal.aborted||s!==state.roam||viewing||!home.hidden||!navigator.onLine)return;
    const current=travelEdge();
    if(current?.id!==dest.id||current.prev!==dest.prev)
      throw Error("Zmienił się odcinek. Naciśnij Zawróć ponownie.");
    const at=state.positionM,cut=lowerBound(state.distances,at),now=pointAt(at);
    const prefix=state.points.slice(0,cut);
    // Od kliknięcia do pobrania wysokości rower mógł przejechać kilka metrów.
    if(haversine(now,pivot)>.01)prefix.push({lat:now.lat,lon:now.lon,ele:now.ele});
    s.job?.abort();s.job=null;
    s.graph=graph;s.error="";s.waiting=false;
    s.junctions=leg.junctions.map(j=>({...j,index:j.index+prefix.length}));
    state.points=prefix.concat(leg.points);
    buildDistances();state.positionM=at;turns.current=undefined;
    drawMap();updateLive();saveRide();turnInfo("Zmieniono kierunek");
  }catch(e){if(!job.signal.aborted&&s===state.roam)turnInfo(e.message);}
  finally{
    if(s.turn===job)s.turn=null;
    if(s===state.roam){$("turnBack").lastChild.textContent=" Zawróć";$("turnBack").disabled=!navigator.onLine;}
  }
}
$("turnBack").onclick=turnAround;

roadNetwork();

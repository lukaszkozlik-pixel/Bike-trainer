/* openrouteservice wyznacza drogi. W demo dostępna jest też trasa syntetyczna. */
const genDlg=sheet("genDlg","Generuj trasę");
genDlg.lastElementChild.innerHTML=`
<label id="sourceLabel">Źródło trasy<select id="genSource">
  <option value="test">Test lokalny • bez klucza</option>
  <option value="ors">Drogi • openrouteservice</option>
</select></label>
<div class="card" id="keyCard"><label>Klucz API openrouteservice<input id="orsKey" type="password" autocomplete="off"></label>
<p>Darmowy klucz: account.heigit.org. Wymaga internetu.</p></div>
<p id="testNote">Trasa i wysokości są symulowane. Ślad nie biegnie po drogach. Możesz użyć domyślnego startu lub wskazać inny na mapie.</p>
<div id="genMap"></div><p id="genLocation"></p><button id="genHere" type="button" class="secondary">📍 Moja pozycja</button>
<div class="card"><label>Rodzaj<select id="genType"><option value="loop">Pętla</option><option value="line">Odcinek w jedną stronę</option></select></label>
<label>Dystans (km)<input id="genKm" type="number" min="2" max="100" step="0.1" value="20"></label></div>
<button id="genGo" type="button" class="primary">Generuj</button><p id="genStatus" role="status"></p>`;
let genMap=null,genMark=null,genStart=null,requestController=null;
const localRoute=()=>DEMO&&$("genSource").value==="test";
$("sourceLabel").hidden=!DEMO;
$("genSource").value=DEMO?"test":"ors";
function setStart(lat,lon){
  genStart={lat,lon};
  $("genLocation").textContent="Start: "+lat.toFixed(5)+", "+lon.toFixed(5)+" • dotknij mapy, aby zmienić";
  if(genMap){
    genMark||=createDotMarker(genMap,genStart,"#167fc2",19);
    genMark.setLngLat(coordsOf(genStart));
  }
}
function sourceChanged(){
  $("keyCard").hidden=localRoute();$("testNote").hidden=!localRoute();$("genStatus").textContent="";
  if(localRoute()&&!genStart)setStart(49.92,18.77);
  if(!genStart)$("genLocation").textContent="Dotknij mapy, aby wybrać start.";
}
$("genSource").onchange=sourceChanged;
function openGenerator(){
  if(!DEMO)$("orsKey").value=pref("orsKey","");
  sourceChanged();genDlg.showModal();
  genMap=createMap("genMap",{center:genStart?coordsOf(genStart):[18.77,49.92]});
  genMap?.on("click",e=>setStart(e.lngLat.lat,e.lngLat.wrap().lng));
  if(genStart)setStart(genStart.lat,genStart.lon);
}
genDlg.addEventListener("close",()=>{
  requestController?.abort();genMap?.remove();genMap=genMark=null;
});
$("genHere").onclick=()=>{
  const fail=()=>$("genStatus").textContent="Brak dostępu do lokalizacji. Wskaż start na mapie.";
  if(!navigator.geolocation)return fail();
  navigator.geolocation.getCurrentPosition(p=>{
    if(!genDlg.open)return;
    setStart(p.coords.latitude,p.coords.longitude);genMap?.jumpTo({center:coordsOf(genStart),zoom:13});
  },fail,{timeout:10000});
};
function testRoute(start,metres,loop){
  // Krok ~20 m. Pętla zamyka się w tym samym punkcie i na tej samej wysokości.
  const n=Math.ceil(metres/20),radius=metres/(2*Math.PI),degree=Math.PI*6371000/180;
  const waves=Math.max(1,Math.round(metres/2200));
  const points=Array.from({length:n+1},(_,i)=>{
    const t=i/n,a=t*2*Math.PI;
    const east=loop?radius*(1-Math.cos(a)):metres*t*.6;
    const north=loop?radius*Math.sin(a):metres*t*.8;
    return {lat:start.lat+north/degree,lon:start.lon+east/(degree*Math.cos(start.lat*Math.PI/180)),
      ele:350+12*Math.sin(a*waves)+3*Math.sin(a*waves*2)};
  });
  if(loop)points[n]={...points[0]};
  return points;
}
async function roadRoute(start,km,loop,key,signal){
  const {lat,lon}=start,body={coordinates:[[lon,lat]],elevation:true};
  if(loop)body.options={round_trip:{length:km*1000,points:4,seed:Math.floor(Math.random()*1000)}};
  else{
    const a=Math.random()*2*Math.PI,d=km*.75/111.2;
    body.coordinates.push([lon+d*Math.sin(a)/Math.cos(lat*Math.PI/180),lat+d*Math.cos(a)]);
    body.radiuses=[1000,5000];
  }
  let res;
  try{
    res=await fetch("https://api.openrouteservice.org/v2/directions/cycling-road/geojson",{
      method:"POST",headers:{Authorization:key,"Content-Type":"application/json"},body:JSON.stringify(body),signal});
  }catch(e){
    if(signal.aborted)throw e;
    throw new Error("Brak połączenia z openrouteservice. Sprawdź sieć. Jeśli przeglądarka blokuje połączenie z pliku, użyj HTTPS lub localhost."+(DEMO?" Możesz też wybrać Test lokalny.":""));
  }
  const data=await res.json().catch(()=>null);
  if(!res.ok){
    if([401,403].includes(res.status))throw new Error("Sprawdź klucz i dostęp do openrouteservice (HTTP "+res.status+").");
    if(res.status===429)throw new Error("Przekroczony limit zapytań. Spróbuj później.");
    throw new Error(data?.error?.message||data?.message||"openrouteservice • HTTP "+res.status);
  }
  const coordinates=data?.features?.[0]?.geometry?.coordinates;
  if(!Array.isArray(coordinates))throw new Error("Brak trasy w odpowiedzi openrouteservice.");
  return coordinates.map(c=>({lon:c?.[0],lat:c?.[1],ele:c?.[2]}));
}
$("genGo").onclick=async()=>{
  const key=$("orsKey").value.trim(),km=Number($("genKm").value),loop=$("genType").value==="loop";
  const status=$("genStatus"),test=localRoute(),start=genStart;
  if(!start||!(km>=2&&km<=100)||(!test&&!key)){
    status.textContent=test?"Wybierz dystans 2–100 km.":"Podaj klucz, start i dystans 2–100 km.";return;
  }
  if(!await mayLeave())return;
  const controller=requestController=new AbortController();
  const timer=setTimeout(()=>controller.abort(),30000);
  status.textContent="Wyznaczam trasę…";$("genGo").disabled=true;
  try{
    const points=test?testRoute(start,km*1000,loop):await roadRoute(start,km,loop,key,controller.signal);
    if(!genDlg.open||controller.signal.aborted)return;
    if(points.length<2||points.some(p=>![p.lon,p.lat,p.ele].every(Number.isFinite)||Math.abs(p.lat)>85||Math.abs(p.lon)>180))
      throw new Error("Niepełne współrzędne lub wysokości. Wybierz inny start.");
    const totalM=points.reduce((d,p,i)=>i?d+haversine(points[i-1],p):0,0);
    if(!(totalM>0))throw new Error("Trasa ma zerową długość.");
    if(!DEMO)try{preferences.setItem("orsKey",key);}catch(e){}
    const id=String(Date.now()),name=(test?"DEMO • ":"")+(loop?"Pętla ":"Odcinek ")+fmtKm(totalM)+" • "+new Date().toLocaleDateString("pl-PL");
    const route={id,name,points,totalM,elevationSource:test?"symulacja lokalna":"openrouteservice",savedAt:Date.now()};
    if(state.db){
      await dbRequest("readwrite",s=>s.put(route));
      if(!genDlg.open)return;
      await refreshSavedRoutes(id);
    }else $("savedRoutes").value="";
    selectRoute(route);status.textContent="";
    genDlg.close();routesDlg.close();openRoute();
  }catch(e){
    if(genDlg.open)status.textContent=controller.signal.aborted?"Upłynął czas oczekiwania na trasę.":e.message;
  }finally{clearTimeout(timer);requestController=null;$("genGo").disabled=false;}
};

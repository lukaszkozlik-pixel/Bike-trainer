/* ELITE TRAIN — generator tras (openrouteservice); klucz zostaje tylko na telefonie */
const genDlg=sheet("genDlg","Generuj trasę");
genDlg.lastElementChild.innerHTML=`<div class="card"><label>Klucz API openrouteservice<input id="orsKey" type="password" autocomplete="off"></label><p>Darmowy klucz: account.heigit.org</p></div>
<div id="genMap"></div><p>Dotknij mapy, aby wybrać start.</p><button id="genHere" type="button" class="secondary">📍 Moja pozycja</button>
<div class="card"><label>Rodzaj<select id="genType"><option value="loop">Pętla</option><option value="line">Odcinek w jedną stronę</option></select></label><label>Dystans (km)<input id="genKm" type="number" min="2" max="100" value="20"></label></div>
<button id="genGo" type="button" class="primary">Generuj</button><p id="genStatus" role="status"></p>`;
let genMap=null,genMark=null,genStart=null;
function setStart(lat,lon){genStart=[lat,lon];if(genMap){genMark||=L.circleMarker(genStart,{radius:9}).addTo(genMap);genMark.setLatLng(genStart);}}
function openGenerator(){
  $("orsKey").value=localStorage.getItem("orsKey")||"";genDlg.showModal();
  if(!genMap&&window.L){genMap=L.map("genMap").setView(genStart||[49.92,18.77],11);setBaseLayer(genMap);genMap.on("click",e=>setStart(e.latlng.lat,e.latlng.lng));}
  setTimeout(()=>genMap?.invalidateSize(),100);
}
$("genHere").onclick=()=>navigator.geolocation.getCurrentPosition(p=>{setStart(p.coords.latitude,p.coords.longitude);genMap?.setView(genStart,13);},()=>$("genStatus").textContent="Brak dostępu do lokalizacji.");
$("genGo").onclick=async()=>{
  const key=$("orsKey").value.trim(),km=Number($("genKm").value),loop=$("genType").value==="loop",status=$("genStatus");
  if(!key||!genStart||!(km>=2&&km<=100)){status.textContent="Podaj klucz, start i dystans 2–100 km.";return;}
  if(!await mayLeave())return;
  localStorage.setItem("orsKey",key);status.textContent="Wyznaczam trasę…";$("genGo").disabled=true;
  try{
    const [lat,lon]=genStart,body={coordinates:[[lon,lat]],elevation:true};
    if(loop)body.options={round_trip:{length:km*1000,points:4,seed:Math.floor(Math.random()*1000)}};
    else{const a=Math.random()*2*Math.PI,d=km*.75/111.2;body.coordinates.push([lon+d*Math.sin(a)/Math.cos(lat*Math.PI/180),lat+d*Math.cos(a)]);body.radiuses=[1000,5000];}
    const res=await fetch("https://api.openrouteservice.org/v2/directions/cycling-road/geojson",{method:"POST",headers:{Authorization:key,"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error?.message||data.error||("HTTP "+res.status));
    const f=data.features[0],points=f.geometry.coordinates.map(c=>({lat:c[1],lon:c[0],ele:c[2]}));
    if(!points.every(p=>Number.isFinite(p.ele)))throw new Error("brak wysokości w odpowiedzi");
    const id=String(Date.now()),total=f.properties.summary.distance;
    await dbRequest("readwrite",s=>s.put({id,name:`${loop?"Pętla":"Odcinek"} ${Math.round(total/1000)} km ${new Date().toLocaleDateString("pl-PL")}`,points,totalM:total,elevationSource:"openrouteservice",savedAt:Date.now()}));
    await loadSavedRoute(id);status.textContent="";genDlg.close();routesDlg.close();openRoute();
  }catch(e){status.textContent="Nie udało się: "+e.message;}
  $("genGo").disabled=false;
};

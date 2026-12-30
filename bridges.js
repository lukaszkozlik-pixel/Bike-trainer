/* Profil drogi na moście. Nigdy nie zastępuj rzeczywistego łuku arbitralną wysokością. */
function isBridgeTag(tag){
  return typeof tag==="string"&&!!tag&&!["no","false","0","abandoned","construction"].includes(tag);
}
function bridgeProfile(points,d,flags,fromTerrain=false){
  const corrected=points.slice();let count=0,found=0;
  // Flaga i opisuje odcinek i-1 → i. Potrzebne są oba dojazdy.
  for(let i=1;i<points.length;){
    if(!flags[i]){i++;continue;}
    const start=i-1;
    while(i<points.length&&flags[i])i++;
    const end=i-1;
    found++;
    if(start===0||end===points.length-1||d[end]-d[start]<15)continue;
    const a=start-1,b=end+1,len=d[b]-d[a];
    if(len>3000||d[start]-d[a]>100||d[b]-d[end]>100)continue;
    const x=points[a].ele,y=points[b].ele;
    if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(y-x)>.12*len)continue;
    let low=Infinity,high=-Infinity,error=0;
    const height=k=>x+(y-x)*(d[k]-d[a])/len;
    for(let k=start;k<=end;k++){
      const z=points[k].ele;
      low=Math.min(low,z);high=Math.max(high,z);error=Math.max(error,Math.abs(height(k)-z));
    }
    // Dla GPX z pomiarami poprawiamy tylko płaskie odcinki lub zapadnięcia do poziomu wody.
    if(error<.4||(!fromTerrain&&high-low>1&&low>=Math.min(x,y)-2))continue;
    for(let k=start;k<=end;k++)corrected[k]={...points[k],ele:height(k)};
    count++;
  }
  return {points:corrected,count,found};
}
function bridgeFlags(points,ways){
  const cos=Math.cos(points[0].lat*Math.PI/180),xy=p=>[p.lon*cos*111200,p.lat*111200],grid=new Map();
  for(const way of ways)for(let i=1;i<way.length;i++){
    const [x,y]=xy(way[i-1]),[u,v]=xy(way[i]),dx=u-x,dy=v-y,l=Math.hypot(dx,dy);
    if(!(l>.1&&l<6000))continue;
    const n=Math.ceil(l/30),edge={x,y,dx,dy,l};let last;
    for(let k=0;k<=n;k++){
      const cell=Math.floor((x+dx*k/n)/50)+","+Math.floor((y+dy*k/n)/50);
      if(last===cell)continue;
      if(!grid.has(cell))grid.set(cell,[]);grid.get(cell).push(edge);last=cell;
    }
  }
  return points.map((p,i)=>{
    if(!i)return false;
    const [x,y]=xy(p),[a,b]=xy(points[i-1]),u=x-a,v=y-b,len=Math.hypot(u,v);
    if(!len||len>100)return false;
    const mx=(x+a)/2,my=(y+b)/2,cx=Math.floor(mx/50),cy=Math.floor(my/50);
    for(let j=cx-1;j<=cx+1;j++)for(let k=cy-1;k<=cy+1;k++){
      for(const e of grid.get(j+","+k)||[]){
        if(Math.abs(u*e.dy-v*e.dx)>.34*len*e.l)continue;
        const dx=mx-e.x,dy=my-e.y,t=(dx*e.dx+dy*e.dy)/(e.l*e.l);
        if(t>=-.01&&t<=1.01&&Math.hypot(dx-e.dx*t,dy-e.dy*t)<=9)return true;
      }
    }
    return false;
  });
}
async function bridgeWays(points,signal,progress){
  const features=routePacks.get(points)?.data?.features;
  if(features?.some(f=>typeof f.properties.bridge==="boolean"))
    return features.filter(f=>f.properties.bridge===true).map(f=>f.geometry.coordinates.map(([lon,lat])=>({lon,lat})));
  if(!navigator.onLine||!showTiles||mapOptions.source==="local")throw Error("Przygotuj ponownie mapę offline z oznaczeniami mostów lub użyj mapy online.");
  const parts=mapPieces(corridor(points)),ways=new Map();
  for(const [i,part] of parts.entries()){
    progress("Sprawdzam mosty · "+(i+1)+" / "+parts.length);
    const line=part.map(p=>p.lat.toFixed(5)+","+p.lon.toFixed(5)).join(",");
    const query='[out:json][timeout:25];way["highway"]["bridge"](around:25,'+line+');out geom;';
    const response=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data:query}),signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
    if(!response.ok)throw Error();
    const data=await response.json();
    if(data.remark||!Array.isArray(data.elements))throw Error();
    for(const w of data.elements)if(isBridgeTag(w.tags?.bridge)&&w.geometry?.length)ways.set(w.id,w.geometry);
  }
  return [...ways.values()];
}
function bridgePanel(points,source,apply){
  const panel=document.createElement("details");
  panel.id="bridgePanel";
  panel.innerHTML='<summary>Profil mostów</summary><p>Oszacuj wysokość jezdni z dojazdów po obu stronach mostu. Zmiana dotyczy tej jazdy. Plik GPX i teren 3D pozostaną bez zmian.</p><small>Bez oznaczeń w pakiecie offline sprawdzenie online wyśle fragmenty trasy do Overpass API.</small><button class="secondary">Sprawdź mosty</button><p role="status"></p>';
  $("routeControls").after(panel);
  const btn=panel.querySelector("button"),status=panel.lastChild;
  let job=null,changed=false;
  routeDlg.addEventListener("close",()=>job?.abort(),{once:true});
  btn.onclick=async()=>{
    if(job){job.abort();return;}
    if(changed){
      apply(points);changed=false;btn.textContent="Sprawdź mosty";status.textContent="Przywrócono profil z pliku.";return;
    }
    job=new AbortController();btn.textContent="Anuluj";status.textContent="Sprawdzam…";
    try{
      const ways=await bridgeWays(points,job.signal,t=>status.textContent=t);
      if(!routeDlg.open||!panel.isConnected||job.signal.aborted)return;
      const result=bridgeProfile(points,stateDirectionDistances(points),bridgeFlags(points,ways),source.includes("model terenu"));
      if(result.count){
        apply(result.points);changed=true;status.textContent="Skorygowane odcinki: "+result.count+". Sprawdź profil trasy.";
      }else status.textContent=result.found?"Brak podstaw do korekty. Zachowano oryginalny profil.":"Nie znaleziono pasujących mostów.";
    }catch(e){status.textContent=job.signal.aborted?"Anulowano.":e.message?.startsWith("Przygotuj")?e.message:"Nie udało się sprawdzić mostów. Profil pozostał bez zmian.";}
    finally{job=null;btn.textContent=changed?"Przywróć profil GPX":"Sprawdź mosty";}
  };
}
function stateDirectionDistances(points){const route={points};buildDistances(route);return route.distances;}

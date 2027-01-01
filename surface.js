/* Warunki toczenia z tagów OSM. Dla dróg bez opisu zachowujemy
   nawierzchnię ręczną. Nie zmieniamy profilu wysokości GPX. */
const surfaceData={
  road:{label:"Asfalt",crr:.004},rough:{label:"Nierówny asfalt",crr:.007},
  dirt:{label:"Szuter",crr:.013},stones:{label:"Bruk",crr:.017},soft:{label:"Grunt",crr:.022}
};
function surfaceType(tag){
  if(["asphalt","paved","concrete","concrete:plates","concrete:lanes"].includes(tag))return "road";
  if(["paving_stones","compacted","chipseal"].includes(tag))return "rough";
  if(["gravel","fine_gravel","pebblestone","unpaved"].includes(tag))return "dirt";
  if(["cobblestone","sett","unhewn_cobblestone"].includes(tag))return "stones";
  if(["sand","grass","dirt","earth","mud","ground","woodchips"].includes(tag))return "soft";
  return null;
}
let surfaceSession=null;
function prepareSurface(){
  const points=state.points,pack=routePacks.get(points);
  if(!drive.enabled||!drive.auto||state.free||state.roam||points.length<2){
    surfaceSession?.job?.abort();surfaceSession=null;return;
  }
  if(surfaceSession?.points===points&&surfaceSession.pack===pack)return;
  surfaceSession?.job?.abort();
  const s=surfaceSession={points,pack,cos:Math.cos(points[0].lat*Math.PI/180),grid:new Map(),done:new Set(),job:null};
  // Indeks tylko z dróg w pobliżu śladu. Jeden klucz odpowiada polu 40 m.
  if(pack)for(const f of pack.data.features){
    if(f.properties.type==="road")addSurfaceWay(s,f.geometry.coordinates,f.properties.surface);
  }
  s.local=s.grid.size>0;
}
function addSurfaceWay(s,coords,tag){
  const kind=surfaceType(tag);
  if(!kind)return;
  for(let i=1;i<coords.length;i++){
    const [lon,lat]=coords[i-1],[lng2,lat2]=coords[i];
    const x=lon*111200*s.cos,y=lat*111200,dx=(lng2-lon)*111200*s.cos,dy=(lat2-lat)*111200;
    const length=Math.hypot(dx,dy);
    if(!(length>.2&&length<10000))continue;
    const edge={x,y,dx,dy,length,kind};
    const count=Math.ceil(length/20);
    let last;
    for(let k=0;k<=count;k++){
      const id=Math.floor((x+dx*k/count)/40)+","+Math.floor((y+dy*k/count)/40);
      if(id===last)continue;
      if(!s.grid.has(id))s.grid.set(id,[]);
      s.grid.get(id).push(edge);last=id;
    }
  }
}
async function requestSurface(s,index){
  if(s.job||s.local||s.done.has(index)||!navigator.onLine||!showTiles||mapOptions.source==="local"||s.failed)return;
  const job=s.job=new AbortController();
  try{
    const a=index*10000,b=Math.min(state.totalM,a+10100),coords=[];
    for(let d=a;d<b+100;d+=100){
      const p=pointAt(Math.min(d,b));coords.push(p.lat.toFixed(5)+","+p.lon.toFixed(5));
    }
    const query='[out:json][timeout:20];way["highway"]["surface"](around:70,'+coords.join(",")+');out geom;';
    const res=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data:query}),signal:AbortSignal.any([job.signal,AbortSignal.timeout(25000)])});
    if(!res.ok)throw Error();
    const data=await res.json();
    if(data.remark||!Array.isArray(data.elements))throw Error();
    if(s!==surfaceSession||job.signal.aborted)return;
    for(const w of data.elements)if(w.geometry?.length)addSurfaceWay(s,w.geometry.map(p=>[p.lon,p.lat]),w.tags?.surface);
    s.done.add(index);
  }catch(e){if(!job.signal.aborted){s.failed=true;console.warn("Nawierzchnia OSM",e.message);}}
  finally{s.job=null;}
}
function currentSurface(d,request=true){
  if(!drive.auto||!drive.enabled||state.free)return null;
  if(state.roam){
    const i=Math.min(state.points.length-1,lowerBound(state.distances,d+.1));
    return surfaceType(state.points[i]?.surface);
  }
  const s=surfaceSession;
  if(!s||s.points!==state.points)return null;
  const index=Math.floor(d/10000);
  if(request&&!s.done.has(index))requestSurface(s,index);
  else if(request&&d%10000>9600&&state.totalM>(index+1)*10000)requestSurface(s,index+1);
  if(!s.grid.size)return null;
  const p=pointAt(d),a=pointAt(Math.max(0,d-7)),b=pointAt(Math.min(state.totalM,d+7));
  const x=p.lon*111200*s.cos,y=p.lat*111200,u=(b.lon-a.lon)*s.cos,v=b.lat-a.lat;
  let kind=null,best=18;
  for(let i=Math.floor(x/40)-1;i<=Math.floor(x/40)+1;i++)for(let j=Math.floor(y/40)-1;j<=Math.floor(y/40)+1;j++){
    const edges=s.grid.get(i+","+j);if(!edges)continue;
    for(const e of edges){
      const dx=x-e.x,dy=y-e.y,t=Math.max(0,Math.min(1,(dx*e.dx+dy*e.dy)/(e.length**2)));
      const angle=Math.abs(u*e.dy-v*e.dx)/(e.length*Math.hypot(u,v)||1);
      const score=Math.hypot(dx-e.dx*t,dy-e.dy*t)+angle*20;
      if(score<best){best=score;kind=e.kind;}
    }
  }
  return kind;
}
function roadParams(d){
  const kind=currentSurface(d);
  return kind?{...drive,crr:surfaceData[kind].crr}:drive;
}
function surfaceCaption(d){
  const kind=currentSurface(d);
  return surfaceData[kind||drive.surface].label+(kind?" · OSM":drive.auto&&surfaceSession?.job?" · szukam":" · ręcznie");
}
window.addEventListener("online",()=>{if(surfaceSession)surfaceSession.failed=false;});
window.addEventListener("mapsettings",()=>{
  if(mapOptions.source==="local"||!showTiles||!navigator.onLine)surfaceSession?.job?.abort();
});

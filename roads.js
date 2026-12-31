/* Sieć dróg OSM. Identyfikatory węzłów odróżniają skrzyżowanie od wiaduktu. */
const roadKinds="cycleway|residential|living_street|unclassified|tertiary|secondary|primary|road|service|tertiary_link|secondary_link|primary_link|track|path";
const roadBearing=(a,b)=>(360+Math.atan2((b.lon-a.lon)*Math.cos(a.lat*Math.PI/180),b.lat-a.lat)*180/Math.PI)%360;
const turnAngle=(a,b)=>(b-a+540)%360-180;
const compass=a=>["N","NE","E","SE","S","SW","W","NW"][Math.round(a/45)%8];
const roadRadius=1500;
async function getRoads(center,signal){
  const q='[out:json][timeout:20];way["highway"~"^('+roadKinds+')$"](around:'+roadRadius+','+center.lat+','+center.lon+')->.w;.w out geom;rel(bw.w)["type"="restriction"];out body;';
  let data;
  try{
    const response=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data:q}),signal:AbortSignal.any([signal,AbortSignal.timeout(26000)])});
    if(!response.ok)throw Error();
    data=await response.json();
    if(data.remark||!Array.isArray(data.elements))throw Error();
  }catch(e){throw Error("Nie udało się pobrać sieci dróg. Sprawdź internet lub spróbuj ponownie za chwilę.");}
  return roadGraph(center,data.elements);
}
function roadGraph(center,elements){
  const nodes=new Map(),rules=new Map();
  for(const w of elements){
    const t=w.tags||{};
    if(w.type==="relation"){
      if(t.except?.split(";").includes("bicycle"))continue;
      const via=w.members.find(m=>m.role==="via"&&m.type==="node")?.ref;
      if(!via)continue;
      const rule=t["restriction:bicycle"]||t.restriction||"";
      if(!rules.has(via))rules.set(via,[]);
      rules.get(via).push({rule,from:w.members.filter(m=>m.role==="from").map(m=>m.ref),to:w.members.filter(m=>m.role==="to").map(m=>m.ref)});
      continue;
    }
    if(!w.geometry||!w.nodes||t.area==="yes"||["parking_aisle","driveway","drive-through"].includes(t.service))continue;
    if(["no","private","use_sidepath","dismount"].includes(t.bicycle||t.vehicle||t.access))continue;
    if(t.highway==="path"&&!["designated","yes","permissive"].includes(t.bicycle))continue;
    const one=t["oneway:bicycle"]??(t.cycleway?.startsWith("opposite")?"no":t.oneway??(t.junction==="roundabout"?"yes":"no"));
    const link=(a,b)=>{
      if(!a.out.some(e=>e.id===b.id))a.out.push({id:b.id,way:w.id,name:t.name||t.ref||"",kind:t.highway,bridge:isBridgeTag(t.bridge),surface:t.surface,angle:roadBearing(a,b)});
    };
    let prev=null;
    w.nodes.forEach((id,i)=>{
      const p=w.geometry[i];
      if(!p||![p.lat,p.lon].every(Number.isFinite)){prev=null;return;}
      if(!nodes.has(id))nodes.set(id,{id,lat:p.lat,lon:p.lon,out:[]});
      const n=nodes.get(id);
      if(prev&&prev!==n){
        if(one!=="-1")link(prev,n);
        if(!["yes","true","1"].includes(one))link(n,prev);
      }
      prev=n;
    });
  }
  return {nodes,center,rules};
}
function roadStart(graph,point){
  let best=250,match=null;
  const k=Math.cos(point.lat*Math.PI/180);
  for(const a of graph.nodes.values())for(const edge of a.out){
    const b=graph.nodes.get(edge.id),x=(b.lon-a.lon)*k,y=b.lat-a.lat;
    const f=Math.min(1,Math.max(0,((point.lon-a.lon)*k*x+(point.lat-a.lat)*y)/(x*x+y*y||1)));
    const p={lat:a.lat+f*y,lon:a.lon+f*(b.lon-a.lon)},d=haversine(point,p);
    if(d>=best)continue;
    const at=haversine(p,a)<3?a:haversine(p,b)<3?b:null;
    const options=at?at.out:[{...edge,from:a.id},...b.out.filter(e=>e.id===a.id).map(e=>({...e,from:b.id}))];
    if(!options.length)continue;
    best=d;match={point:at?{lat:at.lat,lon:at.lon,id:at.id}:p,options};
  }
  if(!match)throw Error("Brak dostępnej drogi w promieniu 250 m. Wskaż inny punkt.");
  return match;
}
function exits(graph,p){
  const node=graph.nodes.get(p.id);
  if(!node)throw Error("Brak połączenia z kolejnym odcinkiem drogi.");
  const rules=(graph.rules.get(p.id)||[]).filter(r=>r.from.includes(p.way));
  const outgoing=node.out.filter(e=>rules.every(r=>{
    if(r.rule==="no_u_turn")return e.id!==p.prev;
    return r.rule.startsWith("only_")?r.to.includes(e.way):!r.rule.startsWith("no_")||!r.to.includes(e.way);
  }));
  let options=outgoing.filter(e=>e.id!==p.prev);
  const back=!options.length;
  if(back){
    options=outgoing.filter(e=>e.id===p.prev);
    // Wirtualny powrót z końca ślepego odcinka jednokierunkowego.
    if(!node.out.length&&graph.nodes.has(p.prev))
      options=[{id:p.prev,way:p.way,name:p.name,angle:roadBearing(node,graph.nodes.get(p.prev))}];
  }
  const score=e=>(Math.abs(e.turn)<28?0:30)+Math.abs(e.turn)+(e.way===p.way||e.name&&e.name===p.name?0:6)+(e.kind==="service"?8:0);
  options=options.map(e=>({...e,turn:turnAngle(p.heading,e.angle)})).sort((a,b)=>a.turn-b.turn);
  const pick=options.slice().sort((a,b)=>score(a)-score(b))[0];
  return {options,back,pick};
}
// Jedna decyzja dla bliskich skrzyżowań. Każda opcja pamięta kolejne
// dozwolone krawędzie, również gdy trzeba przejechać krótki łącznik.
const junctionSpan=55;
const exitKey=e=>[e.id,...(e.trail||[])].join("/");
function groupedExits(graph,start,cross){
  if(cross.back||cross.options.length<2)return cross;
  const result=[];let visits=0;
  function collect(p,edge,meters,path,automatic,moves){
    const node=graph.nodes.get(edge.id),nextDist=node?meters+haversine(p,node):Infinity;
    const steps=path.concat(edge);
    if(node&&nextDist<=junctionSpan&&steps.length<24&&moves.length<4&&visits++<64&&
       haversine(node,graph.center)<=roadRadius-80&&node.id!==start.id&&!path.some(x=>x.id===node.id)){
      const next={lat:node.lat,lon:node.lon,id:node.id,prev:p.id,way:edge.way,heading:edge.angle,name:edge.name};
      const nextCross=exits(graph,next);
      if(!nextCross.back&&nextCross.pick){
        const branch=nextCross.options.length>1;
        for(const candidate of nextCross.options){
          collect(next,candidate,nextDist,steps,automatic&&candidate===nextCross.pick,branch?moves.concat({candidate,nextDist}):moves);
        }
        return;
      }
    }
    const first=steps[0];
    const option={...first,automatic};
    if(moves.length){
      option.trail=steps.slice(1).map(e=>e.id);
      const {candidate:last,nextDist:at}=moves[moves.length-1];
      option.exitName=last.name||first.name||compass(last.angle);
      option.exitTurn=last.turn;
      option.via=[first.turn,...moves.slice(0,-1).map(m=>m.candidate.turn)];option.after=Math.round(at);
    }
    result.push(option);
  }
  for(const edge of cross.options)collect(start,edge,0,[],edge===cross.pick,[]);
  if(!result.some(o=>o.trail))return cross;
  result.sort((a,b)=>(a.exitTurn??a.turn)-(b.exitTurn??b.turn));
  return {...cross,options:result,pick:result.find(o=>o.automatic),grouped:true};
}

// Budujemy odcinek tylko w obszarze, dla którego pobrano wszystkie rozgałęzienia.
function roadLeg(graph,first,chosen){
  const points=[first],junctions=[];
  let length=0,p=first,trail=[];
  while((length<850&&points.length<600)||trail.length){
    if(haversine(p,graph.center)>roadRadius-80)break;
    let edge=chosen;
    if(!edge){
      const single=exits(graph,p);
      if(trail.length){
        const id=trail.shift();edge=single.options.find(e=>e.id===id);
        if(!edge)trail=[];
      }
      if(!edge){
        const cross=groupedExits(graph,p,single);
        edge=cross.pick;
        if(!edge)break;
        if(cross.back||cross.options.length>1)junctions.push({...cross,index:points.length-1,chosen:edge.id,choiceKey:exitKey(edge)});
      }
    }
    if(edge.trail)trail=edge.trail.slice();
    chosen=null;
    const n=graph.nodes.get(edge.id);
    if(!n)throw Error("Nie znaleziono wybranej drogi.");
    const dist=haversine(p,n),parts=Math.max(1,Math.ceil(dist/50));
    for(let i=1;i<parts;i++)points.push({bridge:edge.bridge,surface:edge.surface,lat:p.lat+(n.lat-p.lat)*i/parts,lon:p.lon+(n.lon-p.lon)*i/parts});
    const next={id:n.id,bridge:edge.bridge,surface:edge.surface,lat:n.lat,lon:n.lon,prev:edge.from??p.id,heading:edge.angle,name:edge.name,way:edge.way};
    points.push(next);length+=dist;p=next;
  }
  if(length<0.1)throw Error("Brak dalszej drogi dostępnej dla roweru.");
  return {points,junctions};
}
async function roadHeights(leg,cache){
  buildDistances(leg);
  const {points,distances}=leg,idx=[0];
  // Próbkujemy oba dojazdy niezależnie od kroku modelu terenu.
  for(let i=1;i<points.length;i++){
    const approach=(!points[i+1]?.bridge&&points[i+2]?.bridge)||(points[i-1].bridge&&!points[i].bridge);
    if(approach||Number.isFinite(points[i].ele)||distances[i]-distances[idx.at(-1)]>=35||i===points.length-1)idx.push(i);
  }
  const key=p=>p.lat.toFixed(5)+","+p.lon.toFixed(5),missing=new Map();
  for(const i of idx)if(!Number.isFinite(points[i].ele)&&!cache.has(key(points[i])))missing.set(key(points[i]),points[i]);
  if(missing.size)await fetchElevations({points:[...missing.values()]});
  for(const [k,p] of missing)cache.set(k,p.ele);
  for(const i of idx)points[i].ele??=cache.get(key(points[i]));
  for(let j=1;j<idx.length;j++){
    const a=idx[j-1],b=idx[j];
    for(let i=a+1;i<b;i++)points[i].ele=points[a].ele+(points[b].ele-points[a].ele)*(distances[i]-distances[a])/(distances[b]-distances[a]||1);
  }
  if(points.some(p=>p.bridge)){
    const profile=bridgeProfile(points,distances,points.map(p=>p.bridge),true);
    if(profile.count)leg.points=profile.points;
  }
  return leg;
}

/* OSM: las może być pojedynczą drogą zamkniętą, relacją z polanami
   lub dużym obszarem, którego granica jest poza promieniem zapytania. */
function forestQuery(around,samples){
  const tags=['["natural"="wood"]','["landuse"="forest"]','["leisure"="park"]'];
  const locations=samples.map(p=>"is_in("+p.lat.toFixed(5)+","+p.lon.toFixed(5)+");").join("");
  const edges=tags.map(t=>'rel["type"="multipolygon"]'+t+around+';').join("");
  const enclosing=tags.map(t=>'way(pivot.woods)'+t+';rel(pivot.woods)'+t+';').join("");
  return {prefix:"("+locations+")->.woods;",extra:edges+enclosing};
}
function ringContains([x,y],ring){
  let inside=false;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
function forestRings(parts){
  const ends=new Map(),remaining=new Set(),rings=[];
  const key=p=>p[0]+","+p[1];
  for(const part of parts){
    const raw=part.geometry;
    if(!raw||raw.length<2||!raw.every(p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)))continue;
    const line=raw.map(p=>[+p.lon.toFixed(6),+p.lat.toFixed(6)]);
    remaining.add(line);
    for(const id of [key(line[0]),key(line.at(-1))]){
      if(!ends.has(id))ends.set(id,[]);
      ends.get(id).push(line);
    }
  }
  for(const line of remaining){
    remaining.delete(line);
    const start=key(line[0]);
    while(key(line.at(-1))!==start){
      const tail=key(line.at(-1)),next=ends.get(tail)?.find(p=>remaining.has(p));
      if(!next)break;
      remaining.delete(next);
      if(key(next[0])!==tail)next.reverse();
      for(let i=1;i<next.length;i++)line.push(next[i]);
    }
    if(line.length>=4&&key(line.at(-1))===start)rings.push(line);
  }
  return rings;
}
function mapFeatures(w){
  if(w.type!=="relation"){
    const f=vectorFeature(w);
    return f?[f]:[];
  }
  const t=w.tags||{};
  if(!Array.isArray(w.members)||!(t.natural==="wood"||t.landuse==="forest"||t.leisure==="park"))return [];
  const outer=forestRings(w.members.filter(p=>!p.role||p.role==="outer"));
  const holes=forestRings(w.members.filter(p=>p.role==="inner"));
  return outer.map(ring=>({type:"Feature",properties:{type:"green",trees:true},
    geometry:{type:"Polygon",coordinates:[ring,...holes.filter(h=>ringContains(h[0],ring))]}}));
}

// Duże lasy mają tysiące wierzchołków. Dla każdej szerokości geograficznej
// wystarczą krawędzie przecinające ten poziomy pas o wysokości około 22 m.
const forestBands=new WeakMap();
function inForestRing(x,y,ring){
  if(ring.length<64)return ringContains([x,y],ring);
  let rows=forestBands.get(ring);
  if(!rows){rows=new Map();forestBands.set(ring,rows);}
  const row=Math.floor(y*5000);
  let edges=rows.get(row);
  if(!edges){
    edges=[];
    for(let i=1;i<ring.length;i++){
      const lo=ring[i-1][1]*5000,hi=ring[i][1]*5000;
      if(Math.min(lo,hi)<row+1&&Math.max(lo,hi)>=row)edges.push(i);
    }
    rows.set(row,edges);
  }
  let inside=false;
  for(const i of edges){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}

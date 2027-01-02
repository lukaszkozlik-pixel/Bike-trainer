/* Bryły przecinające linię widzenia trafiają do półprzezroczystej warstwy.
   Jeden identyfikator łączy dach i ściany albo pień i koronę. */
function sceneryIndex(data){
  const groups=new Map();
  for(const f of data.features){
    const {object,top}=f.properties,ring=f.geometry.coordinates[0];
    let g=groups.get(object);
    if(!g){
      g={object,top,west:180,east:-180,south:90,north:-90,rings:[]};
      groups.set(object,g);
    }
    g.top=Math.max(g.top,top);
    if(g.rings.includes(ring))continue;
    g.rings.push(ring);
    for(const [x,y] of ring){
      g.west=Math.min(g.west,x);g.east=Math.max(g.east,x);
      g.south=Math.min(g.south,y);g.north=Math.max(g.north,y);
    }
  }
  return [...groups.values()];
}
// Pierwsze przecięcie od roweru (0) do kamery (1), także gdy oba punkty
// znajdują się wewnątrz tego samego obrysu.
function sightEntry(ring,x,y,u,v){
  let inside=false,first=Infinity;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i],dx=c-a,dy=d-b;
    if((b>y)!==(d>y)&&x<a+dx*(y-b)/dy)inside=!inside;
    const det=u*dy-v*dx;
    if(Math.abs(det)<1e-18)continue;
    const t=((a-x)*dy-(b-y)*dx)/det,k=((a-x)*v-(b-y)*u)/det;
    if(t>=0&&t<=1&&k>=0&&k<=1)first=Math.min(first,t);
  }
  return inside?0:first;
}
function sceneryBlockers(map,objects,position){
  const center=map.getCenter(),rad=Math.PI/180;
  const scale=111320*Math.cos(center.lat*rad),yaw=map.getBearing()*rad,p=map.getPitch()*rad;
  const metres=40075017*Math.cos(center.lat*rad)/(512*2**map.getZoom());
  const length=map.getContainer().clientHeight*.5*metres/Math.tan(map.getVerticalFieldOfView()*rad*.5);
  const x=center.lng-length*Math.sin(p)*Math.sin(yaw)/scale;
  const y=center.lat-length*Math.sin(p)*Math.cos(yaw)/111320;
  const terrain=map.getTerrain();
  const elevation=(x,y)=>terrain?map.queryTerrainElevation([x,y])||0:0;
  const cameraZ=length*Math.cos(p)+elevation(center.lng,center.lat);
  const riderZ=elevation(position.lng,position.lat);
  const margin=Math.max(.65,Math.min(3,metres*11)),mx=margin/scale,my=margin/111320;
  const west=Math.min(position.lng,x)-mx,east=Math.max(position.lng,x)+mx;
  const south=Math.min(position.lat,y)-my,north=Math.max(position.lat,y)+my;
  const ids=[];
  for(const g of objects){
    if(g.east<west||g.west>east||g.north<south||g.south>north)continue;
    // Krótki wachlarz uwzględnia szerokość sylwetki i samą kamerę.
    for(const offset of [0,1,-1]){
      const a=position.lng+offset*mx*Math.cos(yaw),b=position.lat-offset*my*Math.sin(yaw);
      let t=Infinity;
      for(const ring of g.rings)t=Math.min(t,sightEntry(ring,a,b,x-a,y-b));
      if(!Number.isFinite(t))continue;
      const ground=elevation(a+t*(x-a),b+t*(y-b));
      if(ground+g.top+.7>=riderZ+(cameraZ-riderZ)*t){ids.push(g.object);break;}
    }
  }
  return ids;
}
function watchScenery(map){
  let objects=[],last="",timer=null;
  function refresh(){
    timer=null;
    if(!objects.length||!sceneOptions.world||map.getPitch()<20||map.getZoom()<14||document.hidden)return;
    const position=state.positionMarker?.getLngLat();
    if(!position||map!==state.map)return;
    const ids=sceneryBlockers(map,objects,position),key=ids.join(",");
    if(key===last)return;
    last=key;map.hideDetails?.(ids);
    const hit=ids.length?["in",["get","object"],["literal",ids]]:false;
    const simple=["!",["has","solid"]];
    map.setFilter("scenery",ids.length?["all",simple,["!",hit]]:simple);
    map.setFilter("scenery-faded",hit);
  }
  function schedule(){
    if(!timer&&objects.length)timer=setTimeout(refresh,85);
  }
  map.on("move",schedule);map.on("idle",schedule);
  map.once("remove",()=>clearTimeout(timer));
  return data=>{
    objects=sceneryIndex(data);map.worldScenery?.(data);map.setDetailData?.(data);
    map.getSource("scenery").setData(data);
    last=null;
    schedule();
  };
}

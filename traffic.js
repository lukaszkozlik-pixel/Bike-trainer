/* Ruch lokalny, w metrach wzdłuż śladu. Jeden stan na aktywną mapę.
   Kroki poniżej 0,1 s pozwalają zachować odstępy przy wolnym renderowaniu. */
function tailPulse(time,seed=0){
  return !scenePrefs.blink||((time*(1.12+(seed%7)*.047)+seed*.371)%1)<.54;
}
function driveTraffic(fleet,d,total,time,start,bicycles){
  if(time<fleet.time||time-fleet.time>3||Math.abs(d-fleet.d)>55||!fleet.cars){
    fleet.cars=[];fleet.time=time;fleet.d=d;
    // Również przy starcie z początku GPX samochód może nadjechać od tyłu.
    for(const dir of [1,-1]){
      const lead=dir===1?-82:154;
      for(let j=-1;j<=1;j++){
        const at=d+lead+j*425;
        if(at>=d-195&&at<=d+455)fleet.cars.push(make(dir,at,j+2));
      }
    }
  }
  function make(dir,at,index){
    return {kind:"car",dir,at,index,v:dir>0?14:11,speed:dir>0?14:-11,side:dir*1.5,phase:0,passing:false};
  }
  const cars=fleet.cars;
  for(const dir of [1,-1]){
    const edge=dir>0?d-190:d+455;
    if(!cars.some(c=>c.dir===dir&&dir*(c.at-edge)<425)){
      const n=(fleet.serial||0)+1;fleet.serial=n;
      cars.push(make(dir,edge,n));
    }
  }
  const delta=time-fleet.time;
  if(delta>.001){
    const playerSpeed=Math.min(32,Math.max(0,(d-fleet.d)/delta));
    const steps=Math.ceil(delta/.08),dt=delta/steps;
    for(let i=1;i<=steps;i++){
      const left=(steps-i)*dt;
      const bikes=bicycles.map(b=>({at:b.at-b.speed*left,speed:b.speed,side:b.side}));
      bikes.push({at:d-(d-fleet.d)*left/delta,speed:playerSpeed,side:1.5});
      for(const car of cars){
        const {dir,at}=car,cruise=dir>0?14:11;
        const ahead=b=>dir*(b.at-at);
        const same=bikes.filter(b=>dir*b.speed>0||dir>0&&b.speed===0);
        const rider=same.filter(b=>ahead(b)>=0).sort((a,b)=>ahead(a)-ahead(b))[0];
        const gap=rider?ahead(rider):Infinity;
        const speed=rider?Math.abs(rider.speed):0;
        const obstacle=cars.filter(c=>c!==car&&ahead(c)>0&&(c.dir===dir||c.phase>.05)).sort((a,b)=>ahead(a)-ahead(b))[0];
        const room=obstacle?ahead(obstacle):Infinity;
        let target=cruise;
        if(!car.passing&&car.phase===0&&gap<32&&cruise-speed>1.3&&room>gap+28){
          // Zapas obejmuje rozpędzenie, całą grupę oraz powrót na pas.
          let need=0;
          for(const b of same.sort((a,b)=>ahead(a)-ahead(b))){
            if(ahead(b)<0||ahead(b)>Math.max(gap,need*(cruise-Math.abs(b.speed))+12))continue;
            need=Math.max(need,(ahead(b)+10)/Math.max(.5,cruise-Math.abs(b.speed))+3.3);
          }
          const conflict=[...cars,...bikes].some(b=>b!==car&&(b.dir||Math.sign(b.speed)||1)!==dir&&
            ahead(b)>-10&&ahead(b)<(cruise+(b.dir?14:Math.abs(b.speed)))*need+18);
          if(!conflict&&need<14)car.passing=true;
        }
        if(car.passing&&car.phase===1&&!same.some(b=>ahead(b)>-8&&ahead(b)<25&&Math.abs(b.speed)<cruise))car.passing=false;
        car.phase=Math.min(1,Math.max(0,car.phase+(car.passing?1:-1)*dt/1.35));
        const f=car.phase*car.phase*(3-2*car.phase);
        car.side=dir*(1.5-2.65*f);
        // Gdy szybszy kolarz dojeżdża do kolejki z tyłu, zostaw mu miejsce.
        for(const b of same){
          const gap=Math.abs(ahead(b));
          if(gap<14&&(ahead(b)<5||car.passing)){
            const share=Math.min(1,(14-gap)/9)*Math.min(1,Math.max(0,5-ahead(b)));
            car.side=dir*Math.min(dir*car.side,1.5+(dir*b.side-3.18)*share);
          }
        }
        if(!car.passing||car.phase<.86)target=Math.min(target,Math.max(0,speed+(gap-10)*.48));
        if(room<38)target=Math.min(target,Math.max(0,(obstacle.dir===dir?obstacle.v:0)+(room-12)*.55));
        car.v=Math.max(0,Math.min(car.v+dt*3.3,Math.max(car.v-dt*6,target)));
        let step=car.v*dt;
        if(car.phase<.85)step=Math.min(step,Math.max(0,gap-6));
        step=Math.min(step,Math.max(0,room-7));
        car.at+=dir*step;car.speed=dir*car.v;
      }
    }
    fleet.time=time;fleet.d=d;
  }
  fleet.cars=cars.filter(c=>c.at>d-230&&c.at<d+500);
  return fleet.cars.filter(c=>c.at>2&&c.at<total-2&&c.at>d-115&&c.at<d+300);
}

// Dzielimy łuk dopiero po wyprostowaniu drogi albo zmianie kierunku skrętu.
function routeWarnings(total,heading,elevation){
  const events=[];
  let bend=null,hill=null;
  function endBend(){
    if(bend&&Math.abs(bend.angle)>=25)
      events.push({at:Math.max(1,bend.from-22),turn:Math.sign(bend.angle)});
    bend=null;
  }
  function endHill(){
    if(hill&&hill.to-hill.from>=40){
      const grade=Math.round(100*(elevation(hill.to)-elevation(hill.from))/(hill.to-hill.from));
      if(Math.abs(grade)>=5)events.push({at:Math.max(1,hill.from-26),grade});
    }
    hill=null;
  }
  let prev=heading(0);
  for(let at=5;at<=total;at+=5){
    const angle=heading(at),change=(angle-prev+540)%360-180;prev=angle;
    if(Math.abs(change)>1){
      if(bend&&Math.sign(change)!==Math.sign(bend.angle))endBend();
      bend??={from:at-5,angle:0};
      bend.angle+=change;bend.to=at;
    }else if(bend&&at-bend.to>=25)endBend();
    const a=Math.max(0,at-15),b=Math.min(total,at+15);
    const x=elevation(a),y=elevation(b);
    const grade=Number.isFinite(x)&&Number.isFinite(y)?100*(y-x)/(b-a):0;
    if(Math.abs(grade)>=4.5){
      if(hill&&Math.sign(grade)!==hill.sign)endHill();
      hill??={from:at-5,sign:Math.sign(grade)};
      hill.to=at;
    }else if(hill&&at-hill.to>=30)endHill();
  }
  endBend();endHill();
  const placed=[];
  for(const item of events.sort((a,b)=>a.at-b.at)){
    if(placed.length&&item.at-placed.at(-1).at<8){
      if(item.turn&&placed.at(-1).turn===item.turn)continue;
      item.at=placed.at(-1).at+8;
    }
    if(item.at<total)placed.push(item);
  }
  return placed;
}
const warningCache=new WeakMap();
function rideWarnings(){
  const pts=state.points;
  if(!warningCache.has(pts))warningCache.set(pts,routeWarnings(state.totalM,d=>bikeHeading(d,6),elevationAt));
  return warningCache.get(pts);
}

// Krzewy przy nawrocie mogą wypaść na innym odcinku tej samej drogi.
function clearOfRoad(segments,x,y,margin){
  const r=margin*margin;
  return !segments.some(([a,b,u,v])=>{
    const f=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
    return (x-a-u*f)**2+(y-b-v*f)**2<r;
  });
}
function localRoads(points,lon,lat,radius,other=[]){
  const scale=111320*Math.cos(lat*Math.PI/180),roads=[];
  function segment(x,y,u,v){
    if(Math.min(x,u)>radius||Math.max(x,u)<-radius||Math.min(y,v)>radius||Math.max(y,v)<-radius)return;
    roads.push([x,y,u-x,v-y]);
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    segment((a.lon-lon)*scale,(a.lat-lat)*111320,(b.lon-lon)*scale,(b.lat-lat)*111320);
  }
  for(const f of other){
    if(f.properties.type!=="road"||f.geometry.type!=="LineString")continue;
    const line=f.geometry.coordinates;
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1],[u,v]=line[i];
      segment((x-lon)*scale,(y-lat)*111320,(u-lon)*scale,(v-lat)*111320);
    }
  }
  return roads;
}

// Syntetyczny, cichy silnik. Kontekst uruchamiamy tylko po geście użytkownika.
let engineAudio=null;
function enableRoadAudio(){
  if(!scenePrefs.motor||typeof AudioContext==="undefined")return;
  try{
    if(!engineAudio){
      const ctx=new AudioContext(),volume=ctx.createGain(),tone=ctx.createOscillator();
      tone.type="triangle";tone.frequency.value=88;volume.gain.value=0;
      tone.connect(volume).connect(ctx.destination);tone.start();
      engineAudio={ctx,volume,tone};
    }
    if(engineAudio.ctx.state==="suspended")engineAudio.ctx.resume().catch(()=>{});
  }catch{}
}
document.addEventListener("click",enableRoadAudio);
function roadAudio(map,vehicles=[],d=0){
  if(!engineAudio)return;
  const {ctx,volume,tone}=engineAudio,t=ctx.currentTime;
  const car=scenePrefs.motor&&scenePrefs.cars&&state.running&&!map.rideHidden&&!document.hidden&&
    vehicles.find(v=>v.kind==="car"&&v.dir===1&&v.at<d&&v.at>d-45&&v.v>1);
  const gain=car?.055*(1-(d-car.at)/45):0;
  volume.gain.cancelScheduledValues(t);
  volume.gain.setTargetAtTime(gain,t,.12);
  if(car){
    tone.frequency.setTargetAtTime(54+car.v*3,t,.14);
    volume.gain.setTargetAtTime(0,t+.4,.12);
  }
}

// Liczymy zdarzenia renderowania mapy zamiast częstotliwości zegara aplikacji.
function monitorRideMap(map){
  const el=map.getContainer(),badge=document.createElement("output");
  badge.className="map-fps";badge.hidden=true;el.append(badge);
  let count=0,last=performance.now(),intersects=true;
  const visible=()=>!document.hidden&&intersects&&!menuDlg.open&&document.body.classList.contains("ride-mode");
  function reset(){
    count=0;last=performance.now();badge.hidden=!scenePrefs.meter||!visible();
    badge.textContent="— FPS";
    if(!scenePrefs.motor||!scenePrefs.cars)roadAudio(map);
  }
  function rendered(){
    if(!scenePrefs.meter||map.rideHidden)return;
    const now=performance.now();count++;
    if(now-last>=1000){
      badge.textContent=Math.round(1000*count/(now-last))+" FPS";
      count=0;last=now;
    }
  }
  function sync(){
    const hidden=!visible();
    if(map.rideHidden===hidden)return;
    map.rideHidden=hidden;
    if(hidden){map.stopFrames?.();roadAudio(map);}
    else{map.startFrames?.();map.refreshScene?.();map.triggerRepaint();}
    reset();
  }
  const watched=new MutationObserver(sync);
  watched.observe(menuDlg,{attributes:true,attributeFilter:["open"]});
  watched.observe(document.body,{attributes:true,attributeFilter:["class"]});
  const observer=new IntersectionObserver(entries=>{intersects=entries.at(-1).isIntersecting;sync();});
  observer.observe(el);
  document.addEventListener("visibilitychange",sync);map.on("render",rendered);
  map.resetMeter=reset;
  map.once("remove",()=>{
    observer.disconnect();watched.disconnect();map.off("render",rendered);roadAudio(map);
    document.removeEventListener("visibilitychange",sync);badge.remove();delete map.resetMeter;
  });
  sync();
}

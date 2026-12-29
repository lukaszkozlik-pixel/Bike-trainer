/* ELITE TRAIN — obrazek PNG z podsumowania */
/* --- Obrazek 1080×1920 --- */
function tile(url){return new Promise(ok=>{const i=new Image();i.crossOrigin="anonymous";i.onload=()=>ok(i);i.onerror=()=>ok(null);setTimeout(()=>ok(null),6000);i.src=url;});}
async function drawMapImage(x,W,H){
  const P=state.points,merc=(p,z)=>{const n=256*2**z,s=Math.sin(p.lat*Math.PI/180);return [(p.lon+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n];};
  let z=17,xs,ys;
  for(;;z--){const m=P.map(p=>merc(p,z));xs=m.map(a=>a[0]);ys=m.map(a=>a[1]);var x0=xs.reduce((a,b)=>Math.min(a,b)),x1=xs.reduce((a,b)=>Math.max(a,b)),y0=ys.reduce((a,b)=>Math.min(a,b)),y1=ys.reduce((a,b)=>Math.max(a,b));if(z<=2||(x1-x0<W-100&&y1-y0<H-100))break;}
  const ox=(x0+x1-W)/2,oy=(y0+y1-H)/2,jobs=[];
  x.save();x.beginPath();x.rect(0,0,W,H);x.clip(); // kafle nie mogą wyjść pod tytuł
  const local=routePacks.get(P);
  if(local){
    x.fillStyle="#e6ebdb";x.fillRect(0,0,W,H);
    const fills={green:"#a9d2ac",town:"#e9e3da",water:"#8fc9e7"};
    for(const kind of ["town","green","water","stream","road"]){
      for(const f of local.data.features){
        if(f.properties.type!==kind)continue;
        const ring=!!fills[kind],pts=ring?f.geometry.coordinates[0]:f.geometry.coordinates;
        x.beginPath();
        for(const [lon,lat] of pts){const [u,v]=merc({lon,lat},z);x.lineTo(u-ox,v-oy);}
        if(ring){x.fillStyle=fills[kind];x.fill();}
        else{x.strokeStyle=kind==="stream"?"#6eb6df":f.properties.rank===3?"#ffd188":"#ffffff";x.lineWidth=f.properties.rank||2;x.stroke();}
      }
    }
  }
  if(allowRaster({pack:local,roadMode:state.roam}))for(let i=Math.floor(ox/256);i*256<ox+W;i++)for(let j=Math.floor(oy/256);j*256<oy+H;j++)jobs.push(tile(`https://tile.openstreetmap.org/${z}/${i}/${j}.png`).then(im=>im&&x.drawImage(im,i*256-ox,j*256-oy)));
  await Promise.all(jobs);
  const line=(a,b,color,width)=>{const A=merc(a,z),B=merc(b,z);x.strokeStyle=color;x.lineWidth=width;x.lineCap="round";x.beginPath();x.moveTo(A[0]-ox,A[1]-oy);x.lineTo(B[0]-ox,B[1]-oy);x.stroke();};
  if(mapOptions.bands)for(const f of gradeBands(P).slice().reverse()){
    x.strokeStyle=f.properties.color;x.lineWidth=24;x.lineJoin="round";x.beginPath();
    for(const [lon,lat] of f.geometry.coordinates){
      const [u,v]=merc({lon,lat},z);x.lineTo(u-ox,v-oy);
    }
    x.stroke();
  }
  for(let i=1;i<P.length;i++)line(P[i-1],P[i],"#26344a",10);
  for(let i=1;i<state.rec.length;i++)if(state.rec[i].lat!=null&&state.rec[i-1].lat!=null&&state.rec[i].lap===state.rec[i-1].lap)line(state.rec[i-1],state.rec[i],currentPowerZone(state.rec[i].power)?.color||"#7f8ea3",8);
  x.restore();
}
async function downloadPNG(){
  const btn=$("pngBtn");btn.disabled=true;btn.textContent="Tworzę obrazek…";
  try{
    const c=document.createElement("canvas");c.width=1080;c.height=1920;const x=c.getContext("2d"),s=rideStats();
    x.fillStyle="#050c1d";x.fillRect(0,0,1080,1920);
    if(state.points.length)await drawMapImage(x,1080,640);else drawPerformanceChartImage(x);
    const text=(t,px,py,size=28,color="#fff",bold=true)=>{x.font=`${bold?"bold ":""}${size}px system-ui`;x.fillStyle=color;x.fillText(t,px,py);};
    x.fillStyle="#050c1dcc";x.fillRect(0,610,1080,30);if((showTiles||routePacks.has(state.points))&&state.points.length)text("© OpenStreetMap contributors",735,633,20);
    let title=rideTitle(),size=52;
    const fits=()=>{x.font=`bold ${size}px system-ui`;return x.measureText(title).width<=980;};
    while(!fits()&&size>34)size-=2;
    while(!fits()&&title.length>2)title=title.slice(0,-2)+"…";
    text(title,50,705,size);
    text(`ELITE TRAIN • ${new Date(state.rec[0].ts).toLocaleDateString("pl-PL",{dateStyle:"long"})}`,50,748,26,"#cff412");
    const n=(v,d=0)=>v==null?"—":v.toFixed(d).replace(".",",");
    [[n(s.dist/1000,1)+" km","Dystans"],[formatTime(s.time),"Czas"],[n(s.speed*3.6,1)+" km/h","Śr. prędkość"],[n(s.power)+" W","Śr. moc"],[n(s.maxPower)+" W","Maks. moc"],[n(s.hr)+" bpm","Śr. tętno"],[n(s.cad)+" rpm","Kadencja"],[n(s.ascent)+" m","Przewyższenie"]].forEach(([v,l],i)=>{const px=50+i%4*255,py=835+Math.floor(i/4)*105;text(v,px,py,42);text(l,px,py+34,22,"#9aabb8",false);});
    text("Spalone kalorie (szac.)   "+kcalText(s.kcal),50,1040,28,"#98ebc4");
    text("Przebieg jazdy",50,1080);const offscreen=(height,draw)=>{const el=document.createElement("canvas");el.style.cssText=`position:fixed;left:-9999px;top:0;width:490px;height:${height}px`;document.body.append(el);draw(el);el.remove();return el;};
    x.drawImage(offscreen(150,el=>drawPerformanceChart(el)),50,1090,980,300);
    text("Czas w strefach mocy",50,1440);
    const sec=POWER_ZONES.map(z=>state.rec.filter(p=>currentPowerZone(p.power)===z).length),total=sec.reduce((a,b)=>a+b,0)||1;
    let px=50;POWER_ZONES.forEach((z,i)=>{const w=sec[i]/total*980;x.fillStyle=z.color;x.fillRect(px,1460,w,40);px+=w;text(`${z.name} ${formatTime(sec[i])}`,50+i%4*255,1545+Math.floor(i/4)*38,24,z.color);});
    if(state.points.length){text("Profil trasy",50,1650);x.drawImage(offscreen(100,el=>drawSummaryProfile((state.startM||0)+s.dist,el)),50,1670,980,200);}
    const blob=await new Promise(ok=>c.toBlob(ok,"image/png")),a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download=fileName("png");a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }catch(e){console.warn(e);alert("Nie udało się utworzyć obrazka: "+e.message);}
  btn.disabled=false;btn.textContent="Pobierz obrazek";
}

function drawPerformanceChartImage(ctx){
  const values=state.rec.map(s=>s.power||0),peak=values.reduce((a,b)=>Math.max(a,b),1);
  ctx.fillStyle="#101e30";ctx.fillRect(0,0,1080,640);
  ctx.font="bold 36px system-ui";ctx.fillStyle="#98ebc4";ctx.fillText("ROWER  /  TRENING STACJONARNY",50,90);
  const w=980/values.length;
  values.forEach((v,i)=>{const h=430*v/peak;ctx.fillStyle=currentPowerZone(v)?.color||"#83ddba";ctx.fillRect(50+w*i,570-h,Math.max(1,w),h);});
}

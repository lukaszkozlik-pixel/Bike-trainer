/* Przenoszenie przygotowanego pasa mapy między instalacjami. Plik wysokości
   zawiera metadane w pierwszej linii oraz kolejne oryginalne obrazy PNG. */
(()=>{
  const box=document.createElement("details");
  box.id="packFiles";
  box.innerHTML=`<summary>Pliki mapy i wysokości</summary>
    <p>Wybierz zapisany GPX. Mapę (.etmap) i opcjonalne wysokości (.etdem) możesz przenieść z innej instalacji ELITE TRAIN. Pliki zawierają współrzędne trasy.</p>
    <select aria-label="Zapisana trasa GPX" id="fileRoute"></select>
    <div><button disabled id="saveMap" class="secondary">Zapisz mapę</button><button disabled id="saveDem" class="secondary">Zapisz wysokości</button>
    <button disabled id="readMap" class="secondary">Wczytaj mapę</button><button disabled id="readDem" class="secondary">Wczytaj wysokości</button></div>
    <input type="file" id="mapFile" accept=".etmap" hidden><input type="file" id="demFile" accept=".etdem" hidden>
    <p role="status" id="fileStatus"></p>`;
  terrainCard.append(box);
  const sel=$("fileRoute"),msg=$("fileStatus"),buttons=box.querySelectorAll("button");
  let routes=[],busy=false;
  async function run(fn){
    if(busy)return;
    busy=true;sel.disabled=true;buttons.forEach(b=>b.disabled=true);
    msg.textContent="Sprawdzam pliki…";
    try{
      const text=await fn(),r=routes[sel.selectedIndex];
      if(!r){msg.textContent="Najpierw dodaj trasę w menu Rower.";return;}
      const p=await packTx("readonly",s=>s.get(r.id));
      $("saveMap").disabled=!p;$("saveDem").disabled=!p?.terrain;
      $("readMap").disabled=false;$("readDem").disabled=!p;
      msg.textContent=text||(p?packSize(p.bytes)+" · ±"+p.width+" m"+(p.terrain?" · teren 3D":""):"Wczytaj najpierw plik mapy.");
    }catch(e){msg.textContent=e.message||"Nie udało się otworzyć pliku.";}
    finally{sel.disabled=false;busy=false;}
  }
  box.ontoggle=()=>{if(box.open)run(async()=>{
    routes=await dbRequest("readonly",s=>s.getAll());
    sel.replaceChildren(...routes.map(r=>new Option(r.name)));
  });};
  sel.onchange=()=>run(()=>{});
  function save(dem){
    run(async()=>{
      const r=routes[sel.selectedIndex],p=await packTx("readonly",s=>s.get(r.id));
      if(!p||dem&&!p.terrain)throw Error("Brak danych do zapisania.");
      const ext=dem?"etdem":"etmap",tiles=dem?Object.keys(p.dem):[];
      const head={format:ext,version:1,key:p.key,width:p.width,tiles:tiles.map(k=>[k,p.dem[k].byteLength])};
      const file=new Blob([JSON.stringify(head)+"\n",...dem?tiles.map(k=>p.dem[k]):[p.geo]],{type:"application/octet-stream"});
      const a=document.createElement("a");a.href=URL.createObjectURL(file);
      a.download=r.name.replace(/\.gpx$/i,"")+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      return "Przygotowano "+a.download;
    });
  }
  function check(ok){if(!ok)throw Error("Nieprawidłowy lub niekompletny plik.");}
  function cleanFeature(f){
    const {type,rank}=f.properties,area=["green","water","town"].includes(type);
    check(area||type==="stream"||type==="road"&&[1,2,3].includes(rank));
    const a=area?f.geometry.coordinates[0]:f.geometry.coordinates;
    check(Array.isArray(a)&&a.length>=(area?4:2)&&a.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&Number.isFinite(p[1])&&Math.abs(p[1])<=90));
    if(!area)return lineFeature(a,type==="road"?{type,rank,bridge:typeof f.properties.bridge==="boolean"?f.properties.bridge:undefined,surface:typeof f.properties.surface==="string"?f.properties.surface.slice(0,60):undefined}:{type});
    check(a[0][0]===a.at(-1)[0]&&a[0][1]===a.at(-1)[1]);
    return {type:"Feature",properties:{type},geometry:{type:"Polygon",coordinates:[a]}};
  }
  async function read(file,dem){
    const r=routes[sel.selectedIndex],id=r.id,key=routeKey(r.points);
    check(file.size>0&&file.size<=256*1024*1024);
    const buf=await file.arrayBuffer(),offset=new Uint8Array(buf).indexOf(10)+1;
    check(offset>0);
    const decode=(a,b)=>new TextDecoder().decode(new Uint8Array(buf,a,b-a));
    const h=JSON.parse(decode(0,offset));
    check(h.version===1&&h.format===(dem?"etdem":"etmap")&&[500,1000,2000].includes(h.width));
    if(h.key!==key)throw Error("Wybierz plik przygotowany dla tego samego GPX.");
    const old=await packTx("readonly",s=>s.get(id));
    const p={id,key,width:h.width,terrain:dem,dem:{},saved:Date.now()};
    if(dem){
      if(old?.width!==h.width||old.key!==key)throw Error("Wczytaj najpierw mapę o tej samej szerokości.");
      p.geo=old.geo;
      const keys=new Set(demKeys(corridor(r.points),h.width));
      let i=offset;
      for(const [k,n] of h.tiles){
        check(keys.delete(k)&&Number.isInteger(n)&&n>=24&&n<=1048576&&i+n<=buf.byteLength);
        const tile=buf.slice(i,i+n),v=new DataView(tile);i+=n;
        check(v.getUint32(0)===0x89504e47&&v.getUint32(16)===256&&v.getUint32(20)===256);
        const im=await createImageBitmap(new Blob([tile],{type:"image/png"}));im.close();
        p.dem[k]=tile;
      }
      check(!keys.size&&i===buf.byteLength);
    }else{
      const data=JSON.parse(decode(offset,buf.byteLength));check(data.type==="FeatureCollection"&&data.features?.length);
      p.geo=JSON.stringify({type:"FeatureCollection",features:data.features.map(cleanFeature)});
      if(old?.terrain&&old.width===h.width&&old.key===key){p.dem=old.dem;p.terrain=true;}
    }
    p.bytes=new Blob([p.geo,...Object.values(p.dem)]).size;
    if(old&&(!dem||old.terrain)&&!confirm("Zastąpić zapisane dane?"+(old.terrain&&!p.terrain?" Zmiana szerokości usunie też stare wysokości.":"")))return "Anulowano.";
    check((await dbRequest("readonly",s=>s.get(id)))?.savedAt===r.savedAt);
    await packTx("readwrite",s=>s.put(p));
    return "Zapisano. Otwórz ponownie trasę w menu Rower.";
  }
  for(const name of ["Map","Dem"]){
    const dem=name==="Dem",input=$(dem?"demFile":"mapFile");
    $("save"+name).onclick=()=>save(dem);
    $("read"+name).onclick=()=>input.click();
    input.onchange=()=>{
      const file=input.files[0];input.value="";
      if(file)run(async()=>{try{return await read(file,dem);}catch(e){return e instanceof SyntaxError||e instanceof TypeError?"Nieprawidłowy format pliku.":e.message;}});
    };
  }
})();

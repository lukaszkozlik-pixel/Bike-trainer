/* Przenoszenie przygotowanego pasa mapy między instalacjami. Plik wysokości
   zawiera metadane w pierwszej linii oraz kolejne oryginalne obrazy PNG. */
(()=>{
  const box=document.createElement("details");
  box.id="packFiles";
  box.innerHTML=`<summary>Przenoszenie map offline</summary>
    <p>Tu przeniesiesz mapę wybranej trasy między urządzeniami. Nową mapę pobierzesz w menu Rower → szczegóły trasy → Przygotuj do jazdy offline.</p>
    <label for="fileRoute">Trasa GPX zapisana w aplikacji</label>
    <select id="fileRoute"></select>
    <p role="status" id="fileStatus"></p>
    <section id="fileActions" hidden>
      <b>Wczytaj z pliku</b>
      <p id="fileHelp"></p>
      <button disabled id="readMap" class="secondary">Wczytaj mapę (.etmap)</button>
      <button disabled hidden id="readDem" class="secondary">Wczytaj wysokości (.etdem)</button>
      <section id="fileExport" hidden>
        <b>Zapisz na urządzeniu</b>
        <p>Przenieś plik GPX i zapisane tu pliki na drugie urządzenie. Zawierają współrzędne trasy.</p>
        <button disabled id="saveMap" class="secondary">Zapisz mapę (.etmap)</button>
        <button disabled hidden id="saveDem" class="secondary">Zapisz wysokości (.etdem)</button>
      </section>
    </section>
    <input type="file" id="mapFile" accept=".etmap" hidden><input type="file" id="demFile" accept=".etdem" hidden>`;
  terrainCard.append(box);
  const sel=$("fileRoute"),msg=$("fileStatus"),buttons=box.querySelectorAll("button");
  let routes=[],busy=false;
  const selected=()=>routes[sel.selectedIndex-1];
  async function run(fn){
    if(busy)return;
    busy=true;sel.disabled=true;buttons.forEach(b=>b.disabled=true);
    msg.textContent="Sprawdzam pliki…";
    try{
      const text=await fn(),r=selected();
      $("fileActions").hidden=!r;
      if(!r){msg.textContent=routes.length?"Wybierz trasę, aby sprawdzić dostępne pliki.":"Najpierw dodaj trasę GPX w menu Rower.";return;}
      const p=await packTx("readonly",s=>s.get(r.id));
      $("fileExport").hidden=$("saveMap").disabled=!p;
      $("saveDem").hidden=$("saveDem").disabled=!p?.terrain;
      $("readMap").disabled=false;
      $("readDem").hidden=$("readDem").disabled=!p;
      $("readMap").textContent=p?"Zastąp mapę (.etmap)":"Wczytaj mapę (.etmap)";
      $("fileHelp").textContent=p?"Mapa jest gotowa. Opcjonalnie dodaj teren 3D z pliku wysokości dla tego samego GPX i tej samej szerokości mapy.":"Najpierw wybierz plik .etmap dla tej trasy. Potem możesz dodać wysokości .etdem do widoku 3D.";
      msg.textContent=text||(p?"Mapa offline · "+packSize(p.bytes)+" · ±"+p.width+" m"+(p.terrain?" · teren 3D":" · bez wysokości"):"Brak mapy offline dla tej trasy.");
    }catch(e){msg.textContent=e.message||"Nie udało się otworzyć pliku.";}
    finally{sel.disabled=!routes.length;busy=false;}
  }
  box.ontoggle=()=>{if(box.open)run(async()=>{
    $("fileActions").hidden=true;
    routes=await dbRequest("readonly",s=>s.getAll())||[];
    sel.replaceChildren(new Option(routes.length?"Wybierz trasę…":"Brak tras",""),...routes.map(r=>new Option(routeLabel(r.name),String(r.id))));
  });};
  sel.onchange=()=>run(()=>{});
  function save(dem){
    run(async()=>{
      const r=selected(),p=await packTx("readonly",s=>s.get(r.id));
      if(!p||dem&&!p.terrain)throw Error("Brak danych do zapisania.");
      const ext=dem?"etdem":"etmap",tiles=dem?Object.keys(p.dem):[];
      const head={format:ext,version:1,key:p.key,width:p.width,tiles:tiles.map(k=>[k,p.dem[k].byteLength])};
      const file=new Blob([JSON.stringify(head)+"\n",...dem?tiles.map(k=>p.dem[k]):[p.geo]],{type:"application/octet-stream"});
      const a=document.createElement("a");a.href=URL.createObjectURL(file);
      a.download=routeLabel(r.name)+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      return "Przygotowano "+a.download;
    });
  }
  function check(ok){if(!ok)throw Error("Nieprawidłowy lub niekompletny plik.");}
  function cleanFeature(f){
    const {type,rank}=f.properties,area=["green","water","town","building"].includes(type);
    check(area||type==="stream"||type==="road"&&[1,2,3].includes(rank));
    const a=area?f.geometry.coordinates[0]:f.geometry.coordinates;
    check(Array.isArray(a)&&a.length>=(area?4:2)&&a.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&Number.isFinite(p[1])&&Math.abs(p[1])<=90));
    if(!area)return lineFeature(a,type==="road"?{type,rank,bridge:typeof f.properties.bridge==="boolean"?f.properties.bridge:undefined,surface:typeof f.properties.surface==="string"?f.properties.surface.slice(0,60):undefined}:{type});
    check(a[0][0]===a.at(-1)[0]&&a[0][1]===a.at(-1)[1]);
    const rings=f.geometry.coordinates;
    for(const ring of rings.slice(1)){
      check(Array.isArray(ring)&&ring.length>=4&&ring.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90));
      check(ring[0][0]===ring.at(-1)[0]&&ring[0][1]===ring.at(-1)[1]);
    }
    return {type:"Feature",properties:{type,...(type==="building"?buildingStyle(f.properties):{}),height:type==="building"?Math.max(2,Math.min(300,Number(f.properties.height)||7)):undefined,trees:type==="green"&&f.properties.trees===true||undefined},geometry:{type:"Polygon",coordinates:rings}};
  }
  async function read(file,dem){
    const r=selected(),id=r.id,key=routeKey(r.points);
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
    if(old&&(!dem||old.terrain)&&!await confirmAction("Zastąpić zapisane dane?"+(old.terrain&&!p.terrain?" Zmiana szerokości usunie też stare wysokości.":""),"Zastąp"))return "Anulowano.";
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

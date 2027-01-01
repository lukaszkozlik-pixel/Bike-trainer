/* Limity dotyczą rysowania sceny. Nie zmieniają zapisanych pakietów. */
const graphics={
  trees:[0,80,160,240,360],range:[150,300,450,700],quality:["low","normal","high"]
};
const scenePrefs={trees:240,range:700,quality:"normal"};
{
  const group=document.createElement("details");
  group.className="settingsGroup";group.id="graphicsGroup";
  group.innerHTML=`<summary>Wydajność grafiki</summary>
    <div class="card"><label>Liczba drzew<select id="gfxTrees"></select></label>
    <label>Zasięg otoczenia<select id="gfxRange"></select></label>
    <label>Jakość modeli<select id="gfxQuality"></select></label>
    <p id="gfxHint"></p><button class="secondary" type="button">Przywróć domyślne</button></div>`;
  $("mapGroup").after(group);
  const defaults={...scenePrefs};
  const description={
    low:"Proste bryły bez osobnych dachów i z jedną warstwą korony. Najmniejsze obciążenie.",
    normal:"Oddzielne dachy i dwie warstwy korony. Ustawienie domyślne.",
    high:"Dokładniejsze obrysy drzew i większy limit budynków. Może obniżyć płynność."
  };
  function apply(){
    $("gfxHint").textContent=description[scenePrefs.quality]+" Zasięg ogranicza budynki i drzewa do dostępnych danych. Drzewa są widoczne do 320 m.";
    state.map?.refreshScene?.(true);
  }
  for(const [key,values] of Object.entries(graphics)){
    const select=group.querySelector("#gfx"+key[0].toUpperCase()+key.slice(1));
    const storage="eliteTrainGfx-"+key;
    for(const value of values){
      const label=key==="quality"?({low:"Oszczędna",normal:"Standardowa",high:"Wysoka"})[value]:
        key==="range"?value+" m":value?"Do "+value:"Wyłączone";
      select.add(new Option(label,value));
    }
    const saved=pref(storage,"");
    scenePrefs[key]=values.find(v=>String(v)===saved)??defaults[key];
    select.value=scenePrefs[key];
    select.onchange=()=>{
      scenePrefs[key]=values[select.selectedIndex];
      try{preferences.setItem(storage,select.value);}catch{}
      apply();
    };
  }
  group.querySelector("button").onclick=()=>{
    for(const [i,key] of Object.keys(defaults).entries()){
      scenePrefs[key]=defaults[key];
      group.querySelectorAll("select")[i].value=defaults[key];
      try{preferences.setItem("eliteTrainGfx-"+key,String(defaults[key]));}catch{}
    }
    apply();
  };
  apply();
}
// Ograniczony zestaw danych również przy wczytywaniu pakietu z pliku.
let buildingColorContext;
function buildingStyle(t){
  const token=v=>typeof v==="string"&&/^[a-z0-9_:-]{1,40}$/i.test(v)?v.toLowerCase():undefined;
  const color=v=>{
    if(typeof v!=="string")return;
    const s=v.trim().toLowerCase();
    if(/^#[a-f0-9]{6}$/.test(s))return s;
    if(/^#[a-f0-9]{3}$/.test(s))return "#"+[...s.slice(1)].map(c=>c+c).join("");
    if(/^[a-z]{3,24}$/.test(s)&&!["inherit","transparent","currentcolor","initial","unset","revert"].includes(s)&&CSS.supports("color",s)){
      const ctx=buildingColorContext??=document.createElement("canvas").getContext("2d");ctx.fillStyle=s;
      if(/^#[a-f0-9]{6}$/i.test(ctx.fillStyle))return ctx.fillStyle;
    }
  };
  return {building:token(t.building),material:token(t["building:material"]??t.material),
    roofMaterial:token(t["roof:material"]??t.roofMaterial),
    facade:color(t["building:colour"]??t["building:color"]??t.facade),
    roof:color(t["roof:colour"]??t["roof:color"]??t.roof)};
}
const paintSets={
  house:[["#f0dfc7","#f0e9dc","#d6d3bc","#e6bf9e","#efdaa5","#d8dfe0"],["#a14c39","#57606b","#813c31","#a95e42"]],
  flats:[["#d7cdbd","#dbdfe0","#dfd2b6","#c8c0b5"],["#737778","#676c77"]],
  industry:[["#abb8bf","#bbc7cc","#c7c4b8"],["#778895","#909899"]],
  farm:[["#a46b50","#ba805d","#996c52"],["#773d30","#565950"]],
  church:[["#ead6ae","#e8e1cf","#c18b68"],["#558376","#566066","#9e5745"]],
  office:[["#9cb6c5","#afc6cb","#9aaeb8"],["#586674","#838f99"]]
};
function buildingPaint(p,ring){
  const type=p.building;
  const group=/^(barn|farm_auxiliary|farm|stable|cowshed|shed)$/.test(type)?"farm":
    /^(industrial|warehouse|manufacture|hangar|factory)$/.test(type)?"industry":
    /^(church|cathedral|chapel|religious|mosque|synagogue)$/.test(type)?"church":
    /^(office|commercial|retail|supermarket)$/.test(type)?"office":
    /^(apartments|dormitory|hotel)$/.test(type)||(!type||type==="yes"||type==="residential")&&p.height>12?"flats":"house";
  const [walls,roofs]=paintSets[group];
  let hash=2166136261;
  for(const n of ring[0])hash=Math.imul(hash^Math.round(n*1e6),16777619)>>>0;
  const material={brick:"#b8765f",wood:"#a07856",timber:"#a07856",glass:"#92afbe",metal:"#a2adb3",concrete:"#bdbab1",stone:"#bba995"};
  const roofing={copper:"#598c7c",metal:"#79838d",roof_tiles:"#ae553c",slate:"#555660",tar_paper:"#51565a"};
  return {color:p.facade||(Object.hasOwn(material,p.material)&&material[p.material])||walls[hash%walls.length],
    roof:p.roof||(Object.hasOwn(roofing,p.roofMaterial)&&roofing[p.roofMaterial])||roofs[(hash>>>12)%roofs.length]};
}

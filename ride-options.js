/* Ustawienia kafelków. Ustawienia i powrót do trwającej sesji są zawsze dostępne. */
{
  const labels={routes:"Rower",erg:"Rower / ERG",roam:"Swobodna jazda",run:"Bieganie",gym:"Trening siłowy",history:"Historia treningów"};
  const card=document.createElement("details");card.id="tileSettings";card.className="settingsGroup";
  card.innerHTML='<summary>Kafelki menu głównego</summary><p>Wybierz, co pokazywać. Zębatka i powrót do treningu pozostają dostępne.</p><div></div><button class="secondary">Pokaż wszystkie</button>';
  $("viewCard").after(card);
  const hidden=readSelection("eliteTrainHiddenTiles",[]),tiles=home.querySelector(".tiles");
  function paint(){
    let n=0;
    for(const t of tiles.querySelectorAll("button[data-go]")){
      t.hidden=hidden.has(t.dataset.go);if(!t.hidden)n++;
    }
    tiles.classList.toggle("compactTiles",n<tiles.children.length);tiles.classList.toggle("fewTiles",n<=3);
  }
  for(const [key,name] of Object.entries(labels)){
    const label=document.createElement("label"),box=document.createElement("input");
    box.type="checkbox";box.dataset.tile=key;box.checked=!hidden.has(key);
    box.onchange=()=>{
      if(box.checked)hidden.delete(key);else hidden.add(key);
      preferences.setItem("eliteTrainHiddenTiles",JSON.stringify([...hidden]));paint();
    };
    label.append(name,box);card.querySelector("div").append(label);
  }
  card.querySelector("button").onclick=()=>{
    hidden.clear();for(const box of card.querySelectorAll("input"))box.checked=true;
    preferences.setItem("eliteTrainHiddenTiles","[]");paint();
  };
  paint();
}
const pauseResume=document.createElement("button");
pauseResume.id="pauseResume";pauseResume.type="button";pauseResume.innerHTML="PAUZA <small>▶ Wznów</small>";
pauseResume.onclick=()=>{
  if(state.running||state.waiting||viewing)return;
  if(!state.simulating&&!state.controlGranted){settingsDlg.showModal();return;}
  $("startBtn").click();
};
$("rideStage").append(pauseResume);

// Szukamy przeciwnych, gwałtownych skoków z powrotem do wiarygodnej linii.
// Nie ścinamy szczytów, których zbocza da się pokonać na zwykłej drodze.
// Krótki uskok pomiędzy łagodnymi odcinkami nie musi mieć przeciwnego
// skoku. Sprawdzamy oba poboczne trendy w metrach, niezależnie od próbkowania.
function repairHeightSteps(p,d){
  let changed=0;
  for(let i=1;i<p.length-2;i++){
    const j=i+1,len=d[j]-d[i],height=p[j].ele-p[i].ele;
    if(len>30||Math.abs(height)<2.5||Math.abs(height)<.16*len)continue;
    let a=i,b=j;
    while(a>0&&d[i]-d[a]<70&&d[i]-d[a-1]<=150)a--;
    while(b<p.length-1&&d[b]-d[j]<70&&d[b+1]-d[j]<=150)b++;
    if(d[i]-d[a]<40||d[b]-d[j]<40)continue;
    const slope=(p[b].ele-p[a].ele)/(d[b]-d[a]);
    if(Math.abs(slope)>.04)continue;
    let mild=true;
    for(let k=a+1;k<=b;k++){
      if(k!==j&&Math.abs(p[k].ele-p[k-1].ele)>.055*(d[k]-d[k-1])+.18){mild=false;break;}
    }
    if(!mild)continue;
    for(let k=a+1;k<b;k++){
      p[k].ele=p[a].ele+slope*(d[k]-d[a]);changed++;
    }
    i=b-1;
  }
  return changed;
}
function repairGpxSpikes(route){
  const {points:p,distances:d}=route;
  if(!d||p.length<3||!hasElevations(route))return 0;
  let changed=0;
  for(let a=0;a<p.length-2;a++){
    const jump=p[a+1].ele-p[a].ele;
    if(Math.abs(jump)<Math.max(7,.35*(d[a+1]-d[a])))continue;
    for(let b=a+2;b<p.length&&b<=a+18&&d[b]-d[a]<=150;b++){
      const delta=p[b].ele-p[b-1].ele,len=d[b]-d[a];
      if(jump*delta>=0||Math.abs(delta)<Math.max(7,.35*(d[b]-d[b-1])))continue;
      if(Math.abs(p[b].ele-p[a].ele)>Math.max(3,.19*len))continue;
      const at=k=>p[a].ele+(p[b].ele-p[a].ele)*(d[k]-d[a])/(len||1);
      let valid=true;
      for(let k=a+1;k<b;k++)if((p[k].ele-at(k))*Math.sign(jump)<5){valid=false;break;}
      if(!valid)continue;
      for(let k=a+1;k<b;k++){p[k].ele=at(k);changed++;}
      a=b-1;break;
    }
  }
  changed+=repairHeightSteps(p,d);
  if(changed)route.elevationSource=(route.elevationSource||"GPX")+" · punkty po korekcie: "+changed;
  return changed;
}

// Zachowujemy istniejące elementy i ich zdarzenia. Każda kategoria
// może rozwijać się niezależnie, a sprzęt jest zawsze na początku.
{
  const box=settingsDlg.lastElementChild;
  const profile=$("weightInput").closest(".card"),music=$("keepMusic").closest(".card"),backup=$("exportBtn").closest(".card");
  const smoothingLabel=$("smoothingValue").closest("label");
  smoothingLabel.htmlFor="smoothing";
  $("showSim").closest("label").nextElementSibling.after(smoothingLabel,$("smoothing"));
  $("smoothing").insertAdjacentHTML("afterend","<small>Trenażer uwzględnia nachylenie drogi o tyle metrów przed rowerem.</small>");
  const night=$("nightClock").closest("label"),hours=$("nightHours");
  const sections=[
    ["profileGroup","Profil i strefy",profile],
    ["rideGroup","Jazda na trasie",rideSettings],
    ["viewGroup","Ekran jazdy",viewCard],
    ["mapGroup","Mapy i teren",terrainCard],
    ["lookGroup","Wygląd i czcionka",$("themeCard"),$("fontCard")],
    ["musicGroup","Muzyka",music],
    ["libraryGroup","Biblioteka ćwiczeń siłowych",packCard],
    ["backupGroup","Kopia zapasowa",backup]
  ];
  for(const [id,title,...cards] of sections){
    const group=document.createElement("details");
    group.id=id;group.className="settingsGroup";
    group.innerHTML="<summary>"+title+"</summary>";
    cards[0].querySelector("h3").remove();
    group.append(...cards);box.append(group);
  }
  $("lookGroup").append(night,hours,hours.nextElementSibling);
  const simGroup=document.createElement("details"),simLabel=$("showSim").closest("label");
  simGroup.id="simGroup";simGroup.className="settingsGroup";
  simGroup.innerHTML="<summary>Symulacja jazdy</summary>";
  simGroup.append(simLabel,simLabel.nextElementSibling);box.append(simGroup);
  $("lookGroup").after($("tileSettings"));
  $("packFiles").className="settingsGroup";
  $("mapGroup").after($("packFiles"));
  settingsDlg.addEventListener("close",()=>{
    for(const group of box.querySelectorAll("details[open]"))group.open=false;
    settingsDlg.scrollTop=0;box.scrollTop=0;
  });
}

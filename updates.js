/* Aktualizacje PWA z tego samego adresu, pod którym działa aplikacja. */
(()=>{
  const group=document.createElement("details");
  group.id="updateGroup";group.className="settingsGroup";
  group.innerHTML=`<summary>Aktualizacje aplikacji</summary>
    <div class="card"><p>Obecna wersja <b id="installedVersion"></b><br>Najnowsza dostępna <b id="availableVersion">—</b></p>
    <p id="updateStatus" role="status"></p><div class="updateActions">
    <button class="secondary" id="checkUpdate">Sprawdź aktualizacje</button>
    <button class="primary" id="installUpdate" hidden>Zainstaluj</button></div></div>`;
  settingsDlg.lastElementChild.append(group);
  $("installedVersion").textContent=APP_VERSION;
  const banner=document.createElement("div");
  banner.id="updateBanner";banner.hidden=true;
  banner.innerHTML=`<strong role="status"></strong><div class="updateActions"><button id="reviewUpdate" class="primary">Zobacz</button><button id="laterUpdate" class="secondary">Później</button></div>`;
  $("resumeTile").before(banner);
  const supported=!DEMO&&location.protocol!=="file:"&&"serviceWorker" in navigator;
  const status=$("updateStatus"),check=$("checkUpdate"),install=$("installUpdate");
  let reg=null,ready=null,version="",dismissed="",message="",checking=false,installing=false;
  const busy=()=>state.running||state.waiting||state.simulating||activeRide()||!!act||!!packJob;
  function paint(){
    const available=!!ready&&version!==APP_VERSION;
    banner.hidden=!available||dismissed===version;
    banner.firstChild.textContent="Dostępna aktualizacja "+version;
    $("availableVersion").textContent=version||"—";
    install.hidden=!available;
    install.disabled=checking||installing||busy();
    check.disabled=!supported||!navigator.onLine||checking||installing;
    status.textContent=!supported?"Aktualizacje wymagają aplikacji uruchomionej przez HTTPS. Wersję z pliku ZIP zaktualizujesz ręcznie.":
      installing?"Instalowanie aktualizacji…":checking?"Sprawdzam dostępność aktualizacji…":
      available&&busy()?"Instalacja będzie dostępna po zakończeniu treningu lub pobierania mapy.":
      message||(available?"Wersja pobrana. Instalacja ponownie otworzy aplikację. Możesz też zamknąć wszystkie okna i uruchomić ją później.":
        !navigator.onLine?"Brak internetu. Sprawdzę po odzyskaniu połączenia.":"");
  }
  $("reviewUpdate").onclick=()=>{
    if(!settingsDlg.open)settingsDlg.showModal();
    group.open=true;group.scrollIntoView({block:"start"});paint();
  };
  $("laterUpdate").onclick=()=>{dismissed=version;paint();};
  group.ontoggle=paint;
  function ask(worker,type){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();reject(Error("timeout"));},6000);
      channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
      worker.postMessage(type,[channel.port2]);
    });
  }
  function waitForInstall(worker){
    return new Promise((resolve,reject)=>{
      const done=()=>{
        if(["installing","parsed"].includes(worker.state))return;
        worker.removeEventListener("statechange",done);
        if(worker.state==="redundant")reject(Error("install"));else resolve();
      };
      worker.addEventListener("statechange",done);done();
    });
  }
  async function inspect(){
    if(reg.installing)await waitForInstall(reg.installing);
    const worker=reg.waiting;
    if(worker){
      const next=await ask(worker,"version");
      if(worker!==reg.waiting)return;
      ready=worker;version=next;
    }else{
      ready=null;version=APP_VERSION;
    }
    message=version===APP_VERSION?"Masz aktualną wersję aplikacji.":"";
    paint();
  }
  async function checkNow(){
    if(!supported||checking||installing||!navigator.onLine)return paint();
    checking=true;message="";paint();
    try{
      if(!reg){
        reg=await navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"});
        reg.addEventListener("updatefound",()=>{
          if(!checking&&!installing)inspect().catch(failure);
        });
      }
      if(reg.active&&!reg.installing)await reg.update();
      await inspect();
    }catch{failure();}
    finally{checking=false;paint();}
  }
  function failure(){
    message="Nie udało się sprawdzić lub pobrać aktualizacji. Spróbuj ponownie później.";
    if(!ready)version="";
    paint();
  }
  install.onclick=async()=>{
    if(!ready||busy()||installing||checking)return paint();
    if(!await confirmAction("Zainstalować wersję "+version+" i ponownie otworzyć aplikację? Zapisane dane pozostaną na urządzeniu.","Zainstaluj"))return;
    if(busy()||!ready||ready!==reg.waiting)return paint();
    installing=true;paint();
    const reload=()=>{if(installing&&!busy())location.reload();};
    navigator.serviceWorker.addEventListener("controllerchange",reload,{once:true});
    try{
      const answer=await ask(ready,"install");
      if(answer==="ok"){
        setTimeout(()=>{if(installing&&reg.active===ready)reload();else if(installing)failureAfterInstall();},7000);
        return;
      }
      message="Zamknij pozostałe okna aplikacji i ponów instalację.";
    }catch{message="Nie udało się zainstalować aktualizacji. Sprawdź ponownie.";}
    function failureAfterInstall(){
      navigator.serviceWorker.removeEventListener("controllerchange",reload);
      installing=false;paint();
    }
    failureAfterInstall();
  };
  check.onclick=checkNow;
  window.addEventListener("online",checkNow);
  window.addEventListener("offline",()=>{message="";paint();});
  setInterval(()=>{if(group.open&&settingsDlg.open)paint();},1000);
  paint();
  if(supported)checkNow();
})();

/* Okna modalne są dodawane nad aktualnym ekranem, także nad innym dialogiem. */
function appDialog(title){
  const dlg=document.createElement("dialog");
  dlg.className="rideChoice";dlg.setAttribute("aria-label",title);
  dlg.innerHTML='<h2></h2>';
  dlg.firstChild.textContent=title;
  document.body.append(dlg);
  dlg.addEventListener("close",()=>dlg.remove(),{once:true});
  return dlg;
}
function confirmAction(message,action="Potwierdź",cancel="Anuluj"){
  if(document.getElementById("appConfirm"))return Promise.resolve(false);
  const destructive=["Usuń","Odrzuć","Zastąp"].includes(action);
  const dlg=appDialog(destructive?"Potwierdź zmianę":"Potwierdzenie");
  dlg.id="appConfirm";dlg.setAttribute("aria-describedby","choiceText");
  dlg.insertAdjacentHTML("beforeend",'<p id="choiceText"></p><div class="choiceRow"><button id="choiceCancel" class="secondary" autofocus></button><button id="choiceOK" class="primary"></button></div>');
  dlg.querySelector("p").textContent=message;
  const no=dlg.querySelector("#choiceCancel"),yes=dlg.querySelector("#choiceOK");
  no.textContent=cancel;yes.textContent=action;
  if(destructive)yes.classList.add("destructive");
  return new Promise(resolve=>{
    const finish=value=>{dlg.close();dlg.remove();resolve(value);};
    no.onclick=()=>finish(false);yes.onclick=()=>finish(true);
    dlg.onclose=()=>resolve(false);
    dlg.showModal();
  });
}

const rideViews={
  classic:{name:"Klasyczna",angle:42,pitch:62,zoom:18.15},
  chase:{name:"Za kolarzem",angle:8,pitch:73,zoom:19.1},
  side:{name:"Z boku",angle:75,pitch:66,zoom:18.8},
  opposite:{name:"Drugi bok",angle:-75,pitch:66,zoom:18.8},
  front:{name:"Od przodu",angle:168,pitch:71,zoom:19.15},
  drone:{name:"Z drona",angle:0,pitch:39,zoom:15.5},
  rear:{name:"Blisko z tyłu",angle:0,pitch:74,zoom:20.15}
};
function rideCamera(){
  return rideViews[state.cameraView||sceneOptions.view]||rideViews.classic;
}
function cameraControl(map,apply){
  const button=document.createElement("button");
  button.type="button";button.id="rideCameraBtn";button.title="Zmień kamerę";
  button.setAttribute("aria-label",button.title);button.setAttribute("aria-haspopup","dialog");
  button.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4v14H3Z" stroke-linejoin="round"/><circle cx="12" cy="13" r="4"/></svg>';
  const group=document.createElement("div");
  group.className="maplibregl-ctrl maplibregl-ctrl-group";
  group.append(button);
  let dlg;
  map.addControl({onAdd:()=>group,onRemove:()=>{group.remove();dlg?.close();}},"top-right");
  button.onclick=()=>{
    if(dlg?.open)return;
    dlg=appDialog("Kamera jazdy");
    dlg.id="cameraPicker";
    dlg.insertAdjacentHTML("beforeend",'<p>Wybór tylko na tę jazdę</p><div class="cameraGrid"></div><button class="secondary">Zamknij</button>');
    dlg.lastChild.onclick=()=>dlg.close();
    for(const [id,view] of Object.entries(rideViews)){
      const opt=document.createElement("button");
      opt.dataset.camera=id;opt.textContent=view.name;
      const active=perspective&&rideCamera()===view;
      opt.setAttribute("aria-pressed",String(active));opt.autofocus=active;
      opt.className=active?"primary":"secondary";
      opt.onclick=()=>{
        state.cameraView=id;dlg.close();apply();
      };
      dlg.querySelector(".cameraGrid").append(opt);
    }
    dlg.showModal();
  };
}

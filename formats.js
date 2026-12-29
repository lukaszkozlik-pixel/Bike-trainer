/* Pliki treningów. W modelu "to" ma tę samą jednostkę co cel początkowy. */
async function importIntervals(file){
  if(/\.fit$/i.test(file.name))return decodeWorkout(await file.arrayBuffer(),state.ftp||100).map(s=>({
    seconds:s.seconds,...(s.pct?{pct:s.pct}:{watts:s.watts}),...(s.cad?{cad:s.cad}:{})
  }));
  const text=await file.text();
  if(/\.zwo$/i.test(file.name))return readZwo(text);
  if(!/\.(erg|mrc)$/i.test(file.name))throw Error("Wybierz FIT, ZWO, ERG lub MRC.");
  const section=/\[COURSE DATA\]([\s\S]*?)\[END COURSE DATA\]/i.exec(text);
  if(!section)throw Error("Brak sekcji COURSE DATA.");
  const pct=/minutes\s+percent/i.test(text)||(!/minutes\s+watts/i.test(text)&&/\.mrc$/i.test(file.name));
  const rows=section[1].split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith(";"));
  const steps=[];let prev;
  for(const row of rows){
    const [min,value]=row.replaceAll(",",".").split(/\s+/).map(Number);
    const at=Math.round(min*60000)/1000;
    if(!Number.isFinite(at)||!Number.isFinite(value)||value<=0||(!prev&&at!==0)||prev&&at<prev.at)throw Error("Sprawdź kolejność czasów i cele mocy w pliku.");
    if(prev&&at>prev.at)steps.push({seconds:Math.round((at-prev.at)*1000)/1000,[pct?"pct":"watts"]:prev.value,...(prev.value!==value?{to:value}:{})});
    prev={at,value};
  }
  return steps;
}
function readZwo(text){
  const doc=new DOMParser().parseFromString(text,"application/xml"),work=doc.querySelector("workout");
  if(doc.querySelector("parsererror")||!work||doc.doctype)throw Error("Błędny plik ZWO.");
  const sport=doc.querySelector("sportType")?.textContent.trim().toLowerCase();
  if(sport&&sport!=="bike")throw Error("Wybierz rowerowy trening ZWO.");
  const steps=[];
  const add=(seconds,a,b,cad)=>{
    if(steps.length>=2000)throw Error("Za dużo etapów.");
    const percent=x=>Math.round(x*100000)/1000;
    steps.push({seconds,pct:percent(a),...(b!=null&&a!==b?{to:percent(b)}:{}),...(cad?{cad:Math.round(cad)}:{})});
  };
  for(const el of work.children){
    const n=k=>Number(el.getAttribute(k));
    if(el.tagName==="IntervalsT"){
      const count=n("Repeat");
      if(!Number.isInteger(count)||count<1||count>1000)throw Error("Błędna liczba powtórzeń.");
      for(let j=0;j<count;j++){
        add(n("OnDuration"),n("OnPower"),null,n("Cadence"));
        if(n("OffDuration"))add(n("OffDuration"),n("OffPower"),null,n("CadenceRest"));
      }
    }else if(el.tagName==="SteadyState")add(n("Duration"),n("Power"),null,n("Cadence"));
    else if(["Warmup","Cooldown","Ramp"].includes(el.tagName))add(n("Duration"),n("PowerLow"),n("PowerHigh"),n("Cadence"));
    else if(el.tagName!=="textevent")throw Error("Nieobsługiwany etap ZWO: "+el.tagName);
  }
  return steps;
}
function writeZwo(p){
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const body=p.steps.map(s=>{
    if(!s.pct&&!state.ftp)throw Error("Ustaw FTP, aby przeliczyć waty na wartości względne ZWO.");
    const f=n=>Number((n/(s.pct?100:state.ftp)).toFixed(6));
    const a=f(s.pct??s.watts),cad=s.cad?' Cadence="'+s.cad+'"':"";
    const tag=s.to==null?'SteadyState Power="'+a+'"':'Ramp PowerLow="'+a+'" PowerHigh="'+f(s.to)+'"';
    return '<'+tag+' Duration="'+s.seconds+'"'+cad+'/>';
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<workout_file><author>Elite Train</author><name>'+escape(p.name)+'</name><sportType>bike</sportType><workout>\n'+body.join("\n")+'\n</workout></workout_file>';
}
// FIT Workout: liniowy profil zastępujemy krótkimi celami stałymi.
function writePlanFit(p){
  const bytes=[],targets=[];
  const put=(v,n)=>{for(let k=0;k<n;k++)bytes.push((v>>>(k*8))&255);};
  const define=(id,type,fields)=>{
    bytes.push(64+id,0,0);put(type,2);bytes.push(fields.length);
    for(const f of fields)bytes.push(...f);
  };
  for(const s of p.steps){
    const count=s.to==null?1:Math.min(Math.floor(s.seconds),Math.ceil(s.seconds/5));
    const a=s.pct??s.watts;
    for(let i=0;i<count;i++){
      const v=Math.round(a+((s.to??a)-a)*(i+.5)/count);
      if(v<1||targets.length>=2000)throw Error("Po przeliczeniu na FIT plan przekracza limit etapów lub ma zbyt małą moc.");
      const ms=j=>Math.round(1000*s.seconds*j/count);
      targets.push([ms(i+1)-ms(i),v+(s.pct?0:1000),s.cad]);
    }
  }
  define(0,0,[[0,1,0],[1,2,132],[2,2,132],[4,4,134]]);
  bytes.push(0,5);put(255,2);put(0,2);put(Math.floor(Date.now()/1000)-631065600,4);
  define(1,26,[[4,1,0],[6,2,132],[8,64,7]]);
  bytes.push(1,2);put(targets.length,2);
  const title=new TextEncoder().encode(p.name);let n=Math.min(63,title.length);
  while(n&&(title[n]&192)===128)n--;
  for(let i=0;i<64;i++)bytes.push(i<n?title[i]:0);
  define(2,27,[[254,2,132],[1,1,0],[2,4,134],[3,1,0],[4,4,134],[5,4,134],[6,4,134],[7,1,0],[19,1,0],[20,4,134],[21,4,134],[22,4,134]]);
  targets.forEach(([ms,target,cad],i)=>{
    bytes.push(2);put(i,2);bytes.push(0);put(ms,4);bytes.push(4);put(0,4);put(target,4);put(target,4);
    bytes.push(0,cad?3:255);put(cad?0:-1,4);put(cad||-1,4);put(cad||-1,4);
  });
  const len=bytes.length;
  bytes.unshift(12,32,0x54,8,len&255,len>>8&255,len>>16&255,len>>24&255,46,70,73,84);
  let crc=0;
  for(const x of bytes){crc^=x;for(let i=0;i<8;i++)crc=(crc&1)?(crc>>1)^0xa001:crc>>1;}
  put(crc,2);return Uint8Array.from(bytes);
}
$("planManage").insertAdjacentHTML("beforeend",'<div class="planTools"><button class="secondary" id="zwoExport">Pobierz ZWO</button><button class="secondary" id="fitExport">Pobierz FIT</button></div><small>ZWO używa % FTP. W FIT rampy są dzielone na krótkie etapy.</small>');
for(const ext of ["fit","zwo"])$(ext+"Export").onclick=()=>{
  try{
    const p=selectedPlan,blob=new Blob([ext==="fit"?writePlanFit(p):writeZwo(p)],{type:ext==="fit"?"application/vnd.ant.fit":"application/xml"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=p.name.replace(/[\\/:*?"<>|]/g,"-")+"."+ext;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }catch(e){$("planNotice").textContent=e.message;}
};

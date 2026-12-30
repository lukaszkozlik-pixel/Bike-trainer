/* Szkice ruchu. Współrzędne stawów podane w jednostkach SVG. */
const oneSideMoves=["side","hip","extend","march","legcurl"];
Object.assign(gymMoves,{
 press:["Wyciskanie nad głowę","6 powtórzeń","Stań prosto. Z pozycji dłoni przy barkach wyprostuj ramiona nad głową. Opuść dłonie do barków."],
 lateral:["Unoszenie ramion bokiem","8 powtórzeń","Unieś lekko ugięte ramiona na boki do wysokości barków. Powoli wróć."],
 front:["Unoszenie ramion przodem","8 powtórzeń","Trzymając lekkie butelki, unieś obie ręce przed siebie do wysokości barków i opuść je bez rozkołysania tułowia."],
 extend:["Prostowanie kolana w siadzie","6 na stronę","Usiądź na krześle. Wyprostuj jedną nogę, nie odrywając uda od siedziska. Opuść stopę i po serii zmień nogę."],
 march:["Unoszenie kolana","6 na stronę","Z pozycji stojącej unieś jedno kolano przed siebie. Powoli odstaw stopę. Po serii zmień nogę."],
 legcurl:["Uginanie nogi stojąc","6 na stronę","Przytrzymaj oparcie krzesła. Ugnij kolano, kierując piętę w tył. Uda pozostają obok siebie. Wróć i po serii zmień nogę."],
 row:["Wiosłowanie w opadzie","6 powtórzeń","Cofnij biodra i pochyl prosty tułów. Przyciągnij lekkie butelki do boków tułowia, prowadząc łokcie w tył. Powoli opuść dłonie."]
});
gymPrograms.push(["Nogi bez obciążenia","Stabilne krzesło",["march","extend","legcurl","calf"],2],
 ["Barki i plecy","Dwie lekkie butelki",["lateral","row","front","press"],2]);
const exerciseGroups={
 stand:["Uda","Krzesło"],squat:["Uda","Krzesło"],hip:["Pośladki","Krzesło"],side:["Pośladki","Krzesło"],
 calf:["Łydki","Krzesło"],wall:["Klatka piersiowa","Ściana"],curl:["Ramiona","Butelki"],
 press:["Barki","Bez sprzętu"],lateral:["Barki","Bez sprzętu"],front:["Barki","Butelki"],row:["Plecy","Butelki"],
 extend:["Uda","Krzesło"],march:["Biodra","Bez sprzętu"],legcurl:["Uda","Krzesło"]
};
function moveDrawing(key,live=false){
  if(atlasData[key])return atlasMedia(key,live);
  const chair="M78 104V50H84M78 76H99V104",seat="M12 104V52M12 79H52V104";
  // Bark, biodro, kolano, kostka, palce, łokieć, dłoń. Druga noga opcjonalnie.
  const up=[46,37,46,62,46,82,46,101,55,101,61,46,78,50],relaxed=[...up.slice(0,10),49,53,52,70];
  const sitting=[35,47,35,75,60,75,60,101,69,101,49,56,66,59];
  const front=[52,37,52,62,61,81,63,101,70,101];
  const bend=[55,53,31,65,41,82,36,101,45,101];
  const poses={
   stand:[sitting,[60,37,60,62,60,82,60,101,69,101,65,53,70,69],seat],
   squat:[up,[42,44,31,69,50,80,46,101,55,101,59,50,78,50],chair],
   calf:[up,[46,31,46,56,46,76,46,95,55,101,60,44,78,50],chair],
   hip:[up,[...up.slice(0,2),46,62,35,78,24,94,33,96,...up.slice(10)],chair,"fixed"],
   legcurl:[up,[...up.slice(0,6),27,83,27,92,...up.slice(10)],chair,"fixed"],
   side:[[...front,37,46,19,50],[...front.slice(0,4),68,75,84,88,91,88,37,46,19,50],"M19 104V50H12M19 77H4","side"],
   wall:[[42,38,38,63,35,82,32,101,41,101,61,38,80,38],[60,44,49,67,40,84,32,101,41,101,73,55,80,38],"M83 13V104"],
   curl:[relaxed,[...relaxed.slice(0,12),58,38]],
   front:[relaxed,[...relaxed.slice(0,10),63,39,80,37]],
   extend:[sitting,[35,47,35,75,60,75,86,75,86,66,49,56,66,59],seat,"fixed"],
   march:[relaxed,[46,37,46,62,66,63,66,82,75,82,46,53,47,70],"","fixed"],
   lateral:[[...front,62,52,67,69],[...front,72,39,89,37],"","mirror"],
   press:[[...front,69,46,69,29],[...front,61,21,59,4],"","mirror"],
   row:[[...bend,56,70,57,87],[...bend,38,53,44,69]]
  };
  const [a,b,prop="",kind]=poses[key];
  let endPose=false;
  const path=(coords,color,width)=>{
    const line=p=>"M"+coords(p).join(" "),x=line(a),y=line(b);
    return '<path stroke="'+color+'" stroke-width="'+width+'" d="'+(endPose?y:x)+'">'+(live&&x!==y?'<animate attributeName="d" values="'+[x,x,y,y,x].join(";")+'" keyTimes="0;.09;.48;.58;1" dur="4s" repeatCount="indefinite"/>':"")+'</path>';
  };
  const leg=p=>p.slice(2,10),arm=p=>[...p.slice(0,2),...p.slice(10)],mirror=f=>p=>f(p).map((v,i)=>i%2?v:104-v);
  const draw=()=>{
  const arms=path(arm,"#68e1aa",6);
  const body=(prop?'<path stroke="#8195a3" stroke-width="3" d="'+prop+'"/>':"")+
    (kind==="fixed"?path(()=>leg(a),"#547897",6):kind?path(()=>mirror(leg)(a),"#547897",6):"")+
    path(leg,"#85cafa",7)+path(p=>p.slice(0,4),"#eef6ff",10)+path(p=>[p[0],p[1]-12,p[0]+.1,p[1]-12],"#eef6ff",13)+
    (kind==="mirror"?path(mirror(arm),"#68e1aa",6):kind==="side"?path(p=>[52,37,66,47,78,56],"#68e1aa",6):"")+arms+
    (exerciseGroups[key][1]==="Butelki"?path(p=>[p[12]-4,p[13],p[12]+4,p[13]],"#ffcc66",8):"");
  return body;};
  const svg='<svg aria-label="'+gymMoves[key][0]+'" role="img" viewBox="0 0 '+(live?108:238)+' 112" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="#587180" stroke-width="2" d="M5 105H'+(live?103:233)+'"/>'+draw();
  if(!live){endPose=true;return svg+'<path stroke="#68e1aa" stroke-width="3" d="M107 53H128M120 45L128 53L120 61"/><g transform="translate(130 0)">'+draw()+'</g></svg>';}
  return svg+'</svg><button type="button" class="secondary exercisePause">Zatrzymaj ruch</button>';
}
document.addEventListener("click",e=>{
  if(!e.target.matches(".exercisePause"))return;
  const svg=e.target.previousElementSibling;
  if(svg.animationsPaused())svg.unpauseAnimations();else svg.pauseAnimations();
  e.target.textContent=svg.animationsPaused()?"Pokaż ruch":"Zatrzymaj ruch";
});

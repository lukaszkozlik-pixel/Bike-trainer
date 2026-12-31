/* --- Motywy --- */
const HUES={green:["Zielony",152],blue:["Niebieski",212],violet:["Fioletowy",265],orange:["Pomarańczowy",28]};
const darkQuery=matchMedia("(prefers-color-scheme: dark)");
const pref=(key,fallback)=>{try{return preferences.getItem(key)||fallback;}catch(e){return fallback;}};
let themeMode=pref("eliteTrainTheme","system"),accent=pref("eliteTrainAccent","green");
function applyTheme(){
  const theme=typeof scheduledNight==="function"&&scheduledNight()?"dark":themeMode==="system"?(darkQuery.matches?"dark":"light"):themeMode,root=document.documentElement;
  root.dataset.theme=theme;root.style.setProperty("--h",(HUES[accent]||HUES.green)[1]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",theme==="dark"?"#0f1512":"#f6faf7");
  drawArt();
  for(const b of document.querySelectorAll("[data-mode],[data-accent]"))b.setAttribute("aria-pressed",b.dataset.mode===themeMode||b.dataset.accent===accent);
}
settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",`<div class="card" id="themeCard"><h3>Wygląd</h3><div class="seg">${[["system","System"],["light","Jasny"],["dark","Ciemny"]].map(([k,n])=>`<button type="button" data-mode="${k}">${n}</button>`).join("")}</div><div class="swatches">${Object.entries(HUES).map(([k,[n,h]])=>`<button type="button" data-accent="${k}" aria-label="${n}" title="${n}" style="background:hsl(${h} 55% 55%)"></button>`).join("")}</div></div>`);
$("themeCard").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.mode){themeMode=b.dataset.mode;preferences.setItem("eliteTrainTheme",themeMode);}
  else if(b.dataset.accent){accent=b.dataset.accent;preferences.setItem("eliteTrainAccent",accent);}
  applyTheme();};

/* --- Generowane tło: góry i droga w kolorze motywu --- */
const artSeed=Math.floor(Math.random()*1e6);
function drawArt(){
  const root=document.documentElement,h=(HUES[accent]||HUES.green)[1],light=root.dataset.theme==="light";
  let seed=artSeed;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320" preserveAspectRatio="xMidYMax slice">';
  [light?[84,77,69]:[13,17,21]][0].forEach((l,i)=>{ // trzy pasma, od najdalszego
    let d=`M0 320V${130+i*55}`;for(let x=40;x<=400;x+=40)d+=`L${x} ${90+i*60+rnd()*(90-i*15)}`;
    svg+=`<path d="${d}V320Z" fill="hsl(${h},${light?40:30}%,${l}%)"/>`;
  });
  svg+=`<path d="M190 320C260 290 130 275 215 255S230 232 205 222" fill="none" stroke="hsl(${h},70%,${light?45:55}%)" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/></svg>`;
  root.style.setProperty("--bg-art",`url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
darkQuery.addEventListener("change",applyTheme);applyTheme();

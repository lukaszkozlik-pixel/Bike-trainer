/* Demo ma własne ustawienia również po uruchomieniu na tym samym serwerze. */
const DEMO=document.documentElement.hasAttribute("data-demo");
const preferences={
  prefix:DEMO?"demo:":"",
  getItem(key){
    try{return localStorage.getItem(this.prefix+key);}catch(e){return null;}
  },
  setItem(key,value){localStorage.setItem(this.prefix+key,value);},
  export(){
    const keys=Object.keys(localStorage).filter(k=>k.startsWith(this.prefix+"eliteTrain"));
    return Object.fromEntries(keys.map(k=>[k.slice(this.prefix.length),localStorage.getItem(k)]));
  }
};

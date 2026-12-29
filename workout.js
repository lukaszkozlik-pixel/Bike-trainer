/* FIT Workout: plik typu 5, komunikaty Workout (26) i Workout Step (27).
   Obsługujemy wyłącznie interwały czasowe z jednoznacznym celem mocy. */
function decodeWorkout(buffer,ftp){
  const v=new DataView(buffer);
  const fail=msg=>{throw new Error(msg||"Nieprawidłowy plik FIT.");};
  if(v.byteLength<14||v.byteLength>2097152||v.getUint32(8)!==0x2e464954)fail();
  let pos=v.getUint8(0);
  const end=pos+v.getUint32(4,true);
  if(![12,14].includes(pos)||end+2!==v.byteLength)fail();
  let crc=0;
  for(let i=pos===14&&v.getUint16(12)===0?14:0;i<v.byteLength;i++){
    crc^=v.getUint8(i);
    for(let b=0;b<8;b++)crc=(crc&1)?(crc>>1)^0xa001:crc>>1;
  }
  if(crc)fail("Błędna suma kontrolna FIT.");
  const defs=[],steps=[];
  let type,workout;
  const byte=()=>{if(pos>=end)fail();return v.getUint8(pos++);};
  while(pos<end){
    const header=byte(),id=header&15;
    if(header&128)fail("Skompresowane znaczniki czasu nie są obsługiwane. Wybierz plan FIT Workout.");
    if(header&64){
      byte();const le=byte()===0;
      const number=v.getUint16(pos,le);pos+=2;
      const fields=[];
      for(let i=byte();i;i--)fields.push([byte(),byte(),byte()]);
      if(header&32)for(let i=byte();i;i--){byte();fields.push([-1,byte(),byte()]);}
      defs[id]={number,fields,le};continue;
    }
    const def=defs[id];if(!def)fail();
    const row={};
    for(const [key,n] of def.fields){
      if(pos+n>end)fail();
      if(n===1)row[key]=v.getUint8(pos);
      if(n===2)row[key]=v.getUint16(pos,def.le);
      if(n===4)row[key]=v.getUint32(pos,def.le);
      pos+=n;
    }
    if(def.number===0)type=row[0];
    if(def.number===26)workout=row;
    if(def.number===27)steps.push(row);
  }
  if(type!==5||!workout||!steps.length)fail("Wybierz plan FIT Workout. Zapis aktywności FIT nie zawiera planu interwałów.");
  if(![0,2,255,undefined].includes(workout[4]))fail("Wybierz trening rowerowy.");
  if(workout[6]!=null&&workout[6]!==steps.length)fail("Niekompletny plan FIT.");
  const result=[],offsets=new Map();
  let duration=0;
  function add(seconds,watts,pct,cad){
    if(!(seconds>=1&&watts>0&&watts<=32767)||result.length>=2000||(duration+=seconds)>86400)fail("Nieprawidłowy czas, moc lub zbyt długi trening.");
    result.push({seconds,watts,end:duration,...(cad?{cad}:{}),...(pct?{pct}:{})});
  }
  function watts(value){
    if(value>1000)return value-1000;
    if(!ftp)fail("Trening używa procentów FTP. Najpierw ustaw FTP.");
    return value*ftp/100;
  }
  for(const s of steps){
    if(!Number.isInteger(s[254])||offsets.has(s[254]))fail();
    offsets.set(s[254],result.length);
    if(s[1]===6){
      const start=offsets.get(s[2]);
      if(start==null||start>=result.length||!(s[4]>=1&&s[4]<=2000))fail("Nieprawidłowy blok powtórzeń.");
      const block=result.slice(start);
      for(let j=1;j<s[4];j++)for(const p of block)add(p.seconds,p.watts,p.pct,p.cad);
      continue;
    }
    if(s[1]!==0||s[3]!==4||s[4]!==0||!(s[5]>0&&s[6]>=s[5]&&s[6]<0xffffffff)||(s[5]>1000)!==(s[6]>1000))
      fail("Wymagane są odcinki czasowe z mocą w W lub % FTP. Strefy, kroki otwarte i cele dystansowe nie są obsługiwane.");
    add(s[2]/1000,Math.round((watts(s[5])+watts(s[6]))/2),s[6]<=1000?(s[5]+s[6])/2:null,s[19]===3&&s[20]===0&&s[21]>0&&s[22]<=250?Math.round((s[21]+s[22])/2):null);
  }
  return result;
}

"""Pakiety sterujące aplikacji produkcyjnej z symulacją potwierdzeń BLE."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
    g=b.new_page()
    g.goto((root/"index.html").as_uri())
    g.wait_for_function("!!state.db")
    result=g.evaluate("""async()=>{
      const packets=[];
      state.device={gatt:{connected:true}};
      state.controlGranted=true;
      state.control={async writeValueWithResponse(bytes){
        packets.push(Array.from(bytes));
        onControlResponse({target:{value:new DataView(Uint8Array.from([128,bytes[0],1]).buffer)}});
      }};
      state.ranges=await readTargetRanges({getCharacteristic:async id=>({readValue:async()=>{
        const v=new DataView(new ArrayBuffer(6));
        for(const [i,n] of (id===0x2ad8?[30,600,5]:[0,500,10]).entries())v.setInt16(i*2,n,true);
        return v;
      }})},12);
      let rejected=false;
      try{checkTrainer({mode:"power",value:650})}catch(e){rejected=true}
      state.free=true;state.running=true;
      state.trainer={mode:"power",value:300};await trainerTick();
      state.trainer={mode:"resistance",value:120};await trainerTick();
      state.running=false;await easeOff();
      return {packets,rejected};
    }""")
    assert result=={"packets":[[5,44,1],[4,120,0],[4,0,0]],"rejected":True},result
    print("OK   FTMS • moc, opór, minimum i odrzucenie wartości poza zakresem")
    b.close()

// node tests/traffic.js — każdy wariant obejmuje 20 minut ruchu.
const assert=require("node:assert/strict");process.chdir(__dirname+"/..");
const vm=require("vm"),fs=require("fs");
const ctx={scenePrefs:{cyclists:true,cars:true,blink:true},roadWidthM:6,document:{addEventListener(){}}};
vm.runInNewContext(fs.readFileSync("traffic.js","utf8")+fs.readFileSync("world.js","utf8"),ctx);
for(const speed of [0,3,7,10,14,18]){
 const fleet={};let passed=0,wait=0,close=0,cc=0,max=0,ex=[];
 for(let i=0;i<12000;i++){
  const t=i*.1,d=1000+speed*t,objects=ctx.worldTraffic(d,60000,t,1000,fleet);
  max=Math.max(max,fleet.cars.length);
  const bikes=objects.filter(o=>o.kind==="bike").concat({at:d,side:1.5,speed});
  for(const c of objects.filter(o=>o.kind==="car")){
    if(c.passing&&c.dir===1&&Math.abs(c.at-d)<1)passed++;
    if(c.v<8&&!c.passing)wait++;
    for(const b of bikes)if(Math.abs(c.at-b.at)<4&&Math.abs(c.side-b.side)<1.55){
      close++;if(!ex.length)ex=[t,c.at,c.side,c.dir,c.phase,b.at,b.side,b.speed];
    }
    for(const b of objects)if(b.kind==="car"&&b!==c&&Math.abs(c.at-b.at)<4.5&&Math.abs(c.side-b.side)<1.85)cc++;
  }
 }
 assert.equal(close,0,JSON.stringify(ex));assert.equal(cc,0);assert.ok(max<=8&&wait>0);
 if(speed<12)assert.ok(passed>0);
 console.log("OK",speed,"m/s, maksymalnie",max,"samochody w pamięci");
}

const signs=ctx.routeWarnings(700,d=>Math.max(0,Math.min(90,d-90)),d=>Math.min(200,Math.max(0,d-200))*.08-Math.max(0,d-500)*.06);
assert.deepEqual(Array.from(signs,s=>s.turn||s.grade),[1,8,-6]);
assert.ok(!ctx.clearOfRoad([[10,10,-20,-20]],0,0,6));
assert.ok(ctx.clearOfRoad([[10,10,-20,-20]],12,-12,6));
assert.ok(ctx.tailPulse(0)&&!ctx.tailPulse(.55)&&ctx.tailPulse(.55,2));
const fleet={time:0,d:600,cars:[{kind:'car',at:579,v:12,dir:1,phase:0,side:1.5,speed:12}]};
ctx.driveTraffic(fleet,600,2000,.1,0,[{at:618,speed:-6,side:-2.3}]);
assert.equal(fleet.cars[0].phase,0);
ctx.driveTraffic(fleet,600,2000,.2,0,[]);
assert.ok(fleet.cars[0].phase>0);
console.log("OK zakręt, podjazd, zjazd, odstęp drzew, miganie, zajęty i wolny pas");

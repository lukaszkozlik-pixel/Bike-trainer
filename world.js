/* Dekoracyjny ruch i pobocze. Wszystkie odległości odnoszą się do śladu,
   pojazdy nie modyfikują wyniku, czujników ani sterowania trenażerem. */
function daylightAt(mode,date=new Date()){
  const hour=({dawn:6.65,day:13,dusk:18.35,night:23})[mode]??(date.getHours()+date.getMinutes()/60);
  const sun=Math.sin((hour-6)*Math.PI/12);
  return {hour,angle:(hour-6)*Math.PI/12,sun,dark:Math.max(0,Math.min(1,(.32-sun)*2.1)),night:sun<.16};
}
function worldTraffic(d,total,time,start){
  const out=[];
  function lane(kind,offset,speed,gap,side){
    const base=start+offset+time*speed;
    for(let i=Math.ceil((Math.max(0,d-115)-base)/gap);base+i*gap<=Math.min(d+300,total);i++){
      const at=base+i*gap;
      if(at<1||at>total-1)continue;
      // Wolniejszy zawodnik zjeżdża bliżej pobocza na czas wyprzedzania.
      const close=Math.min(1,Math.max(0,(22-Math.abs(at-d))/15));
      const drift=kind==="bike"&&speed>0?.97*close*close*(3-2*close):0;
      out.push({kind,at,side:side+drift,speed,index:Math.abs(i)});
    }
  }
  if(scenePrefs.cyclists){
    lane("bike",36,5.25,203,roadWidthM/4);
    lane("bike",110,-6.6,365,-2.36);
  }
  if(scenePrefs.cars)lane("car",154,-10.5,340,-1.24);
  return out;
}
// Uproszczone cienie obiektów na powierzchni terenu, pod pasem nachylenia.
function worldShadows(data,light){
  const features=[];
  if(!scenePrefs.shadows||light.sun<=0)return {type:"FeatureCollection",features};
  const seen=new Set(),length=Math.min(2.4,.75/Math.max(.15,light.sun));
  for(const f of data.features){
    const {object,top,group}=f.properties;
    if(seen.has(object)||(!group&&top<4))continue;
    seen.add(object);
    const ring=f.geometry.coordinates[0];
    const dx=-Math.cos(light.angle)*top*length/(111320*Math.cos(ring[0][1]*Math.PI/180));
    const dy=top*length*.46/111320;
    const points=ring.slice(0,-1).flatMap(([x,y])=>[[x,y],[x+dx,y+dy]]);
    points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const half=arr=>{
      const h=[];
      for(const p of arr){
        while(h.length>1){
          const a=h.at(-2),b=h.at(-1);
          if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
          h.pop();
        }
        h.push(p);
      }
      return h.slice(0,-1);
    };
    const hull=half(points).concat(half(points.reverse()));
    if(hull.length<3)continue;
    hull.push(hull[0]);features.push({type:"Feature",properties:{},geometry:{type:"Polygon",coordinates:[hull]}});
  }
  return {type:"FeatureCollection",features};
}
// Ten sam rozmiar odniesienia co w kamerze modelu gracza (±1,94 m).
// Skala zależy od zoomu i szerokości geograficznej. Perspektywę liczy WebGL.
function trafficRiderScale(zoom,unit){
  return Math.round(riderPixels(zoom))/(3.88*unit*512*2**zoom);
}
function roadMesh(map,center,d,time,light,moving){
  const origin=maplibregl.MercatorCoordinate.fromLngLat(center),unit=origin.meterInMercatorCoordinateUnits();
  const out=[],tau=Math.PI*2,ink=0x202c40,white=0xf5f4e3,steel=0x919ead;
  const total=state.totalM,terrain=map.getTerrain();
  const locate=(dist,side)=>{
    const p=pointAt(Math.max(0,Math.min(total,dist))),a=bikeHeading(Math.max(0,Math.min(total,dist)),2)*tau/360;
    const x=Math.sin(a),y=-Math.cos(a);
    const v=maplibregl.MercatorCoordinate.fromLngLat([p.lon,p.lat]);
    v.x-=side*y*unit;v.y+=side*x*unit;
    return {x,y,X:(v.x-origin.x)/unit,Y:(v.y-origin.y)/unit,Z:terrain?map.queryTerrainElevation(v.toLngLat())||0:0};
  };
  let frame,slope=0,modelScale=1;
  function place(at,side,tilt=false){
    frame=locate(at,side);slope=0;modelScale=1;
    if(terrain&&tilt)slope=Math.max(-.4,Math.min(.4,(locate(at+1,side).Z-locate(at-1,side).Z)/2));
  }
  function pt([a,b,c]){
    a*=modelScale;b*=modelScale;c*=modelScale;
    return [frame.X+a*frame.x-b*frame.y,frame.Y+a*frame.y+b*frame.x,frame.Z+c+a*slope];
  }
  function face(points,col,shade=1,opacity=1){
    const rgb=[(col>>16)*shade/255,((col>>8)&255)*shade/255,(col&255)*shade/255];
    const v=points.map(pt);
    for(let i=2;i<v.length;i++)for(const p of [v[0],v[i-1],v[i]])out.push(...p,...rgb,opacity);
  }
  function loft(x,y,z,w,l,h,col,top=1,shift=0,n=4){
    const ring=(r,k)=>Array.from({length:n},(_,i)=>{
      const a=(i+.5)*tau/n,s=n===4?Math.SQRT2:1;
      return [x+shift*k+Math.cos(a)*w*r*s/2,y+Math.sin(a)*l*r*s/2,z+h*k];
    });
    const low=ring(1,0),high=ring(top,1);
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      face([low[i],low[j],high[j],high[i]],col,.78+.18*Math.cos((i+1)*tau/n+light.angle));
    }
    if(top)face(high,col,1.05);
  }
  const shade=(a,b,w,h,opacity=.28,color=0x102338)=>{
    face(Array.from({length:14},(_,i)=>[a+Math.cos(tau*i/14)*w,b+Math.sin(tau*i/14)*h,.065]),color,1,opacity);
  };
  function halo(center,edge,strength){
    const c=pt(center),rgb=[1,.89,.53];
    for(let i=0;i<24;i++){
      out.push(...c,...rgb,strength,...pt(edge(tau*i/24)),...rgb,0,...pt(edge(tau*(i+1)/24)),...rgb,0);
    }
  }
  function glow(x,y,z,r){
    halo([x,y,z],a=>[x,y+r*Math.cos(a),z+r*Math.sin(a)],.56);
  }
  function wheel(x,y,r,width,color){
    for(let i=0;i<16;i++){
      const p=(j,s,t)=>[x+Math.cos(tau*j/16)*s,y+t,r+.055+Math.sin(tau*j/16)*s];
      face([p(i,r,-width),p(i+1,r,-width),p(i+1,r,width),p(i,r,width)],ink);
      for(const sign of [-1,1]){
        const t=width*sign;
        face([p(i,r,t),p(i+1,r,t),p(i+1,r*.81,t),p(i,r*.81,t)],ink);
        if(color)face([p(i,r*.81,t),p(i+1,r*.81,t),p(i,0,t)],color);
      }
    }
  }
  function car(i){
    const color=[0x287aaf,0xe3e6e9,0xc74632,0xcabda4][i%4];
    loft(0,0,.26,4.2,1.76,.64,color,.97);
    loft(.16,0,.9,2.9,1.67,.61,0x354960,.7,.14);
    loft(.3,0,1.51,2.09,1.2,.08,color,.95);
    loft(-2.11,0,.38,.04,.94,.27,ink);
    loft(-2.14,0,.47,.03,.43,.105,white);
    for(const s of [-1,1]){
      loft(.34,.72*s,.9,.13,.24,.63,color);
      loft(-.79,.94*s,1.01,.22,.21,.115,color);
      face([[-2.13,.61*s-.19,.68],[-2.13,.61*s+.19,.68],[-2.13,.61*s+.19,.84],[-2.13,.61*s-.19,.84]],0xfff8cf);
      if(light.night)glow(-2.14,.61*s,.76,.53);
      loft(2.1,.65*s,.61,.04,.4,.22,0xff4343);
      for(const x of [-1.34,1.32])wheel(x,.84*s,.315,.11,steel);
    }
  }
  function cyclist(i,sign){
    const jersey=[0xff713b,0x5281f1,0xffcb25,0xe555a4][i%4],skin=0xe6a078;
    const rod=(a,b,r,col)=>{
      const p=(v,s,h)=>[v[0]*sign,v[1]+s*r,v[2]+h*r];
      for(const s of [-1,1]){
        face([p(a,s,-1),p(b,s,-1),p(b,s,1),p(a,s,1)],col);
        face([p(a,-1,s),p(b,-1,s),p(b,1,s),p(a,1,s)],col,.87);
      }
    };
    wheel(-.52,0,.34,.026);wheel(.52,0,.34,.026);
    const bb=[0,0,.36],seat=[-.19,0,1.02],bar=[.4,0,.98];
    for(const [a,b] of [[bb,seat],[bb,bar],[seat,bar],[seat,[-.52,0,.39]],[bb,[-.52,0,.39]],[bar,[.52,0,.39]]])rod(a,b,.025,jersey);
    loft(-.16*sign,0,.995,.32,.34,.22,ink,.88);
    loft(-.13*sign,0,1.17,.33,.32,.33,jersey,1.14,.36*sign,7);
    loft(.35*sign,0,1.45,.21,.22,.24,skin,1,0,7);
    loft(.34*sign,0,1.64,.34,.28,.13,white,.6,0,8);
    const phase=time*(8.1+i%3);
    for(const s of [-1,1]){
      const foot=[.17*s*Math.cos(phase),.115*s,.36-.17*s*Math.sin(phase)];
      const knee=[.14+.09*s*Math.cos(phase),.12*s,.71-.12*s*Math.sin(phase)];
      rod([-.17,.11*s,1.07],knee,.077,ink);rod(knee,foot,.048,skin);
      rod(foot,[foot[0]+.13,foot[1],foot[2]],.048,white);
      rod([.19,.15*s,1.44],[.26,.19*s,1.25],.065,jersey);
      rod([.26,.19*s,1.25],[.45,.19*s,1],.045,skin);
    }
  }
  if(moving){
    for(const o of worldTraffic(d,total,time,state.startM||0)){
      place(o.at,o.side,true);
      if(o.kind==="bike")modelScale=trafficRiderScale(map.getZoom(),unit);
      if(scenePrefs.shadows&&!light.night)shade(0,0,o.kind==="car"?2.24:1,o.kind==="car"?1:.36);
      if(o.kind==="car")car(o.index);else cyclist(o.index,Math.sign(o.speed));
    }
    if(light.night&&scenePrefs.bikeLights){
      for(let j=1;j<=12;j++){
        place(d+j,rideLane(map.getPitch(),map.getZoom()),true);
        const w=.24+j*.16;
        for(const sign of [-1,1]){
          const a=pt([-.5,0,.115]),b=pt([.5,0,.115]);
          const u=pt([-.5,w*sign,.115]),v=pt([.5,(w+.16)*sign,.115]);
          const rgb=[1,.97,.78],power=.53*(13-j)/12;
          out.push(...a,...rgb,power,...b,...rgb,power-.53/12,...u,...rgb,0,
                   ...b,...rgb,power-.53/12,...u,...rgb,0,...v,...rgb,0);
        }
      }
    }
  }else{
    const begin=Math.max(0,d-150),end=Math.min(total,d+340);
    const rand=n=>Math.abs(Math.sin(n*37.76)*43758.54)%1;
    for(let at=Math.ceil(begin/20)*20;at<=end;at+=20){
      const i=at/20,side=i%2?1:-1;
      if(scenePrefs.plants){
        const r=rand(i+8);
        place(at+2,side*(7+5*r));
        if(scenePrefs.shadows&&!light.night)shade(0,0,1.65,1.1);
        for(let j=0;j<3;j++)loft(j*.94-1,0,-.25,1.4,1.45,.95+rand(i+j),[0x4d843a,0x769743,0x336944][j],.48,0,7);
        if(r>.57&&scenePrefs.trees){
          loft(0,0,0,.29,.29,3.8,0x74503a);
          loft(0,0,2.1,3.55,3.55,2.2,0x4a8145,.81,0,8);
          loft(0,0,4.3,2.89,2.89,1.85,0x76a04c,.22,0,8);
        }
      }
      if(scenePrefs.lamps&&i%3===0){
        place(at,side*5.1);
        loft(0,0,-.42,.16,.16,6.6,0x546273,.62);
        loft(0,-.78*side,6.07,.12,1.65,.12,steel);
        loft(0,-1.58*side,6.01,.43,.78,.18,ink);
        loft(0,-1.58*side,5.95,.36,.67,.06,light.night?0xffea92:white);
        if(light.night){
          glow(-.24,-1.58*side,6,.83);
          halo([0,-2.6*side,.105],a=>[4.4*Math.cos(a),-2.6*side+3*Math.sin(a),.105],.47);
        }
      }
      const bend=((bikeHeading(Math.min(total,at+23))-bikeHeading(at)+540)%360)-180;
      if(scenePrefs.signs&&Math.abs(bend)>23){
        place(at,4.45);
        loft(0,0,-.42,.085,.085,2.74,steel);
        const tri=(x,r,col)=>face([[x,0,2.37+.66*r],[x,-.67*r,2.37-.49*r],[x,.67*r,2.37-.49*r]],col);
        tri(-.06,1,0xbf3028);tri(-.08,.79,0xffda49);
        const s=Math.sign(bend);
        face([[-.11,-s*.2,2.08],[-.11,-s*.07,2.08],[-.11,-s*.07,2.36],[-.11,-s*.2,2.49]],ink);
        face([[-.11,-s*.2,2.49],[-.11,-s*.07,2.36],[-.11,s*.2,2.36],[-.11,s*.2,2.49]],ink);
      }
      if(scenePrefs.rails&&(Math.abs(bend)>12||Math.abs(roadTilt(at))>5)){
        const bank=bend>0?-4.1:4.1;
        for(let j=0;j<20&&at+j+4<=total;j+=4){
          place(at+j+2,bank,true);loft(0,0,-.38,.14,.15,1.26,steel);
          loft(0,0,.59,4.12,.13,.27,0xd3dce2);
          loft(0,-Math.sign(bank)*.08,.65,.16,.05,.14,bank>0?0xff5338:white);
        }
      }
      if(scenePrefs.km&&at>0&&i%5===0){
        place(at,3.95);
        loft(0,0,-.28,.19,.26,1.31,white,.9);
        loft(-.01,0,.67,.21,.27,.25,0xd93323);
        if(at%1000===0){
          loft(0,0,1,.15,.99,.62,0x116c57);
          const str=String(at/1000);
          for(let k=0;k<str.length;k++){
            const mid=(k-(str.length-1)/2)*.28;
            for(const seg of ["abcdef","bc","abged","abgcd","fgbc","afgcd","afgecd","abc","abcdefg","abcdfg"][+str[k]]){
              const index="abcdefg".indexOf(seg),h=[0,3,6].includes(index);
              loft(-.09,mid+[0,.1,.1,0,-.1,-.1,0][index],1.29+[.2,.1,-.1,-.2,-.1,.1,0][index],.02,h?.21:.035,h?.04:.2,white);
            }
          }
        }
      }
    }
  }
  return {vertices:new Float32Array(out),origin,unit};
}
function mountRoadWorld(map){
  const empty={type:"FeatureCollection",features:[]};
  let scenery=empty,light,stamp="",fixedKey="",lastPoints,dirty=true;
  const before=["grade-base","casing","scenery"].find(id=>map.getLayer(id));
  map.addSource("world-shadows",{type:"geojson",data:empty});
  map.addLayer({id:"world-shadows",source:"world-shadows",type:"fill",paint:{"fill-color":"#192d47","fill-opacity":.24,"fill-antialias":false}},before);
  function illuminate(){
    const active=sceneOptions.world&&map.getPitch()>=20;
    const next=daylightAt(scenePrefs.daytime);
    const key=[active,scenePrefs.daytime,Math.floor(next.hour*12),scenePrefs.shadows,scenePrefs.bikeLights].join("/");
    if(stamp===key)return;
    stamp=key;light=next;dirty=true;
    map.bikeLit=active&&scenePrefs.bikeLights&&light.night;
    map.getSource("world-shadows").setData(active?worldShadows(scenery,light):empty);
    map.worldDark=active?light.dark:0;
    if(active)map.setSky({"sky-color":light.night?"#182749":light.dark?"#e59b75":"#519deb",
      "horizon-color":light.night?"#53648d":light.dark?"#ffbb7e":"#f6fcff","fog-color":light.night?"#52658a":"#d6e5ec",
      "sky-horizon-blend":.68,"horizon-fog-blend":.45,"fog-ground-blend":.48});
    if(active)map.setLight({anchor:"map",position:[1.5,(light.hour*15+360)%360,40],intensity:.42});
    if(map===state.map&&state.positionMarker)turnBike();
    map.triggerRepaint();
  }
  map.worldScenery=data=>{scenery=data;stamp="";illuminate();};
  map.updateWorld=()=>{dirty=true;stamp="";illuminate();};
  map.on("pitchend",illuminate);
  map.on("terrain",()=>{dirty=true;});
  map.on("sourcedata",e=>{if(e.sourceId==="heights"&&e.tile)dirty=true;});
  const timer=setInterval(illuminate,30000);
  map.once("remove",()=>{clearInterval(timer);delete map.worldScenery;delete map.updateWorld;});
  illuminate();
  let program,vao,matrix,ambient,overlay,buffers;
  function init(gl){
    program=gl.createProgram();
    function shader(type,text){
      const s=gl.createShader(type);
      gl.shaderSource(s,"#version 300 es\n"+text);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,`layout(location=0) in vec3 point;
      layout(location=1) in vec4 color;
      uniform mat4 projection;uniform vec4 tint;uniform float ambient;
      out vec4 paint;
      void main(){
        gl_Position=projection*vec4(point,1.);
        paint=tint.a>0.?tint:vec4(color.rgb*mix(ambient,1.,step(.98,color.r)),color.a);
      }`);
    shader(gl.FRAGMENT_SHADER,`precision highp float;in vec4 paint;out vec4 frag;
      void main(){frag=vec4(paint.rgb*paint.a,paint.a);}`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    matrix=gl.getUniformLocation(program,"projection");ambient=gl.getUniformLocation(program,"ambient");
    overlay=gl.getUniformLocation(program,"tint");vao=gl.createVertexArray();
    buffers=[0,1,2].map(()=>({buffer:gl.createBuffer()}));
    dirty=true;
  }
  const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  const screen=new Float32Array([-1,-1,0,0,0,0,1, 3,-1,0,0,0,0,1, -1,3,0,0,0,0,1]);
  map.addLayer({id:"road-world",type:"custom",renderingMode:"3d",
    onAdd(m,gl){init(gl);},
    render(gl,args){
      if(!light||!sceneOptions.world||map.getPitch()<20||state.map!==map||state.free||state.points.length<2)return;
      const d=map.worldDistance??state.positionM;
      const time=map.worldTime??getElapsed();
      const m=args.defaultProjectionData.mainMatrix;
      gl.useProgram(program);gl.bindVertexArray(vao);gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(ambient,1-light.dark*.53);
      function draw(index,mesh){
        const b=buffers[index];
        gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
        if(mesh){
          b.origin=mesh.origin;b.unit=mesh.unit;b.count=mesh.vertices.length/7;
          gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,index===1?gl.STREAM_DRAW:gl.STATIC_DRAW);
        }
        if(!b.count)return;
        gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
        gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
        if(b.origin){
          const a=new Float32Array(16);
          for(let i=0;i<12;i++)a[i]=m[i]*b.unit;
          for(let i=0;i<4;i++)a[12+i]=m[12+i]+m[i]*b.origin.x+m[4+i]*b.origin.y;
          gl.uniformMatrix4fv(matrix,false,a);
        }else gl.uniformMatrix4fv(matrix,false,identity);
        gl.drawArrays(gl.TRIANGLES,0,b.count);
      }
      if(light.dark>0){
        gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
        const dusk=Math.max(0,1-Math.abs(light.sun)*3);
        gl.uniform4f(overlay,.025+.48*dusk,.065+.12*dusk,.18,light.dark*.57);
        draw(2,buffers[2].count?null:{vertices:screen});
        gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
      }
      gl.uniform4f(overlay,0,0,0,0);
      if(map.getZoom()>=15){
        const key=Math.floor(d/60);
        const refresh=dirty||fixedKey!==key||lastPoints!==state.points;
        fixedKey=key;lastPoints=state.points;dirty=false;
        const center=pointAt(d),origin=[center.lon,center.lat];
        draw(0,refresh?roadMesh(map,origin,d,time,light,false):null);
        if(scenePrefs.cars||scenePrefs.cyclists||map.bikeLit)draw(1,roadMesh(map,origin,d,time,light,true));
      }
      gl.bindVertexArray(null);
    },
    onRemove(m,gl){
      for(const b of buffers)gl.deleteBuffer(b.buffer);
      gl.deleteProgram(program);gl.deleteVertexArray(vao);
    }
  });
  map.on("webglcontextrestored",()=>init(map.getCanvas().getContext("webgl2")));
}

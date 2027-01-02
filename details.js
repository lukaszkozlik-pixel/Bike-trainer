/* Warstwa koron w dronie pokrywa wielokąty lasów wraz z ich polanami.
   Modele 3D są rozmieszczane niezależnie od wzoru na podłożu. */
function droneFrame(map){
  if(!scenePrefs.canopy||!scenePrefs.trees||rideCamera()!==rideViews.drone||map.getPitch()<20)return null;
  const w=map.getContainer().clientWidth,h=map.getContainer().clientHeight;
  if(!w||!h)return null;
  const c=map.getCenter();
  const corners=[[-24,-24],[w+24,-24],[w+24,h+24],[-24,h+24]].map(p=>map.unproject(p));
  const ring=corners.concat(corners[0]).map(p=>[p.lng,p.lat]);
  const xs=corners.map(p=>p.lng),ys=corners.map(p=>p.lat);
  return {west:Math.min(...xs),east:Math.max(...xs),north:Math.max(...ys),south:Math.min(...ys),
    extent:Math.max(...corners.map(p=>p.distanceTo(c))),contains:(x,y)=>ringContains([x,y],ring)};
}
function mountCanopy(map){
  const c=document.createElement("canvas");c.width=c.height=128;
  const ctx=c.getContext("2d");
  let seed=1042;
  const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<118;i++){
    const x=rnd()*128,y=rnd()*128,r=2+rnd()*3;
    const green=["#408357b0","#558f56b0","#32714fa6","#629753b0"][i%4];
    for(const a of [-128,0,128])for(const b of [-128,0,128]){
      const dot=(u,v,size,color)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x+a+u,y+b+v,size,0,Math.PI*2);ctx.fill();
      };
      dot(1,1,r,"#264f383c");dot(0,0,r,green);dot(-.8,-1,r*.67,"#abd47570");
    }
  }
  map.addImage("crowns",ctx.getImageData(0,0,128,128),{pixelRatio:1.6});
  map.addSource("woods",{type:"geojson",data:{type:"FeatureCollection",features:[]}});
  const before=["local-edges","grade-base","casing"].find(id=>map.getLayer(id));
  map.addLayer({id:"forest-floor",type:"fill",source:"woods",layout:{visibility:"none"},paint:{"fill-pattern":"crowns",
    "fill-opacity":["interpolate",["linear"],["zoom"],12,.92,16,.73,19,.15]}},before);
  let old=null,on=false;
  return (data,show)=>{
    if(show&&data!==old){
      old=data;
      map.getSource("woods").setData({type:"FeatureCollection",features:data.filter(f=>f.properties.trees)});
    }
    if(on!==show){
      map.setLayoutProperty("forest-floor","visibility",show?"visible":"none");on=show;
    }
  };
}

// Ściany mają lokalne współrzędne UV. Krawędzie okien i drzwi powstają
// w shaderze, bez osobnej geometrii dla każdego piętra i okna.
function streetscapeMesh(data,map,center){
  const origin=maplibregl.MercatorCoordinate.fromLngLat(center);
  const unit=origin.meterInMercatorCoordinateUnits(),out=[],ranges=[];
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const detailed=scenePrefs.quality!=="low",lod=scenePrefs.lod;
  const far=scenePrefs.quality==="high"?230:160;
  for(const f of data.features){
    const p=f.properties;
    if(!detailed||!p.group||(!scenePrefs.roofs&&!scenePrefs.facades))continue;
    const raw=f.geometry.coordinates[0];
    const xy=raw.slice(0,-1).map(ll=>{
      const v=maplibregl.MercatorCoordinate.fromLngLat(ll);
      return [(v.x-origin.x)/unit,(v.y-origin.y)/unit];
    });
    const d=Math.min(...xy.map(([x,y])=>Math.hypot(x,y)));
    if(d>(lod?far+50:scenePrefs.range+30)||xy.length<3)continue;
    const first=out.length/9;
    const wall=rgb(p.color),roof=rgb(p.roof);
    // Jeden poziom okapu dla całego obrysu, także na stoku.
    const terrain=map.getTerrain();
    const samples=terrain?raw.slice(0,-1).map(ll=>map.queryTerrainElevation(ll)).filter(Number.isFinite):[];
    const ground=samples.length?samples.reduce((sum,z)=>sum+z,0)/samples.length:0;
    const foot=samples.length?Math.min(...samples)-.35:0;
    const height=ground+p.top,levels=Math.max(1,Math.round(p.top/3.15));
    const paint=(points,color,shade,style=0,repeat=1)=>{
      const uv=[[0,0],[repeat,0],[repeat,levels],[0,levels]];
      for(const i of points.length===4?[0,1,2,0,2,3]:[0,1,2])
        out.push(...points[i],...color.map(v=>v*shade),...uv[i],style);
    };
    let longest=0,index=0,area=0;
    for(let i=0;i<xy.length;i++){
      const [x,y]=xy[i],[u,v]=xy[(i+1)%xy.length],len=Math.hypot(u-x,v-y);
      area+=x*v-y*u;
      if(len>longest){longest=len;index=i;}
    }
    const sign=Math.sign(area);
    const textured=scenePrefs.facades&&(!lod||d<far*.65+25);
    let solid=false;
    function walls(closed){
      for(let i=0;i<xy.length;i++){
        const [x,y]=xy[i],[u,v]=xy[(i+1)%xy.length],len=Math.hypot(u-x,v-y);
        if(!len||(!closed&&len<2))continue;
        const nx=(v-y)*sign/len,ny=(x-u)*sign/len;
        const offset=closed?0:.14;
        const w=(a,b,z)=>[a+nx*offset,b+ny*offset,z];
        const style=p.group==="industry"||p.group==="farm"?3:p.group==="office"?4:p.material==="brick"?2:1;
        const bottom=closed?foot:ground;
        paint([w(x,y,bottom),w(u,v,bottom),w(u,v,height),w(x,y,height)],wall,.86-.12*nx-.08*ny,
          textured&&len>=2?(i===index?style+4:style):0,Math.max(1,Math.round(len/(style===3?6:3.6))));
      }
    }
    // Dach oparty na najdłuższej ścianie. Nie przykrywamy dziedzińców.
    const pitched=scenePrefs.roofs&&p.roofShape!=="flat"&&f.geometry.coordinates.length===1&&
      (p.roofShape||["house","farm","church"].includes(p.group));
    if(pitched&&longest>2){
      const [ax,ay]=xy[index],[bx,by]=xy[(index+1)%xy.length],u=(bx-ax)/longest,v=(by-ay)/longest;
      const along=xy.map(([x,y])=>x*u+y*v),across=xy.map(([x,y])=>y*u-x*v);
      const l=Math.min(...along),r=Math.max(...along),s=Math.min(...across),t=Math.max(...across);
      if(Math.abs(area)/2>.91*(r-l)*(t-s)&&t-s>1){
        const z=height,h=Math.min(5,(t-s)*.32,p.top*.55);
        const pt=(a,b,o=0)=>[a*u-b*v,b*u+a*v,z+o];
        const A=pt(l,s),B=pt(r,s),C=pt(r,t),D=pt(l,t);
        // Zamykamy bryłę od spodu i łączymy okap ze ścianą w tej samej siatce.
        // Osobna warstwa MapLibre może próbkować inną wysokość niż model.
        paint([A,D,C,B],roof,.65);
        solid=true;
        walls(true);
        const inset=p.roofShape==="pyramidal"?(r-l)/2:["hipped","half-hipped"].includes(p.roofShape)?Math.min((r-l)*.4,(t-s)*.4):0;
        const E=pt(l+inset,(s+t)/2,h),F=pt(r-inset,(s+t)/2,h);
        paint([A,B,F,E],roof,1.08);paint([C,D,E,F],roof,.76);
        paint([B,C,F],inset?roof:wall,.92);paint([D,A,E],inset?roof:wall,.81);
      }
    }
    if(!solid&&textured)walls(false);
    if(out.length/9>first)ranges.push({id:p.object,solid,first,count:out.length/9-first});
  }
  return {origin,unit,vertices:new Float32Array(out),ranges};
}
function mountBuildingDetails(map){
  let gl,program,vao,buffer,matrix,darkness,mesh,data,center,dirty=false,blocked=new Set();
  function init(context){
    gl=context;program=gl.createProgram();
    function shader(type,source){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,"#version 300 es\n"+source);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);gl.deleteShader(sh);
    }
    shader(gl.VERTEX_SHADER,`layout(location=0) in vec3 point;
      layout(location=1) in vec3 tint;layout(location=2) in vec3 surface;
      uniform mat4 localToClip;
      out vec3 base,tex;
      void main(){gl_Position=localToClip*vec4(point,1.);base=tint;tex=surface;}`);
    shader(gl.FRAGMENT_SHADER,`precision highp float;
      in vec3 base,tex;out vec4 frag;uniform float darkness;
      void main(){
        vec3 color=base;
        float footprint=max(fwidth(tex.x),fwidth(tex.y));
        if(tex.z>.5){
          vec2 uv=fract(tex.xy);
          float code=mod(tex.z-1.+.01,4.)+1.;
          bool entrance=tex.z>4.5&&tex.x<1.&&tex.y<1.;
          bool barn=code>2.5&&code<3.5;
          float width=entrance?(barn?.37:.16):(code>3.5?.43:.235);
          float bottom=entrance?0.:(barn?.58:.29);
          float a=abs(uv.x-.5);
          float mortar=step(.93,fract(tex.y*20.))+step(.96,fract(tex.x*10.+.5*mod(floor(tex.y*20.),2.)));
          if(code>1.5&&code<2.5)color*=1.-.055*mortar;
          if(barn)color*=.93+.07*step(.18,fract(tex.x*28.));
          if(uv.y<.045)color*=.82;
          if(a<width+.035&&uv.y>bottom-.045&&uv.y<.84){
            color=vec3(.88,.86,.78);
            if(a<width&&uv.y>bottom&&uv.y<.80){
              color=entrance?vec3(.29,.215,.17):mix(vec3(.18,.29,.36),vec3(.55,.69,.76),uv.y);
              if(!entrance&&mod(floor(tex.x)*7.+floor(tex.y)*3.+floor(base.r*17.),11.)<4.)
                color=mix(color,vec3(2.1,1.52,.62),darkness);
              if(!entrance&&(a<.014||abs(uv.y-.64)<.014))color=vec3(.84,.84,.79);
              if(entrance&&barn)color*=.8+.2*step(.1,fract(uv.y*11.));
            }
          }
        }
        // Wygaszamy detale mniejsze od piksela, zanim zaczną migotać.
        frag=vec4(mix(color,base,smoothstep(.08,.30,footprint)),1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    matrix=gl.getUniformLocation(program,"localToClip");
    darkness=gl.getUniformLocation(program,"darkness");
    vao=gl.createVertexArray();buffer=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i);}
    gl.bindVertexArray(null);dirty=true;
  }
  const layer={id:"building-details",type:"custom",renderingMode:"3d",
    onAdd(m,context){init(context);},
    render(context,args){
      if(!data||!sceneOptions.world||map.getPitch()<20||map.getZoom()<14)return;
      if(dirty){
        if(!mesh)mesh=streetscapeMesh(data,map,center);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);dirty=false;
      }
      if(!mesh?.ranges.length)return;
      const m=args.defaultProjectionData.mainMatrix,a=new Float32Array(16);
      for(let i=0;i<12;i++)a[i]=m[i]*mesh.unit;
      for(let i=0;i<4;i++)a[12+i]=m[12+i]+m[i]*mesh.origin.x+m[4+i]*mesh.origin.y;
      gl.useProgram(program);gl.bindVertexArray(vao);gl.uniformMatrix4fv(matrix,false,a);gl.uniform1f(darkness,map.worldDark||0);
      gl.disable(gl.CULL_FACE);
      let from=0;
      for(const r of mesh.ranges)if(blocked.has(r.id)){
        if(r.first>from)gl.drawArrays(gl.TRIANGLES,from,r.first-from);
        from=r.first+r.count;
      }
      if(from<mesh.vertices.length/9)gl.drawArrays(gl.TRIANGLES,from,mesh.vertices.length/9-from);
      gl.bindVertexArray(null);
    },
    onRemove(){gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);}
  };
  map.addLayer(layer);
  map.setDetailData=next=>{
    data=next;center=map.getCenter();dirty=true;
    mesh=streetscapeMesh(data,map,center);
    // Pełna bryła WebGL zastępuje obie bryły MapLibre, także w oddali.
    const solid=new Set(mesh.ranges.filter(r=>r.solid).map(r=>r.id));
    for(const f of data.features)if(solid.has(f.properties.object))f.properties.solid=true;
  };
  map.hideDetails=ids=>{blocked=new Set(ids);};
  map.on("sourcedata",e=>{if(e.sourceId==="heights"&&e.tile){mesh=null;dirty=true;}});
  map.on("terrain",()=>{mesh=null;dirty=true;});
  map.on("webglcontextrestored",()=>init(gl));
}

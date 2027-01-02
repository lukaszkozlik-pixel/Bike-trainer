/* Model w metrach, X wzdłuż drogi, Y w prawo, Z do góry.
   Jeden bufor głębi dla rowerzysty i ducha. Mapa zachowuje własny kontekst. */
const drawRider3D=(()=>{
  let renderer,failed=false;
  const tau=Math.PI*2,C=Math.cos,S=Math.sin;
  const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
  const unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
  const dark=0x172137,white=0xf5fbff,skin=0xf4ac79,red=0xff3049,steel=0xaac7d3;
  function geometry(ghost,phase,wheel,lit=false){
    const fixed=phase===undefined,out=[],mint=ghost?0xbc89ff:0x00d6b1;
    function tri(a,b,c,col){
      for(const p of [a,b,c])out.push(...p,(col>>16)/255,(col>>8&255)/255,(col&255)/255);
    }
    function tube(a,b,r,col,end=r,n=8){
      const axis=unit(add(b,a,-1)),u=unit(cross(axis,Math.abs(axis[2])>.9?[0,1,0]:[0,0,1])),v=cross(axis,u);
      let p,q;
      for(let i=0;i<=n;i++){
        const d=add(u.map(x=>x*C(tau*i/n)),v,S(tau*i/n)),x=add(a,d,r),y=add(b,d,end);
        if(i){tri(p,q,y,col);tri(p,y,x,col);tri(a,p,x,col);tri(b,q,y,col);}
        p=x;q=y;
      }
    }
    function oval([x,y,z],a,b,c,col){
      const at=(i,j)=>[x+a*C(i*tau/12)*C(j*tau/16),y+b*S(i*tau/12)*C(j*tau/16),z+c*S(j*tau/16)];
      for(let j=-4;j<4;j++)for(let i=0;i<12;i++){
        const p=at(i,j),q=at(i+1,j+1);
        tri(p,at(i+1,j),q,col);tri(p,q,at(i,j+1),col);
      }
    }
    const bb=[-.09,0,.29],seat=[-.25,0,.96],bar=[.39,0,.94];
    for(const x of [-.51,.51]){
      const rim=(a,r)=>[x+r*C(a),0,.34+r*S(a)];
      if(fixed){
        for(let i=0;i<36;i++)tube(rim(i*tau/36,.317),rim((i+1)*tau/36,.317),.026,dark);
        tube([x,-.06,.34],[x,.06,.34],.043,steel);
      }else{
        for(let i=0;i<10;i++)tube([x,0,.34],rim(i*tau/10-wheel,.31),.005,0x566879,.004,4);
        tube(rim(-wheel,.31),rim(.23-wheel,.31),.029,white);
      }
    }
    if(fixed){
      if(lit){
        if(lit===2)oval([-.375,0,.9],.052,.078,.078,0xff1529);
        oval([.51,0,.97],.06,.07,.065,0xfffbc7);
      }
      const head=[.32,0,.84];
      tube(bb,seat,.032,red);tube(bb,head,.043,red);tube([-.212,0,.79],head,.028,red);
      tube(head,bar,.024,dark);tube([.39,-.21,.94],[.39,.21,.94],.022,dark);
      tube([-.09,-.1,.29],[-.09,.1,.29],.07,dark);
      oval(seat,.135,.075,.035,dark);
      oval([-.21,0,1.05],.145,.162,.13,dark);
      tube([-.21,0,1.05],[-.09,0,1.14],.133,dark,.14);
      tube([-.1,0,1.13],[.19,0,1.37],.143,mint,.164,14);
      tube([-.05,0,1.173],[0,0,1.214],.15,white,.154);
      tube([.17,-.16,1.35],[.17,.16,1.35],.117,mint);
      tube([.18,0,1.34],[.32,0,1.5],.076,skin);
      oval([.348,0,1.515],.107,.097,.132,skin);
      oval([.39,0,1.544],.098,.108,.041,dark);
      oval([.319,0,1.615],.164,.124,.091,white);
      oval([.317,0,1.656],.14,.033,.055,red);
      for(const s of [-1,1]){
        tube([-.51,s*.05,.34],bb,.018,red);tube([-.51,s*.05,.34],[-.21,0,.79],.015,red);
        tube([.51,s*.047,.34],head,.019,red,.028);
        tube([.39,s*.2,.94],[.47,s*.2,.93],.021,dark);
        tube([.47,s*.2,.93],[.47,s*.2,.82],.022,dark);
        tube([.47,s*.2,.82],[.36,s*.2,.80],.021,dark);
        const elbow=[.235,s*.218,1.11],arm=[.21,s*.197,1.205],hand=[.445,s*.2,.958];
        tube([.16,s*.154,1.36],arm,.083,mint,.065);
        tube(arm,elbow,.058,skin,.05);tube(elbow,hand,.053,skin,.033);
        oval(hand,.06,.044,.045,dark);
        oval([.302,s*.069,1.651],.115,.022,.042,dark);
      }
    }else for(const s of [-1,1]){
      const y=s*.104,p=[bb[0]+s*.17*C(phase),y,.29-s*.17*S(phase)];
      tube([bb[0],y*.8,.29],p,.018,steel);
      const hip=[-.21,y,1.044],ankle=add(p,[-.063,0,.098]);
      const [x,z]=kneeAt([hip[0],hip[2]],[ankle[0],ankle[2]],.445);
      const knee=[x,y,z],hem=add(hip,add(knee,hip,-1),.74);
      tube(hip,hem,.102,dark,.076);tube(hem,knee,.075,skin,.058);
      tube(knee,ankle,.062,skin,.037);
      tube(ankle,add(ankle,add(knee,ankle,-1),.27),.044,white,.052);
      oval(add(p,[-.018,0,.05]),.124,.054,.052,white);
      tube(add(p,[-.124,0,.026]),add(p,[.08,0,.026]),.024,dark);
    }
    return new Float32Array(out);
  }
  function setup(){
    const canvas=document.createElement("canvas");canvas.width=canvas.height=288;
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:true});
    if(!gl)return null;
    const program=gl.createProgram();
    function shader(type,src){
      const sh=gl.createShader(type);gl.shaderSource(sh,"#version 300 es\n"+src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    shader(gl.VERTEX_SHADER,`layout(location=0) in vec3 point;
      layout(location=1) in vec3 color;
      uniform vec3 camera;
      uniform float roll;
      out vec3 pos,paint;
      void main(){
        vec3 s=sin(camera),c=cos(camera);
        // Obrót wokół linii styku opon z podłożem przed pochyleniem drogi.
        float y=point.y*cos(roll)+point.z*sin(roll);
        float h=point.z*cos(roll)-point.y*sin(roll);
        float x=point.x*c.z-h*s.z,z=h*c.z+point.x*s.z;
        float f=x*c.x-y*s.x;
        pos=vec3(x*s.x+y*c.x,f*c.y+z*s.y,f*s.y-z*c.y);
        gl_Position=vec4(pos.xy/1.94,pos.z*.3,1.+pos.z*.105);
        paint=color;
      }`);
    shader(gl.FRAGMENT_SHADER,`precision highp float;
      in vec3 pos,paint;out vec4 frag;
      void main(){
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        float light=.67+.44*max(0.,dot(n,normalize(vec3(-.5,.9,1.))));
        frag=vec4(paint*light,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    const roll=gl.getUniformLocation(program,"roll");
    const cam=gl.getUniformLocation(program,"camera"),buffers=new Map();
    canvas.onwebglcontextlost=e=>{e.preventDefault();};
    canvas.onwebglcontextrestored=()=>{renderer=null;};
    return (c,a,p,g,phase,wheel,ghost,lean=0,lit=false)=>{
      if(gl.isContextLost())return false;
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(roll,lean*tau/360);
      gl.uniform3f(cam,a*tau/360,p*tau/360,Math.atan(g/100));
      for(const id of [lit?"lit"+lit:ghost,"moving"]){
        if(!buffers.has(id))buffers.set(id,{buffer:gl.createBuffer()});
        const entry=buffers.get(id);
        gl.bindBuffer(gl.ARRAY_BUFFER,entry.buffer);
        if(!entry.count||id==="moving"&&(phase!==entry.phase||wheel!==entry.wheel)){
          const data=id==="moving"?geometry(ghost,phase,wheel):geometry(ghost,undefined,undefined,lit);
          gl.bufferData(gl.ARRAY_BUFFER,data,id==="moving"?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
          entry.count=data.length/6;entry.phase=phase;entry.wheel=wheel;
        }
        for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
        gl.drawArrays(gl.TRIANGLES,0,entry.count);
      }
      const ctx=c.getContext("2d");ctx.resetTransform();ctx.clearRect(0,0,288,288);
      ctx.fillStyle="#14233442";ctx.beginPath();
      const x=S(a*tau/360),y=-C(a*tau/360)*C(p*tau/360)-g/100*S(p*tau/360);
      ctx.ellipse(144,144,Math.max(11,58*Math.hypot(x,y)),9,Math.atan2(y,x),0,tau);ctx.fill();
      ctx.drawImage(canvas,0,0);return true;
    };
  }
  return (...args)=>{
    if(failed)return false;
    try{renderer??=setup();if(renderer)return renderer(...args);}
    catch(e){console.warn("Model 3D",e);}
    failed=true;return false;
  };
})();

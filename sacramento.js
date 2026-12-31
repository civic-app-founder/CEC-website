// Positions are in model space, Y up. The camera orbits the model, not the lights.
const TAU = 2 * Math.PI;
const { sin, cos } = Math;
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec3 surface;
uniform vec4 view; // azimuth, elevation, y target, time
uniform vec2 scale;

out vec3 p, n, tint, eye, info;
void main(){
  float a=view.x, b=view.y;
  eye=vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b));
  vec3 right=vec3(cos(a),0.,-sin(a));
  vec3 q=pos-vec3(0,view.z,0);
  gl_Position=vec4(dot(q,right)*scale.x,dot(q,cross(eye,right))*scale.y,-dot(q,eye)/20.,1.);

  p=pos; n=normal; tint=color; info=surface;
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 p,n,tint,eye,info;
uniform vec4 view;
uniform sampler2D ground;
out vec4 pixel;
const vec2 sun=vec2(.72,1.02);
float sq(float x){return x*x;}
float grain(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 uv){
  vec2 i=floor(uv),f=fract(uv);
  f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
}
// The red channel stores depth from the key light. Green stores plan height.
float castShadow(vec3 q){
  vec2 uv=(q.xz+q.y*sun)/20.+.5;
  float shadow=0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    float dep=textureLod(ground,uv+vec2(i,j)*.00086,0.).r*5.-1.;
    shadow+=smoothstep(.025,.056,dep-q.y);
  }
  return shadow/9.;
}
float occlusion(vec3 q){
  vec2 uv=q.xz/20.+.5;
  float occ=0.;
  for(int j=0;j<6;j++){
    vec2 d=vec2(cos(1.0472*float(j)),sin(1.0472*float(j)));
    float h=textureLod(ground,uv+d*.005,1.).g*5.-1.;
    float h2=textureLod(ground,uv+d*.016,2.).g*5.-1.;
    occ+=smoothstep(.03,.15,h-q.y)+smoothstep(.11,.49,h2-q.y);
  }
  return occ/12.;
}
vec3 river(float shade){
  float t=view.w*.39;
  vec2 q=p.xz;
  vec2 a=vec2(q.x+.3*q.y,q.y-.3*q.x);
  float w=noise(a*vec2(3.,6.)+t*.34);
  float r=noise(a*vec2(6.,30.)+w*2.7+vec2(.1,t));
  float sm=noise(a*vec2(12.,85.)+vec2(.2,t*1.5)+r*1.9);
  float gleam=pow(max(0.,.78*r+.22*sm),6.);
  float band=exp(-.87*sq(p.x+1.98+.32*q.y+1.15*sin(view.x)+.9*(w-.5)));
  vec3 col=mix(vec3(.065,.181,.185),vec3(.14,.33,.33),.55*w+.45*r);
  col+=vec3(.075,.12,.125)*band*(.6+r);
  col+=vec3(1.,.88,.6)*gleam*(.07+1.84*band);
  col+=.027*(sm-.5);
  float wet=abs(info.y);
  col*=1.-.44*pow(wet,5.);
  col*=1.-.54*shade;
  return col;
}
void main(){
  vec3 N=normalize(n);
  float m=info.x;
  vec3 L=normalize(vec3(-sun.x,1.,-sun.y));
  float diff=max(0.,dot(N,L));
  float rim=max(0.,1.-abs(dot(N,eye)));
  float shadow=castShadow(p+N*.029);
  float ao=occlusion(p+N*.049);
  vec3 col=tint;
  float fleck=grain(floor((p.xz+p.y*vec2(.51,.83))*130.))-.5;
  if(m>3.5 && m<4.5){
    col=river(shadow);
  } else if(m>.5 && m<1.5){
    // Brushed gilding, with a broad studio reflection and a fine polished bevel.
    vec3 ref=reflect(-eye,N);
    float soft=.5+.5*sin(dot(ref,vec3(4.8,2.7,1.95))+.61*p.x+.55*p.y);
    float glint=pow(soft,9.);
    float bounce=.08+.18*max(0.,N.y);
    col=tint*(.51+bounce+.48*diff+.195*soft);
    col+=vec3(.19,.15,.106)*glint+vec3(.18,.14,.07)*pow(rim,4.);
    col+=vec3(.17,.073,.028)*smoothstep(1.,3.,p.y);
    col*=1.-.25*shadow;
    col+=.051*fleck;
  } else {
    vec3 fill=vec3(.64,.594,.578)+vec3(.052,.058,.064)*N.y;
    col=tint*(fill+vec3(.486,.513,.516)*diff*(1.-.9*shadow));
    col+=vec3(.039,.043,.051)*max(0.,dot(N,normalize(vec3(.2,.4,1.))));
    if(m>1.5 && m<2.5){
      // Shallow incisions mark streets on the warm porcelain planes.
      vec2 uv=p.xz-vec2(.43,.86);
      vec2 cell=vec2(1.13,1.02);
      vec2 dist=abs(mod(uv+.5*cell,cell)-.5*cell);
      float street=min(dist.x,dist.y);
      float clearway=smoothstep(1.9,2.25,abs(info.y));
      float reserve=smoothstep(0.,.12,max(abs(p.x-3.49)-1.95,abs(p.z+1.88)-1.24));
      float lane=abs(uv.y)-.51;
      float score=min(abs(lane),mix(1.,street,smoothstep(.03,.07,lane)));
      float aa=clamp(fwidth(score),.002,.055);
      float channel=1.-smoothstep(.014-aa,.014+aa,score);
      float lip=1.-smoothstep(.011-aa,.011+aa,abs(score-.028));
      col+=(-.117*channel+.054*lip)*clearway*reserve;
      float edge=abs(info.y)-1.69;
      col+=.07*exp(-sq((edge-.04)*33.))-.11*exp(-sq((edge-.115)*48.));
      col+=.026*(noise(p.xz*11.)-.5);
    }
    col+=fleck*.038;
  }
  col*=1.-.32*ao;
  pixel=vec4(col,1.);
}
`;
// Project the static mesh once into two height fields. No per-frame shadow pass.
function bake(mesh){
  const size=1024, scale=size/20, data=new Uint8Array(size*size*4);
  for(let pass=0;pass<2;pass++){
    const dx=pass?0:.72,dz=pass?0:1.02;
    for(let a=0;a<mesh.length;a+=36){
      const b=a+12,c=b+12;
      const x=i=>(mesh[i]+dx*mesh[i+1])*scale+511.5;
      const z=i=>(mesh[i+2]+dz*mesh[i+1])*scale+511.5;
      const X=x(a),Z=z(a),U=x(b)-X,V=z(b)-Z,S=x(c)-X,T=z(c)-Z,det=U*T-S*V;
      if(Math.abs(det)<1e-6)continue;
      const x0=Math.max(0,Math.ceil(X+Math.min(0,U,S))),x1=Math.min(size-1,X+Math.max(0,U,S));
      const z0=Math.max(0,Math.ceil(Z+Math.min(0,V,T))),z1=Math.min(size-1,Z+Math.max(0,V,T));
      for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
        const u=((i-X)*T-(j-Z)*S)/det,v=((j-Z)*U-(i-X)*V)/det;
        if(u<-.00001||v<-.00001||u+v>1.00001)continue;
        const k=4*(j*size+i)+pass;
        const y=mesh[a+1]*(1-u-v)+mesh[b+1]*u+mesh[c+1]*v;
        data[k]=Math.max(data[k],Math.round(51*(y+1)));
      }
    }
  }
  return data;
}

function makeCity(){
  const mesh=[];
  const rgb=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
  function face(a,b,c,d,color,mat=0,s=1,t=1,start=-1){
    const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
    const norm=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const len=Math.hypot(...norm);
    if(len<1e-9)return;
    const data=[...norm.map(x=>x/len),...rgb(color),mat];
    function point(p,x,y){mesh.push(...p,...data,x,y)}
    point(a,start,0);point(b,s,0);point(c,s,t);
    if(d){point(a,start,0);point(c,s,t);point(d,start,t)}
  }
  function box(x,y,z,w,h,d,col,mat=0){
    const l=x-w/2,r=x+w/2,u=y+h/2,b=y-h/2,f=z+d/2,k=z-d/2;
    const A=[l,b,f],B=[r,b,f],C=[r,b,k],D=[l,b,k],E=[l,u,f],F=[r,u,f],G=[r,u,k],H=[l,u,k];
    for(const [a1,b1,c1,d1,span] of [[A,B,F,E,w],[B,C,G,F,d],[C,D,H,G,w],[D,A,E,H,d]])
      face(a1,b1,c1,d1,col,mat,1,1,0);
    face(E,F,G,H,col,mat);
    face(A,D,C,B,col,mat);
  }
  function post(x,z,y,h,r,R,col,mat=0,count=16){
    const at=(i,rad,Y)=>[x+rad*sin(TAU*i/count),Y,z+rad*cos(TAU*i/count)];
    for(let i=0;i<count;i++){
      const a=at(i,r,y),b=at(i+1,r,y),c=at(i+1,R,y+h),d=at(i,R,y+h);
      face(a,b,c,d,col,mat);
      face([x,y+h,z],d,c,null,col,mat);
      if(y<0)face([x,y,z],b,a,null,col,0);
    }
  }
  function line(a,b,r,col,mat=1,sides=5){
    const [x,y,z]=b.map((q,i)=>q-a[i]),len=Math.hypot(x,y,z),xz=Math.hypot(x,z);
    const U=xz?[z/xz,0,-x/xz]:[1,0,0],V=xz?[-x*y/(len*xz),xz/len,-z*y/(len*xz)]:[0,0,-1];
    const pt=(p,i)=>p.map((q,j)=>q+r*(U[j]*cos(TAU*i/sides)+V[j]*sin(TAU*i/sides)));
    for(let i=0;i<sides;i++)face(pt(a,i),pt(a,i+1),pt(b,i+1),pt(b,i),col,mat);
  }
  const ivory=0xffebd3, limestone=0xf2dbc1, sandstone=0xb7a189;
  const gold=0xe8a52d, darkGold=0xb57923, lightGold=0xfac364;
  const W=5.83,D=4.32,half=1.69,water=-.30;
  const mid=z=>-1.83+.735*sin(.91*z-.12)+.08*z;
  const left=z=>mid(z)-half,right=z=>mid(z)+half;
  // Two cut edges of a single cast map. Draw inner walls down to the waterline.
  for(let i=0;i<132;i++){
    const z=-D+i*2*D/132,t=-D+(i+1)*2*D/132;
    const L=left(z),l=left(t),R=right(z),r=right(t);
    face([L,water,z],[R,water,z],[r,water,t],[l,water,t],0,4);
    for(const side of [-1,1]){
      const a=side<0?L:R,b=side<0?l:r,X=W*side;
      if(side<0)face([a,0,z],[X,0,z],[X,0,t],[b,0,t],ivory,2,mid(z)+W,1,half);
      else face([b,0,t],[X,0,t],[X,0,z],[a,0,z],ivory,2,W-mid(t),1,half);
      const A=[a,0,z],B=[b,0,t],C=[b,-.45,t],E=[a,-.45,z];
      if(side<0)face(B,A,E,C,limestone);
      else face(A,B,C,E,limestone);
    }
  }
  for(const s of [-1,1]){
    const z=D*s,X=W*s;
    for(const [y,h,c,m] of [[-.218,.436,limestone,0],[-.451,.03,darkGold,1],[-.51,.088,0x715544,0]]){
      box(X,y,0,.001,h,D*2,c,m);
      for(const k of [-1,1]){
        const edge=mid(z)+half*k;
        box((W*k+edge)/2,y,z,Math.abs(W*k-edge),h,.001,c,m);
      }
    }
    box(mid(z),-.425,z,half*2,.25,.001,0x204c4b);
  }
  box(0,-.545,0,2*W,.022,2*D,0x55473e);

  // Tower Bridge's open lift portals, trussed approaches and inset roadway.
  const bz=.86,bx=mid(bz),span=3.53,portal=1.33;
  const beam=(a,b,r,c=gold)=>line(a,b,r,c,1,6);
  const metal=(x,y,z,w,h,d,c=gold)=>box(x,y,z,w,h,d,c,1);
  box(bx,.044,bz,span*2,.124,.987,0xe0b978);
  for(const side of [-1,1]){
    const x=bx+portal*side;
    box(x,-.13,bz,.48,.37,1.38,sandstone);
    box(x,.045,bz,.51,.09,1.43,limestone);
    for(const k of [-1,1]){
      const z=bz+.527*k;
      metal(x,1.49,z,.248,2.83,.215);
      metal(x,2.947,z,.212,.085,.196,lightGold);
      metal(x,3.01,z,.154,.052,.15);
      for(const j of [-1,1]){
        metal(x+j*.112,1.48,z+.11*k,.024,2.81,.036,lightGold);
        metal(x+j*.128,1.54,z,.016,2.55,.142,darkGold);
      }
      metal(x,1.55,z+.108*k,.142,2.45,.014,0xd99b36);
      metal(x,2.79,z,.257,.052,.24,lightGold);
    }
    for(const y of [1.39,2.01,2.59,2.7])metal(x,y,bz,.18,.077,1.02);
    for(let j=0;j<5;j++)metal(x,2.3,bz+(j-2)*.158,.136,.56,.049);
    for(const y of [.83,1.4])for(const k of [-1,1])
      beam([x,y,bz-k*.432],[x,y+.59,bz+k*.432],.054);
    // Repeated triangular panels read as a single lattice in the small view.
    const z=bz+side*.493;
    metal(bx,.103,z,span*2,.102,.084);
    metal(bx,.691,z,span*2-.52,.073,.071,lightGold);
    for(const s of [-1,1])beam([bx+s*span,.11,z],[bx+s*(span-.26),.694,z],.043);
    for(let i=0;i<15;i++){
      const a=bx-span+.27+i*.432;
      beam([a,.13,z],[a+.216,.69,z],.035);
      beam([a+.216,.69,z],[a+.432,.13,z],.035);
      metal(a,.406,z,.035,.569,.04);
      if(i%2===0)beam([a,.69,z],[a+.432,.69,bz-side*.493],.027);
    }
  }
  for(let i=-7;i<=7;i++)metal(bx+i*.432,.69,bz,.04,.04,.99);

  // Carved State Capitol. Restrained depth and recessed windows keep it in relief.
  const firstStone=mesh.length;
  const cx=3.31,cz=-1.88;
  const cap=(x,y,z,w,h,d,c=ivory,m=0)=>box(cx+x,y,cz+z,w,h,d,c,m);
  const drum=(y,h,r,R,c=ivory,m=0)=>post(cx,cz,y,h,r,R,c,m,64);
  cap(0,.064,0,4.02,.128,1.78);
  cap(0,.54,0,3.85,.85,1.6,limestone);
  cap(0,.53,0,3.92,.06,1.66);
  cap(0,.964,0,4,.124,1.74);
  cap(0,1.054,0,3.91,.062,1.65);
  cap(0,1.095,0,1.53,.15,1.67);
  for(const s of [-1,1]){
    for(let k=0;k<4;k++)for(const y of [.32,.74]){
      for(const j of [-1,1])cap(s*(.95+k*.261),y,.802*j,.127,.24,.023,0xab9379);
      cap(s*1.93,y,-.59+k*.39,.021,.24,.146,0xab9379);
    }
    for(let i=0;i<5;i++)cap(s*(.82+i*.262),.524,.827,.042,.792,.079);
  }
  for(let i=0;i<4;i++)cap(0,.023+i*.04,1.4-i*.107,1.62-i*.04,.046,.22);
  cap(0,.146,.956,1.53,.08,.5);
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.185;
    post(cx+x,cz+1.067,.185,.812,.056,.048,ivory,0,10);
    cap(x,.98,1.067,.122,.066,.127);
  }
  cap(0,1.068,.994,1.596,.128,.467);
  face([cx-.79,1.122,cz+1.224],[cx+.79,1.122,cz+1.224],[cx,1.405,cz+1.224],null,limestone);
  for(const s of [-1,1])line([cx+.8*s,1.12,cz+1.244],[cx,1.414,cz+1.244],.035,ivory,0);
  drum(1.17,.085,.712,.67);drum(1.255,.412,.537,.537,0xc1a687);
  for(let i=0;i<24;i++){
    const a=i*TAU/24;
    post(cx+.568*cos(a),cz+.568*sin(a),1.255,.413,.039,.039,ivory,0,8);
  }
  drum(1.667,.085,.648,.636);
  drum(1.752,.036,.624,.618,lightGold,1);
  for(let i=0;i<15;i++){
    const a=i*TAU/60,b=(i+1)*TAU/60;
    const point=(r,az)=>[cx+.607*cos(r)*cos(az),1.788+.78*sin(r),cz+.607*cos(r)*sin(az)];
    drum(1.788+.78*sin(a),.78*(sin(b)-sin(a)),.6*cos(a),.6*cos(b),0xf9e1bf);
    if(i<13)for(let k=0;k<16;k++)line(point(a,k*TAU/16),point(b,k*TAU/16),.014,ivory,0,4);
  }
  drum(2.546,.064,.162,.133);drum(2.61,.174,.103,.103);
  drum(2.784,.133,.164,.032,gold,1);drum(2.917,.114,.021,.016,lightGold,1);
  // Scale uniformly about the dome axis to preserve the negative space by the lift towers.
  for(let i=firstStone;i<mesh.length;i+=12){
    mesh[i]=3.49+.87*(mesh[i]-cx);mesh[i+1]*=.87;mesh[i+2]=cz+.87*(mesh[i+2]-cz);
  }
  const solids=new Float32Array(mesh);
  return {mesh:solids,tile:bake(solids)};
}

function start(){
  const host=document.getElementById('scene'),canvas=host.querySelector('canvas');
  const button=document.getElementById('motion');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl)return; // The poster is the same view rendered offline.
  const {mesh,tile}=makeCity();
  const compact=matchMedia('(pointer: coarse)').matches;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let angle=-.35,elevation=.685,zoom=1,elapsed=0,playing=!reduced.matches;
  let local=true,visible=true,id=0,last=null,drag=null;
  let view,scale,solids;
  function upload(data){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,12*i);
    }
    return vao;
  }
  function setup(){
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    view=gl.getUniformLocation(program,'view');scale=gl.getUniformLocation(program,'scale');
    solids=upload(mesh);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1024,1024,0,gl.RGBA,gl.UNSIGNED_BYTE,tile);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.enable(gl.DEPTH_TEST);
  }
  function draw(){
    const w=canvas.width,h=canvas.height;
    const unit=Math.min(w/15.46,h/12.368)*zoom;
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(view,angle,elevation,.38,elapsed);
    gl.uniform2f(scale,2*unit/w,2*unit/h);
    gl.bindVertexArray(solids);gl.drawArrays(gl.TRIANGLES,0,mesh.length/12);

  }
  const active=()=>playing&&!drag&&local&&visible&&!document.hidden&&!gl.isContextLost();
  function animate(now){
    id=0;
    if(!active())return;
    if(last===null)last=now;
    const dt=now-last;
    if(dt>=(compact?41:32)){
      const step=Math.min(dt,100)/1000;
      angle+=.11*(sin((elapsed+step)*.124)-sin(elapsed*.124));elapsed+=step;last=now;draw();
    }
    id=requestAnimationFrame(animate);
  }
  function sync(){
    if(active()&&!id){last=null;id=requestAnimationFrame(animate)}
    if(!active()&&id){cancelAnimationFrame(id);id=0}
    button.dataset.paused=String(!playing);
    button.textContent=playing?'Pause rotation':'Resume rotation';
  }
  function resize(){
    const ratio=Math.min(devicePixelRatio,compact?2:1.65,1470/host.clientWidth);
    canvas.width=Math.max(1,Math.round(host.clientWidth*ratio));
    canvas.height=Math.max(1,Math.round(host.clientHeight*ratio));
    draw();
  }
  setup();resize();
  host.classList.add('ready');button.hidden=false;
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([e])=>{local=e.isIntersecting;sync()}).observe(host);
  window.addEventListener('message',e=>{
    if(e.origin===location.origin && e.source===parent && e.data?.type==='cec-impact-visibility'){
      visible=!!e.data.visible;sync();
    }
  });
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',()=>{playing=!reduced.matches;sync()});
  button.onclick=()=>{playing=!playing;sync()};
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();host.classList.remove('ready');button.hidden=true;sync();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    setup();resize();host.classList.add('ready');button.hidden=false;sync();
  });
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,a:angle,b:elevation,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);sync();
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    angle=drag.a-(e.clientX-drag.x)*.007;
    if(e.pointerType==='mouse')elevation=Math.max(.28,Math.min(.90,drag.b+(e.clientY-drag.y)*.004));
    draw();
  };
  canvas.onlostpointercapture=()=>{drag=null;sync()};
  canvas.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      angle+=e.key==='ArrowLeft' ? .18 : -.18;e.preventDefault();draw();
    }
  };
  if(window===parent)canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||compact)return;
    e.preventDefault();zoom=Math.min(1.45,Math.max(.72,zoom*Math.exp(-.001*e.deltaY)));draw();
  },{passive:false});
  sync();
}
try{start()}catch(error){console.warn('Using the still view of Sacramento.',error)}

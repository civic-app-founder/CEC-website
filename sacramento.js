// Sacramento in smoked glass. A single static mesh plus one additive pass for light halos.
// Positions are in model space, Y up. The camera orbits the model, not the lights.
const TAU = 2 * Math.PI;
const { sin, cos, sqrt, pow } = Math;
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec3 surface;
uniform vec4 view; // azimuth, elevation, y target, time
uniform vec2 scale;
uniform float density;
out vec3 p, n, tint, eye, info;
void main(){
  float a=view.x, b=view.y;
  eye=vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b));
  vec3 right=vec3(cos(a),0.,-sin(a));
  vec3 q=pos-vec3(0,view.z,0);
  gl_Position=vec4(dot(q,right)*scale.x,dot(q,cross(eye,right))*scale.y,-dot(q,eye)/20.,1.);
  gl_PointSize=surface.x>8.5 ? max(1.,surface.y*density) : 1.;
  p=pos; n=normal; tint=color; info=surface;
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 p,n,tint,eye,info;
uniform vec4 view;
uniform sampler2D ground;
out vec4 pixel;
float sq(float x){return x*x;}
float hash(float x){return fract(sin(mod(x,791.))*437.113);}
void main(){
  float mat=info.x;
  if(mat>8.5){
    float d=length(gl_PointCoord-.5)*2.;
    float glow=exp(-5.8*d*d)*.29+exp(-25.*d*d)*.47;
    pixel=vec4(tint*glow*info.z,0.);
    return;
  }
  vec3 N=normalize(n);
  float t=view.w;
  vec3 light=normalize(vec3(-.7,1.,.35));
  float diff=max(dot(N,light),0.);
  float rim=pow(1.-min(abs(dot(N,eye)),1.),2.5);
  float spec=pow(max(dot(N,normalize(light+eye)),0.),28.);
  vec3 col=tint;
  if(mat<.5 || mat>5.5){
    // Warm key and cool grazing light on the stone, metal, dome and canopy.
    col *= vec3(.42,.41,.46)+diff*vec3(.65,.59,.51);
    col+=vec3(.095,.125,.16)*max(dot(N,normalize(vec3(1.,.26,-.64))),0.);
    col+=rim*vec3(.11,.115,.126)+spec*.17;
    if(mat>5.5 && mat<6.5) {
      col+=vec3(.17,.115,.044)+spec*.44;
    } else if(mat>6.5 && mat<7.5){
      col+=vec3(.02,.057,.068)+rim*vec3(.31,.25,.19)+spec*.32;
    } else if(mat>7.5){
      col*=.73+.38*max(N.y,0.);
      col+=max(-N.y,0.)*vec3(.09,.08,.07);
    } else {
      col+=vec3(.11,.062,.03)*max(0.,1.-p.y*.4);
      col*=.68+.32*smoothstep(0.,.75,p.y);
    }
  } else if(mat<1.5) {
    col=tint;
  } else if(mat<2.5){
    // Cut crystal, with a dark core and different reflections on each facet.
    float h=clamp(-p.y,0.,1.);
    float glint=pow(.5+.5*sin(13.*N.x+9.*N.z+view.x*2.),6.);
    float wave=.5+.5*sin(4.*N.x-2.5*N.z+view.x+2.*h);
    vec3 hue=mix(vec3(.74,.60,.57),vec3(.57,.78,.82),wave);
    col=vec3(.098,.11,.16)+hue*(.04+.29*glint+.19*rim+.46*exp(-17.*h)+.28*exp(-24.*abs(h-.52)));
  } else if(mat<3.5){
    col=texture(ground,p.xz/14.+.5).rgb;
    col+=vec3(.035,.042,.055)*(.5+.5*cos(p.x*.9+view.x));
  } else if(mat<4.5){
    float u=info.y, v=p.z;
    // A slow silk-like reflection, with two narrow gold glints below the bridge.
    float ripples=.5*sin(v*51.+sin(p.x*6.+t*.55)+t*.7)*cos(v*17.+8.*p.x-t*.48);
    ripples+=.32*cos(14.*p.x+sin(36.*v+t*.61)*2.+v*9.+t*.37);
    float shift=u+.052*ripples;
    float bank=pow(abs(u),8.);
    float sky=.48+.24*sin(v*.92+u*.91)+.052*ripples+.18*cos(2.*v+view.x+.38*u);
    col=mix(vec3(.075,.19,.22),vec3(.44,.71,.72),sky);
    col+=vec3(.12,.13,.13)*bank+vec3(.026,.026,.023)*ripples;
    float gleam=exp(-37.*sq(shift-.65))+exp(-36.*sq(shift+.69));
    col+=vec3(.78,.5,.22)*gleam*exp(-.81*abs(v-.3))*(.78+.9*ripples);
    col*=1.-.48*exp(-4.*sq(v-.25));
  } else {
    // Tinted curtain walls with individually lit rooms and a travelling reflection.
    vec2 grid=info.yz;
    float floorID=floor(grid.y);
    float rnd=hash(floor(grid.x)+floorID*37.+floor(tint.r*100.)*13.);
    vec2 f=fract(grid);
    vec2 aa=min(fwidth(grid)*.6,vec2(.25));
    vec2 panes=smoothstep(vec2(.09,.18)-aa,vec2(.09,.18)+aa,min(f,1.-f));
    float sheen=.5+.5*cos(p.x*.92+p.z*.86-view.x*2.+p.y*.52);
    float side=.47+.53*(.5+.5*dot(N,vec3(-.66,0.,.75)));
    float high=smoothstep(0.,5.6,p.y);
    col=mix(vec3(.18,.175,.222),tint,.37+.39*sheen+.12*rim)*side;
    col+=vec3(.20,.202,.21)*(.65+rim)*high;
    col+=vec3(.106,.096,.086)*pow(sheen,9.);
    col*=.67+.42*high;
    col+=vec3(.072,.076,.083)*pow(.5+.5*sin((p.x-p.z)*6.+view.x*2.),9.)*smoothstep(.4,3.,p.y);
    col+=vec3(.063,.058,.05)*(1.-smoothstep(0.,.14,min(f.x,1.-f.x)));
    // Soft reflection of a studio light across the glass. Keep masonry matte.
    if(p.x>-1.4){
      float band=dot(p,vec3(.62,-.29,.39))+.91*sin(view.x)-.52;
      float silk=exp(-5.*sq(band))+.53*exp(-75.*sq(band-.66));
      col+=vec3(.158,.174,.178)*silk*(.28+.72*high);
      col+=vec3(.065,.097,.10)*rim;
      col+=vec3(.047,.055,.069)*high;
    }
    float lit=smoothstep(.89,.98,rnd);
    vec3 room=mix(col*(.84+.23*rnd),vec3(.98,.84,.65),lit*.92);
    col=mix(col,room,panes.x*panes.y);
    col+=vec3(.073,.071,.065)*(1.-smoothstep(0.,.09,min(f.y,1.-f.y)));
  }
  pixel=vec4(col,1.);
}`;

function makeCity(){
  const mesh=[], lights=[];
  let seed=820;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const rgb=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
  const stone=0xf1e3d0, brass=0xe2ad63, amber=0xf5d6a2, trim=0xbbc6c9;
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
  function box(x,y,z,w,h,d,col,mat=0,rows=0){
    const l=x-w/2,r=x+w/2,u=y+h/2,b=y-h/2,f=z+d/2,k=z-d/2;
    const A=[l,b,f],B=[r,b,f],C=[r,b,k],D=[l,b,k],E=[l,u,f],F=[r,u,f],G=[r,u,k],H=[l,u,k];
    for(const [a1,b1,c1,d1,span] of [[A,B,F,E,w],[B,C,G,F,d],[C,D,H,G,w],[D,A,E,H,d]])
      face(a1,b1,c1,d1,col,mat,Math.max(3,Math.round(span*5)),rows,0);
    face(E,F,G,H,rows?0x8c989e:col,rows?0:mat);
    face(A,D,C,B,col,rows?0:mat);
  }
  function post(x,z,y,h,r,R,col,mat=0,count=16){
    const at=(i,rad,Y)=>[x+rad*sin(TAU*i/count),Y,z+rad*cos(TAU*i/count)];
    for(let i=0;i<count;i++){
      const a=at(i,r,y),b=at(i+1,r,y),c=at(i+1,R,y+h),d=at(i,R,y+h);
      face(a,b,c,d,col,mat);
      face([x,y+h,z],d,c,null,col,mat===2?0:mat);
      if(y<0)face([x,y,z],b,a,null,col,0);
    }
  }
  function line(a,b,r,col,mat=1,sides=5){
    const [x,y,z]=b.map((q,i)=>q-a[i]),len=Math.hypot(x,y,z),xz=Math.hypot(x,z);
    const U=xz?[z/xz,0,-x/xz]:[1,0,0],V=xz?[-x*y/(len*xz),xz/len,-z*y/(len*xz)]:[0,0,-1];
    const pt=(p,i)=>p.map((q,j)=>q+r*(U[j]*cos(TAU*i/sides)+V[j]*sin(TAU*i/sides)));
    for(let i=0;i<sides;i++)face(pt(a,i),pt(a,i+1),pt(b,i+1),pt(b,i),col,mat);
  }
  function glow(x,y,z,size,color,strength=1){
    lights.push(x,y,z,0,1,0,...rgb(color),9,size,strength);
  }
  // A painted plaza texture carries contact shadows, paving and local pools of light.
  const tile=document.createElement('canvas');
  tile.width=tile.height=1024;
  const ctx=tile.getContext('2d');
  ctx.translate(512,512);ctx.scale(1024/14,1024/14);
  ctx.fillStyle='#474553';ctx.fillRect(-7,-7,14,14);
  function path(points,width,ink){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(const p of points.slice(1))ctx.lineTo(...p);
    ctx.lineWidth=width;ctx.strokeStyle=ink;ctx.stroke();
  }
  function pool(x,z,r,ink){
    const grad=ctx.createRadialGradient(x,z,0,x,z,r);
    grad.addColorStop(0,ink);grad.addColorStop(1,ink.slice(0,7)+'00');
    ctx.fillStyle=grad;ctx.fillRect(x-r,z-r,2*r,2*r);
  }
  function shadow(x,z,w,d){
    ctx.save();ctx.shadowColor='#1b1823';ctx.shadowBlur=22;ctx.shadowOffsetX=14;ctx.shadowOffsetY=-10;
    ctx.fillStyle='#201f2c';ctx.fillRect(x-w/2,z-d/2,w,d);ctx.restore();
  }
  function street(a,b){
    path([a,b],.27,'#393844');
    path([a,b],.022,'#786f71');
    const shift = a[0]===b[0]?[.154,0]:[0,.154];
    for(const k of [1,-1])path([a,b].map(p=>p.map((v,i)=>v+k*shift[i])),.019,'#837f82');
  }
  for(const x of [-5.45,-4.16,-.64,1.22,3.22,5.04])street([x,-6.8],[x,5.2]);
  for(const z of [-4.69,-2.9,-1.18,.25,3.98])street([-6.8,z],[6.8,z]);
  pool(2.25,2.1,3.3,'#cfa36d52');pool(-3,0,2.6,'#ad917749');
  pool(1,-3,3.7,'#687e9c5d');pool(-4,3,3.2,'#60848352');
  // Thin polished glass with a single fine champagne bevel.
  post(0,0,-.63,.13,6.37,6.72,0x494650,2,128);
  post(0,0,-.51,.46,6.72,6.96,0x41495a,2,144);
  post(0,0,-.064,.052,6.965,6.96,0x696673,0,144);
  post(0,0,-.022,.016,6.96,6.97,0xdac5a5,1,144);
  for(let i=0;i<144;i++){
    const pt=j=>[6.92*cos(j*TAU/144),0,6.92*sin(j*TAU/144)];
    face([0,0,0],pt(i+1),pt(i),null,0,3);
  }
  // The Sacramento River widens as it curves under the lift bridge.
  const riverX=z=>-2.18+.13*z+.31*sin(.79*z);
  const banks=z=>[riverX(z)-.96,riverX(z)+.96].map(x=>[x,.027,z]);
  const river=[];
  for(let i=0;i<=108;i++){
    const z=-6.65+13.55*i/108;
    river.push(banks(z).map(([x,y,Z])=>[x,y,Math.max(-1,Math.min(1,Z/sqrt(47.55-x*x)))*sqrt(47.55-x*x)]));
  }
  for(let i=1;i<river.length;i++){
    const [a,b]=river[i-1],[d,c]=river[i];
    face(a,b,c,d,0,4);
    for(const [j,k] of [[a,d],[b,c]])if(Math.hypot(j[0]-k[0],j[2]-k[2])>.001)
      line(j,k,.015,0xbacaca);
  }
  // Skyline. Setback crowns and offset rooflines keep the blocks distinct.
  function tower(x,z,w,d,h,color,top=0){
    shadow(x,z,w,d);
    ctx.fillStyle='#15132170';
    ctx.beginPath();ctx.moveTo(x-w/2,z-d/2);ctx.lineTo(x-w/2+h*.35,z-d/2-h*.22);
    ctx.lineTo(x+w/2+h*.35,z-d/2-h*.22);ctx.lineTo(x+w/2+h*.35,z+d/2-h*.22);
    ctx.lineTo(x+w/2,z+d/2);ctx.fill();
    const frame=0xbec6c6;
    function floor(y,width,depth,height){
      box(x,y+height/2,z,width,height,depth,color,5,Math.round(height*4.25));
      box(x,y+height+.008,z,width+.022,.019,depth+.022,frame,1);
      box(x,y+height+.037,z,width-.066,.034,depth-.066,0x86929c);
      for(const sx of [-1,1])for(const sz of [-1,1])
        box(x+sx*width/2,y+height/2,z+sz*depth/2,.016,height,.016,0xb3b7bc,1);
    }
    floor(.028,w,d,h);
    if(top){
      floor(h+.052,w*.78,d*.78,top);
      box(x,h+top+.16,z,w*.56,.15,d*.56,0x93a5ad,7);
    } else box(x,h+.09,z,w*.74,.10,d*.74,0x6b7280);
    pool(x,z+d/2,.85,'#b3ccd42f');
  }
  const skyline=[
    [-.48,-3.79,.94,1.10,2.42,0x8e8d9c],[.59,-3.89,.78,1.12,2.83,0x8faeb8],
    [2.16,-3.81,1.35,1.07,3.21,0x7f9db0,.46],[3.72,-3.69,.84,.88,2.04,0xa99590],
    [.18,-2.04,1.33,1.14,3.84,0x96aabe,.51],[2.26,-2.06,1.38,1.17,4.54,0x759ba4,.65],
    [4.09,-2.03,1.04,1.19,2.62,0x9993a1,.36],[5.46,-1.84,.65,.93,1.41,0x809699],
    [.26,-.43,1.28,.85,1.46,0xbb9f93],[1.83,-.46,.72,.78,2.49,0x9e969c],
    [2.68,-.46,.72,.78,2.02,0x7e94a2],[4.13,-.45,1.23,.8,1.64,0x85979e],
    [5.52,.01,.61,1.01,1.07,0x958b97],[.4,-5.33,1.02,.72,1.58,0x8a9da7],
    [1.96,-5.29,1.22,.68,1.09,0x9c9094]
  ];
  for(const args of skyline)tower(...args);
  for(const [x,y,z] of [[2.26,5.4,-2.06],[.18,4.57,-2.04]]){
    post(x,z,y,.52,.022,.01,trim,1,6);
    glow(x,y+.51,z,.58,0xf3e4ca,.4);
  }
  // Lower warehouses on the west bank have warmer brick facades.
  for(const [x,z,w,d,h] of [[-4.89,-2.48,.73,.91,.77],[-4.85,-1.44,.78,.91,1.0],
    [-4.79,-.53,.76,.65,.66],[-5.86,-1.58,.64,1.59,.49],[-4.84,1.27,.75,1.08,.72],
    [-3.52,1.36,.84,1.15,.48],[-3.47,2.76,.9,1.15,.73],[-4.84,2.65,.76,1.15,.51]]){
    shadow(x,z,w,d);
    box(x,h*.5,z,w,h,d,0xb19082,5,3);
    box(x,h,z,w+.05,.052,d+.04,0xcdb8a2,1);
    box(x,h+.04,z,w,.03,d,0x544951);
    box(x,h+.089,z,w*.74,.06,d*.76,0x897879);
  }
  // Tower Bridge. The two portals span the roadway, with illuminated cross-braces.
  const bx=-2.13,bz=.25;
  box(bx,.31,bz,4.6,.15,.7,brass,6);
  box(bx,.39,bz,4.6,.025,.66,0x584f50);
  for(const side of [-1,1]){
    const x=bx+side*.99;
    box(x,.14,bz,.34,.25,.98,0xb48471);
    for(const k of [-1,1]){
      const z=bz+k*.4;
      box(x,1.5,z,.185,2.57,.17,brass,6);
      box(x,1.8,z+k*.086,.067,1.64,.013,0x864e21);
      box(x,2.3,z+k*.097,.028,.51,.012,0xf0c37a,1);
      box(x,2.77,z,.201,.24,.195,brass,6);
      box(x,2.91,z,.16,.04,.14,amber,1);
      for(const s of [-1,1])box(x+s*.092,1.56,z,.018,2.48,.046,0xecc387,1);
      glow(x,2.95,z,.89,0xffd898,.62);
      glow(x,.46,z,.98,0xf7d79a,.4);
    }
    box(x,2.53,bz,.18,.34,.82,brass,6);
    box(x,2.15,bz,.18,.085,.86,amber,1);
    for(const k of [-1,1])line([x,1.25,bz+k*.39],[x,2.15,bz-k*.39],.043,brass,6);
    for(let i=-2;i<=2;i++) for(const k of [-1,1])
      box(x+k*.092,2.54,bz+i*.119,.015,.21,.047,0x8b4327);
    const z=bz+side*.375;
    box(bx,.785,z,4.52,.055,.048,brass,6);
    box(bx,.395,z,4.61,.045,.045,amber,1);
    for(let i=0;i<16;i++){
      const a=bx-2.24+i*.28;
      line([a,i%2?.775:.4,z],[a+.28,i%2?.4:.775,z],.026,brass,6);
    }
  }
  // Capitol Park, symmetrical facades and a ribbed copper dome.
  const cx=2.16,cz=2.12;
  const cap=(x,y,z,w,h,d,col=stone,mat=0)=>box(cx+x,y,cz+z,w,h,d,col,mat);
  const drum=(y,h,r,R,col=stone,mat=0)=>post(cx,cz,y,h,r,R,col,mat,40);
  shadow(cx,cz,4.06,2.04);
  cap(0,.12,0,4.04,.18,1.88,0xa29994);
  cap(0,.63,0,3.86,.86,1.65,0xdbc5ad);
  cap(0,.62,0,3.91,.057,1.69);
  cap(0,1.1,0,4,.12,1.77);
  cap(0,1.17,0,3.86,.06,1.66,0x637b80);
  cap(0,1.24,0,1.66,.22,1.7);
  for(const s of [-1,1]){
    for(let k=0;k<4;k++)for(const y of [.41,.845]){
      cap(s*(.955+k*.255),y,.835,.124,.26,.031,0x655953);
      cap(s*(.955+k*.255),y,.856,.08,.2,.02,amber,1);
      cap(s*(.955+k*.255),y,-.833,.105,.22,.03,amber,1);
      cap(s*1.94,y,-.59+k*.39,.027,.22,.15,amber,1);
    }
    for(let i=0;i<5;i++)cap(s*(.83+i*.256),.64,.853,.044,.84,.075);
    glow(cx+1.34*s,.78,cz+.91,1.37,0xffd59f,.42);
  }
  for(let i=0;i<4;i++)cap(0,.04+i*.055,1.51-i*.115,1.8-i*.034,.06,.23);
  cap(0,.175,.98,1.72,.11,.58);
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.207;
    cap(x,.61,.846,.13,.78,.03,0xdeb37a,1);
    post(cx+x,cz+1.16,.23,.91,.063,.05,0xffedce,0,10);
    cap(x,1.147,1.16,.147,.079,.143);
  }
  cap(0,1.216,1.035,1.77,.096,.47);
  face([cx-.87,1.26,cz+1.254],[cx+.87,1.26,cz+1.254],[cx,1.564,cz+1.254],null,0xe4b597);
  for(const s of [-1,1]){
    const z=cz+1.254;

    line([cx+.89*s,1.26,z+.02],[cx,1.58,z+.02],.04,stone);
  }
  drum(1.34,.11,.788,.747);
  drum(1.45,.45,.621,.621,0x6a5953);
  for(let i=0;i<24;i++){
    const a=TAU*i/24;
    post(cx+.63*cos(a),cz+.63*sin(a),1.46,.43,.04,.04,stone,0,6);
    post(cx+.617*cos(a+.13),cz+.617*sin(a+.13),1.51,.32,.033,.033,amber,1,6);
  }
  drum(1.89,.11,.722,.71);
  drum(2,.053,.68,.67,amber,1);
  for(let i=0;i<12;i++){
    const a=i*TAU/48,b=(i+1)*TAU/48;
    const point=(r,az)=>[cx+.646*cos(r)*cos(az),2.05+.735*sin(r),cz+.646*cos(r)*sin(az)];
    drum(2.05+.735*sin(a),.735*(sin(b)-sin(a)),.641*cos(a),.641*cos(b),0x529098,7);
    if(i<10)for(let k=0;k<16;k++)line(point(a,k*TAU/16),point(b,k*TAU/16),.011,0xccb38b,1,3);
  }
  drum(2.75,.07,.19,.16);drum(2.82,.2,.123,.12,amber,1);
  drum(3.02,.14,.175,.026,brass,6);
  drum(3.16,.12,.021,.016,amber,1);glow(cx,3.27,cz,.79,amber,.6);
  glow(cx,1.52,cz+.79,2.55,0xf3bd8e,.26);
  function tree(x,z,s,col){
    pool(x+.12,z-.09,.55*s,'#171421ea');
    post(x,z,.014,.42*s,.038*s,.024*s,0x826f64,0,6);
    const r=.255*s, y=.53*s;
    for(let i=0;i<5;i++){
      const a=(i-2.5)*.628,b=a+.628;
      post(x,z,y+.28*sin(a)*s,.28*s*(sin(b)-sin(a)),r*cos(a),r*cos(b),col,8,8);
    }
    const off=rand()*TAU;
    for(let i=0;i<3;i++){
      const u=x+.138*s*cos(off+i*2.1),v=z+.138*s*sin(off+i*2.1);
      const h=y+s*(i===0?.22:-.05);
      post(u,v,h-.18*s,.18*s,0,.174*s,col,8,7);
      post(u,v,h,.136*s,.174*s,.11*s,col,8,7);
      post(u,v,h+.136*s,.065*s,.11*s,0,col,8,7);
    }
  }
  for(const [x,z] of [[-5.86,.68],[-5.82,1.65],[-5.55,2.28],[-4.5,3.7],[-3.99,4.3],[-3.46,4.88],
    [-3.13,5.32],[-2.92,5.85],[-3.2,3.72],[-3.09,4.24],[-3.87,2.08],[-5.39,-3.03],
    [-5.01,-3.61],[-4.57,-4.17],[-4.33,-4.62],[-1.31,-5.05],[-.78,-5.78],
    [-.39,1.09],[-.12,1.6],[-.12,2.54],[-.065,3.32],[-.22,4.37],[.03,5.2],[.04,5.83],
    [.63,5.36],[1.22,5.71],[1.81,5.33],[2.57,5.5],[3.35,5.21],[3.84,4.56],
    [4.51,3.97],[4.72,3.31],[4.71,2.53],[4.65,1.71],[4.55,1.1],[5.23,1.48],
    [5.66,2.27],[5.55,2.98],[5.79,-2.35],[4.91,-3.37],[3.64,-4.71]]){
    tree(x,z,.76+rand()*.66,[0x547264,0x839584,0x68827a,0x90a992,0x808d7f][Math.floor(rand()*5)]);
  }
  for(const [x,z] of [[-.46,.59],[.37,.63],[1.18,.63],[2,.63],[2.82,.63],[3.63,.63],[4.44,.63],
    [.48,3.55],[1.18,3.55],[3.14,3.55],[3.84,3.55],[4.72,-1.18],[-4.2,1],[-4.2,2.44],
    [-4.2,3.46],[-4.2,-1.27],[-4.2,-2.58],[-5.44,-.19],[.39,4.29],[1.36,4.29],[2.98,4.29],[4.14,4.29]]){
    post(x,z,.01,.28,.019,.019,0x8c7d91,0,5);
    post(x,z,.29,.073,.042,.039,0xffecab,1,6);
    glow(x,.324,z,.81,0xfcd093,.78);pool(x,z,.54,'#ffc78161');
  }
  return {mesh:new Float32Array(mesh),lights:new Float32Array(lights),tile};
}

function start(){
  const host=document.getElementById('scene'),canvas=host.querySelector('canvas');
  const button=document.getElementById('motion');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl)return; // The poster is the same view rendered offline.
  const {mesh,lights,tile}=makeCity();
  const compact=matchMedia('(pointer: coarse)').matches;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let angle=.52,elevation=.476,zoom=1,elapsed=0,playing=!reduced.matches;
  let local=true,visible=true,id=0,last=null,drag=null;
  let view,scale,density,solids,halos;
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
    density=gl.getUniformLocation(program,'density');
    solids=upload(mesh);halos=upload(lights);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tile);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.enable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE);
  }
  function draw(){
    const w=canvas.width,h=canvas.height;
    const unit=Math.min(w/14.75,h/12.55)*zoom;
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(view,angle,elevation,1.15+.047*sin(elapsed*.78),elapsed);
    gl.uniform2f(scale,2*unit/w,2*unit/h);gl.uniform1f(density,unit);
    gl.bindVertexArray(solids);gl.drawArrays(gl.TRIANGLES,0,mesh.length/12);
    gl.enable(gl.BLEND);gl.depthMask(false);
    gl.bindVertexArray(halos);gl.drawArrays(gl.POINTS,0,lights.length/12);
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
  const active=()=>playing&&!drag&&local&&visible&&!document.hidden&&!gl.isContextLost();
  function animate(now){
    id=0;
    if(!active())return;
    if(last===null)last=now;
    const dt=now-last;
    if(dt>=(compact?41:32)){
      const step=Math.min(dt,100)/1000;
      elapsed+=step;angle-=step*.028;last=now;draw();
    }
    id=requestAnimationFrame(animate);
  }
  function sync(){
    if(active()&&!id){last=null;id=requestAnimationFrame(animate)}
    if(!active()&&id){cancelAnimationFrame(id);id=0}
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
    if(e.pointerType==='mouse')elevation=Math.max(.23,Math.min(.75,drag.b+(e.clientY-drag.y)*.004));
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

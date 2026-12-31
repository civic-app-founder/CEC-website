import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const stage=document.querySelector('#stage'), info=document.querySelector('#info');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(49,1,.1,150), renderer=new T.WebGLRenderer({antialias:true,alpha:true});const mobile=matchMedia('(pointer:coarse)').matches;renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?Math.min(1.65,1340/Math.max(innerWidth,innerHeight)):1.4));renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;stage.prepend(renderer.domElement);
const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();
const canvas=renderer.domElement;
const controls=new OrbitControls(camera,canvas);
controls.target.set(0,1.2,-2);
camera.position.set(10,8,19);
controls.enableDamping=true;
controls.minDistance=4;
controls.maxDistance=55;
controls.maxPolarAngle=Math.PI*.49;
controls.autoRotateSpeed=.18;
controls.autoRotate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
// OrbitControls sets touch-action to none on connect. Keep native vertical
// page scrolling and use the same camera target for finger and mouse input.
canvas.style.touchAction='pan-y';
canvas.setAttribute('aria-label','Interactive town');
canvas.setAttribute('aria-describedby','gesture-hint');
const panel=document.querySelector('#town-panel');
const settings=document.querySelector('#town-settings');
const dismiss=document.querySelector('#dismiss-info');
function setPanel(open){
  if(open){info.hidden=true;finishVisit()}
  panel.hidden=!open;
  settings.setAttribute('aria-expanded',String(open));
  if(!open)for(const list of panel.querySelectorAll('details'))list.open=false;
}
settings.onclick=()=>setPanel(panel.hidden);
dismiss.onclick=()=>{finishVisit();info.hidden=true;settings.focus({preventScroll:true})};
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&(!panel.hidden||!info.hidden||visit)){
    finishVisit();
    setPanel(false);
    info.hidden=true;
    settings.focus({preventScroll:true});
  }
});
function closeOutside(event){
  if(!event.target.closest('.town-nav')||event.target.closest('.scroll-cue')){
    if(!panel.hidden)setPanel(false);
    info.hidden=true;
  }
}
document.addEventListener('pointerdown',closeOutside,true);
document.addEventListener('focusin',closeOutside);
function show(hit){
  const fromMenu=panel.contains(document.activeElement);
  setPanel(false);
  info.hidden=false;
  info.querySelector('strong').textContent=hit.userData.name;
  info.querySelector('span').textContent=hit.userData.description+(hit.userData.concept?' (Example only.)':'');
  beginVisit(hit);
  if(fromMenu)dismiss.focus({preventScroll:true});
}
function pick(x,y,touch){
  const rect=canvas.getBoundingClientRect();
  const ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),camera);
  const hit=nearestNeighbor(x,y,rect,touch?20:9)??ray.intersectObjects(targets,false)[0]?.object;
  if(!hit)return;
  show(hit);

}
// A tap is valid only if it stayed within slop throughout a single gesture.
const fingers=new Map();
let tap=null,gesture=null;
const point=e=>({x:e.clientX,y:e.clientY});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function startGesture(){
  const [a,b]=fingers.values();
  if(!a){gesture=null;return}
  const offset=camera.position.clone().sub(controls.target);
  gesture={origin:a,angle:Math.atan2(offset.x,offset.z),
    radius:offset.length(),polar:Math.atan2(Math.hypot(offset.x,offset.z),offset.y),
    span:b?Math.max(1,distance(a,b)):0,axis:null};
}
function rotateTouch(){
  if(!gesture||fingers.size>2)return;
  const [a,b]=fingers.values();
  const dx=a.x-gesture.origin.x,dy=a.y-gesture.origin.y;
  let {angle,radius,polar}=gesture;
  if(b){
    radius=T.MathUtils.clamp(radius*gesture.span/Math.max(1,distance(a,b)),controls.minDistance,controls.maxDistance);
  }else{
    if(!gesture.axis){
      if(Math.hypot(dx,dy)<=7)return;
      gesture.axis=Math.abs(dx)>Math.abs(dy)?'rotate':'scroll';
    }
    if(gesture.axis==='scroll')return;
    angle-=dx*Math.PI/Math.max(300,canvas.clientWidth);
    polar=T.MathUtils.clamp(polar-dy*2/canvas.clientHeight,.15,controls.maxPolarAngle);
  }
  camera.position.setFromSphericalCoords(radius,polar,angle).add(controls.target);
  controls.update();
}
function onPointer(event){
  const touch=event.pointerType==='touch',id=event.pointerId;
  // Let OrbitControls handle mouse/pen input. Finger events are handled
  // here only, without preventDefault, so Safari can claim a vertical pan.
  if(touch)event.stopImmediatePropagation();
  if(event.type==='pointerdown'){
    if(visit&&!event.isPrimary)interruptVisit();
    tap=event.isPrimary&&event.button===0?{id,...point(event)}:null;
    if(touch){
      canvas.setPointerCapture(id);
      fingers.set(id,point(event));
      controls.autoRotate=false;
      startGesture();
    }
    return;
  }
  if(tap?.id===id&&distance(tap,point(event))>7){tap=null;interruptVisit()}
  if(event.type==='pointermove'){
    if(touch&&fingers.has(id)){
      fingers.set(id,point(event));
      rotateTouch();
    }
    return;
  }
  if(fingers.delete(id)){
    startGesture();
    if(!fingers.size&&!visit)controls.autoRotate=!paused;
  }
  if(tap?.id===id){
    tap=null;
    if(event.type==='pointerup')pick(event.clientX,event.clientY,touch);
  }
}
for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(type,onPointer,{capture:true,passive:true});
}
const hemi=new T.HemisphereLight(0xf3eaff,0x91847e,2.2);scene.add(hemi);const sun=new T.DirectionalLight(0xffead2,3);sun.position.set(-10,22,12);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18});sun.shadow.bias=-.0003;scene.add(sun);
const mat=(c,r=.65,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});const stone=mat(0xc9c3c7),floor=mat(0xe9e1d9),wood=mat(0xb39b83),leaf=mat(0x748c6c),pink=mat(0xb77d9e);const targets=[];
function mesh(parent,geo,m,x,y,z){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}function box(p,x,y,z,w,h,d,m){return mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z)}function cyl(p,x,y,z,r,h,m){return mesh(p,new T.CylinderGeometry(r,r,h,48),m,x,y,z)}
const shops=[['Café',-6,0,0,'Free coffee with purchase.'],['Bookshop',-4.7,-3,.35,'Admission to a special author event.'],['Library',-4,-6,.85,'Discover public resources.'],['Town Hall',0,-7,1.25,'Discover public meetings.'],['Gallery',4,-6,.85,'Complimentary guided tour.'],['Theatre',4.7,-3,.35,'Free popcorn with a ticket.'],['Studio',6,0,0,'Complimentary introductory yoga class.']];
const homes=[[-9,-1,.5],[-8.5,-4,1],[-7,-7,1.6],[-5.6,-9.4,2],[-2.5,-10.2,2.2],[.6,-10.8,2.4],[3.5,-9.8,2],[6.6,-8.6,1.8],[8.7,-5.8,1.2],[9.3,-2.3,.6],[-10,-6,1.3],[10,-8,1.5],[-7.8,-11,2.4],[6.7,-11.5,2.3]];
// The entire neighborhood shares a sign atlas, one solid surface batch,
// and one glass batch. No per-room render targets or dynamic point lights.
const dusk={value:0};
function signAtlas(){
  const page=document.createElement('canvas');
  page.width=page.height=1024;
  const ctx=page.getContext('2d');
  const icons=[
    'M-33-10 H20 V4 Q20 27 -6 27 Q-33 27 -33 4 Z M20-7 H27 Q45 3 26 12 H20 M-38 33 H28 M-15-19 Q-9-25 -15-34 M2-19 Q8-25 2-34',
    'M0-19 Q-14-30 -34-26 V20 Q-13 17 0 28 Q13 17 34 20 V-26 Q14-30 0-19 V28',
    'M-32 27 V-27 H-21 V27 Z M-12 27 V-34 H0 V27 Z M10-21 L22-24 L35 24 L23 27 Z M-36 33 H37',
    'M-37-12 L0-34 L37-12 Z M-30-3 H30 M-25-3 V22 M-8-3 V22 M8-3 V22 M25-3 V22 M-30 22 H30 M-36 31 H36',
    'M-32-30 H32 V30 H-32 Z M-30 21 L-11-3 L3 12 L13 2 L32 23 M12-10 A6 6 0 1 0 12-22 A6 6 0 1 0 12-10',
    'M-36-28 L4-22 Q-4 38 -36 7 Z M-28-12 L-23-11 M-13-10 L-8-9 M-27 2 Q-22 8 -15 4 M10-12 L36-18 Q45 29 17 32 Q2 29 -2 17 M11 1 L14 0 M25-2 L28-3 M12 20 Q15 12 25 15',
    'M0 29 Q-28 7 0-33 Q28 7 0 29 M0 29 Q-35 28 -37-9 Q-20-7 -13 4 M0 29 Q35 28 37-9 Q20-7 13 4'
  ];
  const names=shops.map(([name])=>name);
  const enamel=['#583944','#553d56','#294955','#403453','#50415c','#732d46','#265557'];
  names.forEach((name,i)=>{
    const y=128*i;
    ctx.fillStyle=enamel[i];ctx.fillRect(0,y,1024,128);
    ctx.save();ctx.translate(512,y+64);
    ctx.font='500 85px Georgia, serif';
    const width=ctx.measureText(name).width;
    ctx.translate(-width/2-60,0);
    ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=5;
    ctx.strokeStyle='#ffdfa4';ctx.shadowColor='#ffab68';ctx.shadowBlur=10;
    ctx.stroke(new Path2D(icons[i]));
    ctx.shadowBlur=0;ctx.fillStyle='#fff5e8';ctx.fillText(name,80,26);
    ctx.restore();
  });
  const tex=new T.CanvasTexture(page);
  tex.anisotropy=4;
  return tex;
}
const signs=signAtlas();
const houseVertex=`
  attribute vec3 pigment;
  attribute vec3 accent;
  attribute vec3 interior;
  attribute float finish;
  varying vec3 vColor,vTint,vLocal,vNormal,vPosition;
  varying vec2 vUv;
  varying float vType;
  void main(){
    vColor=pigment;vTint=accent;vLocal=interior;vType=finish;
    vUv=uv;vNormal=normal;vPosition=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const houseFragment=`
  uniform float night;
  uniform sampler2D lettering;
  varying vec3 vColor,vTint,vLocal,vNormal,vPosition;
  varying vec2 vUv;
  varying float vType;
  float pool(vec2 p){return exp(-dot(p,p));}
  void main(){
    vec3 n=normalize(vNormal);
    vec3 eye=normalize(cameraPosition-vPosition);
    vec3 hue=mix(vec3(1.,.84,.78),vTint,.92);
    vec3 p=vLocal;
    float shade=.68+.22*n.y+.224*max(dot(n,normalize(vec3(-.6,.8,.45))),0.);
    float glow=pool((p.xz-vec2(.48,-.38))*1.15);
    float under=1.-smoothstep(.0,.4,p.y);
    float amount=1.;
    vec3 light=mix(vec3(1.02,1.,1.02),vec3(.55,.52,.7),night);
    vec3 c=vColor*shade*light;
    if(vType>39.5){
      // Transparent glass has a narrow glint and a soft reflection band.
      float facing=abs(dot(n,eye));
      float rim=pow(1.-facing,3.);
      vec2 edge=min(vUv,1.-vUv);
      float bevel=1.-smoothstep(0.,.024,min(edge.x,edge.y));
      float strip=dot(reflect(-eye,n),vec3(.83,.42,-.36))+.036*vPosition.y;
      float silk=exp(-46.*pow(abs(strip+.14),2.));
      float sky=step(40.5,vType);
      amount=.105+.27*rim+.15*silk+.18*bevel+sky*.31;
      c=mix(vTint,vec3(.76,.88,1.),.45+.24*sky);
      c*=1.-night*.46;
      if(sky>.5){
        c=mix(c,vec3(.28,.53,.78),.36);
        c+=vec3(.16,.16,.23)*pool((vUv-vec2(.25,.72))*2.3);
      }else{
        float gleam=pool(vec2((vUv.x-.48)*2.,(vUv.y-.10)*4.));
        c+=hue*gleam*(.22+.41*night);
        amount+=gleam*.11;
      }
      c+=vec3(.24,.22,.23)*silk+vec3(.28,.27,.23)*bevel;
    }else if(vType>19.5){
      vec2 uv=vec2(vUv.x,1.-(vType-20.+.045+.91*(1.-vUv.y))/8.);
      c=texture2D(lettering,uv).rgb;
    }else if(vType>9.5){
      vec2 q=abs(vUv-.5)*2.;
      float edge=length(max(q-vec2(.52,.47),0.));
      amount=(1.-smoothstep(.03,.47,edge))*(.23+.24*night);
      c=mix(vec3(.39,.29,.38),vTint,night*.82);
    }else if(vType>7.5){
      // Small, shaded lamp pools and shadows drawn on glass-adjacent surfaces.
      float s=pool((vUv-.5)*4.6);
      c=vColor;
      amount=s*(vType>8.5?(.28+.30*night):.38);
    }else if(vType>6.5){
      c=vColor*(.83+.17*shade)+night*vec3(.11,.07,.05);
    }else if(vType>4.5){
      c=vColor*shade*light+.13*vec3(1.,.88,.84)*pow(max(0.,1.-abs(dot(n,eye))),2.);
      c+=hue*(.058+night*.18);
    }else if(vType>3.5){
      c+=hue*(.18+.28*night)*smoothstep(.0,1.,p.y);
    }else{
      // The room is lit from the ceiling and lamp side, with a darker plinth.
      float wash=pool(vec2(p.x*.95,(p.y-.72)*1.85));
      float lamp=pool(vec2((p.x-.56)*2.5,(p.y-.46)*2.55));
      c+=hue*(.08+.15*night)*(.6+.4*n.y);
      if(vType>2.5){
        c+=hue*(.19+.36*night)*wash+vec3(1.,.68,.37)*lamp*(.24+.41*night);
        c*=1.-.16*under;
      }else if(vType>1.5){
        c+=hue*(.085+.26*night)+vec3(.95,.66,.37)*glow*(.05+.16*night);
        c*=1.-.2*smoothstep(.72,1.,max(abs(p.x),abs(p.z)));
      }else if(vType>.5){
        c+=vec3(1.,.69,.46)*glow*(.035+.105*night);
        c*=.9+.1*smoothstep(.05,.25,p.y);
      }else{
        c=vColor*shade*light*(.79+.21*smoothstep(-.87,0.,p.y))+hue*pow(clamp(p.y+1.,0.,1.),9.)*(.08+.35*night);
      }
    }
    float haze=smoothstep(8.,48.,length(cameraPosition-vPosition));
    c=mix(c,mix(vec3(.94,.91,.96),vec3(.22,.21,.33),night),.32*haze);
    gl_FragColor=vec4(clamp(c,0.,1.),amount);
  }`;

function architecture(){
  const palette=[0xffaa53,0xff66c4,0x49deff,0xffbb6c,0xb485ff,0xff6087,0x64ecd8];
  const bedding=[0xa45e72,0x5e8a90,0xb67954,0x806599,0x698c7a,0xc68b8e,0x7675a9];
  const bone=0xf6eadb,cream=0xfff5df,oak=0xb57a58,walnut=0x704644,brass=0xcd9461,
    bronze=0x634855,trim=0xd6c8d3,amber=0xffdd9e;
  const rgb=hex=>[(hex>>16)/255,((hex>>8)&255)/255,(hex&255)/255];
  const batch=()=>({position:[],normal:[],uv:[],pigment:[],accent:[],interior:[],finish:[],index:[]});
  const opaque=batch(),translucent=batch();
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),round=new T.CylinderGeometry(1,1,1,16);
  const sphere=new T.SphereGeometry(1,10,7),shade=new T.CylinderGeometry(.68,1,1,14);
  const hoop=new T.TorusGeometry(1,.18,6,24);
  const euler=new T.Euler(),v=new T.Vector3(),n=new T.Vector3();
  const X=Math.PI/2;
  let x,y,z,w,h,d,tint,homeIsMirrored;
  // Finish codes shared with houseFragment: 0 stone, 1 furnishings,
  // 2 floor, 3 wall, 4 reveal, 5 trim, 7 light, 8–10 soft overlays,
  // 20–26 sign atlas rows, 40 window and 41 skylight.
  function add(geo,a,b,c,sx,sy,sz,color,kind=1,rx=0,ry=0,rz=0){
    const buf=(kind>=40||(kind>=8&&kind<=10)) ? translucent : opaque;
    const start=buf.finish.length,paint=rgb(color);
    const attrs=geo.attributes;
    euler.set(rx,ry,rz);
    for(let j=0;j<attrs.position.count;j++){
      v.fromBufferAttribute(attrs.position,j);
      v.set(v.x*sx,v.y*sy,v.z*sz).applyEuler(euler);
      v.x+=a;v.y+=b;v.z+=c;
      n.fromBufferAttribute(attrs.normal,j);
      n.set(n.x/sx,n.y/sy,n.z/sz).normalize().applyEuler(euler);
      buf.position.push(x+v.x,y+v.y,z+v.z);
      buf.normal.push(n.x,n.y,n.z);
      buf.uv.push(attrs.uv.getX(j),attrs.uv.getY(j));
      buf.interior.push(2*v.x/w*(homeIsMirrored?-1:1),v.y/h,2*v.z/d);
      buf.pigment.push(...paint);buf.accent.push(...tint);buf.finish.push(kind);
    }
    for(const index of geo.index.array)buf.index.push(start+index);
  }
  const block=(...args)=>add(cube,...args);
  const disc=(a,b,c,r,height,color,kind=1)=>add(round,a,b,c,r,height,r,color,kind);
  const oval=(a,b,c,rx,ry,rz,color,kind=1,tilt=0)=>add(sphere,a,b,c,rx,ry,rz,color,kind,0,0,tilt);
  const shadow=(a,b,c,sx,sz)=>add(plane,a,b,c,sx,sz,1,0x342236,8,-X);
  function pendant(a,c,length){
    disc(a,h-length/2,c,.009,length,bronze);
    oval(a,h-length,c,.105,.103,.105,cream,7);
    add(plane,a,h-length,c,.64,.64,1,amber,9);
  }
  function lamp(a,b,c){
    disc(a,b+.017,c,.076,.033,brass);
    disc(a,b+.113,c,.016,.21,brass);
    add(shade,a,b+.246,c,.127,.15,.127,amber,7);
    add(plane,a,b+.245,c,.9,.83,1,amber,9);
  }
  function fern(a,b,c){
    disc(a,b+.098,c,.104,.196,0xd5ad91);
    for(let i=-1;i<=1;i++)oval(a+i*.068,b+.29+(i===0?.065:0),c,.053,.148,.059,i===0?0x649275:0x447368,1,-i*.58);
  }
  function art(a,b,c,width,height,swatch){
    block(a,b,c,width,height,.038,walnut);
    block(a,b,c+.024,width-.05,height-.05,.016,bone);
    oval(a-width*.13,b+height*.09,c+.04,width*.23,height*.27,.012,swatch);
    block(a+.12*width,b-.16*height,c+.054,width*.36,height*.21,.01,0xa86a48);
  }
  function home(i){
    const fabric=bedding[i%7],mirrored=homeIsMirrored?-1:1;
    const a=-.16*mirrored;
    if(i%2===0){
      // A low platform bed, two linen pillows, folded throw and reading light.
      shadow(a,.087,.015,1.64,2.03);
      block(a,.32,-.687,.99,.49,.09,walnut);
      block(a,.18,.01,.98,.156,1.23,oak);
      block(a,.296,.01,.95,.123,1.18,cream);
      block(a,.35,.16,.971,.116,.89,bone);
      block(a,.418,.409,.982,.025,.27,fabric);
      for(const dir of [-1,1])oval(a+dir*.214,.396,-.448,.201,.077,.139,cream);
      block(.62*mirrored,.2,-.46,.265,.236,.31,oak);
      lamp(.62*mirrored,.32,-.46);
      if(i%4===0)art(a,.91,-.757,.59,.44,fabric);
    }else{
      shadow(a,.088,-.32,1.98,1.24);
      block(.02,.087,.17,1.26,.012,.77,0xd2b2a3);
      block(a,.2,-.382,1.13,.175,.445,fabric);
      block(a,.38,-.582,1.13,.39,.135,fabric,1,-.09);
      for(const dir of [-1,1]){
        block(a+dir*.534,.313,-.375,.118,.246,.452,fabric);
        oval(a+dir*.332,.397,-.427,.123,.126,.067,dir===1?0xf6cf9a:bone,1,dir*.24);
      }
      disc(.02,.174,.204,.104,.157,walnut);
      disc(.02,.272,.204,.248,.05,oak);
      lamp(.672*mirrored,.081,-.39);
      if(i%4===1)art(a,.945,-.756,.62,.395,bedding[(i+2)%7]);
    }
    if(i%3===0)fern(-.73*mirrored,.082,.514);
  }
  function shelves(a,i){
    block(a,.686,-.777,.517,1.205,.24,walnut);
    const colors=[0xebc9af,0x9d4960,0xdb965b,0x526776,0x83a68f];
    for(let row=0;row<4;row++){
      const b=.128+.277*row;
      block(a,b,-.714,.51,.034,.29,oak);
      for(let j=0;j<5;j++){
        const height=.154+.019*((i+j*3+row)%5);
        block(a-.175+.087*j,b+.017+height/2,-.651,.077,height,.134,colors[(i+row+2*j)%5]);
      }
    }
  }
  function storefront(i){
    // Fascia, floating canopy, bronze door frames and brass pulls.
    block(0,1.552,1.035,w*.885,.327,.104,bronze);
    add(plane,0,1.552,1.09,w*.882,.319,1,cream,20+i);
    block(0,1.383,1.092,w*.965,.048,.331,bronze);
    block(0,1.378,1.259,w*.96,.018,.01,amber,7);
    for(const side of [-1,1]){
      block(side*.35,.727,1.005,.03,1.298,.04,bronze);
      block(side*.053,.615,1.028,.019,.238,.027,brass);
    }
    block(0,.725,1.008,.015,1.29,.033,bronze);
    block(0,.062,1.116,.87,.075,.204,bone);
    shadow(0,.086,-.5,w*1.65,1.42);
    switch(i){
      case 0: // Café
        block(-.08,.331,-.524,1.71,.49,.41,oak);
        block(-.08,.594,-.524,1.76,.067,.466,cream);
        block(.372,.753,-.53,.437,.245,.265,bronze);
        block(.372,.805,-.364,.462,.091,.11,brass);
        for(const a of [.26,.482])disc(a,.68,-.358,.053,.092,cream);
        for(let j=0;j<3;j++)disc(-.38-j*.137,.685,-.565,.049,.108,0xca8862);
        for(const side of [-1,1]){
          const a=side*.657;
          pendant(a,-.45,.568);
          shadow(a,.086,.383,1.06,1.53);
          disc(a,.227,.383,.045,.29,walnut);
          disc(a,.389,.383,.252,.049,oak);
          disc(a,.458,.383,.055,.089,cream);
          disc(a,.505,.383,.045,.007,walnut);
          for(const k of [-1,1]){
            disc(a,.18,.383+k*.35,.047,.185,bronze);
            disc(a,.267,.383+k*.35,.122,.049,0xb15c45);
          }
        }
        break;
      case 1: // Bookshop
        for(const j of [-1,0,1])shelves(j*.597,j+1);
        block(-.518,.262,.224,.625,.359,.787,oak);
        for(let j=0;j<3;j++)block(-.495,.473+j*.051,.244,.25,.049,.345,bedding[j],1,0,j*.164);
        fern(.735,.081,.56);
        break;
      case 2: // Library
        shelves(-.66,2);shelves(-.114,3);
        block(.386,.305,.17,1,.44,.43,walnut);
        block(.386,.54,.17,1.067,.047,.48,bone);
        lamp(.683,.565,.17);
        pendant(-.62,.21,.61);
        break;
      case 3: // Town Hall
        for(const j of [-1,1]){
          block(1.172*j,.803,-.773,.123,1.463,.184,bone);
          block(1.172*j,1.505,-.773,.209,.081,.23,cream);
          fern(1.137*j,.082,.472);
        }
        add(round,0,0.917,-.892,.321,.057,.321,brass,1,X);
        add(round,0,0.917,-.851,.281,.038,.281,cream,7,X);
        block(0,1.012,-.826,.027,.201,.023,bronze);
        block(.066,.889,-.824,.155,.024,.02,bronze,1,0,0,-.386);
        block(0,.321,-.131,1.404,.475,.426,oak);
        block(0,.585,-.131,1.486,.059,.472,bone);
        break;
      case 4: // Gallery
        art(.372,.93,-.922,1.083,.831,0x9264ad);
        block(-.502,.33,.28,.45,.491,.432,bone);
        add(hoop,-.502,.838,.28,.23,.23,.23,0xc37c44,1,0,.42);
        pendant(-.502,.28,.28);
        break;
      case 5: // Theatre
        block(0,.941,-.87,1.64,.825,.053,0xffdfb3,7);
        for(const dir of [-1,1]){
          for(let j=0;j<3;j++)disc(dir*(.768+.119*j),.79,-.72,.09,1.392,j%2?0xa33252:0x812441);
          for(let j=0;j<2;j++){
            const a=dir*(.4+j*.349);
            block(a,.235,.185,.296,.26,.324,0x802e48);
            block(a,.424,.331,.299,.398,.086,0xa83855);
          }
          for(let j=0;j<5;j++)oval(dir*(.673+.085*j),1.558,1.104,.018,.018,.022,cream,7);
        }
        break;
      case 6: // Studio
        for(const j of [-1,0,1]){
          block(j*.543,.097,.063,.34,.026,1.033,j===0?0x75a49d:0xb391bc);
          add(round,j*.543,.174,-.407,.072,.34,.072,cream,1,0,0,X);
        }
        fern(.909,.08,-.633);
        pendant(-.674,-.344,.49);
        break;
    }
  }
  function building(px,pz,base,width,depth,height,i,name,description){
    x=px;y=base;z=pz;w=width;d=depth;h=height;
    homeIsMirrored=!name&&i%4>=2;
    tint=rgb(palette[name?i:(i*3+1)%7]);
    block(0,-base/2-.12,0,w+.45,base+.24,d+.45,0xbab3be,0);
    block(0,.04,0,w,.08,d,0xe2c5aa,2);
    block(0,h/2,-d/2+.022,w,h,.044,name?0xaa877f:0xb28e94,3);
    // A slim light reveal wraps the raised terraces. The steps land in
    // the gaps between adjacent storefronts without changing the footprints.
    if(base>.1){
      block(0,-.093,0,w+.46,.081,d+.46,0x736780,4);
      block(0,-.056,0,w+.47,.019,d+.47,0xffce98,7);
    }
    if(name&&base>0){
      const count=Math.round(base/.162),rise=base/count;
      const stairWidth=i===3?1.52:(i===2||i===4) ? .67:1;
      const run=i===3?.181:i===1||i===5?.209:.175;
      const offset=i===2 ? 1.03 : i===4 ? -1.03 : 0;
      for(let j=0;j<count;j++){
        const tread=base-j*rise;
        const f=d/2+.225+run*(j+.5);
        block(offset,tread/2-base-.02,f,stairWidth,tread+.04,run,0xc4b2b1,0);
        block(offset,-j*rise-.022,f+run*.5,stairWidth,.016,.011,amber,7);
      }
    }
    add(plane,0,.004-base,0,w+2.55,d+2.45,1,cream,10,-X);
    // Fine corner posts, glass panels and a pearlescent roof edge.
    for(const side of [-1,1]){
      for(const back of [-1,1])block(side*w/2,h/2,back*d/2,.033,h,.033,trim,5);
      block(0,h,side*d/2,w,.052,.04,trim,5);
      block(side*w/2,h,0,.042,.052,d,trim,5);
      block(side*w/2,h/2,0,.015,h,.014,trim,5);
      add(plane,side*w/2,h/2,0,d,h,1,cream,40,0,side*X);
      if(!name)block(side*w*.305,h/2,d/2,.018,h,.015,trim,5);
    }
    add(plane,0,h/2,d/2,w,h,1,cream,40);
    add(plane,0,h+.002,0,w,d,1,cream,41,-X);
    block(0,h-.056,-d*.384,w*.783,.026,.043,amber,7);
    block(0,.063,d/2,w,.021,.026,trim,5);
    if(!name){
      // A handful of softly folded curtains frame the quieter back rooms.
      if(i%3!==0)for(let j=0;j<3;j++){
        const side=x<0?-1:1;
        block(side*(w/2-.064-.067*j),.744,d/2-.068,.076,1.334,.048,j===1?0xbe94a0:0xe9c2b6,3);
      }
      home(i);return
    }
    storefront(i);
    const hit=box(scene,x,y+h/2,z,w,h,d,new T.MeshBasicMaterial({visible:false}));
    hit.userData={name,description,concept:true};
    targets.push(hit);
    const btn=document.createElement('button');
    btn.textContent=name;btn.onclick=()=>show(hit);
    document.querySelector('#places').append(btn);
  }
  shops.forEach(([name,x,z,b,description],i)=>building(x,z,b,i===3?3:2.3,2,1.8,i,name,description));
  homes.forEach(([x,z,b],i)=>building(x,z,b,1.8+(i%3)*.15,1.65,1.45,i));
  for(const data of [opaque,translucent]){
    const transparent=data===translucent;
    const geometry=new T.BufferGeometry();
    for(const [key,values] of Object.entries(data)){
      if(key==='index')geometry.setIndex(values);
      else geometry.setAttribute(key,new T.Float32BufferAttribute(values,key==='finish'?1:key==='uv'?2:3));
    }
    const material=new T.ShaderMaterial({
      uniforms:{night:dusk,lettering:{value:signs}},
      vertexShader:houseVertex,fragmentShader:houseFragment,
      transparent,depthWrite:!transparent,side:transparent?T.DoubleSide:T.FrontSide
    });
    material.forceSinglePass=true;
    const part=new T.Mesh(geometry,material);
    part.name=transparent?'Town glazing':'Town interiors';
    scene.add(part);
  }
}

architecture();
const shape=new T.Shape();[[-11,2],[-11,-6],[-8,-12],[-3,-13],[4,-13],[10,-10],[11,-3],[11,2],[5,3],[2,5],[-2,5],[-5,3]].forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const base=mesh(scene,new T.ExtrudeGeometry(shape,{depth:.35,bevelEnabled:false}),stone,0,-.36,0);base.rotation.x=-Math.PI/2;
const water=new T.MeshPhysicalMaterial({color:0x78afc4,roughness:.12,metalness:.35,clearcoat:1});for(const side of [-1,1]){const s=new T.Shape();[[2.2,4.5],[9.8,3],[11,.6],[8.5,1.3],[5.5,2.1],[2.2,3]].forEach(([x,z],i)=>i?s.lineTo(x*side,-z):s.moveTo(x*side,-z));s.closePath();const m=mesh(scene,new T.ShapeGeometry(s),water,0,.025,0);m.rotation.x=-Math.PI/2}cyl(scene,0,.06,-2.4,3.15,.12,floor);cyl(scene,0,.17,-2.4,.95,.18,stone);cyl(scene,0,.28,-2.4,.8,.04,water);const jets=[];for(let i=0;i<9;i++){const j=cyl(scene,Math.cos(i*6.28/9)*.45,.6,-2.4+Math.sin(i*6.28/9)*.45,.018,.65,new T.MeshPhysicalMaterial({color:0xbbeeff,transparent:true,opacity:.7,roughness:.1}));jets.push(j)}
for(const [x,z] of [[-3,1],[3,1],[-2.8,-3],[2.8,-3],[-6.8,-5],[6.8,-5],[-2,-8],[2,-8],[-9,1],[9,1],[-5,-11],[4,-11]]){cyl(scene,x,.45,z,.065,.9,wood);for(let j=0;j<5;j++)mesh(scene,new T.IcosahedronGeometry(.35,2),x>0&&j%3===0?pink:leaf,x+Math.cos(j*2.4)*.23,.95+Math.sin(j*2.4)*.2,z+Math.sin(j*2.4)*.23)}
const landscape=box(scene,0,-.46,0,140,.15,140,mat(0xdedbd4));scene.fog=new T.FogExp2(0xeeebf2,.018);const lawn=mat(0xb9c3ad);for(let i=0;i<26;i++){const a=i*2.39996,rad=14+(i%5)*2.4,x=Math.cos(a)*rad,z=Math.sin(a)*rad;const hill=mesh(scene,new T.SphereGeometry(2.4+(i%3),20,12),lawn,x,-.7,z);hill.scale.y=.18;hill.castShadow=false;cyl(scene,x,.4,z,.075,1.3,wood);mesh(scene,new T.IcosahedronGeometry(.65,2),leaf,x,1.2,z);}
// Miniature residents: articulated figures, independent routines and generous invisible touch targets.
const residents=[],skin=[0xb88a68,0x78523c,0xe0b69a,0xc89c79],cloth=[0x596c78,0x9d7889,0x78866d,0xc0a183,0x545164,0xa9a3b6];
function person(i,name,description){const g=new T.Group();scene.add(g);g.scale.set(.78,1.06,.75);const outfit=mat(cloth[i]),face=mat(skin[i%4]),hair=mat(i%2?0x47342d:0x302c2b),pants=mat(0x514e55);const part=(p,geo,m,x,y,z)=>mesh(p,geo,m,x,y,z);part(g,new T.CapsuleGeometry(.073,.19,4,8),outfit,0,.36,0);part(g,new T.SphereGeometry(.069,12,10),face,0,.58,0);part(g,new T.SphereGeometry(.072,12,8,0,Math.PI*2,0,Math.PI*.57),hair,0,.605,0);const legs=[],arms=[];for(const s of [-1,1]){const leg=new T.Group();leg.position.set(s*.047,.25,0);g.add(leg);part(leg,new T.CapsuleGeometry(.026,.17,3,6),pants,0,-.1,0);part(leg,new T.BoxGeometry(.075,.055,.12),hair,0,-.215,.023);legs.push(leg);const arm=new T.Group();arm.position.set(s*.095,.43,0);g.add(arm);part(arm,new T.CapsuleGeometry(.022,.14,3,6),outfit,0,-.075,0);part(arm,new T.SphereGeometry(.03,8,6),face,0,-.16,0);arms.push(arm)}const hit=box(g,0,.34,0,1.22,.95,1.27,new T.MeshBasicMaterial({visible:false}));hit.userData={name,description};targets.push(hit);const o={g,legs,arms,hit,i};residents.push(o);return o}
const owner=person(0,'The dog walker','Who’s walking whom?');const reader=person(1,'The bookworm','Four books. Two hands. One close call.');const dancer=person(2,'The dancer','The fountain doubles as a dance floor.');const birder=person(3,'The pigeon enthusiast','The whole flock heard the snack bag open.');const commuter=person(4,'The late commuter','Wrong way. Again.');const selfie=person(5,'The photographer','Three poses. One profile picture.');const books=new T.Group();reader.g.add(books);books.position.set(0,.38,.15);for(let i=0;i<4;i++)box(books,0,i*.045,0,.18,.038,.13,mat([0x8b6e91,0xb8a17f,0x6e8d91,0xa86d70][i]));box(selfie.arms[1],0,-.18,.02,.065,.1,.018,mat(0x30313a));const dog=new T.Group();scene.add(dog);const fur=mat(0xb78d61);mesh(dog,new T.CapsuleGeometry(.075,.18,4,8),fur,0,.15,0).rotation.x=Math.PI/2;mesh(dog,new T.SphereGeometry(.075,10,8),fur,0,.2,.17);const tail=mesh(dog,new T.CapsuleGeometry(.018,.12,3,6),fur,0,.19,-.17);tail.rotation.x=-.65;const dogLegs=[];for(const x of [-.055,.055])for(const z of [-.09,.09])dogLegs.push(box(dog,x,.065,z,.035,.12,.035,fur));const birds=[];for(let i=0;i<5;i++){const p=new T.Group();scene.add(p);mesh(p,new T.SphereGeometry(.055,8,6),mat(0x8e929c),0,.065,0);mesh(p,new T.SphereGeometry(.035,8,6),mat(0x747d88),0,.105,.045);birds.push(p)}
function pose(o,x,z,dx,dz,t,speed){o.g.position.set(x,0,z);if(Math.abs(dx)+Math.abs(dz)>.001)o.g.rotation.y=Math.atan2(dx,dz);for(let k=0;k<2;k++){o.legs[k].rotation.x=Math.sin(t*speed+k*Math.PI)*.48;o.arms[k].rotation.x=-Math.sin(t*speed+k*Math.PI)*.35;o.arms[k].rotation.z=0}o.g.position.y=Math.abs(Math.sin(t*speed))*.025}
function updateResidents(t){const s=t*.001;const a=s*.7;dog.position.set(-2.8+1.05*Math.cos(a),0,.6+1.05*Math.sin(a));dog.rotation.y=Math.atan2(-Math.sin(a),Math.cos(a));tail.rotation.z=Math.sin(s*12)*.55;dogLegs.forEach((l,i)=>l.rotation.x=Math.sin(s*14+i*Math.PI)*.45);const q=a-.85;pose(owner,-2.8+1.05*Math.cos(q),.6+1.05*Math.sin(q),-Math.sin(q),Math.cos(q),s,10);pose(reader,-3.4+.65*Math.sin(s*.22),-1.2,Math.cos(s*.22),0,s,5);books.rotation.z=Math.sin(s*3)*.13;pose(dancer,2.6,.3,0,0,s,4);dancer.g.rotation.y=s*.65;dancer.arms.forEach((a,i)=>{a.rotation.z=(i?1:-1)*(.8+.6*Math.sin(s*3));a.rotation.x=Math.sin(s*4+i)*.7});pose(birder,3.3,-1.8,0,0,s,0);birder.arms[0].rotation.x=-.7;birds.forEach((p,i)=>{const a=i*1.25+s*.4,rad=.45+.25*Math.sin(s*1.1+i);p.position.set(3.3+Math.cos(a)*rad,Math.max(0,Math.sin(s*.65+i)-.8)*1.4,-1.8+Math.sin(a)*rad);p.rotation.y=-a});const v=s*.48;pose(commuter,4.1*Math.sin(v),1.9+.25*Math.cos(v),Math.cos(v),-.1*Math.sin(v),s,12);if(Math.sin(s*.8)>.8)commuter.arms[0].rotation.x=-1.5;pose(selfie,1.8,-3.7,0,0,s,0);selfie.g.rotation.y=Math.sin(s*.5)*.7;selfie.arms[1].rotation.x=-1.8;selfie.arms[1].rotation.z=.35;react(s)}
// A short visit brings the tiny figures into view. The starting camera is
// retained across consecutive taps so the return trip always goes home.
const dogHit=box(dog,0,.16,0,.52,.48,.64,new T.MeshBasicMaterial({visible:false}));
dogHit.userData={name:'The runaway dog',description:'Off the leash. On a victory lap.'};
targets.push(dogHit);
const nose=mat(0x37262b);
for(const side of [-1,1]){
  const ear=mesh(dog,new T.SphereGeometry(.04,8,6),wood,.064*side,.215,.145);
  ear.scale.set(.6,1.45,1);
  ear.rotation.z=side*.35;
}
mesh(dog,new T.SphereGeometry(.022,8,6),nose,0,.2,.244);
const cast=[dogHit,...residents.map(o=>o.hit)];
const subjects=new Map(residents.map(o=>[o.hit,o]));
subjects.set(dogHit,owner);
const neighbors=document.querySelector('#neighbors');
if(neighbors)for(const hit of cast){
  const option=document.createElement('button');
  option.type='button';
  option.textContent=hit.userData.name.replace(/^The /,'');
  option.onclick=()=>show(hit);
  neighbors.append(option);
}

// Resolve nearby small targets by projected center, including the pup when
// the walker and dog share a hit box. Allow a modest margin for fingertips.
function nearestNeighbor(x,y,rect,margin){
  const point=new T.Vector3();
  let closest=null,best=margin;
  for(const hit of cast){
    hit.getWorldPosition(point).project(camera);
    if(Math.abs(point.z)>1||Math.abs(point.x)>1||Math.abs(point.y)>1)continue;
    const d=Math.hypot((point.x+1)*rect.width/2+rect.left-x,(1-point.y)*rect.height/2+rect.top-y);
    if(d<best){closest=hit;best=d}
  }
  return closest;
}
let visit=null,clock=0;
const ease=x=>T.MathUtils.smoothstep(x,0,1);
function beginVisit(hit){
  const who=subjects.get(hit);
  if(!who||paused){finishVisit();return}
  const start=camera.position.clone(),look=controls.target.clone();
  const home=visit?.home||{position:start.clone(),target:look.clone()};
  // Each angle faces the open plaza, clear of the nearby trees.
  const angles=[1.25,.86,-1.15,-.8,-.24,-.32];
  const radius=Math.min(start.distanceTo(look),who===owner?7.1:5.35);
  const offset=new T.Vector3().setFromSphericalCoords(radius,who===owner ? .82 : 1.09,angles[who.i]);
  visit={who,home,start,look,offset,began:clock,leaving:false};
  controls.autoRotate=false;
}
function finishVisit(){
  if(!visit||visit.leaving)return;
  visit.leaving=true;
  visit.depart=clock;
  visit.start.copy(camera.position);
  visit.look.copy(controls.target);
}
function interruptVisit(){
  if(!visit)return;
  visit=null;
  controls.autoRotate=!paused&&!fingers.size;
}
// Interpolate around the plaza. A straight line between opposite views
// would pass through the subject if the visitor had rotated the town.
function moveCamera(v,look,offset,u){
  const a=new T.Spherical().setFromVector3(v.start.clone().sub(v.look));
  const b=new T.Spherical().setFromVector3(offset);
  const angle=b.theta-a.theta;
  controls.target.lerpVectors(v.look,look,u);
  camera.position.setFromSphericalCoords(
    T.MathUtils.lerp(a.radius,b.radius,u),T.MathUtils.lerp(a.phi,b.phi,u),
    a.theta+u*Math.atan2(Math.sin(angle),Math.cos(angle))
  ).add(controls.target);
}
function frameVisit(){
  if(!visit)return;
  const v=visit;
  if(clock-v.began>=4300)finishVisit();
  if(v.leaving){
    const u=ease((clock-v.depart)/840);
    moveCamera(v,v.home.target,v.home.position.clone().sub(v.home.target),u);
    if(u===1)interruptVisit();
    return;
  }
  const u=ease((clock-v.began)/840);
  const focus=v.who.g.position.clone();
  if(v.who===owner)focus.set(-2.18,0,.43);
  focus.y=.37;
  moveCamera(v,focus,v.offset,u);
}
function react(s){
  // Clear the few pose channels that aren't set by the walking cycle.
  books.rotation.x=0;
  books.position.set(0,.38,.15);
  reader.g.rotation.z=0;
  commuter.g.rotation.x=0;
  selfie.g.rotation.z=0;
  dog.rotation.x=0;
  if(!visit||visit.leaving)return;
  const u=T.MathUtils.clamp((clock-visit.began-650)/3500,0,1);
  const weight=ease(u*5)*ease((1-u)*5);
  if(!weight)return;
  const o=visit.who,phase=2*Math.PI*u;
  if(o===owner){
    // The dog sprints an extra lap and bounds over the front of the path.
    const a=s*.7+Math.PI*2*ease(u);
    const cx=-2.8+.94*weight,cz=.6-.17*weight;
    const radius=1.05-.35*weight;
    const q=s*.7-.85;
    owner.g.position.x=cx+radius*Math.cos(q);
    owner.g.position.z=cz+radius*Math.sin(q);
    dog.position.set(cx+(radius+.24*weight)*Math.cos(a),.24*weight*Math.abs(Math.sin(phase*3)),cz+(radius+.24*weight)*Math.sin(a));
    dog.rotation.y=-a;
    dog.rotation.x=-.28*weight*Math.sin(phase*6);
    tail.rotation.z=Math.sin(s*24)*.82;
    owner.arms[1].rotation.z=weight*(1.95+.33*Math.sin(phase*4));
    owner.arms[0].rotation.z=-weight*1.4;
  }else if(o===reader){
    // Wobble, toss the stack, catch it, steady it with both hands.
    const toss=T.MathUtils.clamp((u-.28)/.48,0,1);
    const height=4*toss*(1-toss);
    books.position.y+=.42*height;
    books.rotation.z+=weight*.52*Math.sin(phase*2);
    books.rotation.x=2*Math.PI*ease(toss);
    o.g.rotation.z=-weight*.22*Math.sin(phase*2);
    for(const arm of o.arms)arm.rotation.x=weight*(1.55+.7*height);
  }else if(o===dancer){
    o.g.rotation.y+=2*Math.PI*ease(u);
    o.g.position.y+=weight*.25*Math.abs(Math.sin(phase*2));
    o.legs[0].rotation.x+=weight*1.15*Math.sin(phase*2);
    o.arms.forEach((a,i)=>a.rotation.z=(i?1:-1)*(1.65+.8*Math.sin(phase*3))*weight);
  }else if(o===birder){
    birds.forEach((bird,i)=>{
      const a=i*1.25+s*.4;
      bird.position.x+=weight*Math.cos(a)*.6;
      bird.position.z+=weight*Math.sin(a)*.6;
      bird.position.y+=weight*(.68+.22*Math.sin(phase*2+i));
    });
    o.arms[0].rotation.z=-weight*2.7;
    o.arms[1].rotation.z=weight*2.7;
    o.g.position.y+=weight*.13*Math.abs(Math.sin(phase*2));
  }else if(o===commuter){
    // Double back for a few steps, then dash to catch up.
    const a=s*.48-.68*weight;
    pose(o,4.1*Math.sin(a),1.9+.25*Math.cos(a),Math.cos(a),-.1*Math.sin(a),s,18);
    o.g.rotation.y+=Math.PI*ease(u*5)*ease((.5-u)*5);
    o.g.rotation.x=.32*weight;
    o.arms[1].rotation.z=weight*(1.96+.47*Math.sin(phase*5));
  }else if(o===selfie){
    o.g.rotation.z=.25*weight*Math.sin(phase*2);
    o.arms[0].rotation.z=-weight*(2.2+.44*Math.sin(phase*4));
    o.arms[1].rotation.x-=.5*weight;
    o.g.position.y+=.17*weight*Math.max(0,Math.sin(phase*3));
  }
}
canvas.addEventListener('wheel',interruptVisit,{passive:true,capture:true});

updateResidents(0);

let mode=0,paused=!controls.autoRotate;function lighting(){const h=new Date().getHours(),night=mode===2||(mode===0&&(h<6||h>=19));scene.background=new T.Color(night?0x37364e:0xeeebf2);scene.fog.color.copy(scene.background);hemi.intensity=night?.7:2.2;sun.intensity=night?.4:3;dusk.value=night?1:0}lighting();
const pauseButton=document.querySelector('#pause');
function updateMotionButton(){
  pauseButton.querySelector('span').textContent=paused?'Resume':'Pause';
  pauseButton.setAttribute('aria-label',paused?'Resume motion':'Pause motion');
  const glyph=pauseButton.querySelector('path');
  glyph.setAttribute('stroke-width',paused?'1.8':'2.6');
  glyph.setAttribute('d',paused?'M7 4 20 12 7 20Z':'M8 5v14M16 5v14');
}
pauseButton.onclick=()=>{paused=!paused;if(paused)interruptVisit();controls.autoRotate=!paused&&!fingers.size;updateMotionButton()};
updateMotionButton();
document.querySelector('#light').onclick=e=>{mode=(mode+1)%3;const label=['Local time','Daylight','Night'][mode];
e.currentTarget.querySelector('span').textContent=label;
e.currentTarget.setAttribute('aria-label','Lighting, '+label.toLowerCase());
lighting()};document.querySelector('#reset').onclick=()=>{interruptVisit();setPanel(false);settings.focus({preventScroll:true});camera.position.set(10,8,19);controls.target.set(0,1.2,-2);controls.update()};new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix()}).observe(stage);let visible=true,last=0;new IntersectionObserver(([e])=>{visible=e.isIntersecting}).observe(stage);renderer.setAnimationLoop(t=>{if(!visible||document.hidden||t-last<(mobile&&!fingers.size?50:30))return;const elapsed=Math.min(t-last,120);
  last=t;
  if(!paused){
    clock+=elapsed;
    updateResidents(clock);
    jets.forEach((j,i)=>j.scale.y=.8+.2*Math.sin(clock*.003+i));
    frameVisit();
  }
  controls.update();
  renderer.render(scene,camera)});setInterval(lighting,60000);
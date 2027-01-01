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
// Small moving parts share six batches across the entire cast. The rigs
// stay in local, hundredth-of-a-town-unit coordinates under each hit area.
const residents=[],batches=new Map(),ink=0x2c202b,cream=0xffefd8,brass=0xe6a443;
const coatShape=new T.LatheGeometry(
  [[0,-.53],[7,-.53],[8.32,.42],[8.47,2],[8.06,10],[8.85,16],[8.92,18],[8.27,19.8],[5.15,22],[0,22.2]].map(([x,y])=>new T.Vector2(x,y)),16);
const ovalShape=new T.SphereGeometry(1,12,8),tileShape=new T.BoxGeometry(),
  tubeShape=new T.CylinderGeometry(1,1,1,10),ringShape=new T.TorusGeometry(1,.12,5,16),
  smileShape=new T.TorusGeometry(1,.12,4,10,1.86);
function joint(p,x=0,y=0,z=0){
  const node=new T.Group();
  p.add(node);node.position.set(x,y,z);
  return node;
}
function piece(p,shape,c,x,y,z,w,h,d){
  const node=joint(p,x,y,z);
  node.scale.set(w,h,d);
  if(!batches.has(shape))batches.set(shape,[]);
  batches.get(shape).push({node,color:new T.Color(c)});
  return node;
}
const oval=(p,c,...args)=>piece(p,ovalShape,c,...args);
const tile=(p,c,...args)=>piece(p,tileShape,c,...args);
const tube=(p,c,...args)=>piece(p,tubeShape,c,...args);
const ring=(p,c,x,y,z,r)=>piece(p,ringShape,c,x,y,z,r,r,r);
function prepareCast(){
  const finish=mat(0xffffff,.79);
  for(const [shape,list] of batches){
    const batch=new T.InstancedMesh(shape,finish,list.length);
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.castShadow=batch.receiveShadow=true;
    batch.frustumCulled=false; // the flock and the walkers change bounds
    list.forEach(({color},i)=>batch.setColorAt(i,color));
    list.batch=batch;
    scene.add(batch);
  }
}
function syncCast(){
  for(const o of residents)o.g.updateMatrixWorld(true);
  for(const p of birds)p.updateMatrixWorld(true);
  for(const list of batches.values()){
    for(let i=0;i<list.length;i++)list.batch.setMatrixAt(i,list[i].node.matrixWorld);
    list.batch.instanceMatrix.needsUpdate=true;
  }
}
// Skin, hair, jacket, trousers, accent, stature and shoulder width.
const costumes=[
  [0xbb6740,0x342129,0xe99533,0x32465a,0x126c6b,1.01,1.03],
  [0xe7a478,0x35222a,0x487874,0x423751,0xb04d51,.95,.96],
  [0x733d2b,0x241928,0xb66487,0x433956,0xfab690,.89,.92],
  [0xe6b694,0xe2d8cf,0x53688b,0x594643,0x973d3b,.98,1.14],
  [0x915336,0x211e26,0x363953,0x2f3245,0xb66b3b,1.065,.98],
  [0x8a4329,0x241921,0xf3dfbb,0x345473,brass,1,.97]
];
function portrait(o,skin,hair,accent){
  const {i,head:h}=o;
  oval(h,skin,0,0,0,9.45,10.25,9.1);
  oval(h,skin,0,-2.6,1.1,9.02,7.4,8.6);
  oval(h,skin,0,-2,9.45,1.24,1.04,1.25);
  piece(h,smileShape,0x592836,0,-3,9.16,2.55,2.05,2).rotation.z=-2.5;
  const blush=new T.Color(skin).lerp(new T.Color(0xc93842),.29);
  for(const side of [-1,1]){
    oval(h,skin,side*9.05,-1.95,0,1.55,2.24,1.65);
    const eye=joint(h,side*3.78,-.86,8.63);
    o.eyes.push(eye);
    oval(eye,0x221823,0,0,0,.96,1.51,.83);
    oval(eye,cream,-.25,.48,.71,.26,.26,.18);
    oval(h,hair,side*3.96,2.12,8.17,1.96,.49,.52).rotation.z=-side*.14;
    const cheek=oval(h,blush,side*5.69,-3.1,7.52,1.63,.71,.32);
    cheek.rotation.y=side*.66;
    if(i===1||i===3)ring(h,i===1?ink:0x85573a,side*4.01,-.99,9.83,3.28);
    if(i===5)ring(h,brass,side*9.86,-4.95,1.35,2.32).rotation.y=side*.5;
  }
  if(i===1||i===3)tube(h,i===1?ink:0x85573a,0,-.9,10,.39,1.9,.39).rotation.z=1.57;
  oval(h,hair,0,2,-3,10.12,9.73,8.32);
  oval(h,hair,0,6.5,-.48,10.02,5.49,9.58);
  if(i===0){ // ponytail, baseball cap and stitched badge
    o.swing=joint(h,0,4,-10);
    oval(o.swing,hair,0,-6,-2,3.9,9,4.1).rotation.x=.28;
    oval(h,accent,0,7.4,-.1,10.75,6.63,10.5);
    oval(h,accent,0,5.64,8.83,10.1,.76,6.68);
    oval(h,cream,0,8.77,10,1.62,1.62,.55);
  }else if(i===1){ // softly draped headscarf
    oval(h,accent,0,1,-3.5,11.5,12.7,11.7);
    for(const side of [-1,1]){
      oval(h,accent,side*8.84,-2,-1,2.91,10.8,6.4).rotation.z=-side*.13;
      oval(h,accent,side*5.46,7.39,6,6.12,2.54,3.14).rotation.z=-side*.54;
    }
    oval(h,accent,0,-10,-4,11.5,5.82,9.7);
    oval(h,0x943847,0,-10.8,3.4,10.7,3.3,5.4).rotation.z=.21;
    oval(h,brass,8.32,-8,6,.9,.9,.78);
  }else if(i===2){
    for(const side of [-1,1]){
      for(let k=0;k<7;k++){
        const a=k*2.4;
        oval(h,hair,side*(8.88+3*Math.cos(a)),8+3*Math.sin(a),-1+(k%3)*1.37,4.93,4.8,4.91);
      }
      oval(h,accent,side*10,0,.1,1.98,3.95,3.3);
      oval(h,cream,side*11.46,0,.1,.78,2.57,2.11);
    }
    piece(h,smileShape,accent,0,0,0,10.48,11.44,10).rotation.z=.64;
  }else if(i===3){
    for(let j=0;j<5;j++)oval(h,hair,-7+j*3.3,6+Math.sin(j)*1.4,5,3.86,3,3.58).rotation.z=.51;
    for(const side of [-1,1])oval(h,hair,side*1.72,-3.71,9,2.54,1.02,1.26).rotation.z=-side*.25;
  }else if(i===4){
    oval(h,hair,-2.21,7.55,3.6,8.82,4.03,6.25).rotation.z=.31;
    oval(h,hair,0,-6.37,1.39,8.25,4.87,7.08);
    for(const side of [-1,1])oval(h,hair,side*8.7,.3,.4,1.45,4.55,2.95);
  }else{
    // Twisted bun and gold cuffs echo the Marketplace photographer.
    oval(h,hair,-1,12.25,-3,7.95,6.6,7.75);
    for(let j=0;j<8;j++){
      const a=j*.7854;
      oval(h,hair,5.3*Math.cos(a)-1,13+Math.sin(a)*1.54,5.3*Math.sin(a)-3,3.11,5.22,3.2).rotation.z=.58;
      oval(h,hair,(j-3.5)*2.49,8-Math.abs(j-3.5)*1.09,3,2.28,5.12,6.81).rotation.z=-.36;
    }
    for(const side of [-1,1]){
      const lock=joint(h,side*8,5,5);
      lock.rotation.z=side*.13;
      for(let k=0;k<5;k++)oval(lock,hair,side*Math.sin(k*1.58),-k*2.54,.7,1.47,2.4,1.64);
      tube(lock,brass,side*.66,-7,.64,1.7,1.26,1.8);
    }
    tube(h,brass,0,11.49,0,6.12,1.97,6.11);
  }
}
function person(i,name,description){
  const [skin,hair,coat,pants,accent,height,width]=costumes[i];
  const g=joint(scene),body=joint(g),chest=joint(body,0,27),head=joint(chest,0,32.7);
  body.scale.set(.01*width,.01*height,.01);
  const hit=box(g,0,.35,0,.95,.99,.95,new T.MeshBasicMaterial({visible:false}));
  hit.userData={name,description};targets.push(hit);
  const o={g,body,chest,head,hit,i,arms:[],elbows:[],legs:[],knees:[],feet:[],eyes:[]};
  residents.push(o);
  portrait(o,skin,hair,accent);
  tube(chest,skin,0,23,0,3.75,8,3.72);
  piece(chest,coatShape,coat,0,0,0,1,1,.73);
  tube(chest,i===3?accent:coat,0,22,0,5.11,2.07,4.31);
  if(i===0||i===3){
    tile(chest,cream,0,10,6.36,.44,18,.55);
    for(const side of [-1,1])tile(chest,accent,side*5,7,4.95,3.5,.71,.63).rotation.z=side*.43;
    if(i===3)for(let n=0;n<3;n++)oval(chest,brass,0,n*5+5,6.76,.7,.7,.5);
  }
  if(i===2||i===5)tube(chest,i===2?accent:pants,0,1.29,0,9.04,3.64,6.67);
  if(i===4){
    tile(chest,cream,0,17,6.36,4.5,8,1);
    tile(chest,accent,0,16,7,1.77,8,.68);
    tile(chest,accent,0,11,7.46,1.57,26,.7).rotation.z=-.72;
    tile(chest,accent,8,3,1,5.32,10,13);
    tile(chest,0x78442e,8.2,5.48,1,5.7,4.35,13.26);
    tile(chest,brass,11,3.55,1,.61,2,2);
  }
  for(const side of [-1,1]){
    const arm=joint(chest,side*8.45,17.63),elbow=joint(arm,0,-10.47);
    const sleeve=i===3?cream:coat;
    oval(arm,sleeve,0,-.65,0,3.23,3.66,3.48);
    oval(arm,sleeve,0,-4.58,0,3.32,8.16,3.54);
    oval(elbow,sleeve,0,-3.2,0,3.08,6.18,3.09);
    tube(elbow,i===0||i===2?accent:sleeve,0,-7.09,0,2.67,2.31,2.67);
    oval(elbow,skin,0,-10,0,2.55,3.3,2.52);
    oval(elbow,skin,-side*1.73,-9.42,1.19,1.26,1.89,1.31);
    o.arms.push(arm);o.elbows.push(elbow);
    const hip=joint(body,side*4.05,27),knee=joint(hip,0,-12),foot=joint(knee,0,-12);
    o.legs.push(hip);o.knees.push(knee);o.feet.push(foot);
    const r=i===2?3.84:3.3;
    tube(hip,pants,0,-5.75,0,r,12.3,3.99);
    oval(hip,pants,0,0,0,r,3.89,4.05);
    oval(knee,pants,0,0,0,r,3.54,3.96);
    tube(knee,pants,0,-5.1,0,r-.22,10.3,3.46);
    tube(knee,cream,0,-10.87,0,2.75,2.39,2.99);
    oval(foot,i===4?accent:i===3?0x5b3540:cream,0,-.13,1.85,3.28,2.81,5.68);
    oval(foot,i===4?ink:0xe4cab2,0,-1.89,1.85,3.32,1.16,5.73);
  }
  return o;
}
const owner=person(0,'The dog walker','“We cross four lanes to get to the park. The Civic App could show me where to ask the city for a safer crossing.”');
const reader=person(1,'The bookworm','“I’d save the library budget summary in the Civic App for book club. We all count on those Saturday hours.”');
const dancer=person(2,'The dancer','“I learned my first steps by this fountain. Imagine trading my Civic Points for a class at the studio across the plaza.”');
const birder=person(3,'The pigeon enthusiast','“These pigeons sleep in the sycamores. I’d check the plaza plans in the Civic App so I could speak up for those trees.”');
const commuter=person(4,'The late commuter','“The last bus leaves before I clock out. I’d use the Civic App’s Transit filter to find proposals for later service.”');
const selfie=person(5,'The photographer','“I’ve photographed this theater for years. I’d check the Civic App’s Impact map to see how the vote to save it turned out.”');
const books=joint(reader.chest,0,11,14);
[0x823950,0xe0a044,0x32647a,0x815789].forEach((c,i)=>{
  const cover=joint(books,0,i*3.61,0);
  cover.rotation.y=.12*Math.sin(i*4);
  tile(cover,c,0,0,0,18.74,3.48,11.45);
  tile(cover,cream,0,0,.72,18.43,2.42,10.25);
});
const phone=joint(selfie.elbows[1],0,-14.3,1.2);
tile(phone,ink,0,0,0,6.45,11.26,1.12);
tile(phone,0xaf9dcc,0,0,.56,6.18,10.98,.21);
oval(phone,ink,1.72,4.12,.77,.89,.89,.35);
const dog=new T.Group();scene.add(dog);const fur=mat(0xb78d61);mesh(dog,new T.CapsuleGeometry(.075,.18,4,8),fur,0,.15,0).rotation.x=Math.PI/2;mesh(dog,new T.SphereGeometry(.075,10,8),fur,0,.2,.17);const tail=mesh(dog,new T.CapsuleGeometry(.018,.12,3,6),fur,0,.19,-.17);tail.rotation.x=-.65;const dogLegs=[];for(const x of [-.055,.055])for(const z of [-.09,.09])dogLegs.push(box(dog,x,.065,z,.035,.12,.035,fur));
// Folded wing bars and a dark fan tail give the flock a recognizable
// profile even when the plaza is only a few hundred pixels across.
const birds=[];
for(let i=0;i<5;i++){
  const p=joint(scene),body=joint(p,0,8.8),neck=joint(body,0,1,3),wings=[],feet=[];
  const grey=[0x9099ad,0x748394,0xa7afc3,0x86889c,0x667483][i];
  const dark=0x374158,scale=.0098+.00045*(i%3);
  p.scale.setScalar(scale);
  const hit=box(p,0,9.3,0,15,20,27,new T.MeshBasicMaterial({visible:false}));
  hit.userData=birder.hit.userData;
  targets.push(hit);
  p.userData={body,neck,wings,feet,hit};
  birds.push(p);
  oval(body,grey,0,0,0,4.88,5.64,8.55).rotation.x=-.19;
  oval(body,0x626c87,0,.22,3,4.54,5.6,5.38);
  for(let k=-1;k<=1;k++){
    oval(body,dark,k*1.68,1.17,-9.33,1.78,.8,5.81).rotation.y=-k*.15;
  }
  oval(neck,0x615378,0,3.16,1.19,3.81,5,3.92).rotation.x=.27;
  oval(neck,i%2?0x276d71:0x31636b,0,4.74,1.64,3.54,3.76,3.62);
  oval(neck,0x4a536b,0,7.56,2.46,3.41,3.61,3.87);
  oval(neck,0x292b39,0,6.94,6.77,1.08,.83,2.26).rotation.x=.14;
  oval(neck,0xecdfd6,0,7.64,5.96,1.06,.63,1.25);
  for(const side of [-1,1]){
    oval(neck,0xee9b4d,side*3.09,7.89,3.7,.37,.84,.84);
    oval(neck,ink,side*3.33,7.89,3.72,.3,.54,.54);
    const wing=joint(body,side*3.66,2.22,2.44);
    wing.rotation.order='ZYX';
    wings.push(wing);
    oval(wing,grey,side*.58,-1.61,-4.67,1.55,3.89,6.93).rotation.x=.2;
    for(let f=0;f<4;f++){
      const feather=oval(wing,dark,side*.66,-1.15-f*.71,-8.84+f*.72,.86,.86,5-f*.31);
      feather.rotation.x=.14+f*.07;
    }
    for(const z of [-5.78,-7.71]){
      oval(wing,0x32384c,side*1.81,-1.5,z,.36,3.35,.63).rotation.x=.51;
    }
    const foot=joint(p,side*1.88,4,0);
    feet.push(foot);
    tube(foot,0xc45956,0,-1.92,0,.45,3.84,.45);
    for(const f of [-1,0,1])oval(foot,0xc45956,0,-3.62,.92,.36,.37,2.13).rotation.y=f*.51;
  }
}
prepareCast();
function flock(s,progress){
  birds.forEach((p,i)=>{
    const {body,neck,wings,feet}=p.userData;
    const t=s*(1+i*.061)+i*2.4;
    const u=T.MathUtils.clamp((progress-.042*i)/.82,0,1);
    const flight=ease(u*4)*ease((1-u)*3.3);
    const spread=ease(u*8)*ease((1-u)*6);
    const angle=i*1.2566+.23*Math.sin(t*.86)+flight*.74;
    const pace=.5+.5*Math.cos(1.29*t);
    const radius=.58+.15*Math.sin(t*1.29)+flight*(.57+.09*Math.cos(t));
    const hop=Math.max(0,Math.sin(t*2.23)-.91)*.69;
    p.position.set(3.3+radius*Math.cos(angle),hop*(1-flight)+flight*(.69+.17*Math.sin(t*4)),-1.8+radius*Math.sin(angle));
    // The plaza pavement sits above the paths. Keep toes on its surface.
    const fromCenter=Math.hypot(p.position.x,p.position.z+2.4);
    p.position.y+=.12*ease((3.24-fromCenter)/.12);
    p.rotation.y=-angle-Math.PI/2+.87*Math.sin(t*1.29)+3.08*flight;
    const peck=(1-spread)*Math.max(0,-Math.sin(t*1.29))**3*(.89+.11*Math.cos(t*15));
    body.rotation.x=.665*peck-.15*flight;
    neck.position.z=3+.86*Math.sin(12*t)*pace*(1-peck);
    neck.rotation.set(.785*peck,-.54*Math.sin(t*2.66),.15*Math.cos(t));
    for(let k=0;k<2;k++){
      const side=k?1:-1;
      wings[k].rotation.z=side*spread*(.24+1.04*Math.sin(26*t));
      wings[k].rotation.y=-side*(.04+spread*1.27);
      feet[k].rotation.x=side*Math.sin(12*t)*pace*.53+flight*1.16;
    }
  });
}
// Place each ankle on a short planted stride or an airborne return arc.
// The two-bone solve lets a heel come up while the other foot bears weight.
function pose(o,x,z,heading,s,phase,stride,lift,lean=0){
  const {g,head,chest,i,body}=o;
  const swing=Math.sin(phase),step=stride/10,breathe=Math.sin(2.61*s+i);
  g.position.set(x,0,z);g.rotation.set(0,heading,0);
  const dip=.41+step*(1.63*swing*swing+.55);
  body.position.y=-dip*body.scale.y;
  chest.rotation.set(lean+.019*breathe,-.21*step*swing,.028*breathe+.044*step*swing);
  chest.scale.y=1+.012*breathe;
  head.rotation.set(.036*breathe,.32*Math.sin(s*1.86+i),-.05*Math.sin(s*2.03+i));
  const blink=1-.94*Math.max(0,Math.cos(s*(1.97+i*.095)+i*.96))**180;
  for(const eye of o.eyes)eye.scale.y=blink;
  for(let k=0;k<2;k++){
    const side=k?1:-1;
    const forward=side*swing*stride;
    const up=Math.max(0,side*Math.cos(phase))*lift;
    const drop=24-dip-up;
    const bend=Math.acos(Math.min(1,Math.hypot(forward,drop)/24));
    o.legs[k].rotation.set(-Math.atan2(forward,drop)-bend,0,0);
    o.knees[k].rotation.x=2*bend;
    o.feet[k].rotation.x=-o.legs[k].rotation.x-2*bend+up*.043;
    o.arms[k].rotation.set(.19+.54*side*swing*step,0,side*(.13+.04*breathe),'ZXY');
    o.elbows[k].rotation.x=-.32-.45*step+.11*side*swing*step;
  }
}
function updateResidents(t){
  const s=t*.001,a=s*.7,q=a-.85;
  dog.position.set(-2.8+1.05*Math.cos(a),0,.6+1.05*Math.sin(a));
  dog.rotation.set(0,-a,0);
  tail.rotation.z=Math.sin(s*12)*.55;
  dogLegs.forEach((l,i)=>l.rotation.x=Math.sin(s*14+i*Math.PI)*.45);
  pose(owner,-2.8+1.05*Math.cos(q),.6+1.05*Math.sin(q),-q,s,s*7.8,9.6,4.1,.1);
  owner.head.rotation.y=-.39+.13*Math.sin(2*s);
  owner.head.rotation.x=.26+.052*Math.cos(s*7.8);
  owner.swing.rotation.x=.23+.29*Math.sin(7.8*s);
  const r=s*.22,walk=Math.cos(r);
  pose(reader,-3.54+.52*Math.sin(r),-1.2,1.43*Math.tanh(walk*7),s,s*3.65,4*Math.abs(walk),1.91*Math.abs(walk));
  reader.head.rotation.x=.17+.13*Math.sin(s*1.72);
  reader.arms.forEach((arm,k)=>{
    arm.rotation.set(-.27,0,(k?1:-1)*.04,'ZXY');
    reader.elbows[k].rotation.x=-1.49;
  });
  books.position.y=9.88+.27*Math.cos(s*3.65);
  books.rotation.set(0,0,.048*Math.sin(s*3));
  const beat=s*4.18;
  pose(dancer,2.6,.3,-.74+.77*Math.sin(s*1.7),s,beat,4.76,5);
  dancer.chest.rotation.z=.19*Math.sin(beat);
  dancer.head.rotation.z=.21*Math.sin(beat-.59);
  dancer.arms.forEach((arm,k)=>{
    const side=k?1:-1;
    arm.rotation.z=side*(1.04+side*.69*Math.sin(beat-.32));
    arm.rotation.x=.46*Math.cos(beat+k);
    dancer.elbows[k].rotation.x=-.78-.44*Math.sin(beat+k);
  });
  pose(birder,3.3,-1.8,-.76+.25*Math.sin(s*.84),s,0,0,0,.12);
  birder.head.rotation.set(.37,.53*Math.sin(s*1.74),.044*Math.sin(s));
  birder.arms[0].rotation.x=-.57-.26*Math.cos(3*s);
  birder.elbows[0].rotation.x=-.82-.55*Math.sin(3*s);
  birder.elbows[1].rotation.x=-1.22;
  const v=s*.48,speed=Math.abs(Math.cos(v));
  pose(commuter,4.1*Math.sin(v),1.9+.25*Math.cos(v),1.57*Math.tanh(8*Math.cos(v)),s,s*13.75,10.69*speed,8*speed,.22*speed);
  commuter.g.position.y=.035*speed*Math.abs(Math.cos(s*13.75));
  commuter.elbows[0].rotation.x=-1.36;
  commuter.elbows[1].rotation.x=-1.15;
  const glance=ease((Math.sin(s*1.51)-.4)*2);
  commuter.arms[0].rotation.x-=glance*.87;
  commuter.head.rotation.y-=glance*.55;
  commuter.head.rotation.x+=glance*.36;
  pose(selfie,1.8,-3.7,-.42+.53*Math.sin(s*.83),s,0,0,0);
  selfie.head.rotation.set(-.09,.45,.12*Math.sin(2*s));
  selfie.arms[1].rotation.set(-1.49+.14*Math.sin(2*s),.18,.21,'ZXY');
  selfie.elbows[1].rotation.x=-.48;
  phone.rotation.set(1.95,-.38,.06);
  selfie.arms[0].rotation.z=-.32;
  selfie.elbows[0].rotation.x=-.97;
  const progress=visit&&!visit.leaving?T.MathUtils.clamp((clock-visit.began-650)/3500,0,1):0;
  flock(s,visit?.who===birder?progress:0);
  react(s,progress);
  syncCast();
}
// A short visit brings the tiny figures into view. The starting camera is
// retained across consecutive taps so the return trip always goes home.
const dogHit=box(dog,0,.16,0,.52,.48,.64,new T.MeshBasicMaterial({visible:false}));
dogHit.userData={name:'The runaway dog',description:'“My human could use the Civic App to find a meeting about an off-leash park. I’ll bring the ball.”'};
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
for(const p of birds)subjects.set(p.userData.hit,birder);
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
  const radius=Math.min(start.distanceTo(look),who===owner?7.1:4.15);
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
function react(s,u){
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
    owner.arms[1].rotation.z+=weight*(1.95+.33*Math.sin(phase*4));
    owner.arms[0].rotation.z-=weight*1.4;
  }else if(o===reader){
    // Wobble, toss the stack, catch it, steady it with both hands.
    const toss=T.MathUtils.clamp((u-.28)/.48,0,1);
    const height=4*toss*(1-toss);
    books.position.y+=42*height;
    books.rotation.z+=weight*.52*Math.sin(phase*2);
    books.rotation.x=2*Math.PI*ease(toss);
    o.chest.rotation.z=-weight*.22*Math.sin(phase*2);
    for(const arm of o.arms)arm.rotation.x-=weight*(.42+.77*height);
  }else if(o===dancer){
    o.g.rotation.y+=2*Math.PI*ease(u);
    o.g.position.y+=weight*.25*Math.abs(Math.sin(phase*2));
    o.legs[0].rotation.x+=weight*1.15*Math.sin(phase*2);
    o.arms.forEach((a,i)=>a.rotation.z=T.MathUtils.lerp(a.rotation.z,(i?1:-1)*(1.65+.8*Math.sin(phase*3)),weight));
  }else if(o===birder){
    o.head.rotation.x-=.94*weight;
    o.chest.rotation.x-=.18*weight;
    o.arms[0].rotation.z-=weight*2.56;
    o.arms[1].rotation.z+=weight*2.56;
    o.g.position.y+=weight*.13*Math.abs(Math.sin(phase*2));
  }else if(o===commuter){
    // Double back for a few steps, then dash to catch up.
    const a=s*.48-.68*weight;
    const speed=Math.abs(Math.cos(a));
    pose(o,4.1*Math.sin(a),1.9+.25*Math.cos(a),1.57*Math.tanh(8*Math.cos(a)),s,s*13.75+phase*2,10.69*speed,8*speed,.22*speed);
    o.elbows[0].rotation.x=-1.36;
    o.elbows[1].rotation.x=-1.15;
    o.g.rotation.y+=Math.PI*ease(u*5)*ease((.5-u)*5);
    o.chest.rotation.x=T.MathUtils.lerp(o.chest.rotation.x,.32,weight);
    o.arms[1].rotation.z+=weight*(1.96+.47*Math.sin(phase*5));
  }else if(o===selfie){
    o.chest.rotation.z=.25*weight*Math.sin(phase*2);
    o.arms[0].rotation.z-=weight*(2.2+.44*Math.sin(phase*4));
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
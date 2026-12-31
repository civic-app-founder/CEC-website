import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const stage=document.querySelector('#stage'), info=document.querySelector('#info');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(49,1,.1,150), renderer=new T.WebGLRenderer({antialias:true,alpha:true});const mobile=matchMedia('(pointer:coarse)').matches;renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1:1.4));renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;stage.prepend(renderer.domElement);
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
const mat=(c,r=.65,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});const stone=mat(0xc9c3c7),floor=mat(0xe9e1d9),frame=mat(0xb6b1c4,.25,.65),ivory=mat(0xf4eee5),wood=mat(0xb39b83),leaf=mat(0x748c6c),pink=mat(0xb77d9e);const glassColors=[0xd2b9ed,0xa9d8ed,0xf2c6d5,0xf0d6ad];const lights=[],targets=[];
function mesh(parent,geo,m,x,y,z){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}function box(p,x,y,z,w,h,d,m){return mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z)}function cyl(p,x,y,z,r,h,m){return mesh(p,new T.CylinderGeometry(r,r,h,48),m,x,y,z)}
function label(text){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle='#534b60';g.fillRect(0,0,512,128);g.fillStyle='#fff7ed';g.font='44px Georgia';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,64);const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:tx})}
function building(x,z,b,w,d,h,type,i,name,description){const p=new T.Group();p.position.set(x,b,z);scene.add(p);box(scene,x,b/2-.12,z,w+.45,b+.24,d+.45,stone);box(p,0,.04,0,w,.08,d,floor);const glass=new T.MeshPhysicalMaterial({color:glassColors[i%4],metalness:0,roughness:.16,transmission:mobile?0:.78,thickness:.045,ior:1.45,transparent:true,opacity:.85,side:T.DoubleSide,depthWrite:false});
if(type==='bed'){box(p,-.2,.22,0,.85,.28,1.2,wood);box(p,-.2,.4,0,.84,.12,1.15,ivory);box(p,-.2,.49,-.4,.65,.08,.25,ivory);box(p,.55,.22,-.4,.3,.36,.32,wood)}else if(type==='living'){box(p,0,.25,-.48,1.2,.35,.43,ivory);box(p,0,.48,-.65,1.2,.35,.13,ivory);box(p,0,.22,.2,.55,.27,.38,wood)}else if(type==='books'){for(let j=0;j<3;j++){box(p,(j-1)*.58,.62,-d*.32,.48,1.1,.24,wood);for(let k=0;k<3;k++)box(p,(j-1)*.58,.28+k*.32,-d*.32+.14,.4,.055,.1,ivory)}}else{box(p,0,.36,-d*.29,w*.65,.65,.38,wood);if(type==='studio'){for(let j=0;j<3;j++)box(p,(j-1)*.55,.09,.3,.32,.025,.7,mat(0xb6a4c9))}else for(let j of [-1,1]){cyl(p,j*.5,.35,.35,.24,.07,wood);cyl(p,j*.5,.18,.35,.04,.3,frame)}}
const glow=new T.MeshStandardMaterial({color:0xffead1,emissive:glassColors[i%4],emissiveIntensity:.65});lights.push(glow);box(p,0,h-.09,0,w*.6,.025,.06,glow);
for(let sx of [-1,1])for(let sz of [-1,1])box(p,sx*w/2,h/2,sz*d/2,.035,h,.035,frame);for(let sz of [-1,1]){box(p,0,h/2,sz*d/2,w,h,.025,glass);box(p,0,h,sz*d/2,w,.035,.035,frame)}for(let sx of [-1,1]){box(p,sx*w/2,h/2,0,.025,h,d,glass);box(p,sx*w/2,h,0,.035,.035,d,frame)}box(p,0,h+.025,0,w,.045,d,new T.MeshPhysicalMaterial({color:0xc1cde4,roughness:.23,transmission:mobile?0:.55,transparent:true,opacity:.8,depthWrite:false}));if(name){mesh(p,new T.PlaneGeometry(w*.83,.38),label(name),0,h*.77,d/2+.04);const hit=box(p,0,h/2,0,w,h,d,new T.MeshBasicMaterial({visible:false}));hit.userData={name,description,concept:true};targets.push(hit);const btn=document.createElement('button');btn.textContent=name;btn.onclick=()=>show(hit);document.querySelector('#places').append(btn)}}
const shops=[['Café',-6,0,0,'Free coffee with purchase.','shop'],['Bookshop',-4.7,-3,.35,'Admission to a special author event.','books'],['Library',-4,-6,.85,'Discover public resources.','books'],['Town Hall',0,-7,1.25,'Discover public meetings.','shop'],['Gallery',4,-6,.85,'Complimentary guided tour.','shop'],['Theatre',4.7,-3,.35,'Free popcorn with a ticket.','shop'],['Studio',6,0,0,'Complimentary introductory yoga class.','studio']];shops.forEach(([n,x,z,b,d,t],i)=>building(x,z,b,i===3?3:2.3,2,1.8,t,i,n,d));
const homes=[[-9,-1,.5],[-8.5,-4,1],[-7,-7,1.6],[-5.6,-9.4,2],[-2.5,-10.2,2.2],[.6,-10.8,2.4],[3.5,-9.8,2],[6.6,-8.6,1.8],[8.7,-5.8,1.2],[9.3,-2.3,.6],[-10,-6,1.3],[10,-8,1.5],[-7.8,-11,2.4],[6.7,-11.5,2.3]];homes.forEach(([x,z,b],i)=>building(x,z,b,1.8+(i%3)*.15,1.65,1.45,i%2?'living':'bed',i));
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

let mode=0,paused=!controls.autoRotate;function lighting(){const h=new Date().getHours(),night=mode===2||(mode===0&&(h<6||h>=19));scene.background=new T.Color(night?0x37364e:0xeeebf2);scene.fog.color.copy(scene.background);hemi.intensity=night?.7:2.2;sun.intensity=night?.4:3;lights.forEach(m=>m.emissiveIntensity=night?3:.65)}lighting();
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
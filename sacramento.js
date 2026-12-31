import * as T from 'three';import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const host=document.querySelector('#scene'),scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,100),r=new T.WebGLRenderer({alpha:true,antialias:false});host.append(r.domElement);const mobile=matchMedia('(pointer:coarse)').matches;
camera.zoom=.95;
camera.position.set(13,10,20);const orbit=new OrbitControls(camera,r.domElement);orbit.target.set(0,1,0);orbit.enableDamping=true;orbit.enabled=!mobile;r.domElement.style.touchAction=mobile?'pan-y':'none';orbit.enablePan=false;orbit.enableZoom=window===parent;orbit.minDistance=13;orbit.maxDistance=40;orbit.maxPolarAngle=1.5;const city=new T.Group();scene.add(city);
// The sculpture uses its existing surfaces for both the reflected image and the
// glass pass. No outlines, extra lights or duplicate landmark meshes are needed.
const glassVertex = `varying vec3 vEye, vN, vP, vCentre;
varying vec2 vUV;
varying vec4 vClip;
uniform float mirrorPass, level;
void main() {
  vec4 world = modelMatrix * vec4(position,1.);
  vP = position;
  vN = normalize(normalMatrix * normal);
  vUV = uv;
  vCentre = modelMatrix[3].xyz;
  vEye = -(viewMatrix * world).xyz;
  if(mirrorPass > .5) world.y = 2. * level - world.y;
  vClip = projectionMatrix * viewMatrix * world;
  gl_Position = vClip;
}
`;
const glassFragment = `varying vec3 vEye, vN, vP, vCentre;
varying vec2 vUV;
varying vec4 vClip;
uniform sampler2D reflected;
uniform float mirrorPass, level;
uniform int role;
const vec3 ice = vec3(.72,.85,1.);
const vec3 lilac = vec3(.88,.79,1.);
const vec3 blush = vec3(1.,.78,.9);
float sq(float n){return n*n;}
float bell(float x){return exp(-x*x);}
float beam(float x, float width) {return bell(x/width);}
// Elongated sources in a cool studio. Reflected directions move with the glass.
float studio(vec3 r) {
  return .47*beam(r.x-.52,.18)+.9*beam(r.x+.68,.12)
       + .4*beam(r.x+.25,.05)+.68*beam(r.y-.67,.22);
}
void main(){
  if(gl_FrontFacing == (mirrorPass>.5)) discard;
  vec3 N=normalize(vN), V=normalize(vEye);
  vec3 R=reflect(-V,N);
  float fres=pow(clamp(1.-abs(dot(N,V)),0.,1.),2.7);
  float shine=studio(R);
  float phase=.5+.5*sin(vCentre.x*1.11+vCentre.z*.73+1.3);
  vec2 screen=vClip.xy/vClip.w*.5+.5;
  vec2 border=min(vUV,1.-vUV);
  vec3 hue=mix(ice,lilac,phase);
  float y=vCentre.y-level;
  vec3 rgb;
  float opacity;

  if(role==0){ // Cylindrical cut of the main disk
    float radius=length(vP.xz);
    float height=vUV.y;
    float x=N.x+.07*V.x;
    if(abs(vP.y)>.44999) discard;
    float strips=.14*studio(R)+.14*beam(x-.5,.11)+.18*beam(x+.82,.055);
    float flare=beam(x+.08,.031)+.62*beam(x-.68,.027)+.63*beam(x+.86,.015);
    float lower=beam(height-.06,.38);
    rgb=mix(vec3(.265,.282,.47),vec3(.51,.49,.72),lower*.89+.12*height);
    rgb+=mix(ice,blush,.56+.4*x)*(strips+.195*flare+.41*fres+.35*flare*lower);
    rgb+=.14*ice*beam(x-.29,.14)*height;
    rgb+=.16*lilac*beam(height-.99,.16);
    opacity=.8+.16*min(1.,flare+fres);
  } else if(role==1){ // Surface and polished edge of the disk
    float radius=length(vP.xz);
    float x=screen.x;
    float band=sin(x*24.+.51)*.5+.5;
    rgb=vec3(.31,.322,.51)+vec3(.092,.078,.102)*band;
    rgb+=.055*ice*beam(vP.z+.35*vP.x-1.6,1.24);
    rgb+=.05*blush*beam(vP.x+vP.z*.35+2.,1.7);
    if(mirrorPass<.5){
      vec4 im=textureLod(reflected,screen,1.85);
      vec4 soft=textureLod(reflected,screen,3.);
      rgb+=.125*im.rgb+.071*soft.rgb;
    }
    rgb+=lilac*(.21*beam(6.84-radius,.106)+.044*beam(radius-6.,1.4));
    rgb+=ice*.03*shine;
    opacity=.86;
  } else if(role==2){ // Thin laminations and rim
    float f=studio(R)+.33*fres;
    float radius=length(vP.xz);
    float glint=beam(N.x+.08,.044)+.58*beam(N.x-.7,.04)+beam(N.x+.82,.044);
    if(y<-.9){
      rgb=vec3(.53,.55,.78)+lilac*(.20*f+.3*glint);
      opacity=.46;
    } else {
      rgb=vec3(.58,.62,.85)+mix(ice,blush,.54)*(.21*f+.29*glint);
      opacity=.42;
    }
    if(abs(vP.y)<.042 && radius<6.84 && abs(N.y)>.5) discard;
  } else if(role==3){ // Subtle lower lip
    rgb=vec3(.67,.68,.92)+shine*.2*ice;
    opacity=.12;
  } else if(role==4){ // River
    rgb=vec3(.33,.46,.7)+.075*ice*shine;
    if(mirrorPass<.5)rgb+=.17*textureLod(reflected,screen,1.6).rgb;
    opacity=.39;
  } else if(role==5){ // Towers, light held in the corners, clear in the centre
    float top=vUV.y;
    float strip=beam(vUV.x-.15-.23*N.x,.13)+.6*beam(vUV.x-.86,.063);
    float faceLight=.5+.5*N.x;
    float veil=.28*shine+.15*strip+.42*fres;
    float edge=max(beam(border.x,.026),beam(border.y,.01));
    float cut=max(beam(border.x,.10),beam(border.y,.04));
    float inner=beam(top-.17,.22)*(.4+.6*strip);
    rgb=mix(vec3(.34,.355,.58),vec3(.51,.428,.668),phase);
    rgb+=hue*(.078*top+.073*faceLight+.44*veil+.20*cut);
    rgb+=mix(ice,blush,phase)*(.13*inner+.335*edge);
    rgb+=blush*.18*beam(1.-top,.10)*strip;
    opacity=clamp(.51+.24*veil+.22*cut+.12*edge,.4,.95);
  } else if(role==6){ // Roof planes
    float edge=beam(min(border.x,border.y),.056);
    rgb=hue*(.74+.17*shine+.16*edge)+.14*blush*phase;
    opacity=.49+.22*edge;
  } else if(role==7){ // Fine mullions
    rgb=mix(ice,lilac,.55);
    opacity=.048+.04*fres;
  } else if(role==8){ // Existing window panes
    float lit=.5+.5*sin(5.1*vCentre.x+3.1*vCentre.z+11.*y);
    rgb=mix(vec3(1.,.76,.63),vec3(1.,.89,.84),lit);
    opacity=.037+.20*pow(lit,3.)+.046*beam(y-.5,.6);
  } else if(role==9){ // Bridge
    float e=beam(min(border.x,border.y),.12);
    float rail=.5+.5*cos(vCentre.x*1.23+vCentre.z*.37);
    rgb=vec3(.653,.59,.816)+(.244*e+.118*shine+.14*fres+.089*N.y)*lilac;
    rgb+=blush*(.105*rail+.045*beam(y-2.8,.4));
    opacity=.69+.16*e;
  } else if(role==10){ // Carved Capitol
    float edge=beam(min(border.x,border.y),.055);
    rgb=vec3(.53,.51,.729)+lilac*(.142*shine+.23*edge+.21*fres+.105*N.y);
    rgb+=blush*.073*beam(y-.32,.43);
    opacity=.64+.14*edge;
  } else if(role==11){ // Dome, columns and trees
    rgb=mix(vec3(.49,.51,.71),vec3(.7,.68,.87),.5+.5*N.y);
    rgb+=vec3(.33,.3,.37)*fres+.17*shine*lilac+.11*ice*beam(R.x+.5,.18);
    opacity=.5+.4*fres;
  } else {
    rgb=ice;
    opacity=.095;
  }
  gl_FragColor=vec4(min(rgb,vec3(1.))*opacity,opacity);
}
`;
const compositeFragment = `varying vec2 tex;
uniform sampler2D frame;
uniform float spread;
uniform vec2 focus;
uniform vec3 footprint;
void main(){
  vec4 src=textureLod(frame,tex,0.);
  vec4 nearLight=textureLod(frame,tex,1.55+spread);
  vec4 haze=textureLod(frame,tex,3.9+spread);
  vec4 air=textureLod(frame,tex,5.7+spread);
  // Bloom is proportional to brightness, leaving the glass centres clear.
  vec3 glow=.179*max(nearLight.rgb-.61*nearLight.a,0.)
           +.24*max(haze.rgb-.57*haze.a,0.)
           +.146*max(air.rgb-.49*air.a,0.);
  glow+=.049*(haze.rgb+air.rgb)*(1.-src.a);
  vec2 d=(tex-focus);
  float light=exp(-dot(d,d)*4.);
  vec3 fill=vec3(.235,.265,.46)+vec3(.064,.038,.1)*light;
  float halo=.79*light*smoothstep(0.,.18,min(tex.y,1.-tex.y));
  // Focus the light cast below the disk at its projected front edge.
  vec2 q=vec2((tex.x-focus.x)/footprint.x,(tex.y-footprint.z)/footprint.y);
  float shade=exp(-3.*q.x*q.x-240.*(q.y+.022)*(q.y+.022));
  float pool=exp(-1.85*q.x*q.x-565.*(q.y+.096)*(q.y+.096));
  float points=exp(-42.*(q.x+.43)*(q.x+.43))+exp(-67.*(q.x-.24)*(q.x-.24));
  fill=fill*(1.-.38*shade)+pool*vec3(.25,.21,.36)*(.44+points);
  glow+=vec3(.195,.17,.244)*exp(-220.*(q.x+.07)*(q.x+.07)-260.*(q.y-.046)*(q.y-.046));
  // Return a little high-frequency contrast to very fine edges, preserving the halo.
  vec3 detail=clamp((src.rgb-nearLight.rgb)*.10,-.018,.018)*src.a;
  vec3 result=src.rgb+detail+fill*halo*(1.-src.a)+glow;
  // Compress the brightest reflections so fine truss members stay visible.
  float brightness=dot(result,vec3(.24,.62,.14));
  result=mix(result,vec3(brightness),.29);
  vec3 excess=max(result-.79,0.);
  result=min(result,vec3(.79))+.21*(1.-exp(-excess/.21));
  gl_FragColor=vec4(result,src.a+halo*(1.-src.a));
}
`;

const level={value:0}, mirrorPass={value:0}, reflected={value:null};
function finish(role) {
  const surface=new T.ShaderMaterial({
    vertexShader:glassVertex,fragmentShader:glassFragment,
    uniforms:{role:{value:role},level,mirrorPass,reflected},
    transparent:true, depthWrite:false, premultipliedAlpha:true,
    side:T.DoubleSide,forceSinglePass:true
  });
  return surface;
}
const plinth=finish(0), table=finish(1), bevel=finish(2), lip=finish(3);
const river=finish(4), crystal=finish(5), cap=finish(6), edge=finish(7);
const warm=finish(8), gold=finish(9), pearl=finish(10), trees=finish(11), pathmat=finish(12);

function m(g,mat,x,y,z){const a=new T.Mesh(g,mat);a.position.set(x,y,z);city.add(a);return a}function b(x,y,z,w,h,d,mat=crystal){return m(new T.BoxGeometry(w,h,d),mat,x,y,z)}function c(x,y,z,rad,h,mat=crystal){return m(new T.CylinderGeometry(rad,rad,h,96),mat,x,y,z)}
c(0,-.6,0,7,.9,plinth);c(0,-1.17,0,6.55,.14,bevel);c(0,-1.28,0,6.25,.08,bevel);c(0,-.11,0,7.03,.08,bevel);c(0,-1.08,0,6.85,.06,bevel);c(0,-.02,0,6.85,.08,table);const ring=m(new T.TorusGeometry(6.95,.035,12,128),lip,0,-.72,0);ring.rotation.x=Math.PI/2;
const shape=new T.Shape();shape.moveTo(-5.8,-3.2);shape.bezierCurveTo(-2,-2.8,-3.6,1.4,-.7,6.7);shape.lineTo(1.1,6.6);shape.bezierCurveTo(-1.7,1,-.5,-2.9,-4.8,-4.5);shape.closePath();const wat=m(new T.ShapeGeometry(shape),river,0,.035,0);wat.rotation.x=-Math.PI/2;
// Tower Bridge: paired lift towers and trussed deck, stylized rather than surveyed geometry.
const bridge=new T.Group();city.add(bridge);bridge.position.set(-2.6,.1,-.5);bridge.rotation.y=-.15;function bb(x,y,z,w,h,d,mat=gold){const a=new T.Mesh(new T.BoxGeometry(w,h,d),mat);a.position.set(x,y,z);bridge.add(a);return a}bb(0,.32,0,5,.18,.8);for(const x of [-1.1,1.1]){for(const z of [-.42,.42]){bb(x,1.55,z,.2,2.6,.2);bb(x,2.85,z,.38,.22,.38);bb(x,3.06,z,.22,.22,.22)}bb(x,2.45,0,.25,.18,1.04);bb(x,2.75,0,.35,.18,1.04);for(let j=0;j<3;j++){const q=bb(x, .8+j*.55,0,.11,.9,.11);q.rotation.x=.7}}for(const z of [-.38,.38]){bb(0,.85,z,4.8,.08,.08);for(let i=0;i<10;i++){const q=bb(-2.2+i*.48,.6,z,.06,.6,.06);q.rotation.z=i%2?.8:-.8}}
// Capitol: symmetrical wings, portico, drum, dome and lantern.
const cx=2.6,cz=2.3;b(cx,.18,cz,3.5,.3,2.1,pearl);b(cx,.65,cz,3.2,.8,1.7,pearl);b(cx,1.15,cz,1.5,.35,1.65,pearl);for(let i=0;i<6;i++)c(cx-.65+i*.26,.65,cz+1,.075,.85,pearl);b(cx,1.14,cz+1,1.65,.16,.35,pearl);c(cx,1.45,cz,.62,.45,pearl);m(new T.SphereGeometry(.65,40,24,0,Math.PI*2,0,Math.PI/2),trees,cx,1.68,cz);c(cx,2.36,cz,.12,.28,pearl);m(new T.SphereGeometry(.12,16,12),gold,cx,2.55,cz);
const blocks=[[1,-3,1.1,3.8,1],[2.6,-3.7,1.3,4.8,1.1],[4.2,-2.5,1.1,3.2,1.2],[.8,-1.5,.9,2.7,.9],[2.7,-1.5,1.1,3.6,1],[4.7,-.6,.85,2.5,.9],[.2,-4.7,.9,2.4,.8],[-.8,-4,.7,1.8,.8],[4.3,1,.9,1.8,.8]];for(const [x,z,w,h,d] of blocks){b(x,h/2,z,w,h,d);b(x,h+.04,z,w+.05,.08,d+.05,cap);for(let y=.35;y<h;y+=.38){b(x,y,z+d/2+.012,w,.025,.025,edge);b(x+w/2+.012,y,z,.025,.025,d,edge)}for(let j=-1;j<=1;j++)b(x+j*w/3,h/2,z+d/2+.02,.022,h,.025,edge)}
for(const [x,z,w,h,d] of blocks){for(let y=.4;y<h-.15;y+=.48){for(let k=-1;k<=1;k++){if((Math.round(y*10)+k+Math.round(x*10))%3!==0)b(x+k*w*.26,y,z+d/2+.027,w*.12,.16,.018,warm)}}}for(let i=0;i<6;i++){b(cx-.65+i*.26,.48,cz+.87,.13,.3,.025,warm)}for(const [x,z] of [[-4,2],[-4.8,1],[-3.4,3],[-2.5,4],[.5,4.5],[1.2,4.7],[3.8,4],[4.7,2.8],[5.3,1.4],[-4.9,-2],[-4,-3.8],[.1,1.5],[1.1,.9]]){c(x,.23,z,.035,.46,pearl);m(new T.IcosahedronGeometry(.25,2),trees,x,.55,z)}
b(2.7,.045,.55,5.1,.025,.22,pathmat);b(1.7,.045,3.65,5.2,.025,.24,pathmat);b(5.15,.045,-.4,.22,.025,5.4,pathmat);for(const [x,z] of [[-4.4,2.4],[-3.8,2.8],[.9,4.1],[1.5,4.4],[4.1,3.7],[4.5,3.3]]){c(x,.2,z,.035,.38,pearl);const crown=m(new T.SphereGeometry(.22,12,10),trees,x,.48,z);crown.scale.y=1.35}
// Reflect the same buildings about the rotating disk's top surface. Skip
// small panes and trim in the reduced-resolution reflection to avoid shimmer.
for(const item of city.children){
  if(item===bridge){for(const part of bridge.children)part.layers.enable(1);continue}
  const mat=item.material;
  if([crystal,pearl,trees,cap,gold].includes(mat))item.layers.enable(1);
  if([plinth,table,bevel,lip].includes(mat))item.renderOrder=-5;
  if(mat===river||mat===pathmat)item.renderOrder=-4;
}
const target=(samples)=>new T.WebGLRenderTarget(1,1,{
  generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
  depthBuffer:false,samples
});
const reflection=target(0), frame=target(mobile?2:4);
const composite=new T.Scene(), lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
const focus={value:new T.Vector2()}, spread={value:0};
const footprint={value:new T.Vector3()}, front=new T.Vector3();
const sheet=new T.ShaderMaterial({
  uniforms:{frame:{value:frame.texture},focus,spread,footprint},
  depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:compositeFragment
});
const screenQuad=new T.Mesh(new T.PlaneGeometry(2,2),sheet);
screenQuad.frustumCulled=false;
composite.add(screenQuad);
function sizeBuffers(w,h){
  // Match the display on phones, with a pixel budget for tablets and large monitors.
  const budget=mobile ? 1750000 : 3300000;
  const reference=Math.min(devicePixelRatio,mobile ? 1.65 : 1.4,1720/Math.max(w,h));
  const ratio=Math.max(reference,Math.min(devicePixelRatio, mobile ? 3 : 2,
    Math.sqrt(budget/(w*h)), 2880/Math.max(w,h)));
  if(r.getPixelRatio()!==ratio)r.setPixelRatio(ratio);
  r.setSize(w,h);
  // Match the drawing buffer exactly, including rounding on fractional-DPR displays.
  frame.setSize(r.domElement.width,r.domElement.height);

  // Keep the reflections soft and the glow the same apparent width at higher density.
  const reflectRatio=.45*Math.min(ratio,reference*1.15);
  reflection.setSize(Math.max(1,Math.round(w*reflectRatio)),Math.max(1,Math.round(h*reflectRatio)));
  spread.value=Math.log2(Math.max(1,Math.min(w,h)*reference/660)*ratio/reference);
  focus.value.set(w>700?.63:.5,.49);
}
function lightGlass(){
  level.value=city.position.y+.02;
  mirrorPass.value=1;
  reflected.value=null;
  camera.layers.set(1);
  r.setRenderTarget(reflection);
  r.render(scene,camera);
  mirrorPass.value=0;
  reflected.value=reflection.texture;
  camera.layers.set(0);
  r.setRenderTarget(frame);
  r.render(scene,camera);
  const {x,z}=camera.position;
  const k=6.56/Math.max(.001,Math.hypot(x,z));
  front.set(k*x,city.position.y-1.28,k*z).project(camera);
  const scale=7.*camera.zoom/(2.*camera.position.distanceTo(orbit.target)*Math.tan(camera.fov*Math.PI/360.));
  footprint.value.set(scale/camera.aspect,scale,front.y*.5+.5);
  r.setRenderTarget(null);
  r.render(composite,lens);
}

let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches;if(!moving)document.querySelector('#motion').textContent='Resume rotation';document.querySelector('#motion').onclick=e=>{moving=!moving;e.target.textContent=moving?'Pause rotation':'Resume rotation'};function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;sizeBuffers(w,h);camera.aspect=w/h;camera.setViewOffset(w,h,w>700?-w*.13:0,0,w,h);camera.updateProjectionMatrix()}new ResizeObserver(resize).observe(host);resize();let visible=true,last=0;new IntersectionObserver(([e])=>{visible=e.isIntersecting}).observe(host);window.addEventListener('message',e=>{if(e.source===parent&&e.data?.type==='cec-impact-visibility')visible=!!e.data.visible});r.setAnimationLoop(t=>{if(!visible||document.hidden||t-last<(mobile?50:33))return;last=t;if(moving){city.rotation.y=t*.000065;city.position.y=Math.sin(t*.001)*.13}orbit.update();lightGlass()});
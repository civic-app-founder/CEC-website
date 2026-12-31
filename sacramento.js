import * as T from 'three';import {OrbitControls} from 'three/addons/controls/OrbitControls.js';import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const host=document.querySelector('#scene'),scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,100),r=new T.WebGLRenderer({alpha:true,antialias:true});host.append(r.domElement);const mobile=matchMedia('(pointer:coarse)').matches;r.setPixelRatio(Math.min(devicePixelRatio,mobile?1:1.4));r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.88;const pm=new T.PMREMGenerator(r);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();scene.environmentIntensity=.67;camera.position.set(13,10,20);const orbit=new OrbitControls(camera,r.domElement);orbit.target.set(0,1,0);orbit.enableDamping=true;orbit.enabled=!mobile;r.domElement.style.touchAction=mobile?'pan-y':'none';orbit.enablePan=false;orbit.enableZoom=window===parent;orbit.minDistance=13;orbit.maxDistance=40;orbit.maxPolarAngle=1.5;const city=new T.Group();scene.add(city);
const crystal=new T.MeshPhysicalMaterial({color:0xe8dce9,transmission:mobile?0:.32,roughness:.28,thickness:.8,ior:1.45,metalness:.08,clearcoat:.85,iridescence:.65,iridescenceIOR:1.35,iridescenceThicknessRange:[180,380]});const edge=new T.MeshStandardMaterial({color:0xe0c9b4,metalness:.48,roughness:.3});const pearl=new T.MeshPhysicalMaterial({color:0xf4e9df,roughness:.3,metalness:.12,clearcoat:.9,iridescence:.45});const river=new T.MeshPhysicalMaterial({color:0xa8c6cd,metalness:.25,roughness:.22,clearcoat:1});const gold=new T.MeshStandardMaterial({color:0xd5b48d,metalness:.65,roughness:.24});const trees=new T.MeshStandardMaterial({color:0xb6b5a9,roughness:.55});function m(g,mat,x,y,z){const a=new T.Mesh(g,mat);a.position.set(x,y,z);city.add(a);return a}function b(x,y,z,w,h,d,mat=crystal){return m(new T.BoxGeometry(w,h,d),mat,x,y,z)}function c(x,y,z,rad,h,mat=crystal){return m(new T.CylinderGeometry(rad,rad,h,96),mat,x,y,z)}
c(0,-.6,0,7,.9);c(0,-1.17,0,6.55,.14,pearl);c(0,-1.28,0,6.25,.08,edge);c(0,-.11,0,7.03,.08,edge);c(0,-1.08,0,6.85,.06,edge);c(0,-.02,0,6.85,.08,pearl);const ring=m(new T.TorusGeometry(6.95,.035,12,128),new T.MeshStandardMaterial({color:0xe6d4ff,emissive:0xc0a3ff,emissiveIntensity:.65}),0,-.72,0);ring.rotation.x=Math.PI/2;
const shape=new T.Shape();shape.moveTo(-5.8,-3.2);shape.bezierCurveTo(-2,-2.8,-3.6,1.4,-.7,6.7);shape.lineTo(1.1,6.6);shape.bezierCurveTo(-1.7,1,-.5,-2.9,-4.8,-4.5);shape.closePath();const wat=m(new T.ShapeGeometry(shape),river,0,.035,0);wat.rotation.x=-Math.PI/2;
// Tower Bridge: paired lift towers and trussed deck, stylized rather than surveyed geometry.
const bridge=new T.Group();city.add(bridge);bridge.position.set(-2.6,.1,-.5);bridge.rotation.y=-.15;function bb(x,y,z,w,h,d,mat=gold){const a=new T.Mesh(new T.BoxGeometry(w,h,d),mat);a.position.set(x,y,z);bridge.add(a);return a}bb(0,.32,0,5,.18,.8);for(const x of [-1.1,1.1]){for(const z of [-.42,.42]){bb(x,1.55,z,.2,2.6,.2);bb(x,2.85,z,.38,.22,.38);bb(x,3.06,z,.22,.22,.22)}bb(x,2.45,0,.25,.18,1.04);bb(x,2.75,0,.35,.18,1.04);for(let j=0;j<3;j++){const q=bb(x, .8+j*.55,0,.11,.9,.11);q.rotation.x=.7}}for(const z of [-.38,.38]){bb(0,.85,z,4.8,.08,.08);for(let i=0;i<10;i++){const q=bb(-2.2+i*.48,.6,z,.06,.6,.06);q.rotation.z=i%2?.8:-.8}}
// Capitol: symmetrical wings, portico, drum, dome and lantern.
const cx=2.6,cz=2.3;b(cx,.18,cz,3.5,.3,2.1,pearl);b(cx,.65,cz,3.2,.8,1.7,pearl);b(cx,1.15,cz,1.5,.35,1.65,pearl);for(let i=0;i<6;i++)c(cx-.65+i*.26,.65,cz+1,.075,.85,edge);b(cx,1.14,cz+1,1.65,.16,.35,pearl);c(cx,1.45,cz,.62,.45,pearl);m(new T.SphereGeometry(.65,40,24,0,Math.PI*2,0,Math.PI/2),crystal,cx,1.68,cz);c(cx,2.36,cz,.12,.28,pearl);m(new T.SphereGeometry(.12,16,12),gold,cx,2.55,cz);

// Only the tower bodies use tinted glass. Keep the original pearl slab,
// planting, river, bridge, roof caps and facade trim on their own materials.
function towerGlass(color) {
  const glass = new T.MeshPhysicalMaterial({
    color, roughness:.23, metalness:.05, ior:1.43,
    clearcoat:.52, clearcoatRoughness:.19, envMapIntensity:.62,
    transparent:true, opacity:mobile ? .77 : .82, depthWrite:false,
    transmission:mobile ? 0 : .23, thickness:.34
  });
  // A slight density gradient keeps the lower floors visible against the plinth.
  // All towers use BoxGeometry's existing face UVs.
  glass.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float glassHeight;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nglassHeight = uv.y;'
    );
    shader.fragmentShader = 'varying float glassHeight;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.62,1.06,smoothstep(0.,1.,glassHeight));'
    );
  };
  return glass;
}
const mist = towerGlass(0x9aafc8), lilac = towerGlass(0xb3a7c9);
const blocks=[[1,-3,1.1,3.8,1],[2.6,-3.7,1.3,4.8,1.1],[4.2,-2.5,1.1,3.2,1.2],[.8,-1.5,.9,2.7,.9],[2.7,-1.5,1.1,3.6,1],[4.7,-.6,.85,2.5,.9],[.2,-4.7,.9,2.4,.8],[-.8,-4,.7,1.8,.8],[4.3,1,.9,1.8,.8]];for(const [x,z,w,h,d] of blocks){b(x,h/2,z,w,h,d,(x>2 && x<4) || x<1 ? lilac : mist);b(x,h+.04,z,w+.05,.08,d+.05,pearl);for(let y=.35;y<h;y+=.38){b(x,y,z+d/2+.012,w,.025,.025,edge);b(x+w/2+.012,y,z,.025,.025,d,edge)}for(let j=-1;j<=1;j++)b(x+j*w/3,h/2,z+d/2+.02,.022,h,.025,edge)}

// Warmth stays in the original window panes, without adding lights to the ground.
const warm = new T.MeshStandardMaterial({
  color:0x846d60, emissive:0xffc98e, emissiveIntensity:.72,
  roughness:.68, envMapIntensity:.16
});
for(const [x,z,w,h,d] of blocks){for(let y=.4;y<h-.15;y+=.48){for(let k=-1;k<=1;k++){if((Math.round(y*10)+k+Math.round(x*10))%3!==0)b(x+k*w*.26,y,z+d/2+.027,w*.12,.16,.018,warm)}}}for(let i=0;i<6;i++){b(cx-.65+i*.26,.48,cz+.87,.13,.3,.025,warm)}for(const [x,z] of [[-4,2],[-4.8,1],[-3.4,3],[-2.5,4],[.5,4.5],[1.2,4.7],[3.8,4],[4.7,2.8],[5.3,1.4],[-4.9,-2],[-4,-3.8],[.1,1.5],[1.1,.9]]){c(x,.23,z,.035,.46,edge);m(new T.IcosahedronGeometry(.25,2),trees,x,.55,z)}
const pathmat=new T.MeshStandardMaterial({color:0xe6d9cd,roughness:.55});b(2.7,.045,.55,5.1,.025,.22,pathmat);b(1.7,.045,3.65,5.2,.025,.24,pathmat);b(5.15,.045,-.4,.22,.025,5.4,pathmat);for(const [x,z] of [[-4.4,2.4],[-3.8,2.8],[.9,4.1],[1.5,4.4],[4.1,3.7],[4.5,3.3]]){c(x,.2,z,.035,.38,edge);const crown=m(new T.SphereGeometry(.22,12,10),trees,x,.48,z);crown.scale.y=1.35}scene.add(new T.HemisphereLight(0xfff9f6,0x918999,1.04));for(const [x,y,z,col,power] of [[-8,12,8,0xffeee3,2.25],[8,6,-8,0xd3d9ff,1.55]]){const l=new T.DirectionalLight(col,power);l.position.set(x,y,z);scene.add(l)}let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches;if(!moving)document.querySelector('#motion').textContent='Resume rotation';document.querySelector('#motion').onclick=e=>{moving=!moving;e.target.textContent=moving?'Pause rotation':'Resume rotation'};function resize(){const w=host.clientWidth,h=host.clientHeight;r.setSize(w,h);camera.aspect=w/h;camera.setViewOffset(w,h,w>700?-w*.13:0,0,w,h);camera.updateProjectionMatrix()}new ResizeObserver(resize).observe(host);resize();let visible=true,last=0;new IntersectionObserver(([e])=>{visible=e.isIntersecting}).observe(host);window.addEventListener('message',e=>{if(e.source===parent&&e.data?.type==='cec-impact-visibility')visible=!!e.data.visible});r.setAnimationLoop(t=>{if(!visible||document.hidden||t-last<(mobile?50:33))return;last=t;if(moving){city.rotation.y=t*.000065;city.position.y=Math.sin(t*.001)*.13}orbit.update();r.render(scene,camera)});
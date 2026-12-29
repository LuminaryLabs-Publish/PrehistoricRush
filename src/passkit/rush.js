import {project} from '../shared/project.js';
import {horizon,biosphere} from './biomes.js';
import {makeScreen} from './screen.js';
import {terrain,dressing} from './land.js';
import {clouds} from './effects.js';
import {pose,cameraRig} from './body.js';
import {clamp} from './feedback.js';
import {flags as F} from './settings.js';
export function install(T,{scene,camera,renderer:r,field,world,land,player,sun,ecology}){
 const screen=makeScreen(T,r),ground=terrain(T,land,F,field.trail.kind),decor=dressing(T,scene,field,world,land,F);
 const landscape=ecology??biosphere(T,scene,field,world,F),skyline=horizon(T,scene,field,sun,F,r);
 const effects=clouds(T,scene,F,field,world,land),body=pose(T,player.object,world,F),rig=cameraRig(T,camera,world,F,field);
 const shade=scene.getObjectByName('Racer contact shadows'),ring=scene.getObjectByName('Player ring');
 const foliage=scene.getObjectByName('Tour · crown'),leaves=scene.getObjectByName('Tour · boulder');
 scene.children.filter(o=>o.userData.racerId).forEach(o=>o.traverse(node=>{
  if(!node.isMesh)return;
  node.castShadow=o===player.object;node.receiveShadow=true;
  for(const material of [node.material].flat()){
   material.roughness=.58;
   material.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 localP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;');
    sh.fragmentShader='varying vec3 localP;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
     float contour=pow(1.-max(.0,dot(normalize(vViewPosition),normal)),2.4);
     float scalePattern=sin(localP.x*72.)*sin(localP.z*84.+localP.y*64.);
     outgoingLight*=1.+.055*scalePattern;
     outgoingLight+= vec3(1.,.59,.22)*(.13+.56*max(0.,normal.y))*contour;
     #include <opaque_fragment>`);
   }
  }
 }));
 const dot=new T.PointLight(0xffcf5a,0,6);scene.add(dot);
 const sun0=sun.color.clone(),sky=scene.background?.clone?.()||new T.Color(0x92bbce),light=sun.intensity;
 const probe=new T.WebGLCubeRenderTarget(32),cube=new T.CubeCamera(.2,150,probe);
 let baked=false,block=-1,frameTime=1/60;
 const controls={value:F},wind={value:0};
 shade.material.onBeforeCompile=sh=>{
  sh.uniforms.pk=controls;sh.fragmentShader="uniform float pk[126];varying vec2 radial;\n"+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   if(pk[5]>.5)diffuseColor.a*=1.0-smoothstep(.26,1.,length(radial));
   if(pk[4]>.5)diffuseColor.a+=.54*(1.-smoothstep(.24,.87,length(radial)));`);
  sh.vertexShader="varying vec2 radial;\n"+sh.vertexShader.replace('#include <begin_vertex>',"#include <begin_vertex>\nradial=uv*2.-1.;");
 };
 for(const mesh of [leaves,foliage]){
  mesh.material.onBeforeCompile=sh=>{
   sh.uniforms.pk=controls;sh.uniforms.wind=wind;
   sh.vertexShader='uniform float pk[126],wind;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    if(pk[79]>.5)transformed.x+=.092*wind*max(0.,position.y+.48);`);
   sh.fragmentShader='uniform float pk[126];\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
   if(pk[35]>.5&&diffuseColor.g>diffuseColor.r)outgoingLight+=diffuseColor.rgb*vec3(.78,.61,.19)*pow(max(0.,dot(-normal,normalize(vec3(.3,.77,.31)))),1.6);
   #include <opaque_fragment>`)
  }
 }
 const base=new T.Vector3(),q=new T.Quaternion(),warm=new T.Color(0xffbf85),dusk=new T.Color(0xffdcac);
 const motion=[18,19,22,24,25,62],store=new Float32Array(motion.length);
 function frame(s,dt){
  const currentFov=camera.fov;base.copy(camera.position);q.copy(camera.quaternion);
  const m=field.human.track.metres;
  ground.userData.flow.value=s.steady?0:s.time;
  rig.apply(s,dt);landscape.update(m,s,dt);skyline(s,camera);decor.update(m);effects.draw(s);body.apply(s);
  // Budget fallback retains contact shading and stops expensive dynamic shadow updates.
  sun.castShadow=!!F[5]&&!r.userData?.performanceMode;
  wind.value=s.steady?0:Math.sin(s.time*2);
  ring.material.color.setHex(F[118]?0xffec86:0xffbc30);ring.material.opacity=F[118]?.68:.95;
  const scale=project.effects.particles.ringScale;
  ring.scale.x=(F[118]?1.23:1)*scale;ring.scale.y=(F[118]?1.66:1.42)*scale;
  shade.material.opacity=F[4]?.42:.23;
  dot.position.set(s.x,s.y+1.94,s.z);dot.intensity=F[9]?1.35:0;
  sun.intensity=light;scene.background?.copy?.(sky);sun.color.copy(sun0);
  if(F[10]){const noon=.5+.5*Math.sin(s.time*.045);sun.color.lerp(warm,noon*.83);scene.background?.lerp?.(dusk,.23*noon);sun.intensity*=.69+.36*noon}
  if(F[11]&&!baked&&!r.userData?.performanceMode){
   const visible=player.object.visible;player.object.visible=false;
   cube.position.set(s.x,s.y+4,s.z);cube.update(r,scene);baked=true;player.object.visible=visible;
  }
  scene.environment=F[11]&&baked?probe.texture:null;scene.environmentIntensity=.52;
  // Avoid submitting distant opaque scenery and far-off finish geometry.
  for(const p of land.patches)p.visible=!F[125]||p.userData.chunk<=Math.floor(m/24)+8;
  if(F[125])for(const mesh of land.group.children)if(mesh.isInstancedMesh){
    if(block!==Math.floor(m/24))mesh.computeBoundingSphere();mesh.frustumCulled=true
  }
  block=Math.floor(m/24);
  
  if(s.steady)motion.forEach((k,i)=>{store[i]=F[k];F[k]=0});
  try{screen.paint(scene,camera,s,F)}finally{
   if(s.steady)motion.forEach((k,i)=>F[k]=store[i]);body.restore();camera.position.copy(base);camera.quaternion.copy(q);camera.fov=currentFov;camera.updateProjectionMatrix()
  }
 }
 return {dispose(){screen.dispose();probe.dispose()},frame,landscape,screen,ground,decor,effects,rig,body}
}

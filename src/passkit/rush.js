import {makeScreen} from './screen.js';
import {terrain,dressing} from './land.js';
import {clouds} from './effects.js';
import {pose,cameraRig} from './body.js';
import {clamp} from './feedback.js';
import {flags as F} from './settings.js';
export function install(T,{scene,camera,renderer:r,field,world,land,player,sun}){
 const screen=makeScreen(T,r),ground=terrain(T,land,F),decor=dressing(T,scene,field,world,land,F);
 const effects=clouds(T,scene,F,field,world),body=pose(T,player.object,world,F),rig=cameraRig(T,camera,world,F);
 const shade=scene.getObjectByName('Racer contact shadows'),ring=scene.getObjectByName('Player ring');
 const foliage=scene.getObjectByName('Tour · crown'),leaves=scene.getObjectByName('Tour · boulder');
 const dot=new T.PointLight(0xffcf5a,0,6);scene.add(dot);
 const sun0=sun.color.clone(),sky=scene.background.clone(),light=sun.intensity;
 const probe=new T.WebGLCubeRenderTarget(32),cube=new T.CubeCamera(.2,150,probe);
 let baked=false,block=-1,frameTime=1/60;
 const controls={value:F},wind={value:0};
 shade.material.onBeforeCompile=sh=>{
  sh.uniforms.pk=controls;sh.fragmentShader="uniform float pk[126];varying vec2 radial;\n"+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   if(pk[5]>.5)diffuseColor.a*=1.0-smoothstep(.26,1.,length(radial));
   if(pk[4]>.5)diffuseColor.a+=.28*(1.-smoothstep(.15,.68,length(radial)));`);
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
 function frame(s,dt){
  const currentFov=camera.fov,base=camera.position.clone(),q=camera.quaternion.clone();
  const m=field.human.track.metres;
  decor.update(m);effects.draw(s);body.apply(s);rig.apply(s,dt);
  wind.value=s.steady?0:Math.sin(s.time*2);
  if(F[118])ring.material.color.setHex(0xffed83);
  ring.scale.x=F[118]?1.23:1;ring.scale.y=F[118]?1.66:1.42;
  shade.material.opacity=F[4]?.33:.23;
  dot.position.set(s.x,s.y+1.15,s.z);dot.intensity=F[9]?5.5:0;
  sun.intensity=light;scene.background.copy(sky);sun.color.copy(sun0);
  if(F[10]){const noon=.5+.5*Math.sin(s.time*.045);sun.color.lerp(new T.Color(0xffbf85),noon*.46);scene.background.lerp(new T.Color(0xffdcac),.23*noon);sun.intensity*=.84+.21*noon}
  if(F[11]&&!baked){
   const visible=player.object.visible;player.object.visible=false;
   cube.position.set(s.x,s.y+4,s.z);cube.update(r,scene);baked=true;player.object.visible=visible;
  }
  scene.environment=F[11]?probe.texture:null;scene.environmentIntensity=.33;
  // Avoid submitting distant opaque scenery and far-off finish geometry.
  for(const p of land.patches)p.visible=!F[125]||p.userData.chunk<=Math.floor(m/24)+6;
  if(F[125])for(const mesh of land.group.children)if(mesh.isInstancedMesh){
    if(block!==Math.floor(m/24))mesh.computeBoundingSphere();mesh.frustumCulled=true
  }
  block=Math.floor(m/24);
  const motion=[18,19,22,24,25,62],store=motion.map(k=>F[k]);
  if(s.steady)motion.forEach(k=>F[k]=0);
  try{screen.paint(scene,camera,s,F)}finally{
   motion.forEach((k,i)=>F[k]=store[i]);body.restore();camera.position.copy(base);camera.quaternion.copy(q);camera.fov=currentFov;camera.updateProjectionMatrix()
  }
 }
 return {frame,screen,ground,decor,effects,rig,body}
}

import {updateRacers} from './detail.js';
import {project} from '../shared/project.js';
import {racers,releaseSet} from './actors.js';
import {budget} from './quality.js';
import {courseDressing} from '../render/tour-view.js';
import {canopy} from './ecology.js';
import {horizon,atmosphere} from '../passkit/biomes.js';
import {terrain} from '../passkit/land.js';
import {flags} from '../passkit/settings.js';
const cue=project.world.director;
const clamp=v=>Math.max(0,Math.min(1,v));
const ease=v=>v*v*(3-2*v);
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const motion=()=>document.documentElement.dataset.prehistoricReducedMotion!=='true';

// The sky, road, foreground actors and distant geography share one camera and one renderer.
export function film(T,{surface,pack,atlas,compact},id,lead=cue.first){
  const {scene,camera,renderer}=surface,route=atlas.routes.get(id);
  const start=cue.previewStart,world=atlas.surface(id),hero={track:{metres:start}};
  const field={human:hero,trail:route.stage,point:route.line.point,clock:0};
  atlas.attach(scene,id);
  const land=courseDressing(T,scene,field,world,true,true,route.stripHeight);
  const ground=terrain(T,land,flags,route.stage.kind);
  const sun=new T.DirectionalLight(0xffedbe,2.5);
  scene.add(new T.HemisphereLight(0xc8e5ff,0xba6f39,1.75),sun);
  scene.background=new T.Color('#b5e3e8');
  const sky=horizon(T,scene,field,sun,flags,renderer);
  const forest=canopy(T,scene,field,world,renderer,camera,compact,land);
  const tune=budget(surface,compact);
  atmosphere(scene,id,compact);
  const localFog=scene.fog;
  sun.shadow.mapSize.setScalar(project.rendering.settings.shadows[compact?0:1]);
  const contact=new T.InstancedMesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x472613,transparent:true,opacity:.29,depthWrite:false,side:T.DoubleSide}),12);
  scene.add(contact);contact.frustumCulled=false;
  for(const model of pack.values())scene.add(model.object);
  const stamp=new T.Object3D(),pos=new T.Vector3(),aim=new T.Vector3(),target=new T.Vector3();
  let first=true,elapsed=0,previous=0,subject=lead,cut=0,index=0,shown='',distance=start;
  camera.fov=42;camera.far=Math.min(project.terrain.horizon,(scene.fog?.far??project.terrain.horizon)+80);camera.near=.14;camera.updateProjectionMatrix();
  const sequence=[lead,...racers.map(r=>r.id).filter(id=>id!==lead)];
  function draw(now,state,selected,display,frozen){
    const dt=previous?Math.max(0,Math.min(.13,(now-previous)/1000)):.016;
    previous=now;tune(now,sun);
    const title=state==='title',edit=state==='create',running=motion()&&!frozen&&!edit;
    if(running){
      elapsed+=dt;field.clock+=dt;
      distance+=dt*cue.speed;
    }
    if(!title){subject=selected;elapsed=0;cut=0}
    else if(elapsed>cue.hold||distance>cue.previewEnd){
      cut+=dt;
      if(cut>=cue.fadeOut&&!shown.endsWith('#')){
        subject=sequence[++index%sequence.length];shown+='#';first=true;
        if(distance>cue.previewEnd-96)distance=start;
      }
      if(cut>cue.fadeOut+cue.fadeIn){cut=0;elapsed=0;shown=''}
    }
    if(!title&&distance>route.stage.goal-60)distance=start;
    const opacity=cut?clamp(cut<cue.fadeOut?1-cut/cue.fadeOut:(cut-cue.fadeOut)/cue.fadeIn):1;
    if(cut||renderer.domElement.style.opacity!=="1")renderer.domElement.style.opacity=String(opacity);
    const profile=racers.find(p=>p.id===subject),model=pack.get(subject),o=model.object;
    if(shown.replace('#','')!==subject||first){display(profile);shown=subject+(cut>=cue.fadeOut?'#':'')}
    hero.track.metres=distance;land.update();
    const focus=field.point(distance),t=field.clock;
    const heroY=world.sampleElevation(focus.x,focus.z);
    contact.count=0;
    let rank=0;
    for(const r of racers){
      const actor=pack.get(r.id),mesh=actor.object,isHero=r===profile;
      const slot=isHero?0:++rank;
      const back=slot?5.9+Math.floor((slot-1)/2)*5.6+Math.sin(t*.85+slot)*1.32:0;
      const side=slot?(slot%2?1:-1)*(1.45+.49*Math.sin(t*.56+slot)):0;
      const p=isHero?focus:field.point(distance-back,side),y=isHero?heroY:world.sampleElevation(p.x,p.z);
      const glide=r.id==='pteranodon'?1.65+.16*Math.sin(t*3):0;
      mesh.visible=!edit||isHero;
      if(!mesh.visible)continue;
      mesh.position.set(p.x,y+r.presentation.rootOffsetY+glide,p.z);mesh.rotation.y=p.yaw;
      mesh.castShadow=isHero;
      if(mesh.userData.keyLight!==isHero){mesh.userData.keyLight=isHero;mesh.traverse(n=>{if(n.isMesh)n.castShadow=isHero})}
      actor.update({speed:running?cue.speed:0},dt);
      stamp.position.set(p.x,y+.054,p.z);stamp.rotation.set(-Math.PI/2,p.yaw,0,'YXZ');
      stamp.scale.set(.76,1.62,1);stamp.updateMatrix();contact.setMatrixAt(contact.count++,stamp.matrix);
    }
    contact.instanceMatrix.needsUpdate=true;
    const {size,center}=o.userData,aspect=camera.aspect,tall=aspect<.88;
    const [azimuth,elevation]=project.reserve.actors[subject].shot;
    const angle=focus.yaw+(edit?-.82+(motion()?Math.sin(now*.00046)*1.41:0):title?azimuth+.14*Math.sin(t*.44):-1.17);
    const range=Math.max(3.6,size.y*2.48,size.z*Math.max(1.52,2.02/aspect),size.x*Math.max(1.54,1.96/aspect))*(tall?1:edit?1.25:title?1.04:1.14);
    aim.copy(center).applyQuaternion(o.quaternion).add(o.position);
    pos.set(aim.x+Math.sin(angle)*range,aim.y+range*(edit?.17:title?elevation:.125),aim.z+Math.cos(angle)*range);
    const blend=first||!motion()?1:1-Math.exp(-dt*6/cue.follow);
    if(first||!motion()){camera.position.copy(pos);target.copy(aim)}
    else{camera.position.lerp(pos,blend);target.lerp(aim,blend)}
    first=false;
    // The portrait lens pulls back across the raised shoulder. Probe the visible
    // triangles, including the bank, after damping and before aiming the camera.
    const eye=camera.position,dx=eye.x-aim.x,dz=eye.z-aim.z;
    const sin=Math.sin(focus.yaw),cos=Math.cos(focus.yaw);
    for(let step=1;step<=8;step++){
      const u=step/8,x=aim.x+u*dx-focus.x,z=aim.z+u*dz-focus.z;
      const y=land.groundHeight(distance+sin*x+cos*z,cos*x-sin*z);
      if(y!=null)eye.y=Math.max(eye.y,aim.y+(y-aim.y)/u+1.18);
    }
    camera.lookAt(target);
    const sx=tall?0:edit?.16:title?.075:.09,sy=tall?(edit?.175:title?.045:.088):title?0:.04;
    camera.setViewOffset(innerWidth,innerHeight,-sx*innerWidth,sy*innerHeight,innerWidth,innerHeight);
    const s={...focus,y:heroY,speed:cue.speed,time:t,steady:!running,subject:target};
    sky(s,camera);sun.castShadow=!!flags[5]&&!renderer.userData.performanceMode;
    forest.update(distance,s,dt);ground.userData.flow.value=t;
    updateRacers(T,pack,subject,camera,dt);
    renderer.render(scene,camera);
  }
  function reset(racer){
    first=true;previous=0;
    if(racer){
      subject=racer;index=sequence.indexOf(racer);cut=elapsed=0;
      if(distance>=cue.previewEnd)distance=start;
    }
  }
  return {draw,compact,reset,get subject(){return subject},get target(){return target},localFog,forest,dispose(){world.dispose();releaseSet(scene,pack,atlas)}};
}

export function mapShot(T,ctx,id,detail=false){
  const {camera}=ctx.surface;
  camera.fov=32;camera.clearViewOffset();camera.near=6;camera.far=42000;
  const v=ctx.atlas.overview(camera,id,detail);
  camera.position.copy(v.position);camera.lookAt(v.target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  return v;
}
export async function flight(T,ctx,id,up,target){
  const {scene,camera,renderer}=ctx.surface;
  const pose=camera.position.clone(),fov=camera.fov,original=scene.fog;
  const view=camera.view?.enabled?{...camera.view}:null;
  const high=mapShot(T,ctx,id,!up),sky=scene.getObjectByName('Daylight and clouds');
  const start=performance.now(),duration=1000*(up?cue.climb:cue.dive);
  const pivot=new T.Vector3(),offset=pose.clone().sub(target),far=high.position.clone().sub(high.target);
  const az=Math.atan2(offset.x,offset.z),end=Math.atan2(far.x,far.z);
  const delta=Math.atan2(Math.sin(end-az),Math.cos(end-az));
  let time=0;
  while(time<1){
    const stamp=await frame();time=motion()?clamp((stamp-start)/duration):1;
    const t=ease(up?time:1-time),a=az+delta*t;
    const dy=Math.exp(Math.log(Math.max(.5,offset.y))*(1-t)+Math.log(far.y)*t);
    const length=Math.exp(Math.log(Math.hypot(offset.x,offset.z))*(1-t)+Math.log(Math.hypot(far.x,far.z))*t);
    pivot.copy(target).lerp(high.target,t**6);
    camera.position.set(pivot.x+Math.sin(a)*length,pivot.y+dy,pivot.z+Math.cos(a)*length);
    camera.lookAt(pivot);camera.near=.14+5*t**4;camera.far=project.terrain.horizon+41000*t;
    camera.fov=fov+(32-fov)*t;
    if(view)camera.setViewOffset(view.fullWidth,view.fullHeight,view.offsetX*(1-t),view.offsetY*(1-t),view.width,view.height);
    camera.updateProjectionMatrix();
    if(sky)sky.visible=t<.43;
    ctx.atlas.ink(t>.61);
    scene.fog=t>.35?null:original;
    renderer.render(scene,camera);
  }
  if(up){mapShot(T,ctx,id);scene.fog=null}
  else{ctx.atlas.ink(false);camera.clearViewOffset();camera.far=Math.min(project.terrain.horizon,(original?.far??project.terrain.horizon)+80);camera.near=.13;camera.updateProjectionMatrix();scene.fog=original}
}

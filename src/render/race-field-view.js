import {project} from '../shared/project.js';
import { fetchRacerModelAsset } from "../services/racer-model-service.js";
import { createThreePrebuiltRacerModel } from "./three-prebuilt-racer-model.js";

function makeFinish(THREE, world, finish) {
  const gate = new THREE.Group();
  gate.name = "Jurassic Valley finish";
  gate.position.set(finish.x,world.sampleElevation(finish.x,finish.z),finish.z);
  gate.rotation.y = finish.yaw;
  const flag=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:.9}),49);
  const matrix=new THREE.Matrix4(),tint=new THREE.Color();
  flag.count=0;gate.add(flag);
  const box = (x,y,w,h,d,color) => {
    matrix.makeScale(w,h,d).setPosition(x,y,0);
    flag.setMatrixAt(flag.count,matrix);flag.setColorAt(flag.count++,tint.setHex(color));
  };
  for (const side of [-1,1]) {
    box(side*5,3.2,0.32,10,0.34,0x633722);
    for(const y of [1.2,6.8,8.1]) box(side*5,y,0.4,0.25,0.4,0xffc443);
  }
  box(0,8.06,10,0.12,0.13,0xffc443);
  for(let i=0;i<20;i++) for(let j=0;j<2;j++) box(i*0.5-4.75,7.25+0.5*j,0.5,0.5,0.1,(i+j)%2?0x152c28:0xfff4d5);
  return gate;
}

// Position the start pennants on the same curve and Foundation surface as the runners.
function makeStartingGrid(THREE, world, field) {
  const grid=new THREE.Group();
  grid.name="Valley starting grid";
  const pieces=[];
  function part(x,y,z,width,height,depth,yaw,color) {
    pieces.push({x,y,z,width,height,depth,yaw,color});
  }
  for(const side of [-1,1]) {
    for(const at of [-1,7,15,23,34,48,67,90]) {
      const {x,z,yaw}=field.point(at,4.55*side);
      const y=world.sampleElevation(x,z);
      const h=at===23?4.6:3.1;
      part(x,y+h/2-0.2,z,0.13,h+0.4,0.13,yaw,0x603719);
      part(x,y+h,z,0.22,0.22,0.22,yaw,0xffc340);
      const color=at===23?0xffb329:0x12695b;
      for(let i=0;i<5;i++){
        const offset=side*(0.52-0.045*i);
        part(x+Math.cos(yaw)*offset,y+h-0.26-i*0.2,z-Math.sin(yaw)*offset,
          1.07-0.09*i,0.208,0.08,yaw,i===3?0xffe59e:color);
      }
      for(const d of [0.5,0.8]) part(x,y+d,z,0.16,0.13,0.16,yaw,0xffb329);
    }
  }
  for(const entry of [field.human,...field.rivals]){
    const {x,z,yaw}=field.point(entry.track.metres-2.95,entry.home);
    part(x,world.sampleElevation(x,z)+0.095,z,1.6,0.038,0.19,yaw,entry===field.human?0xffbc14:0xfff5d2);
  }
  const props=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:0.86}),pieces.length);
  const pivot=new THREE.Object3D();
  pieces.forEach((part,i)=>{
    pivot.position.set(part.x,part.y,part.z);
    pivot.rotation.y=part.yaw;
    pivot.scale.set(part.width,part.height,part.depth);
    pivot.updateMatrix();
    props.setMatrixAt(i,pivot.matrix);
    props.setColorAt(i,new THREE.Color(part.color));
  });
  grid.add(props);
  return grid;
}

export async function createRaceFieldView(THREE, scene, field, world, playerMesh, roster) {
  const models = await Promise.all(field.rivals.map(async (entry) => {
    const {modelBuffer, record}=roster?{}:await fetchRacerModelAsset(entry.profile.id);
    const model=roster?.get(entry.profile.id)??await createThreePrebuiltRacerModel(THREE,modelBuffer,{
      name:entry.profile.id+"-ai",transform:record.runtimeTransform
    });
    model.object.userData.racerId=entry.profile.id;
    model.object.userData.control="ai";
    const materials=new Set();
    model.object.traverse(node=>{
      if(!node.isMesh) return;
      node.castShadow=false;
      for(const material of [node.material].flat()) materials.add(material);
    });
    return {entry,model,materials,elapsed:0};
  }));
  playerMesh.userData.racerId=field.human.profile.id;
  playerMesh.userData.control="player";
  for(const {model} of models) scene.add(model.object);
  const gate=makeFinish(THREE,world,field.finishLine);
  const grid=makeStartingGrid(THREE,world,field);
  const marker = new THREE.Mesh(new THREE.RingGeometry(1.21,1.31,48),
    new THREE.MeshBasicMaterial({color:0xffcc30,transparent:true,opacity:0.95,depthWrite:false,side:THREE.DoubleSide}));
  const normal=new THREE.Vector3(), planeNormal=new THREE.Vector3(0,0,1);
  marker.scale.y=1.42;
  marker.name="Player ring";
  scene.add(gate,grid,marker);
  const shades=new THREE.InstancedMesh(new THREE.CircleGeometry(1,20),
    new THREE.MeshBasicMaterial({color:0x2b1c0d,transparent:true,opacity:0.23,depthWrite:false}),12);
  shades.name="Racer contact shadows";
  shades.frustumCulled=false;
  const stamp=new THREE.Object3D();
  scene.add(shades);
  const all=[field.human,...field.rivals];
  const reduced=globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  const rings=new THREE.InstancedMesh(new THREE.RingGeometry(0.91,1,28),
    new THREE.MeshBasicMaterial({transparent:true,opacity:0.8,depthWrite:false,side:THREE.DoubleSide}),12);
  rings.name="Rival ability signals";
  rings.frustumCulled=false;
  const hit=new THREE.Color(0xff7036), active=new THREE.Color(0x4ffae2);
  scene.add(rings);
  function draw(dt,display) {
    const hero=field.human, s=display?.get(hero)??hero.state;
    grid.visible=hero.track.metres<120;
    // Slope the player marker with the running surface instead of clipping steep bends.
    normal.set(world.sampleElevation(s.x-1,s.z)-world.sampleElevation(s.x+1,s.z),2,
      world.sampleElevation(s.x,s.z-1)-world.sampleElevation(s.x,s.z+1)).normalize();
    marker.quaternion.setFromUnitVectors(planeNormal,normal);
    marker.position.set(s.x,s.y+0.155,s.z);
    marker.visible=hero.finish==null;
    gate.visible=field.goalDistance-hero.track.metres<project.terrain.horizon;
    rings.count=0;
    const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw);
    for(const item of models) {
      const {entry:e,model,materials}=item;
      const r=display?.get(e)??e.state;
      const forward=(r.x-s.x)*sin+(r.z-s.z)*cos;
      const side=(r.x-s.x)*cos-(r.z-s.z)*sin;
      // Fade opponents as they cross the view between the lens and the player.
      const clamp01=n=>Math.min(1,Math.max(0,n));
      const size=e.profile.id==='brachiosaurus'||e.profile.id==='pteranodon'?1.25:0;
      const occlusion=clamp01((-forward+.2)/2.4)*clamp01((2.7+size-Math.abs(side))/1.28);
      const opacity=(1-occlusion)*clamp01((forward+8.7)/2.9);
      const behindCamera=opacity<=0.02;
      const passed=e.finish!=null && field.clock-e.finish>1.3;
      model.object.visible=!passed && !behindCamera && forward<project.terrain.horizon;
      if (!model.object.visible) continue;
      model.object.userData.control=e.control;
      const flashing=e.flashUntil>field.clock;
      if(flashing || r.abilityStatus==="active") {
        const wide=["roar-shockwave","tail-sweep","ground-stomp"].includes(r.abilityId);
        const size=project.effects.particles.ringScale*(flashing?1.5:wide&&!reduced?.matches?1+Math.min(1,r.abilityElapsed*1.9)*4.5:1.32);
        stamp.position.set(r.x,r.y+0.16,r.z);
        stamp.rotation.set(-Math.PI/2,0,0);
        stamp.scale.set(size,size,1);
        stamp.updateMatrix();
        rings.setColorAt(rings.count,flashing?hit:active);
        rings.setMatrixAt(rings.count++,stamp.matrix);
      }
      if(item.opacity!==opacity){
       item.opacity=opacity;
       for(const material of materials) {
        const faded=opacity<0.999;
        if(material.transparent!==faded) {
          material.transparent=faded;
          material.depthWrite=!faded;
          material.needsUpdate=true;
        }
        material.opacity=opacity;
       }
      }
      const glide=e.profile.id==="pteranodon" ? 1.65+0.20*Math.sin(field.clock*3.4) : 0;
      model.object.position.set(r.x,r.y+r.jumpHeight+e.profile.presentation.rootOffsetY+glide,r.z);
      model.object.rotation.y=r.yaw;
      item.elapsed+=dt;
      if(forward<38||flashing||item.elapsed>=(forward>80?.1:.05)){
        model.update(field.countdown>0 ? {speed:0} : r,item.elapsed);item.elapsed=0;
      }
    }
    if(rings.count)rings.instanceMatrix.needsUpdate=true;
    if(rings.instanceColor) rings.instanceColor.needsUpdate=true;
    marker.material.color.set(hero.flashUntil>field.clock?0xff7242:s.abilityStatus==="active"?0xfff4a3:0xffcc30);
    shades.count=0;
    for(const [i,e] of all.entries()) {
      if(i && !models[i-1].model.object.visible) continue;
      const r=display?.get(e)??e.state;
      stamp.position.set(r.x,r.y+0.083,r.z);
      stamp.rotation.set(-Math.PI/2,r.yaw,0,"YXZ");
      const scale=1/(1+0.13*r.jumpHeight);
      stamp.scale.set(0.79*scale,1.53*scale,1);
      stamp.updateMatrix();
      shades.setMatrixAt(shades.count++,stamp.matrix);
    }
    shades.instanceMatrix.needsUpdate=true;
  }
  function dispose() {
    for(const {model} of models) { scene.remove(model.object); if(!roster)model.dispose(); }
    scene.remove(gate,shades,grid,marker,rings);
    rings.geometry.dispose(); rings.material.dispose(); rings.dispose();
    grid.traverse(node=>{node.geometry?.dispose();node.material?.dispose();if(node.isInstancedMesh) node.dispose();});
    marker.geometry.dispose();
    marker.material.dispose();
    gate.traverse(node=>{node.geometry?.dispose();node.material?.dispose();if(node.isInstancedMesh)node.dispose()});
    shades.geometry.dispose(); shades.material.dispose(); shades.dispose();
  }
  return {draw,dispose,snapshot:()=>models.map(({entry,model})=>({
    id:entry.profile.id,visible:model.object.visible,clips:model.animations,position:model.object.position.toArray()
  }))};
}

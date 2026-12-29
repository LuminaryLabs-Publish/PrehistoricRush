import assert from 'node:assert/strict';
import {project,loadSurvey} from '../src/shared/project.js';
import {RUNTIME_URLS} from '../src/shared/runtime-versions.js';
import {makeAtlas,place} from '../src/living/atlas.js';
import {canopy} from '../src/living/ecology.js';
import {courseDressing} from '../src/render/tour-view.js';
import {clouds} from '../src/passkit/effects.js';
import {weather} from '../src/living/particles.js';

const T=await import(RUNTIME_URLS.three);
const atlas=makeAtlas(T,await loadSurvey()),scene=new T.Scene();
const camera=new T.PerspectiveCamera(54,16/9,.13,project.terrain.horizon);
const F=new Float32Array(126);for(const id of project.effects.accepted)F[id]=1;
globalThis.innerHeight=720;
globalThis.document={documentElement:{dataset:{prehistoricReducedMotion:"false"}}};
const check=geometry=>{
  const {position}=geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  if(geometry.index)assert.ok(geometry.index.array.every(i=>i<position.count),'Unbound triangle');
};
atlas.base.traverse(n=>{if(n.geometry)check(n.geometry)});
for(const [id,r] of atlas.routes){
  if(process.argv[2]&&id!==process.argv[2])continue;
  atlas.attach(scene,id);
  const {stage,line}=r;
  const ridges=atlas.base.children.filter(o=>o.isLOD&&o.userData.route===id);
  assert.equal(ridges.length,project.composition.gates[id].length);
  for(const peak of ridges){
    const anchor=peak.getWorldPosition(new T.Vector3());
    const [x,z]=place(id,anchor);
    assert.ok(Math.hypot(x-peak.userData.anchor[0],z-peak.userData.anchor[2])<.001);
    const positions=peak.levels.map(l=>l.object.geometry.attributes.position);
    const [close,far]=positions;
    assert.ok(close.count>far.count);
    for(let i=0;i<far.count-1;i++){
      for(const read of ['getX','getY','getZ'])assert.equal(close[read](i),far[read](i));
    }
    for(const [range,level] of [[800,1],[130,0],[720,1]]){
      camera.position.copy(anchor);camera.position.z-=range;camera.updateMatrixWorld();peak.update(camera);
      assert.ok(peak.levels[level].object.visible);
      assert.ok(peak.getWorldPosition(new T.Vector3()).equals(anchor));
    }
  }
  const world=atlas.surface(id),stageScene=new T.Scene();
  const field={point:line.point,trail:stage,clock:0,human:{track:{metres:0,side:0},profile:{id:'t'},surge:0},rivals:[],events:[]};
  const land=courseDressing(T,stageScene,field,world,true,true,r.stripHeight);
  const layer=canopy(T,stageScene,field,world,{userData:{performanceMode:true}},camera,true,land);
  const proxy=stageScene.getObjectByName('Survey silhouettes');
  check(proxy.geometry);
  const {band}=proxy.geometry.attributes;
  // No triangle may mix distance or streaming state across placements.
  const indices=proxy.geometry.index.array;
  for(let i=0;i<indices.length;i+=3)for(const axis of ['getX','getY']){
    const x=band[axis](indices[i]);
    assert.equal(x,band[axis](indices[i+1]));assert.equal(x,band[axis](indices[i+2]));
  }
  for(const m of [0,155,...stage.gates.map(g=>g.m-30),stage.goal-46,0]){
    const p=line.point(m),target=line.point(m+24);
    camera.position.set(p.x,r.sample(m)+4,p.z);
    camera.lookAt(target.x,r.sample(m+24),target.z);
    field.human.track.metres=m;land.update();
    for(let i=0;i<16;i++)layer.update(m,{speed:29},.07);
    const snap=layer.snapshot();
    assert.ok(snap.distant>0&&snap.coverage>stage.gates.length&&snap.farMetres>=900);
    assert.ok(snap.peak<=project.streaming.settings.maxSections&&!snap.pending);
  }
  const row=[],air=weather(field,land,(...args)=>row.push(args),F);
  air.draw(80,5);const weatherA=row.slice();row.length=0;
  // Only the outer fringe enters and exits the visibility window. Compare
  // world coordinates of every overlapping drop at a fixed simulation time.
  air.draw(81,5);
  const key=drop=>drop.slice(1,4).join('/');
  const anchors=new Set(weatherA.map(key));
  const overlap=row.filter(drop=>anchors.has(key(drop)));
  assert.ok(overlap.length>=Math.max(40,weatherA.length*.9));
  row.length=0;air.draw(1100,6);row.length=0;air.draw(80,5);assert.deepEqual(row,weatherA);
  const cloud=clouds(T,stageScene,F,field,world,land);
  let s={status:'game',time:1,grounded:true,jumpHeight:0,paceMode:'sprint',...line.point(4),y:r.sample(4)};
  cloud.draw(s);
  const anchor=cloud.snapshot().anchor;
  s={...s,time:1.05,...line.point(6)};
  cloud.draw(s);
  assert.deepEqual(cloud.snapshot().anchor,anchor);
  cloud.draw({...s,time:1.28,grounded:false,jumpHeight:1.3});
  cloud.draw({...s,time:1.63});
  field.human.lastChoice=stage.events[0];
  cloud.draw({...s,time:2,event:'miss'});
  const fx=cloud.snapshot();
  for(const key of ['stride','boost','land','impact'])assert.ok(fx.emissions[key]>=1,key);
  assert.ok(fx.alive>0&&fx.alive<=project.effects.particles.capacity);
  assert.equal(fx.cells,4);
  cloud.draw({...s,time:2.02,steady:true});
  assert.equal(cloud.snapshot().alive,0);
  assert.equal(cloud.snapshot().weather,0);
  cloud.draw({...s,time:.1,paceMode:'run',idle:true});
  assert.equal(cloud.snapshot().alive,0);
  assert.equal(world.snapshot().heights.liveSamples,0);
  console.log(id,ridges.length,'fixed peaks',layer.snapshot().coverage,'placements',fx.emissions);
  world.dispose();
}

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {project,policies,loadSurvey} from '../src/shared/project.js';
import {RUNTIME_URLS,NEXUS_REF} from '../src/shared/runtime-versions.js';
import {makeAtlas,place} from '../src/living/atlas.js';
import {sculpt} from '../src/living/sculpt.js';
import {stages} from '../src/render/stages.generated.js';
import {trailFor} from '../src/domains/prehistoric-rush/trail.js';
import {canopy} from '../src/living/ecology.js';
import {setTimeout as delay} from 'node:timers/promises';

const T=await import(RUNTIME_URLS.three);
const survey=await loadSurvey(),atlas=makeAtlas(T,survey),scene=new T.Scene();
assert.equal(NEXUS_REF,'0.0.9');
const manifest=JSON.parse(await readFile(new URL('../game-scenes.json',import.meta.url),'utf8'));
for(const key of ['world','terrain','models','composition','lod','streaming','rendering']){
  assert.equal(manifest.sceneFiles[key],'scenes/'+key+'.nexus');
  assert.ok(Object.isFrozen(project[key]));
}
assert.deepEqual([361,206,100,65,20,9].map(v=>policies.lod.level(v)),[0,1,2,3,4,5]);
assert.equal(atlas.routes.size,5);
assert.deepEqual([...atlas.routes.keys()].sort(),[...project.cup.order].sort());
const reachable=new Set([project.menu.defaultWorld]);
for(let n=0;n<5;n++)for(const [a,b] of project.world.links)if(reachable.has(a)||reachable.has(b)){reachable.add(a);reachable.add(b)}
assert.equal(reachable.size,5);
const shapes=new Set([...Object.keys(project.models.silhouettes),...project.composition.details,'grove','mesa','basalt']);
const camera=new T.PerspectiveCamera(55,1.7,.13,720);
let decisions=0,landmarks=0,distance=0,placements=0;
globalThis.innerHeight=768;
for(const [id,r] of atlas.routes){
  atlas.attach(scene,id);
  const {stage,line}=r;
  for(const aspect of [390/844,960/605,16/9]){
    const lens=new T.PerspectiveCamera(52,aspect,6,42000);
    const {position,target,labels}=atlas.overview(lens,id);
    lens.position.copy(position);lens.lookAt(target);lens.updateMatrixWorld();
    for(const pin of labels){
      const p=pin.point.project(lens);
      assert.ok(Math.abs(p.x)<.96&&Math.abs(p.y)<.93,'Cropped pin '+pin.id);
    }
  }
  const terrain=atlas.surface(id);
  for(const g of stage.gates){
    const m=Math.floor(g.m/2)*2,center=line.point(m);
    for(const [j,d] of project.terrain.stripes.entries()){
      const expected=terrain.sampleElevation(center.x+d*Math.cos(center.yaw),center.z-d*Math.sin(center.yaw));
      assert.ok(Math.abs(expected-r.stripHeight(m,j))<=.00501,'Stale bank near '+id+' '+m);
    }
  }
  terrain.dispose();
  const trail=trailFor(stage.seed,stage.goal);
  assert.deepEqual(trail.events,stage.events);
  assert.deepEqual(trail.gates,stage.gates);
  const marks=project.composition.gates[id];
  for(const [i,g] of marks.entries()){
    assert.equal(g.m,stage.gates[i].m);assert.equal(g.bank,-stage.gates[i].side);
    shapes.add([g.form,stage.kind,g.height].join(':'));
  }
  for(let m=0;m<=stage.goal;m+=5){
    const p=line.point(m),[x,z]=place(id,p);
    const q=atlas.base.localToWorld(new T.Vector3(x,0,z));
    assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<1e-7);
    assert.ok(r.sample(m)>project.terrain.base);
  }
  const landmarksGroup=new T.Scene();
  const layer=canopy(T,landmarksGroup,{trail,point:line.point},{sampleElevation:()=>0},{userData:{}},camera,true,{groundHeight:()=>0});
  // Cold entry, continuous route, immediate reversals and a second warm visit.
  const probes=[0,...stage.events.map(e=>e.m),stage.goal,...[...marks].reverse().map(g=>g.m),0];
  for(const m of probes){
    const p=line.point(m);camera.position.set(p.x,5,p.z);
    for(let tick=0;tick<14;tick++)layer.update(m,{speed:27},.08);
    const s=layer.snapshot();
    assert.ok(s.instances>0&&s.peak<=project.streaming.settings.maxSections&&!s.pending);
    assert.ok(s.sections.includes(Math.floor(m/project.streaming.settings.section)));
  }
  const report=layer.snapshot();
  assert.ok(report.peak<=project.streaming.settings.maxSections);
  decisions+=stage.events.length;landmarks+=marks.length;distance+=stage.goal;placements+=stages[id].dressing.length;
  await delay(0);
}
for(const name of shapes){
  for(let level=0;level<=5;level++){
    const g=sculpt(T,name,level);
    assert.ok(g.index.count>=3);
    assert.equal(g.attributes.position.count,g.attributes.color.count);
    for(const channel of Object.values(g.attributes))assert.ok(channel.array.every(Number.isFinite),name);
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
    g.dispose();
  }
}
assert.deepEqual({decisions,landmarks,distance,placements},{decisions:195,landmarks:50,distance:18800,placements:3209});
console.log({decisions,landmarks,distance,placements,meshes:shapes.size*6,shelfTiles:atlas.tiles});

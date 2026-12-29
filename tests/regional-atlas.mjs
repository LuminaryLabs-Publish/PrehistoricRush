import assert from 'node:assert/strict';
import {project,loadSurvey} from '../src/shared/project.js';
import {RUNTIME_URLS} from '../src/shared/runtime-versions.js';
import {surveyPlan} from '../src/field/traverse.js';
import {makeAtlas,place} from '../src/living/atlas.js';
import {createRoutePickups} from '../src/domains/prehistoric-rush/gameplay-implementation.js';
import {regionalCourse} from '../src/domains/prehistoric-rush/regional-course.js';
import {stages} from '../src/render/stages.generated.js';

const T=await import(RUNTIME_URLS.three);
const shelf=makeAtlas(T,await loadSurvey()),scene=new T.Scene();
const camera=new T.PerspectiveCamera(32,1,6,42000),ids=new Set();
let count=0;
for(const [id,r] of shelf.routes){
  const {trail,centre,frame,surveyId,span}=project.world.regions[id];
  const {recipe}=project[id],route=regionalCourse({seed:recipe.seed});
  assert.deepEqual(surveyPlan(trail,centre),{frame,surveyId,span});
  assert.equal(stages[id].track.surveyId,surveyId);
  assert.equal(r.heights.surveyId,surveyId);
  assert.equal(r.heights.pickups.length,63);
  for(const j of [6,7,8,9])for(let m=2;m<=r.stage.goal;m+=2){
    const grade=Math.abs(r.stripHeight(m,j)-r.stripHeight(m-2,j))/2;
    assert.ok(grade<.55,id+' excessive grade at '+m+' m, stripe '+j+': '+grade);
  }
  const shards=createRoutePickups(r.course);
  assert.equal(shards.length,63);
  assert.ok(shards.every(s=>s.routeIndex>route.first&&s.routeIndex<route.end));
  assert.equal(r.stage.goal,trail.goal);
  assert.equal(route.id,'regional-trail');
  assert(!ids.has(surveyId));ids.add(surveyId);
  const edited=structuredClone(trail);
  edited.knots[3][1]+=20;
  assert.notEqual(surveyPlan(edited,centre).surveyId,surveyId);
  edited.knots[2]=edited.knots[1];
  assert.throws(()=>surveyPlan(edited,centre),/Duplicate/);
  assert.equal(r.path.length,1+trail.goal/10);
  shelf.attach(scene,id);
  const {target,position,marks}=shelf.overview(camera,id,true);
  camera.position.copy(position);camera.lookAt(target);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  // The projection of each preview icon must equal the live gate in the
  // active race frame. Also check every 10 m of track for drift or clipping.
  for(const [i,m] of [0,...r.stage.gates.map(g=>g.m),trail.goal].entries()){
    const {x,z}=r.line.point(m);
    assert.ok(marks[i].distanceTo(new T.Vector3(x,r.sample(m)+6,z))<1e-6);
  }
  const v=new T.Vector3();
  for(const [i,[x,z]] of r.path.entries()){
    const m=i*10,p=r.line.point(m);
    assert.deepEqual(place(id,p),[x,z]);
    const proj=v.set(p.x,r.sample(m),p.z).project(camera);
    assert.ok(Math.max(Math.abs(proj.x),Math.abs(proj.y))<.93,id+' cropped '+m);
    const q=route.nearest(p.x,p.z);
    assert.ok(q.distance<=trail.spacing*.501);
    assert.ok(Math.abs(q.progress*trail.goal-m)<2);
    for(let j=i+38;j<r.path.length;j++){
      const [a,b]=r.path[j];
      assert.ok(Math.hypot(a-x,b-z)>project.terrain.span*2,'Crossed shoulders '+id+' '+m);
    }
    count++;
  }
  assert.equal(shelf.base.getObjectByName('Race shoulders').visible,false);
  shelf.ink(false);
  assert.ok(shelf.base.getObjectByName('Race shoulders').visible);
  assert.ok(shelf.base.getObjectByName('Upland '+id)?.count>0);
}
assert.equal(ids.size,5);
console.log(count,'map points match race stations across',ids.size,'regions, 50 gates and 315 pickups');


import assert from 'node:assert/strict';
import {project,loadSurvey} from '../src/shared/project.js';
import {raceClock,racePoses} from '../src/living/race-clock.js';
import {makeAtlas} from '../src/living/atlas.js';
import {createRoutePickups} from '../src/domains/prehistoric-rush/gameplay-implementation.js';
import {createRaceMotionKit} from '../src/domains/prehistoric-rush/core-assembly.js';
import {RUNTIME_URLS as urls} from '../src/shared/runtime-versions.js';

const settings=project.flow.settings;
for(const hz of [10,20,30,60,90,120,144]){
  const clock=raceClock(settings);
  let seconds=0,lastSteps=0;
  for(let n=0;n<hz*5;n++)clock.advance(1/hz,(dt,last)=>{
    assert.ok(dt<=.05);
    seconds+=dt;
    if(last)lastSteps++;
  });
  assert.ok(Math.abs(seconds-5)<1e-9,'Simulation drift at '+hz+' Hz');
  assert.equal(lastSteps,Math.min(settings.simulationHz,hz)*5);
}
const clock=raceClock(settings);
let steps=0;
clock.advance(10,()=>steps++);
assert.equal(steps,settings.stepsPerFrame);
clock.reset();
clock.advance(0,()=>assert.fail('Consumed time during pause'));
const state={x:0,y:1,z:3,jumpHeight:0,yaw:Math.PI-.1};
const actor={state},field={human:actor,rivals:[],clock:0};
const poses=racePoses(field,project.room.tickRate);
poses.present(state,1,0);
field.clock=.05;
state.x=1;state.yaw=-Math.PI+.1;
poses.present(state,1,50);
const half=poses.present(state,1,75).get(actor);
assert.equal(half.x,.5);
assert.ok(Math.abs(half.yaw-Math.PI)<1e-6);
assert.equal(state.x,1);
field.clock=0;state.x=0;
assert.equal(poses.present(state,1,80).get(actor).x,0);
console.log('Race clock, pause, bounded catch-up and 20 Hz presentation passed');

const [Nexus,Simulation,Motion,T]=await Promise.all([urls.nexus,urls.nexusSimulationRuntime,urls.nexusMotion,urls.three].map(url=>import(url)));
const engine=Nexus.createEngine({kits:[...Nexus.createCompositionDomain(),
  Simulation.createSimulationKit({resolution:true}),createRaceMotionKit(Motion)]});
const intents=project.roster.profiles.map((_,i)=>({id:'intent-'+i,actorId:'actor-'+i,
  mode:'run',sequence:1,desiredVelocity:{x:i/10,y:0,z:16+i}}));
const motion=engine.n.motion;
const expected=intents.map(input=>motion.submitIntent(input));
for(const input of intents)motion.clearIntent(input.id);
motion.submitRaceIntents(intents);
for(const [i,input] of intents.entries())assert.deepEqual(motion.getIntent(input.id),expected[i]);
motion.submitRaceIntents([{...intents[0],sequence:2}]);
assert.equal(motion.getIntent(intents[0].id).sequence,2);
assert.equal(motion.getIntent(intents[11].id).sequence,1);
console.log('Batched and standalone Monarch intent descriptors match for 12 racers');

const atlas=makeAtlas(T,await loadSurvey()),reference=makeAtlas(T);
for(const [id,route] of atlas.routes){
  const prepared=atlas.surface(id),live=reference.surface(id);
  const pickups=createRoutePickups(route.course);
  assert.equal(route.heights.pickups.length,pickups.length);
  // Compare representative full-precision positions with the original live
  // compiler as well as the separately baked visual strip in living-world.mjs.
  for(const fraction of [0,.19,.42,.74,1]){
    const i=Math.floor(fraction*(pickups.length-1)),item=pickups[i];
    assert.equal(route.heights.pickups[i],live.sampleElevation(item.x,item.z)+1.15);
    for(const side of [-17.5,0,2.4,63]){
      const {x,z}=route.line.point(fraction*route.stage.goal,side);
      assert.equal(prepared.sampleElevation(x,z),live.sampleElevation(x,z));
    }
  }
  for(let m=0;m<=route.stage.goal;m+=3){
    for(const side of [-95,0,95]){
      const {x,z}=route.line.point(m,side);
      assert.ok(Number.isFinite(prepared.sampleElevation(x,z)));
    }
  }
  const summary=prepared.snapshot().heights;
  assert.ok(summary.prepared);
  assert.equal(summary.liveSamples,0,'Unprepared cell on '+id);
  console.log(id,pickups.length,'pickups',summary);
  live.dispose();prepared.dispose();
}

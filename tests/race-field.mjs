import assert from "node:assert/strict";
import {createRaceField,createRaceLine} from "../src/domains/prehistoric-rush/race-field.js";
import {createPrehistoricRushPlayerImplementation} from "../src/domains/prehistoric-rush/player-implementation.js";
import {createPrehistoricRushGameplayImplementation} from "../src/domains/prehistoric-rush/gameplay-implementation.js";
import {createPrehistoricRushCourseImplementation} from "../src/domains/prehistoric-rush/course-implementation.js";
import {getPrehistoricRushWorldRecipe} from "../src/domains/prehistoric-rush/world-recipes.js";
import {listRacerProfiles} from "../src/racers/racer-catalog.js";

const recipe=getPrehistoricRushWorldRecipe("jurassic-valley");
const goalDistance=recipe.runtime.goalDistance;
const issued=new Set(), live=new Set();
const engine={n:{motion:{submitIntent(intent){issued.add(intent.actorId);live.add(intent.id);assert.ok(live.size<=12);},clearIntent(id){live.delete(id);}},
  player:{},character:{has:()=>true},creature:{has:()=>true},spatial:{},world:{}}};
const world={sampleElevation:(x,z)=>Math.sin(z*0.05)+0.02*x};
const course=createPrehistoricRushCourseImplementation({engine,config:{seed:recipe.seed,...recipe.route}});
const line=createRaceLine(course);
for(const m of [0,50,411,1250,3000,3600]) {
  for(const side of [-2,0,2]) assert.ok(Math.abs(line.locate(line.point(m,side)).metres-m)<0.15);
}
function exercise(profile) {
  const player=createPrehistoricRushPlayerImplementation({engine,world,course,profile});
  const field=createRaceField({engine,world,course,player,goalDistance});
  const game=createPrehistoricRushGameplayImplementation({player,course,world,field,goalDistance});
  const grid=field.snapshot();
  assert.equal(grid.standings.length,12);
  assert.equal(grid.standings.filter(s=>s.control==="ai").length,11);
  assert.equal(new Set(grid.standings.map(s=>s.actor)).size,12);
  assert.equal(grid.standings.find(s=>s.control==="player").id,profile.id);
  assert.ok(field.rivals.every(e=>e.controller!==player));
  issued.clear();
  game.tick(0.05,2.9);
  assert.deepEqual(field.snapshot().standings,grid.standings);
  assert.equal(issued.size,0);
  game.tick(0.05,0.11);
  assert.equal(issued.size,12);
  assert.ok(field.order.every(e=>e.state.distance>0));
  const first=field.order.map(e=>e.controller);
  let maxOffset=0, locked=0;
  for(let i=0;i<6000 && !field.complete;i++){
    game.setInput({boost:i%190<65,ability:i%310===4,steer:i>140 && i<157?1:0,jump:i===35});
    const run=game.tick(0.05);
    if(i>140 && i<157) assert.equal(run.steer,1);
    if(i===36) assert.equal(run.grounded,false);
    if(i===4) assert.equal(run.abilityStatus,"active");
    maxOffset=Math.max(maxOffset,Math.abs(field.human.track.side));
    if(locked) assert.equal(field.human.place,locked);
    if(run.status==="finished") locked=field.human.place;
    if(i%30===0) for(const e of field.order){
      assert.ok(Number.isFinite(e.state.x+e.state.z+e.track.metres));
      assert.equal(e.state.y,world.sampleElevation(e.state.x,e.state.z));
      assert.ok(e.state.speed>0);
    }
  }
  const final=field.snapshot();
  assert.equal(field.complete,true,profile.id);
  assert.ok(final.contacts>0 && final.passes>0 && final.recoveries>0 && maxOffset>3.5);
  assert.ok(final.standings.every((s,i)=>s.place===i+1 && s.finishTime>0 && (!i||s.finishTime>=final.standings[i-1].finishTime)));
  assert.ok(final.standings.some(s=>s.laneChanges>0));
  const reset=game.start();
  assert.equal(reset.status,"grid");
  assert.equal(live.size,0);
  assert.deepEqual(field.snapshot().standings,grid.standings);
  assert.ok(field.order.every(e=>first.includes(e.controller)));
  return {id:profile.id,place:locked,first:final.standings[0].finishTime,last:final.standings[11].finishTime,
    passes:final.passes,contacts:final.contacts,recoveries:final.recoveries};
}
const results=listRacerProfiles().map(exercise);
assert.deepEqual(exercise(listRacerProfiles()[2]),results[2]);
console.log(JSON.stringify({goalDistance,allFinishes:results.length*12,results,repeat:"matched"},null,2));

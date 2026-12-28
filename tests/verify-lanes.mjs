import assert from 'node:assert/strict';
import {createPrehistoricRushCourseImplementation} from '../src/domains/prehistoric-rush/course-implementation.js';
import {createRaceLine} from '../src/domains/prehistoric-rush/race-field.js';
import {gateClear,trailFor} from '../src/domains/prehistoric-rush/trail.js';
import {stages} from '../src/render/stages.generated.js';
import {PREHISTORIC_WORLD_RECIPES as worlds} from '../src/domains/prehistoric-rush/world-recipes.js';
const review=[];
for(const w of worlds){
 const course=createPrehistoricRushCourseImplementation({engine:{n:{world:{},spatial:{}}},config:{seed:w.seed,...w.route}});
 const line=createRaceLine(course),goal=w.runtime.goalDistance;
 const track=trailFor(w.seed,goal),{stage,dressing}=stages[w.id];
 assert.equal(track.world,w.id);assert.deepEqual(stage.gates,track.gates);assert.deepEqual(stage.events,track.events);
 let error=0,closest=999,steps=0;
 for(const item of dressing){closest=Math.min(closest,Math.abs(item.side));assert.ok(Math.abs(item.side)>5.3);}
 for(const gate of track.gates){
   assert.ok(gate.m>=100 && gate.m<goal);
   for(let m=gate.m-55;m<=gate.m+20;m+=.5)for(const offset of [0,2.2,-2.2]){
     const p=line.point(m,offset),projection=line.locate(p);steps++;
     error=Math.max(error,Math.abs(projection.metres-m),Math.abs(projection.side-offset));
     assert.ok(Math.abs(projection.side-offset)<.35&&Math.abs(projection.metres-m)<.6);
   }
   const closed={jumpHeight:0,paceMode:'run'};
   assert.ok(!gateClear(track,gate,closed,20-gate.phase));
   assert.ok(gateClear(track,gate,{jumpHeight:.5},8-gate.phase));
   if(track.kind==='dune')assert.ok(gateClear(track,gate,{...closed,paceMode:'sprint'},0));
   if(track.kind==='basalt')assert.ok(gateClear(track,gate,closed,11-gate.phase));
   if(track.kind==='shore')assert.ok(gateClear(track,gate,{...closed,abilityId:'water-rush',abilityStatus:'active'},0));
 }
 assert.ok(line.metres>=goal&&track.gates.length===10);
 review.push({world:w.id,goal,checks:steps,gateCount:track.gates.length,maxProjectionError:error,minSceneryOffset:closest});
}
console.log(JSON.stringify(review,null,2));

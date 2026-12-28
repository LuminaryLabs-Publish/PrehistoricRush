import assert from "node:assert/strict";
import {ballot,majority,checksum} from "../src/network/consensus.js";
import {createReplica} from "../src/network/race-replica.js";
import * as M from "../src/network/monarch.js";
import {createRaceField} from "../src/domains/prehistoric-rush/race-field.js";
import {createPrehistoricRushPlayerImplementation as createPlayer} from "../src/domains/prehistoric-rush/player-implementation.js";
import {createPrehistoricRushGameplayImplementation as createGame} from "../src/domains/prehistoric-rush/gameplay-implementation.js";
import {createPrehistoricRushCourseImplementation as createCourse} from "../src/domains/prehistoric-rush/course-implementation.js";
import {getPrehistoricRushWorldRecipe} from "../src/domains/prehistoric-rush/world-recipes.js";
import {listRacerProfiles} from "../src/racers/racer-catalog.js";
import {PREHISTORIC_WORLD_RECIPES as courses} from '../src/domains/prehistoric-rush/world-recipes.js';
const profiles=listRacerProfiles({playableOnly:true});
import {roomContract,lockRoomTrail} from '../src/network/valley-room.js';
const reports=[];
for(const worldRecord of courses){
 const recipe=getPrehistoricRushWorldRecipe(worldRecord.id);
 const goalDistance=recipe.runtime.goalDistance;
 const engine={n:{motion:{submitIntent(){},clearIntent(){}},player:{},character:{has:()=>true},creature:{has:()=>true},spatial:{},world:{}}};
 const world={sampleElevation:(x,z)=>Math.sin(z*.01)+.03*x};
 const course=createCourse({engine,config:{seed:recipe.seed,...recipe.route}});
 const contract=roomContract(recipe);
 const clients=profiles.map(profile=>{
   const player=createPlayer({engine,world,course,profile});
   const field=createRaceField({engine,world,course,player,goalDistance,rotation:0});
   lockRoomTrail(recipe,field.trail,contract.fingerprint);
   assert.ok(Object.isFrozen(field.trail.events[0]));
   return createGame({player,field,world,course,goalDistance});
 });
 // Even one warning metre changes discovery. A stale local field cannot enter.
 const stale=structuredClone(clients[0].field.trail);
 stale.events[0].warning--;
 assert.notEqual(roomContract(recipe,stale).fingerprint,contract.fingerprint);
 assert.throws(()=>lockRoomTrail(recipe,stale,contract.fingerprint),/schedules differ/);
 assert.notEqual(roomContract({...recipe,revision:recipe.revision+1}).fingerprint,contract.fingerprint);
 for(let i=1;i<=12;i++){
   const actors=clients.slice(0,i),ids=profiles.slice(0,i).map(p=>p.id);
   for(const g of actors){g.field.setGrid(i-1);g.start()}
   let saved;
   const input=t=>Object.fromEntries(ids.map((id,index)=>[id,{boost:t%10>=index,jump:t===70+index,ability:t===85+index,steer:t===78+index?1:0}]));
   for(let t=0;t<260;t++){
     if(t===100)saved=structuredClone(actors.at(-1).field.checkpoint());
     const drivers=input(t);
     for(const g of actors)g.tick(.05,.05,drivers);
   }
   const hashes=actors.map(g=>checksum(g.field.checkpoint()));
   // Roll back across optional events and scoring gates. Replaying the same
   // controls must give the same outcomes, body, rewards and cooldowns.
   const returning=actors.at(-1);
   const target=returning.field.checkpoint();
   returning.reconcile(saved);
   for(let t=100;t<260;t++)returning.tick(.05,.05,input(t));
   assert.deepEqual(returning.field.checkpoint(),target);
   const election=ballot(ids);
   hashes.forEach((h,k)=>election.vote(ids[k],h));
   assert.equal(election.result.value,hashes[0]);assert.equal(new Set(hashes).size,1);
   for(const g of actors){
     assert.ok(g.field.order.every(e=>e.gate>=1&&e.eventIndex>=2&&e.lastChoice.i===e.eventIndex-1&&e.eventWins<=e.eventIndex));
     assert.equal(g.field.order.filter(e=>e.control==='ai').length,12-i);
     assert.equal(g.field.order.filter(e=>e.control==='remote').length,i-1);
     assert.equal(g.field.order.filter(e=>e.control==='player').length,1);
   }
   reports.push({world:recipe.id,...contract,replay:[100,260],events:actors[0].field.trail.events.length,drivers:i,ai:12-i,votes:majority(i),hash:hashes[0],replicas:hashes.length});
 }
}
console.log(JSON.stringify({mode:"260 ticks per independent controller with a 160-tick rollback trial per configuration. No transport or GPU.",reports},null,2))

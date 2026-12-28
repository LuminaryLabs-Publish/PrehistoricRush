// Exercise production room state, session and replicas on a deterministic
// in-memory transport. Two seats lose one direction for >8.5s, twice.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {createRaceField} from "../src/domains/prehistoric-rush/race-field.js";
import {createPrehistoricRushPlayerImplementation as createPlayer} from "../src/domains/prehistoric-rush/player-implementation.js";
import {createPrehistoricRushGameplayImplementation as createGame} from "../src/domains/prehistoric-rush/gameplay-implementation.js";
import {createPrehistoricRushCourseImplementation as createCourse} from "../src/domains/prehistoric-rush/course-implementation.js";
import {getPrehistoricRushWorldRecipe} from "../src/domains/prehistoric-rush/world-recipes.js";
import {listRacerProfiles} from "../src/racers/racer-catalog.js";
const profiles=listRacerProfiles({playableOnly:true}),ids=profiles.map((_,i)=>'pr4-'+i.toString(16).padStart(24,'0'));
let time=0,mute=false;
const steps=[],inbox=ids.map(()=>[]),buffer=[],choices=[new Set(),new Set()];
const bindings=ids.map((id,i)=>({
 id,open:true,links:new Map(ids.filter(x=>x!==id).map(x=>[x,{open:true}])),index:0,
 async find(){return ids[0]},connect(){},save(){},close(){},clear(){},unpublish(){},retryDirectory(){},
 drain(cb){for(const [from,msg] of inbox[i].splice(0))cb(from,msg)},
 send(peer,msg){
  const j=ids.indexOf(peer),item=[id,structuredClone(msg)];
  if(msg.type==="elect"&&i>=10)choices[i-10].add(msg.candidate);
  if(mute&&i===0&&j>=10)buffer.push([j,item]);else inbox[j].push(item);
 }
}));
const helper=registerHooks({load(url,context,next){
 if(process.argv.includes('--before')&&url.endsWith('/network/valley-room.js'))return {format:'module',shortCircuit:true,source:readFileSync('.agent/evidence/release/9/router/original-valley-room.js','utf8')};
 if(url.endsWith('/network/peer-rooms.js'))return {format:'module',shortCircuit:true,source:'export const openDirectory=async()=>globalThis.bus'};
 return next(url,context);
}});
const {joinValley}=await import('../src/network/valley-room.js');
helper.deregister();
const rooms=[];
Object.defineProperty(performance,'now',{value:()=>time});
globalThis.setInterval=fn=>steps.push(fn);
globalThis.addEventListener=()=>{};
const recipe=getPrehistoricRushWorldRecipe('jurassic-valley'),goalDistance=recipe.runtime.goalDistance;
const update=()=>{time+=25;for(const tick of steps)tick()};
const advance=n=>{for(let t=0;t<n;t++)update()};
for(let i=0;i<ids.length;i++){
 globalThis.bus=bindings[i];
 const profile=profiles[i],joining=joinValley(profile.id,()=>{},recipe);
 for(let k=0;k<6;k++){await Promise.resolve();update()}
 const room=await joining;
 const engine={n:{motion:{submitIntent(){},clearIntent(){}},player:{},character:{has:()=>true},creature:{has:()=>true},spatial:{},world:{}},tick(){}};
 const world={sampleElevation:(x,z)=>Math.sin(z*.01)+.03*x};
 const course=createCourse({engine,config:{seed:recipe.seed,...recipe.route}});
 const player=createPlayer({engine,world,course,profile});
 const field=createRaceField({engine,world,course,player,goalDistance,rotation:0});
 room.bind(createGame({player,field,world,course,goalDistance}),engine);rooms.push(room);
}
rooms.forEach(r=>r.ready());advance(260);
const snapshot=()=>rooms.map(r=>r.report());
assert.ok(snapshot().every(r=>r.step>60&&r.required===7));
for(let cycle=1;cycle<=2;cycle++){
 mute=true;advance(420);
 const held=snapshot();
 console.log('delayed',cycle,held.slice(-2).map(r=>[r.session,r.election,r.step]));
 assert.ok(held.slice(-2).every(r=>r.election===2&&r.term===1));
 mute=false;for(const [j,item] of buffer.splice(0))inbox[j].push(item);
 advance(210);
 const synced=snapshot();
 console.log('resumed',cycle,synced.map(r=>[r.term,r.confirmed,r.session]));
 if(process.argv.includes('--before')){
   assert.equal(synced.filter(r=>r.session==='connection-lost'&&r.election===2).length,2);
   console.log('Reproduced two isolated election participants after channel recovery.');break;
 }
 assert.ok(synced.every(r=>r.session==='ready'&&r.term===1&&r.required===7&&r.election===null&&r.confirmed>=held[0].confirmed+40));
 assert.ok(Math.max(...synced.map(r=>r.step))-Math.min(...synced.map(r=>r.step))<5);
}
assert.ok(choices.every(s=>s.size===1));
if(!process.argv.includes('--before'))console.log('All 12 resumed in the original term. Same election candidate on repeated delay.');

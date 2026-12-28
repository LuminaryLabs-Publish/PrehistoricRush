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

const profiles=listRacerProfiles({playableOnly:true}), ids=profiles.map(p=>p.id);
for(let i=1;i<=12;i++){
 const b=ballot(ids.slice(0,i));
 assert.equal(b.threshold,majority(i));
 assert.equal(b.vote("spectator","wrong"),false);
 for(let j=0;j<b.threshold;j++){
   assert.equal(b.result,null);
   assert.ok(b.vote(ids[j],"state"));
   assert.equal(b.vote(ids[j],"other"),false);
 }
 assert.equal(b.result.value,"state");
}
const split=ballot(ids);
ids.forEach((name,i)=>split.vote(name,i<6?"A":"B"));
assert.equal(split.best,6);assert.equal(split.result,null);
assert.throws(()=>ballot([...ids,ids[0]]));
const first=M.assignAuthority(M.createAuthorityRecord(),{peerId:"a",role:"host",stateKeys:["order"]});
assert.throws(()=>M.assignAuthority(first,{peerId:"b",role:"host"}));
assert.throws(()=>M.assignAuthority(first,{peerId:"b",role:"client",stateKeys:["order"]}));
const input=M.createInputEnvelope({peerId:"a",sequence:7,tick:3,input:{jump:true}});
const record=M.acceptInputEnvelope(M.createReplicationRecord(),input).record;
assert.equal(M.acceptInputEnvelope(record,input).accepted,false);
const snap=M.createSnapshotEnvelope({sequence:20,tick:20,state:{step:20}});
const rr=M.acceptSnapshotEnvelope(record,snap).record;
assert.equal(M.acceptSnapshotEnvelope(rr,snap).accepted,false);
const recipe=getPrehistoricRushWorldRecipe("jurassic-valley");
const goalDistance=recipe.runtime.goalDistance;
function client(profile){
  const live=new Set();
  const engine={n:{motion:{submitIntent(i){live.add(i.id);assert.ok(live.size<=12)},clearIntent(id){live.delete(id);}},
    player:{},character:{has:()=>true},creature:{has:()=>true},spatial:{},world:{}}};
  const world={sampleElevation:(x,z)=>0.03*x+Math.sin(z*0.01)};
  const course=createCourse({engine,config:{seed:recipe.seed,...recipe.route}});
  const player=createPlayer({engine,world,course,profile});
  const field=createRaceField({engine,world,course,player,goalDistance,rotation:3});
  return createGame({player,field,world,course,goalDistance});
}
const a=client(profiles[0]),b=client(profiles[4]);
const at=i=>Object.fromEntries(ids.slice(0,7).map((id,j)=>[id,{boost:i%84<30,steer:i%190===j?1:0,jump:i%201===j*7,ability:i%164===j*2}]));
function step(game,i){game.tick(.05,.05,at(i));}
a.setInput({jump:true,ability:true});
for(let i=0;i<172;i++){step(a,i);step(b,i);}
assert.ok(a.readInput().ability&&a.readInput().jump);
const original=structuredClone(a.field.checkpoint());
assert.deepEqual(original,b.field.checkpoint());
for(let i=172;i<352;i++)step(a,i);
const target=checksum(a.field.checkpoint());
b.field.human.state.distance+=18;
assert.notEqual(checksum(b.field.checkpoint()),checksum(original));
b.reconcile(original);
for(let i=172;i<352;i++)step(b,i);
assert.equal(checksum(b.field.checkpoint()),target);
assert.deepEqual(a.field.checkpoint(),b.field.checkpoint());
console.log("Passed 1–12 voter thresholds, strict majority, split, ownership, stale envelopes, active input buffering, independent simulations and replay after restoration.");

// Exercise a real checkpoint with only half of a committed room responding.
// Repeated messages from those six cannot replace the missing seventh person.
const members=ids.map(id=>({id,racer:id}));
let clock=0, packets=[];
const replicas=profiles.map(p=>{
  const send=(dst,msg)=>packets.push([p.id,dst,structuredClone(msg)]);
  const broadcast=msg=>ids.filter(dst=>dst!==p.id).forEach(dst=>send(dst,msg));
  return createReplica({members,id:p.id,match:"lost-quorum",rotation:5,game:client(p),
    engine:{tick(){}},send,broadcast,now:()=>clock});
});
const flush=()=>{
  for(const [sender,to,msg] of packets)replicas[ids.indexOf(to)].receive(sender,msg,ids[0]);
  packets=[];
};
for(const r of replicas)r.start();
flush();
assert.ok(replicas.every(r=>r.report().stats.commits===1));
for(let i=0;i<20;i++){
  clock+=50;
  assert.equal(replicas[0].produce(()=>true),true);
  const batch=packets;packets=[];
  for(const [sender,dst,msg] of batch)replicas[ids.indexOf(dst)].receive(sender,msg,ids[0]);
  if(i===19)packets.push(...batch.filter(([,dst,msg])=>msg.type==="vote"));
}
const votes=packets.filter(([,dst,msg])=>dst===ids[0]&&msg.type==="vote");
assert.equal(votes.length,11);
packets=[...votes.slice(0,5),...votes.slice(0,5)];
flush();clock+=5000;
const lead=replicas[0];
lead.maintenance(ids[0]);
assert.equal(lead.report().votes,6);
assert.equal(lead.report().waiting,true);
assert.equal(lead.confirmed,0);
assert.equal(lead.produce(()=>true),false);
packets=[votes[5]];flush();
assert.equal(lead.confirmed,20);
assert.equal(lead.produce(()=>true),true);
console.log("Passed 12-replica checkpoint with repeated votes, loss of quorum and restored seventh vote.");

// Reproduce the handoff that stranded five clients at the old checkpoint.
// Collect each real replica's ballots, then defer delivery to just those five.
// The active coordinator cannot lower the threshold during the handoff.
const survivors=ids.slice(1);
const firstSix=survivors.slice(0,6);
const later=survivors.slice(6);
const next=firstSix[0], active=who=>survivors.includes(who);
function deliver(batch) {
  for(const [sender,dst,msg] of batch)if(active(dst))replicas[ids.indexOf(dst)].receive(sender,msg,next);
}
packets=[];
for(const r of replicas.slice(1))r.start();
const resetVotes=packets;packets=[];
deliver(resetVotes);
assert.ok(replicas.slice(1).every(r=>!r.blocked&&r.confirmed===0));
for(const r of replicas.slice(1))r.migrate();
const termVotes=packets;packets=[];
deliver(termVotes.filter(([sender,dst])=>firstSix.includes(dst)||later.includes(sender)));
assert.equal(replicas.slice(1).filter(r=>r.blocked).length,5);
for(let i=0;i<20;i++){
 clock+=50;
 assert.ok(replicas[1].produce(active));
 while(packets.length){const batch=packets;packets=[];deliver(batch);}
}
assert.equal(replicas[1].report().votes,6);
assert.equal(replicas[1].confirmed,0);
assert.ok(replicas.slice(1).every(r=>r.blocked));
clock+=650;
for(const r of replicas.slice(1))for(const dst of survivors)r.heartbeat(dst);
while(packets.length){const batch=packets;packets=[];deliver(batch);}
assert.equal(new Set(replicas.slice(1).map(r=>r.hash)).size,1);
assert.ok(replicas.slice(1).every(r=>r.confirmed===20&&!r.blocked&&r.report().required===7));
console.log("Passed a delayed migration ballot with 11 survivors, six ahead, five behind and a fixed seven-vote threshold.");

// Keep a client suspended beyond the replay buffer. Feed only independently
// generated ballots, never a state manufactured by the harness.
packets=[];
replicas.splice(0,replicas.length,...profiles.map(p=>{
  const send=(dst,msg)=>packets.push([p.id,dst,structuredClone(msg)]);
  const broadcast=msg=>ids.filter(dst=>dst!==p.id).forEach(dst=>send(dst,msg));
  return createReplica({members,id:p.id,match:"suspension",rotation:5,game:client(p),
    engine:{tick(){}},send,broadcast,now:()=>clock});
}));
for(const r of replicas)r.start();
flush();
const late=ids.at(-1),isolated=replicas.at(-1);
const previousBlock=[];
for(let i=0;i<200;i++){
  clock+=50;assert.equal(replicas[0].produce(()=>true),true);
  for(const [from,dst,msg] of packets){
    if(dst!==late)replicas[ids.indexOf(dst)].receive(from,msg,ids[0]);
    else if(msg.type==="vote"&&msg.t===200)previousBlock.push([from,dst,msg]);
  }
  packets=[];
}
assert.equal(replicas[0].confirmed,200);assert.equal(isolated.confirmed,0);
assert.equal(previousBlock.length,11);
packets=[...previousBlock.slice(0,6),...previousBlock.slice(0,6)];flush();
assert.equal(isolated.confirmed,0);assert.equal(isolated.joining,false);
packets=[previousBlock[6]];flush();
assert.equal(isolated.confirmed,200);assert.equal(isolated.hash,replicas[0].hash);
assert.equal(isolated.report().stats.corrections,1);
for(let i=0;i<20;i++){clock+=50;assert.equal(replicas[0].produce(()=>true),true);flush();}
assert.ok(replicas.every(r=>r.confirmed===220&&r.hash===replicas[0].hash&&r.report().required===7));
console.log("Recovered a 200-tick gap only after seven separate confirmations. All twelve agreed at 220.");

// A wrong schedule cannot count toward a matching checkpoint even if both
// grids have exactly the same actor transforms and original room membership.
const scheduleVoters=profiles.slice(0,2).map((p,i)=>{
  const game=client(p);
  if(i)game.field.trail.events[0].warning++;
  const room=createReplica({members,id:p.id,match:"rules-check",rotation:5,game,
    engine:{tick(){}},send(){},broadcast(){},now:()=>clock});
  room.start();
  return {grid:game.field.checkpoint(),hash:room.hash};
});
assert.deepEqual(scheduleVoters[0].grid,scheduleVoters[1].grid);
assert.notEqual(scheduleVoters[0].hash,scheduleVoters[1].hash);
console.log("Two equal grids with a mismatched warning cannot produce the same room vote.");

// Reproduce the three stalled seats from the overloaded Valley browser trial.
// Suppress their inbound packets after steps 96/100, then require the six
// matching unaffected voters to wait for a seventh. Resume via real heartbeats.
{
  packets=[];
  const stopped=new Map([[1,100],[4,96],[6,96]]);
  const race=profiles.map(p=>client(p));
  replicas.splice(0,replicas.length,...profiles.map((p,i)=>{
    const send=(dst,msg)=>packets.push([p.id,dst,structuredClone(msg)]);
    const broadcast=msg=>ids.filter(dst=>dst!==p.id).forEach(dst=>send(dst,msg));
    const tick=race[i].field.tick;
    race[i].field.tick=(...args)=>{
      const ret=tick(...args);
      if(i<5&&replicas[i].tick===305){
        const r=race[i].field.order.find(o=>o.profile.id==='triceratops');
        r.state.distance+=8;r.eventWins+=1000;
      }
      return ret;
    };
    return createReplica({members,id:p.id,match:"deferred",rotation:5,game:race[i],
      engine:{tick(){}},send,broadcast,now:()=>clock});
  }));
  replicas.forEach(r=>r.start());flush();
  for(let t=1;t<=320;t++){
    clock+=50;assert.ok(replicas[0].produce(()=>true));
    for(const [from,dst,msg] of packets){
      const j=ids.indexOf(dst);
      if(t>(stopped.get(j)??320))continue;
      replicas[j].receive(from,msg,ids[0]);
    }
    packets=[];
  }
  const rows=()=>replicas.map(r=>[r.tick,r.confirmed,r.report().votes]);
  console.log("Valley suspension before recovery",JSON.stringify(rows()));
  assert.equal(replicas[0].report().votes,6);
  assert.equal(replicas[0].confirmed,300);
  assert.equal(replicas[0].produce(()=>true),false);
  for(let k=0;k<5;k++){
    clock+=550;
    for(const r of replicas){
      if(r.blocked)for(const j of stopped.keys())r.heartbeat(ids[j]);
      r.maintenance(ids[0]);
    }
    flush();
  }
  console.log("Valley suspension after heartbeat",JSON.stringify(rows()));
  assert.ok(replicas.every(r=>r.confirmed===320 && r.hash===replicas[0].hash && r.report().required===7));
  assert.equal(replicas[0].confirmed,320);
  for(let t=0;t<20;t++){clock+=50;assert.ok(replicas[0].produce(()=>true));flush();}
  for(let k=0;k<3;k++){
    clock+=550;
    for(const r of replicas){
      if(r.blocked)for(const j of stopped.keys())r.heartbeat(ids[j]);
      r.maintenance(ids[0]);
    }
    flush();
  }
  console.log("Valley suspension next block",JSON.stringify(rows()));
  assert.ok(replicas.every(r=>r.confirmed===340 && r.hash===replicas[0].hash));
  console.log("12 peers agreed after 3 delayed clients and a 5-client drift at 306.");
}

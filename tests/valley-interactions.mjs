import assert from "node:assert/strict";
import {resetInteractions,resolveInteractions,valleyPace} from "../src/domains/prehistoric-rush/valley-rules.js";
import {listRacerProfiles} from "../src/racers/racer-catalog.js";

const line={locate:s=>s.track};
const air=new Set(["claw-vault","glide-dive","vine-swing"]);
const rear=new Set(["tail-sweep","tail-slam"]);
const side=new Set(["sprint-burst","water-rush","momentum-run"]);
function racer(slot,metres,x,abilityId) {
  const track={metres,side:x,tx:0,tz:1};
  const state={track,abilityId,abilityStatus:abilityId?"active":"ready",abilityElapsed:0.05,
    grounded:!air.has(abilityId),jumpHeight:air.has(abilityId)?2:0,speed:20,steer:abilityId?0:1};
  const e={slot,finish:null,state,track,controller:{separate(dx,dz){track.side+=dx;track.metres+=dz;}}};
  resetInteractions(e);
  return e;
}
function step(entries,t=1) {
  const events=[];
  resolveInteractions(entries,line,t,0.05,(a,b,kind,evasion)=>events.push([a.slot,b.slot,kind,evasion]));
  return events;
}
const profiles=listRacerProfiles({playableOnly:true});
assert.deepEqual(Object.keys(valleyPace).sort(),profiles.map(p=>p.id).sort());
assert.equal(new Set(profiles.map(p=>p.abilities.active)).size,12);
for(const profile of profiles) {
  const id=profile.abilities.active;
  const offset=rear.has(id)?-2:side.has(id)?0:2;
  const a=racer(0,100,0,id), b=racer(1,100+offset,1);
  const event=step([a,b]);
  assert.equal(event.length,1,id);
  assert.equal(event[0][3],air.has(id));
  assert.equal(b.track.side>1,!air.has(id));
  assert.equal(b.state.speed,20);
  assert.equal(b.state.steer,1);
  assert.equal(b.track.metres,100+offset);
  assert.equal(step([a,b],2.2).length,0,"repeat "+id);
  resetInteractions(a);resetInteractions(b);
  assert.equal(a.hitTargets.size,0);
  assert.equal(b.sideVelocity,0);
  assert.equal(b.protectedUntil,0);
  b.track.metres=114;
  assert.equal(step([a,b]).length,0,"range "+id);
  b.track.metres=100+offset;b.state.grounded=false;
  assert.equal(step([a,b]).length,0,"air target "+id);
  b.state.grounded=true;b.finish=1;
  assert.equal(step([a,b]).length,0,"finished target "+id);
  b.finish=null;
  if(rear.has(id)||id==="charge-ram"||id==="headbutt-redirect") {
    b.track.metres=100-offset;
    assert.equal(step([a,b]).length,0,"direction "+id);
  }
  if(air.has(id)) {
    a.state.jumpHeight=0.9;
    assert.equal(step([a,b]).length,0,"low jump "+id);
  }
}
const a=racer(0,100,0,"charge-ram"),b=racer(1,102,1),c=racer(2,100,0,"charge-ram");
step([a,b]);
const first=b.track.side;
assert.equal(step([c,b],1.2).length,0);
assert.equal(step([c,b],2.2).length,1);
const shield=racer(3,102,1);
shield.state.passiveId="armored-recovery";
step([racer(0,100,0,"charge-ram"),shield]);
assert.ok(shield.track.side>1 && shield.track.side<first);
for(const id of ["headbutt-redirect","tail-slam"]) {
  const dir=rear.has(id)?-1:1;
  const hits=step([racer(0,100,0,id),racer(1,100+3*dir,1),racer(2,100+dir,1)]);
  assert.equal(hits.length,1);assert.equal(hits[0][1],2);
}
const runner=racer(0,100,0,"momentum-run");
runner.state.steer=1;
assert.equal(step([runner,racer(1,100,1)]).length,0);
console.log("Valley interactions passed for 12 skills, range, misses, direction, steering, resistance, single hits, protection and reset.");

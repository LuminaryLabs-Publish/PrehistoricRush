// Counterfactual trial. Use the actual player controller from two identical race
// states. Every steering command is computed from the visible lane aim point.
// No racer is teleported, slowed or removed. These are synthetic probes.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createRaceField} from '../src/domains/prehistoric-rush/race-field.js';
import {createPrehistoricRushPlayerImplementation as createPlayer} from '../src/domains/prehistoric-rush/player-implementation.js';
import {createPrehistoricRushGameplayImplementation as createGame} from '../src/domains/prehistoric-rush/gameplay-implementation.js';
import {createPrehistoricRushCourseImplementation as createCourse} from '../src/domains/prehistoric-rush/course-implementation.js';
import {listRacerProfiles} from '../src/racers/racer-catalog.js';
import {PREHISTORIC_WORLD_RECIPES as worlds} from '../src/domains/prehistoric-rush/world-recipes.js';
const out=process.env.RUSH_EVIDENCE||'.agent/evidence/release/9';
const profiles=listRacerProfiles({playableOnly:true});
const engine={n:{motion:{submitIntent(){},clearIntent(){}},player:{},character:{has:()=>true},creature:{has:()=>true},world:{},spatial:{}}};
const world={sampleElevation:(x,z)=>Math.sin(z*.05)+.02*x};
const round=x=>Math.round(x*1000)/1000;
const report={method:"Two alternate inputs per approach from the same checkpoint. A third input deliberately misses an obstacle. Synthetic steering, ten gates, AI pack. Excluded from 7,200.",worlds:{}};
for(const w of worlds){
 const course=createCourse({engine,config:{seed:w.seed,...w.route}});
 const goalDistance=w.runtime.goalDistance;
 const runs=report.worlds[w.id]=[];
 for(const [index,profile] of profiles.entries()){
  const player=createPlayer({engine,world,course,profile});
  const field=createRaceField({engine,course,world,player,goalDistance,rotation:0});
  const game=createGame({player,field,world,course,goalDistance});
  const me=field.human,log=[];
  game.start();
  function steerTo(offset,boost=false,jump=false){
   const target=field.point(me.track.metres+9,offset);
   const yaw=Math.atan2(target.x-me.state.x,target.z-me.state.z)-me.state.yaw;
   const steer=Math.max(-1,Math.min(1,Math.atan2(Math.sin(yaw),Math.cos(yaw))*7/profile.movement.turnRate));
   game.setInput({steer,boost,jump,ability:false});game.tick(.05);
   assert.ok(field.clock<300);
  }
  function branch(mark,offset,act){
    while(me.eventIndex===mark.i){
      const d=mark.m-me.track.metres;
      const hazard=mark.type==='gate'||mark.type==='cut';
      steerTo(offset,act&&hazard&&field.trail.kind==='dune'&&d<14,
         act&&hazard&&field.trail.kind!=='dune'&&d<me.state.speed*Math.min(.31,profile.movement.jumpImpulse/profile.movement.gravity)&&d>0);
    }
    assert.equal(me.eventIndex,mark.i+1);
    return {outcome:me.lastChoice.outcome,side:round(me.track.side),stamina:round(me.state.stamina01),
            time:round(me.lastChoice.time),surge:round(Math.max(0,me.surge-field.clock)),drag:round(Math.max(0,me.drag-field.clock))};
  }
  for(const m of field.trail.events){
    while(me.track.metres<m.m-48)steerTo(0,m.type==='rest'||index%3===0);
    const checkpoint=field.checkpoint(),position=me.place,commit=round(field.clock);
    const safe=branch(m,0,false);
    game.reconcile(checkpoint);
    let miss;
    if(m.type==='gate'||m.type==='cut'){
      miss=branch(m,2.22*m.side,false);
      game.reconcile(checkpoint);
    }
    const risk=branch(m,2.22*m.side,true);
    // Rotate actually retained outcomes. A player behind the pack still has a free way out.
    if((index+m.i)%2===0){
      game.reconcile(checkpoint);
      assert.deepEqual(branch(m,0,false),safe);
    }
    const distinct=safe.outcome==='safe'&&risk.outcome==='clear'&&(risk.surge>safe.surge||risk.stamina>safe.stamina);
    log.push({i:m.i,kind:m.type,commit,position,safe,risk,miss,distinct});
  }
  while(me.finish==null)steerTo(0,true);
  assert.equal(me.gate,10);
  runs.push({id:profile.id,slot:me.slot,finish:round(me.finish),log});
 }
 const all=runs.flatMap(s=>s.log);
 console.log(w.id,all.length,'distinct',all.filter(x=>x.distinct).length,'attempts',all.filter(x=>x.risk.outcome==='clear').length,
    'safe',all.filter(x=>x.safe.outcome==='safe').length,'mistakes',all.filter(x=>x.miss?.drag>0).length);
 assert.ok(runs.every(s=>s.log.some(x=>x.distinct)));
 writeFileSync(out+'/branches.json',JSON.stringify(report));
}

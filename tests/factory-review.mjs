import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspect,correctScene,inspectLog} from '../tools/tour/review.mjs';
import {stages} from '../src/render/stages.generated.js';
import {trailFor} from '../src/domains/prehistoric-rush/trail.js';

const temp=mkdtempSync(join(tmpdir(),'rush-review-')),reports=[];
try {
 for(const [world,scene] of Object.entries(stages)){
   const stage=scene.stage,reference=trailFor(stage.seed,stage.goal);
   const ledger=join(temp,world+'.json');
   assert.deepEqual(stage.events,reference.events);
   assert.deepEqual(stage.gates,reference.gates);
   assert.deepEqual(inspect(scene).faults,[]);
   assert.deepEqual(correctScene(scene,ledger,'9').scene,scene);
   const blocked=structuredClone(scene),mark=stage.events[1];
   // Plant a full-sized obstacle in front of the high-risk marker and a second
   // one across its safe alternative. Both are generated dressing inputs.
   Object.assign(blocked.dressing[0],{m:mark.m-4,side:mark.side*2.18});
   Object.assign(blocked.dressing[1],{m:mark.m-2,side:0});
   const cases=inspect(blocked).faults.map(f=>f.code);
   assert.deepEqual(cases,['hidden approach','blocked bypass']);
   const repaired=correctScene(blocked,ledger,'9');
   assert.deepEqual(repaired.after.faults,[]);
   assert.deepEqual(repaired.scene.stage,scene.stage);
   assert.deepEqual(repaired.scene.track,scene.track);
   assert.deepEqual(repaired.scene.dressing.slice(2),scene.dressing.slice(2));
   assert.deepEqual(correctScene(blocked,ledger,'9').scene,repaired.scene);
   const read=()=>JSON.parse(readFileSync(ledger,'utf8'));
   assert.equal(read().issues['prop-0'].remaining,1);
   assert.throws(()=>correctScene(blocked,ledger,'10'),/stale/);
   blocked.dressing[0].side=.2;
   correctScene(blocked,ledger,'9');
   blocked.dressing[0].side=.4;
   assert.throws(()=>correctScene(blocked,ledger,'9'),/exhausted/);
   const invalid=structuredClone(scene);
   invalid.stage.events[1].warning=0;
   assert.throws(()=>correctScene(invalid,ledger,'9'),/late cue/);
   // Carry the accepted proposal into a new stage revision without a new budget.
   blocked.dressing[0].side=.2;
   const next=ledger+'.revised';
   correctScene(blocked,next,'10','10',ledger);
   const resumed=JSON.parse(readFileSync(next,'utf8'));
   assert.equal(resumed.issues['prop-0'].remaining,0);
   assert.equal(resumed.reconciled.count,2);
   assert.deepEqual(correctScene(blocked,next,'10').scene.stage,stage);
   const protectedCase=structuredClone(scene);
   protectedCase.stage.gates.splice(2,1);
   assert.throws(()=>correctScene(protectedCase,ledger,'9'),/protected geometry/);
   const log=stage.events.map(e=>[e.i,(e.i+1)*4,1,'clear',e.side*2.18,.8,'jump']);
   const flags=[];
   inspectLog(stage.events,log,c=>flags.push(c));
   assert.deepEqual(flags,[]);
   log.splice(2,0,log[1]);
   inspectLog(stage.events,log,c=>flags.push(c));
   assert.deepEqual(flags,['duplicate outcome']);
   reports.push({world,cases,corrected:repaired.fixed.length,remaining:read().issues['prop-0'].remaining,
     duplicate:flags[0],protected:true,clean:true,staleStopped:true,budgetStopped:true});
 }
 assert.equal(reports.length,5);
 console.log(JSON.stringify({status:'passed',scope:'fault injection and replay, no live writes',reports},null,2));
}finally{rmSync(temp,{recursive:true,force:true});}

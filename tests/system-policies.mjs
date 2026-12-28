import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {policies,project} from '../src/shared/project.js';
import {decisions} from '../src/shared/decisions.js';
import {gateClear,windowOpen} from '../src/domains/prehistoric-rush/trail.js';
import {majority} from '../src/network/consensus.js';

const manifest=JSON.parse(await readFile(new URL('../game-scenes.json',import.meta.url),'utf8'));
const {flow,drivers,contacts,lens,rewards,authority}=policies;
for(const name of ['flow','drivers','contacts','hazards','lens','rewards','authority']){
  assert.equal(manifest.sceneFiles[name],'scenes/'+name+'.nexus');
  assert.ok(Object.isFrozen(project[name].rules));
}
assert.equal(flow.phase(.01,false,0),'wait');
assert.equal(flow.phase(0,true,1.3),'stop');
assert.equal(flow.finish(true,0,5.8),false);
assert.equal(flow.finish(true,0,5.79),true);
assert.equal(drivers.unsafe(8.1,8.5),false);
assert.equal(drivers.action(true,true,true,true,false,false,true,true),'ability');
assert.equal(drivers.action(false,false,false,true,false,false,true,true),'boost');
assert.equal(contacts.mass('line-holder',.28),1.15);
assert.equal(contacts.cast('momentum-run',.39,false,false),false);
const g={phase:0};
for(const id of project.cup.order){
  const kind=project[id].biome[2];
  assert.equal(gateClear({kind},g,{jumpHeight:.22,paceMode:'sprint'},0),kind==='dune');
  assert.equal(gateClear({kind},g,{jumpHeight:.221},0),true);
  assert.equal(gateClear({kind},g,{abilityId:'water-rush',abilityStatus:'active'},0),kind==='shore');
  assert.equal(windowOpen({kind},g,45/20),kind==='basalt');
  assert.equal(windowOpen({kind},g,55/20),['basalt','shore'].includes(kind));
}
assert.equal(lens.opening(true,true),false);
assert.equal(lens.back(true),9.4);
assert.equal(rewards.medal(3),1);
assert.equal(rewards.medal(4),0);
for(let n=1;n<=12;n++)assert.equal(majority(n),Math.floor(n/2)+1);
assert.equal(authority.reconcile(false,true,false),'wait');
assert.equal(authority.reconcile(false,false,true),'split');
assert.equal(authority.reconcile(true,false,false),'request');
assert.equal(authority.reconcile(true,true,false),'commit');
const edited=structuredClone(project.flow);
edited.rules.finish.rows[0][0][0][1]='unknown';
assert.throws(()=>decisions(edited),/Unknown predicate/);
console.log('Seven .nexus policies passed across five worlds');

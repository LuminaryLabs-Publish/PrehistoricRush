// Cross-check the cue and the clear rule for all racing ticks across one
// full cycle. The exact opening and closing ticks get an additional replay
// from accumulated 20 Hz time to expose floating-point boundary changes.
import assert from 'node:assert/strict';
import {stages} from '../src/render/stages.generated.js';
import {windowOpen,gateClear,stepHeight} from '../src/domains/prehistoric-rush/trail.js';
const results=[];
for(const {stage} of Object.values(stages)){
  if(!['basalt','shore'].includes(stage.kind))continue;
  const period=stage.kind==='basalt'?80:100;
  const firstOpen=stage.kind==='basalt'?45:55;
  const base={jumpHeight:0,paceMode:'run'};
  const record={course:stage.world,period,firstOpen,events:0,ticks:0,boundaries:0,open:0};
  for(const event of stage.events.filter(g=>g.type==='gate'||g.type==='cut')){
    record.events++;
    let clock=0;
    for(let tick=0;tick<period*3;tick++){
      const phase=(tick+event.phase*20)%period;
      const expected=phase>=firstOpen;
      assert.equal(windowOpen(stage,event,clock),expected);
      assert.equal(gateClear(stage,event,base,clock),expected);
      assert.equal(gateClear(stage,event,{...base,jumpHeight:stepHeight+.001},clock),true);
      assert.equal(gateClear(stage,event,{...base,jumpHeight:stepHeight},clock),expected);
      if(stage.kind==='shore'){
        const water={...base,abilityId:'water-rush',abilityStatus:'active'};
        assert.equal(gateClear(stage,event,water,clock),true);
        assert.equal(gateClear(stage,event,{...water,abilityStatus:'cooldown'},clock),expected);
      }
      if([0,1,period-1,firstOpen-1,firstOpen,firstOpen+1].includes(phase)){
        record.boundaries++;
        assert.equal(gateClear(stage,event,base,tick/20),expected);
        assert.equal(windowOpen(stage,event,tick/20),expected);
      }
      record.ticks++;record.open+=Number(expected);clock+=.05;
    }
  }
  assert.equal(record.boundaries,record.events*18);
  assert.equal(record.open,record.events*3*(period-firstOpen));
  results.push(record);
}
assert.equal(results.length,2);
console.log(JSON.stringify({status:'passed',method:'Direct cue and outcome rules at fixed and accumulated simulation time, three cycles per risk marker.',results},null,2));

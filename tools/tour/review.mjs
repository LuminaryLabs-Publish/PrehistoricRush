// Build-time decisions only. A running peer never mutates a schedule or a repair journal.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';

const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=x=>Math.round(x*1e4)/1e4;

// Conservative horizontal envelope of the palms, crowns and rock clusters in tour-view.
// Test the widest visible static silhouette on the outside lane plus merge clearance.
// The production Pteranodon extends 2.853 m either side of the 2.18 m outer line.
export const clearEdge=5.1;
function footprint(stage,prop){
  if(stage.kind==='basalt'||stage.kind==='dune')return 4.4;
  if(stage.kind==='shore'&&prop.side<0)return prop.shape===1?2.4:0;
  return prop.shape===2||stage.kind==='shore'?3.9:.45*prop.height;
}
export function inspect({stage,dressing,track}){
  const faults=[],warnings=[];
  const {events,gates,goal}=stage;
  const issue=(owner,code,i,detail={})=>faults.push({owner,code,i,...detail});
  if(gates.length!==10||track.width<2.28||track.length<goal+20)issue('course','protected geometry',-1);
  let last=0,lastRecovery=0,gate=0,within=0;
  for(const [i,e] of events.entries()){
    if(e.i!==i||![1,-1].includes(e.side)||!['gate','pass','rest','cut'].includes(e.type)||
       ![e.m,e.warning,e.recovery,e.phase].every(Number.isFinite)||e.m>=goal||e.m<=last)
      issue('events','invalid event',i);
    if(e.type==='gate'){
      const g=gates[gate++];
      if(!g||e.gate!==g.i||e.m!==g.m||e.phase!==g.phase||e.side!==g.side)issue('hazards','unmatched gate',i);
    }
    if(e.warning<24)issue('events','late cue',i);
    if(e.m-last<=lastRecovery||e.recovery<=0)issue('events','recovery overlap',i);
    const seconds=(e.m-last)/track.referenceSpeed;
    if(seconds>=3&&seconds<=5)within++;
    else warnings.push({i,seconds:round(seconds)});
    last=e.m;lastRecovery=e.recovery;
  }
  if(gate!==10)issue('hazards','gate count',-1);
  for(const [p,item] of dressing.entries()){
    if(!Number.isFinite(item.side)||!Number.isFinite(item.m)||!Number.isFinite(item.height)){
      issue('scenery','invalid prop',-1,{p});continue;
    }
    const radius=footprint(stage,item);
    if(Math.abs(item.side)-radius<clearEdge){
      const e=events.find(e=>item.m>=e.m-e.warning&&item.m<=e.m+e.recovery);
      issue('scenery',Math.abs(item.side)<1.02?'blocked bypass':'hidden approach',e?.i??-1,
        {p,metres:item.m,minimum:round(clearEdge+radius+.15)});
    }
  }
  return {faults,warnings,intervals:events.length,within,finishSeconds:round((goal-last)/track.referenceSpeed)};
}

// The only automatic edit moves one offending prop farther off the road. Timing,
// collision and race economics require a corrected generator and a fresh build.
export function correctScene(scene,journalPath,revision,goalRevision=revision,priorPath=null){
  const ledger=existsSync(journalPath)?JSON.parse(readFileSync(journalPath,'utf8')):{revision,issues:{}};
  if(goalRevision!==revision||ledger.revision!==revision)throw Error('stale review revision');
  const result=structuredClone(scene);
  const save=()=>{
    writeFileSync(journalPath+'.tmp',JSON.stringify(ledger,null,2));
    renameSync(journalPath+'.tmp',journalPath);
  };
  // A rescheduled finish may keep every prop. Reconcile only the exact same
  // input, owner and proposed side. A repeated accepted result costs no attempt.
  if(priorPath&&existsSync(priorPath)){
    const prior=JSON.parse(readFileSync(priorPath,'utf8'));
    const source=digest(prior);
    if(ledger.reconciled&&ledger.reconciled.source!==source)throw Error('changed prior receipt');
    let count=0;
    for(const [key,original] of Object.entries(prior.issues)){
      const input=digest(scene.dressing[Number(key.slice(5))]??null);
      const match=original.attempts.find(a=>a.input===input&&a.state==='accepted'&&a.issue.owner==='scenery');
      if(!match)continue;
      const local=ledger.issues[key],row=local??structuredClone(original);
      if(!row.attempts.some(a=>a.input===input&&a.side===match.side&&a.state==='accepted'))
        throw Error('conflicting prior repair '+key);
      row.remaining=Math.min(row.remaining,original.remaining);
      ledger.issues[key]=row;count++;
    }
    ledger.reconciled={source,count,revision:prior.revision};
    save();
  }
  const before=inspect(scene),fixed=[];
  for(const issue of before.faults){
    if(issue.owner!=='scenery'||!Number.isFinite(issue.minimum))throw Error('owner review required '+JSON.stringify(issue));
    const prop=result.dressing[issue.p],key='prop-'+issue.p;
    const row=ledger.issues[key]??={remaining:2,attempts:[]};
    const input=digest(prop);
    const previous=row.attempts.find(a=>a.input===input);
    if(previous){
      if(previous.state!=='accepted'||previous.side!==(prop.side<0?-1:1)*issue.minimum)throw Error('unresolved previous repair '+key);
      prop.side=previous.side;
      fixed.push({key,receipt:previous,remaining:row.remaining});
      continue;
    }
    if(!row.remaining)throw Error('repair allowance exhausted '+key);
    const candidate={input,side:(prop.side<0?-1:1)*issue.minimum,state:'pending',issue};
    row.attempts.push(candidate);row.remaining--;save();
    prop.side=candidate.side;
    const valid=inspect(result).faults.every(f=>f.p!==issue.p);
    candidate.state=valid?'accepted':'rejected';save();
    if(!valid)throw Error('failed protected replay '+key);
    fixed.push({key,receipt:candidate,remaining:row.remaining});
  }
  const after=inspect(result);
  if(after.faults.length||digest([result.track,result.stage])!==digest([scene.track,scene.stage]))throw Error('assembly replay failed');
  return {scene:result,fixed,after,digest:digest(result)};
}

// Each log is a single racer's ordered record. A crossing is an opportunity,
// never proof of what a human saw, wanted, or understood.
export function inspectLog(events,log,report){
  let previous=0;
  const seen=new Set();
  for(const [i,time,place,outcome,side,stamina,action] of log){
    const tick=Math.round(time*20),e=events[i];
    if(seen.has(i)){report('duplicate outcome',tick,i);continue;}
    if(!e||i!==seen.size||time<=previous||!Number.isFinite(time)||!(place>=1&&place<=12)||
      !Number.isFinite(side)||!Number.isFinite(stamina)||typeof action!=='string'||
      !['clear','miss','blocked','safe'].includes(outcome))report('invalid crossing',tick,i);
    if(time-previous>5)report('long approach',tick,i);
    if(time-previous<3)report('short approach',tick,i);
    if(outcome==='blocked')report('occupied line',tick,i);
    seen.add(i);previous=time;
  }
  if(seen.size!==events.length)report('missing opportunity',Math.round(previous*20),seen.size);
}

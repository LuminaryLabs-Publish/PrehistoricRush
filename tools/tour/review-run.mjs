// Run after tests/festival.py. --pilot reads just the matched Valley pilot.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {stages as currentStages} from '../../src/render/stages.generated.js';
import {PNG} from 'pngjs';
import {inspectLog,inspect} from './review.mjs';

const root=process.env.RUSH_EVIDENCE||'.agent/evidence/release/9';
const old='.agent/evidence/release/8';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const pilot=process.argv.includes('--pilot');
const archive=pilot&&existsSync(join(root,'pilot/stages.generated.js'));
const stages=archive?JSON.parse(readFileSync(join(root,'pilot/stages.generated.js'),'utf8').trim().slice('export const stages='.length,-1)):currentStages;
const check=read(join(root,archive?'pilot/sequence.json':'sequence.json'));
assert.equal(check.stageDigest,sha(archive?join(root,'pilot/stages.generated.js'):'src/render/stages.generated.js'));
assert.equal(check.reviews.length,10);
const baseline=read(join(old,'races.json'));
const run=pilot||process.argv.includes('--views-only')?null:read(join(root,'races.json'));
const keys=new Set();
const totals=()=>({frontWins:0,contacts:[],recovery:0,aiWins:{},driverWins:{},slotWins:{}});
const increment=(obj,k)=>obj[k]=(obj[k]??0)+1;
function accumulate(t,row){
  increment(t.slotWins,row.winnerSlot);
  increment(row.place===1?t.driverWins:t.aiWins,row.order[0]);
  t.frontWins+=Number(row.winnerSlot>=9);
  t.contacts.push(row.contacts);
  t.recovery=Math.max(t.recovery,row.maxRecovery);
}
function summary(t){
  t.contacts.sort((a,b)=>a-b);
  const {contacts,...stats}=t;
  return {...stats,p95Contacts:contacts[Math.floor(contacts.length*.95)-1],maxContacts:contacts.at(-1)};
}
function frames(path){
  if(!existsSync(path))return {status:'pending'};
  const data=read(path),verified=[];
  for(const [name,digest] of Object.entries(data.frames??{})){
    const file=join(dirname(path),name+'.png');
    assert.equal(sha(file),digest,file);
    verified.push(name);
  }
  return {status:data.status,verified};
}
// Cross-check the DOM sample with the pixels in the same captured frame.
// Contrast is a coarse screen-space check. Human readability is still a field test.
function views(){
  const path=join(process.env.RUSH_VIEWS||join(root,'views'),'samples.json');
  if(!existsSync(path))return {status:'pending'};
  const data=read(path),checked=[],issues=[];
  for(const s of data.samples){
    const file=join(dirname(path),s.image),mark=stages[s.world].stage.events[s.mark.i];
    assert.equal(sha(file),s.sha256,file);
    assert.deepEqual(mark,s.mark);
    const {width,height,data:pixels}=PNG.sync.read(readFileSync(file));
    const {left,right,top,bottom}=s.bounds;
    let min=255,max=0;
    for(let y=Math.ceil(top);y<Math.floor(bottom);y++)for(let x=Math.ceil(left);x<Math.floor(right);x++){
      const j=4*(y*width+x),luma=(pixels[j]*3+pixels[j+1]*6+pixels[j+2])/10;
      min=Math.min(min,luma);max=Math.max(max,luma);
    }
    const delta=mark.m-s.distance;
    const item={image:s.image,world:s.world,seed:stages[s.world].stage.seed,i:mark.i,tick:Math.round(s.clock*20),
      metresToDecision:Math.round(delta),hud:s.hud,pixelSpan:Math.round(max-min),touch:s.touch};
    checked.push(item);
    if(!s.visible||s.modelCount!==12||left<0||right>width||top<0||bottom>height||max-min<65||
      delta<8||delta>mark.warning||!s.hud.includes(mark.side===1?'LEFT':'RIGHT'))issues.push(item);
  }
  const covered=new Set(data.samples.map(s=>s.world+'/'+s.mark.type));
  const complete=Object.keys(stages).every(w=>['pass','gate','rest'].every(key=>covered.has(w+'/'+key)));
  return {status:issues.length||data.errors.length?'inspect':complete?'passed':'incomplete',issues,checked};
}
if(process.argv.includes('--views-only')){
  const v=views();
  console.log(JSON.stringify(v,null,2));
  assert.equal(v.status,'passed');
  process.exit(0);
}
const report={scope:pilot?'pilot':'full',method:'Matched schedules and ordered event crossings. Capture hashes establish file integrity only.',
  factories:check.receipts.length,courseSamples:check.reviews.reduce((n,r)=>n+r.sampled,0),
  propCorrections:check.reviews.filter(r=>r.variant===0).reduce((n,r)=>n+r.repairs,0),
  worlds:{},cup:frames(join(root,'cup.json')),views:pilot?undefined:views(),crossings:0,invalid:0};
const worlds=pilot?['jurassic-valley']:Object.keys(stages);
for(const world of worlds){
  const scene=stages[world],{stage}=scene;
  assert.deepEqual(inspect(scene).faults,[]);
  const before=totals(),after=totals(),problems={},outcomes={};
  const stageReport=report.worlds[world]={seed:stage.seed,rooms:frames(join(root,'rooms',world,'peer-tour.json')),
    events:stage.events.length,problems,outcomes};
  const locations=Array.from({length:pilot?1:12},(_,i)=>pilot?'valley-pilot.json':world+'-'+String(i).padStart(2,'0')+'.json');
  for(const file of locations){
    const path=join(root,file);
    if(!pilot)assert.equal(sha(path),run.digests[file]);
    const current=read(path);
    const previousFile=world+'-'+String(current.rotation).padStart(2,'0')+'.json';
    assert.equal(sha(join(old,previousFile)),baseline.digests[previousFile]);
    const previous=read(join(old,previousFile));
    assert.deepEqual(current.inputDigests,previous.inputDigests);
    assert.equal(current.seed,stage.seed);
    assert.equal(current.dt,.05);
    const id=row=>[world,row.player,row.playerSlot,row.scenario].join('|');
    const controls=new Map(previous.races.map(row=>[id(row),row]));
    for(const row of current.races){
      const key=id(row);
      assert.ok(!keys.has(key)&&controls.has(key),key);
      keys.add(key);
      accumulate(before,controls.get(key));
      accumulate(after,row);
      assert.deepEqual(row.choices.map(x=>x.id),row.order);
      assert.ok(row.choices.length===12&&row.minSpeed>0&&row.gates.every(g=>g===10));
      for(const {id:racer,log} of row.choices){
        inspectLog(stage.events,log,(issue,tick,i)=>{
          const owner=issue==='occupied line'?'game integration':issue.endsWith('approach')?'events':'race field';
          const rec=problems[issue]??={owner,count:0,events:{},example:{file,key,racer,tick,i,
            view:report.views?.checked?.find(v=>v.world===world&&v.i===i)?.image??'no matched cue capture'}};
          rec.count++;increment(rec.events,i);
          if(owner==='race field')report.invalid++;
        });
        for(const event of log)increment(outcomes,event[3]);
        report.crossings+=log.length;
      }
    }
  }
  stageReport.before=summary(before);
  stageReport.after=summary(after);
  stageReport.inspectInReplay=['frontWins','recovery','p95Contacts','maxContacts']
    .filter(k=>stageReport.after[k]>stageReport.before[k]);
}
report.races=keys.size;
assert.equal(keys.size,pilot?120:7200);
console.log(JSON.stringify(report,null,2));
assert.equal(report.invalid,0,'Duplicate, missing or invalid event result');

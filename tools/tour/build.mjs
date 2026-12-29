import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RUNTIME_URLS} from '../../src/shared/runtime-versions.js';
const {createSequence}=await import(RUNTIME_URLS.nexusSequence);
import {PREHISTORIC_WORLD_RECIPES as worlds} from '../../src/domains/prehistoric-rush/world-recipes.js';
import {project} from '../../src/shared/project.js';
import {regionalCourse} from '../../src/domains/prehistoric-rush/regional-course.js';
import {correctScene,inspect,clearEdge} from './review.mjs';
import {createPrehistoricRushCourseImplementation as createCourse} from '../../src/domains/prehistoric-rush/course-implementation.js';
import {createRaceLine} from '../../src/domains/prehistoric-rush/race-field.js';
import {trailFor,makeEvents} from '../../src/domains/prehistoric-rush/trail.js';
import {ASSET_IDS,describe,generate,validate,exportAsset} from '../prehistoric-asset-factory/src/factory.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const leaf=(id,inputs,outputs,execute)=>({id,version:"2",pure:true,inputs,outputs,execute});
const cache=new Map();
const dir=process.env.RUSH_EVIDENCE||'.agent/evidence/monarch-009';
mkdirSync(dir,{recursive:true});
const reviews=[],models=[];
const surfaces={
 'jurassic-valley':['roots','forest edge',154.7475],
 'desert-plains':['loose sand','packed sand',179.9075],
 'swamp-basin':['mud channel','reed bridge',142.0015],
 'volcanic-highlands':['vent','ridge',162.6295],
 'coastal-jungle':['surf','cliff',167.407]
};
const parts=[
 leaf('terrain',{world:'string'},{recipe:'data'},({world})=>{
   const recipe=worlds.find(w=>w.id===world);assert.ok(recipe);
   const [risk,bypass,median]=surfaces[world];
   const surface={risk,bypass,start:0,end:recipe.runtime.goalDistance,sideMin:1.02,sideMax:3.56};
   return {recipe:{...recipe,surface,referenceSpeed:surface.end/median}};
 }),
 leaf('course',{terrain:'data'},{track:'data'},({terrain:w})=>{
   const route=regionalCourse({...w.route,seed:w.seed});
   const length=route.samples.slice(1).reduce((m,s,i)=>m+Math.hypot(s.x-route.samples[i].x,s.z-route.samples[i].z),0);
   assert.ok(length>w.runtime.goalDistance+20);
   assert.ok(w.route.pathHalfWidth>=2.28 && w.route.pathHalfWidth+w.route.vergeWidth>=clearEdge);
   return {track:{surveyId:project.world.regions[w.id].surveyId,length,surface:w.surface,referenceSpeed:w.referenceSpeed,lanes:[0,-2.18,2.18],points:route.samples.length,geometry:hash(JSON.stringify(route.samples)),width:w.route.pathHalfWidth,sky:w.presentation.atmosphere,ecology:w.ecology.profile}};
 }),
 leaf('hazards',{terrain:'data',route:'data',variant:'number'},{stage:'data'},({terrain:w,route,variant})=>{
   const stage=trailFor(w.seed,w.runtime.goalDistance,variant);
   assert.ok(stage.gates.every((g,i)=>g.m<stage.goal-55&&(!i||g.m-stage.gates[i-1].m>110)&&route.width>2.3));
   assert.equal(stage.goal,route.surface.end);
   return {stage:{...stage,events:[]}};
 }),
 leaf('events',{base:'data',variant:'number'},{stage:'data'},({base,variant})=>{
   const events=makeEvents(base,variant);
   assert.deepEqual(events,trailFor(base.seed,base.goal,variant).events);
   return {stage:{...base,events}};
 }),
 leaf('review',{stage:'data',track:'data',dressing:'array'},{report:'data'},scene=>{
   return {report:inspect(scene)};
 }),
 leaf('scenery',{stage:'data',variant:'number'},{dressing:'array'},({stage,variant})=>{
   let state=stage.seed+variant;
   const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
   return {dressing:Array.from({length:Math.ceil(stage.goal/6)+15},(_,i)=>({
     m:i*6-18,side:(i%2?1:-1)*(7.9+rand()*12),height:3+rand()*6,shape:Math.floor(rand()*4),turn:rand()*6.28
   }))};
 }),
 leaf('organism',{asset:'string',seed:'string'},{model:'data'},async({asset,seed})=>{
   const mesh=generate(asset,{seed}),v=validate(mesh);assert.equal(v.status,'PASS');
   if(asset.startsWith('racer:')){
     for(const key of ['idle','run','ability'])assert.ok(v.animationClips.includes(key),asset);
     assert.ok(2.18+v.bounds.size[0]/2<clearEdge,asset+' exceeds protected landing corridor');
   }
   const bytes=await exportAsset(mesh),digest=hash(bytes);cache.set(digest,bytes);
   return {model:{digest,id:mesh.id,clips:v.animationClips,bounds:v.bounds,vertices:v.metrics.vertices}};
 })
];
const sequence=createSequence({resolve:id=>parts.find(p=>p.id===id)});
const prepare=name=>sequence.prepare(read(new URL(name+'.nexus',import.meta.url),'utf8'));
const series=prepare('series'),shape=prepare('creature'),stages={},receipts=[];
async function verify(plan,inputs){
 const result=await plan.run(inputs,{record:true,force:true});
 assert.deepEqual((await plan.reproduce(result.receipt)).outputs,result.outputs);
 receipts.push(result.receipt);
 return result.outputs;
}
function prepareScene(raw,w,variant){
 const {review,...scene}=raw;
 const revision=hash(JSON.stringify({stage:scene.stage,track:scene.track,rule:'pass9.1'}));
 const journal='/repair-'+w.id+'-'+variant+'.json';
 const corrected=correctScene(scene,dir+journal,revision,revision,(process.env.RUSH_PRIOR_REVIEW||dir+'/pilot')+journal);
 const engine={n:{world:{},spatial:{}}};
 const line=createRaceLine(createCourse({engine,config:{seed:w.seed,...w.route}}));
 const {stage,track}=corrected.scene;
 let sampled=0,maxError=0;
 for(const e of stage.events){
   // Reproject the approach, split and unforced merge using the live race line.
   const end=Math.min(stage.goal,e.m+e.recovery);
   for(let m=Math.max(0,e.m-e.warning);m<=end;m+=.5){
     for(const side of track.lanes){
       const at=line.locate(line.point(m,side));
       const err=Math.max(Math.abs(at.metres-m),Math.abs(at.side-side));
       maxError=Math.max(maxError,err);sampled++;
       assert.ok(err<.60,w.id+' invalid line '+m+' / '+side);
     }
   }
 }
 reviews.push({world:w.id,variant,sampled,maxError,events:stage.events.length,
   before:review,after:corrected.after,repairs:corrected.fixed.length,sceneDigest:corrected.digest});
 return corrected.scene;
}
for(const w of worlds){
 const a=prepareScene(await verify(series,{world:w.id,variant:0}),w,0);
 const b=prepareScene(await verify(series,{world:w.id,variant:31}),w,31);
 assert.notDeepEqual(a.stage.events,b.stage.events);
 assert.notDeepEqual(a.dressing,b.dressing);assert.deepEqual(a.track,b.track);
 stages[w.id]=a;
}
const manifest=JSON.parse(read("assets/models/manifest.json"));
for(const id of ASSET_IDS){
 const d=describe(id),{model}=await verify(shape,{id,seed:d.seed});
 const file=manifest.assets.find(r=>r.id===d.key&&r.kind===d.kind);
 assert.equal(model.digest,file.sha256,id);
 assert.deepEqual(model.bounds,file.bounds);
 assert.deepEqual(model.clips,file.animations);
 models.push({id,clips:model.clips,size:model.bounds.size,
  ...(id.startsWith('racer:')?{staticShoulderClearance:clearEdge-2.18-model.bounds.size[0]/2}: {})});
 if(process.argv.includes('--rebuild'))write("assets/models/"+file.url,cache.get(model.digest));
}
const tree=ASSET_IDS.find(i=>i.startsWith('tree:'));
const alt=await verify(shape,{id:tree,seed:'trail-31'});
assert.ok(!manifest.assets.some(a=>a.sha256===alt.model.digest));
const module=JSON.stringify({id:'stages',version:'1',inputs:{},outputs:{scene:'data'},
 steps:[{id:'assemble',use:'scene',version:'1',bind:{config:{value:stages}}}],publish:{scene:'assemble.scene'}},
 (key,v)=>['turn','height'].includes(key)?Math.round(v*1e4)/1e4:v)+"\n";
const dst='scenes/stages.nexus';
if(process.argv.includes('--write'))write(dst,module);
else if(!process.argv.includes('--check-recipes'))assert.equal(hash(read(dst)),hash(module));

write(dir+'/sequence.json',JSON.stringify({runtime:'c4820cd95900',stageDigest:hash(module),reviews,models,receipts},null,2));
console.log(receipts.length,'verified Monarch replays, five world recipes, 24 production assets and variant');

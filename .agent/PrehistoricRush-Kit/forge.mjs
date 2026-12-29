// The same typed graph runs in the editor, the field guide and the build.
import { RUNTIME_URLS, NEXUS_COMMIT } from '../../src/shared/runtime-versions.js';
const [{createSequence},{describeSceneLights}]=await Promise.all([
  import(RUNTIME_URLS.nexusSequence),import(RUNTIME_URLS.nexusLights)
]);
async function json(path) {
  const url=new URL(path,import.meta.url);
  if(url.protocol==='file:') return JSON.parse(await (await import('node:fs/promises')).readFile(url,'utf8'));
  const r=await fetch(url,{cache:'no-cache'});
  if(!r.ok)throw Error('Missing '+path);
  return r.json();
}
export async function readSources(){
  const {packs,habitats}=await json('catalog.json');
  const [master,docs,places]=await Promise.all([json('kit.nexus'),
    Promise.all(packs.map(p=>json('sources/'+p+'.nexus'))),
    Promise.all(habitats.map(p=>json('sources/'+p+'.json')))]);
  return {master,docs,places,habitats};
}
export function recipe(source,name){
  return source.docs.find(d=>d.id==='source.'+name).steps[0].bind.recipe.value;
}
function requireValue(ok,name){if(!ok)throw Error('Check '+name)}
const inRange=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const hex=c=>/^#[a-f\d]{6}$/i.test(c);
function actors({fauna,motion}){
  return Object.fromEntries(Object.entries(fauna).map(([id,a])=>{
    const m=motion[a.family];
    requireValue(/^[a-z-]+$/.test(id)&&a.label&&m&&inRange(a.stride,2,12)&&inRange(a.chest,.72,1.35)&&inRange(a.head,.75,1.32),id+' anatomy');
    requireValue(inRange(m.mass,.25,2)&&inRange(m.shot?.[0],-1.5,0)&&inRange(m.shot?.[1],0,.5)&&m.movement&&[m.lean,m.reach,m.sway].every(n=>inRange(n,0,1))&&
      m.beats.every((b,i)=>inRange(b,0,.99)&&(!i||m.beats[i-1]<b)),id+' motion');
    return [id,{...a,...m}];
  }));
}
function places({habitats,look,flora}){
  requireValue([flora.rings,flora.ribs,flora.branches].every(a=>a.length===6&&a.every(n=>Number.isInteger(n)&&inRange(n,1,32))),'six detail levels');
  requireValue(inRange(look.roughness,.3,1)&&inRange(look.scaleStrength,0,.25)&&[look.amber,look.ink,look.bark,look.cream,look.safe,look.rush,look.draft].every(hex),'palette');
  return Object.fromEntries(habitats.map(p=>{
    const c=p.colors;
    requireValue(p.trees.length&&p.trees.every(k=>Object.hasOwn(flora.species,k)),p.id+' tree');
    requireValue(['leaf','shade','sun','sky','soil','fog','earth','zenith','bank','edge','far','stone'].every(k=>hex(c[k]))&&inRange(p.light,.5,4)&&inRange(p.fill,.25,3)&&inRange(p.tone,50,2000)&&inRange(p.decay,.01,2),p.id+' environment');
    requireValue(p.cover.length>0&&p.cover.every(k=>['leaf','bloom','reed','grove','nest','bone','rubble','basalt','mesa','mushroom'].includes(k))&&inRange(p.groupLength,12,100),p.id+' cover');
    const lights=describeSceneLights([
      {id:'sun',kind:'directional',intensity:p.light,color:c.sun,position:[6,11,4],castsShadow:true},
      {id:'fill',kind:'hemisphere',intensity:p.fill,color:c.sky,position:[0,1,0],metadata:{ground:c.soil}}
    ]);
    return [p.id,{...p,lights}];
  }));
}
const op=(id,inputs,fn)=>({id,version:'1',pure:true,inputs,outputs:{pack:'data'},execute:x=>({pack:fn(x)})});
export async function compile(src,{only,verify=false}={}){
  requireValue(src.habitats.length===src.places.length&&src.places.every((p,i)=>p.id===src.habitats[i])&&new Set(src.habitats).size===src.places.length,'habitat ids');
  const habitats=src.places.filter(h=>!only||h.id===only);
  requireValue(habitats.length,'habitat '+only);
  const nodes=[...src.docs,...src.docs.map(d=>op('pack.'+d.id.slice(7),{recipe:'data'},x=>x.recipe)),
    op('build.habitats',{habitats:'array',look:'data',flora:'data'},places),
    op('build.actors',{fauna:'data',motion:'data'},actors),
    op('build.collection',{places:'data',actors:'data',look:'data',flora:'data',response:'data'},x=>{
      requireValue(['boostFov','horizonEase','landKick','impactKick','groundPulse','wingLift','subtle','signalFade','noticeSeconds'].every(k=>inRange(x.response[k],0,15)),'response');
      return {...x,engine:NEXUS_COMMIT};
    })];
  const plan=createSequence({resolve:id=>nodes.find(n=>n.id===id)}).prepare(JSON.stringify(src.master));
  if(!verify)return (await plan.run({habitats})).collection;
  const run=await plan.run({habitats},{record:true,force:true});
  const replay=await plan.reproduce(run.receipt);
  requireValue(JSON.stringify(replay.outputs)===JSON.stringify(run.outputs),'reproduction');
  return run.outputs.collection;
}

import {RUNTIME_URLS} from '../../src/shared/runtime-versions.js';
const {createSequence}=await import(RUNTIME_URLS.nexusSequence);
const operation=(id,inputs,fn)=>({id,version:'1',inputs,outputs:{scene:'data'},pure:true,execute:x=>({scene:fn(x)})});
const operations=[operation('scene',{config:'data'},x=>x.config),operation('policy',{settings:'data',rules:'data'},x=>x)];
export const systems=['world','terrain','models','composition','lod','streaming','rendering'];
export async function assembleWorld(docs,collection){
  const parts={},plan=createSequence({resolve:id=>operations.find(o=>o.id===id)});
  const output=structuredClone(docs);
  for(const name of systems){
    const doc=output[name];
    if(doc.id!==name)throw Error('Expected '+name);
    const args=doc.steps[0].bind;
    if(name==='models')Object.assign(args.config.value,{
      seed:collection.flora.seed,silhouettes:collection.flora.species,
      species:Object.fromEntries(Object.entries(collection.places).map(([k,h])=>[k,h.trees]))
    });
    if(name==='lod')for(const k of ['rings','ribs','branches'])args.settings.value[k]=collection.flora[k];
    const task=plan.prepare(JSON.stringify(doc));
    const result=await task.run({},{record:true,force:true});
    const check=await task.reproduce(result.receipt);
    if(JSON.stringify(check.outputs)!==JSON.stringify(result.outputs))throw Error(name+' has unstable output');
    parts[name]=result.outputs.scene;
  }
  const {world,terrain,models,composition,lod,streaming,rendering}=parts;
  for(const [id,h] of Object.entries(collection.places)){
    const gates=composition.gates[id],peaks=composition.summitHeights[id];
    if(!world.regions[id]||!terrain.rockLayers[id]||!rendering.settings.atmosphere[id]||
       !models.species[id]?.length||gates.length!==peaks.length||gates[0].name!==h.landmark||
       !gates.every((g,i)=>g.m>(gates[i-1]?.m||0)&&peaks[i]>0&&g.height>0&&Math.abs(g.bank)===1))
      throw Error('Invalid geography in '+id);
  }
  if(streaming.settings.section%terrain.stripMetres||
      Math.max(...Object.values(lod.settings.nearBands))>=streaming.settings.compactRadius)
    throw Error('Unsafe streaming radius');
  return output;
}

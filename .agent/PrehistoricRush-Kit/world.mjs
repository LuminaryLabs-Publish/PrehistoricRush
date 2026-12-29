import {surveyPlan} from '../../src/field/traverse.js';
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
    if(name==='world')for(const r of Object.values(args.config.value.regions)){
      Object.assign(r,surveyPlan(r.trail,r.centre));
    }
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
    const region=world.regions[id];
    if(!(terrain.courseRise[id]>0&&terrain.courseRise[id]<=1))throw Error('Invalid elevation scale in '+id);
    if(!region?.surveyId||!models.species[id]?.includes(models.uplandSpecies[id])||
       !(region.cover>=0&&region.cover<=1&&region.peninsula>0&&region.relief>0)||
       !region.centre.every(n=>Math.abs(n)+region.span/2<world.atlas.extent/2))
      throw Error('Invalid regional layout in '+id);
    if(!world.regions[id]||!terrain.rockLayers[id]||!rendering.settings.atmosphere[id]||
       !models.species[id]?.length||gates.length!==peaks.length||gates[0].name!==h.landmark||
       !gates.every((g,i)=>g.m>(gates[i-1]?.m||0)&&peaks[i]>0&&g.height>0&&Math.abs(g.bank)===1))
      throw Error('Invalid geography in '+id);
  }
  for(const [a,b,,path] of world.links){
    if(!world.regions[a]||!world.regions[b]||!path?.length||!path.every(pair=>pair.length===2&&pair.every(Number.isFinite)))
      throw Error('Invalid continental corridor');
  }
  if(!Number.isInteger(streaming.settings.atlasTile)||streaming.settings.atlasTile<8||
      !Number.isInteger(composition.upland.spacing)||composition.upland.spacing<1||lod.settings.uplandLevel!==5||
      !rendering.settings.atlas?.selected||!(rendering.settings.atlas.maxPixels>=512)||terrain.contourMetres<=0)throw Error('Invalid relief settings');
  if(streaming.settings.section%terrain.stripMetres||
      Math.max(...Object.values(lod.settings.nearBands))>=streaming.settings.compactRadius)
    throw Error('Unsafe streaming radius');
  return output;
}

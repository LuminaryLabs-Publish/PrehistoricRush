// Run with node tools/bake-heights.mjs. The original world remains the authority.
import {writeFile} from 'node:fs/promises';
import {project} from '../src/shared/project.js';
import {NEXUS_COMMIT,RUNTIME_URLS} from '../src/shared/runtime-versions.js';
import {makeAtlas} from '../src/living/atlas.js';
import {createRoutePickups} from '../src/domains/prehistoric-rush/gameplay-implementation.js';

const T=await import(RUNTIME_URLS.three), atlas=makeAtlas(T);
const size=96, paths={};
for(const id of atlas.routes.keys()){
  const {course,line,stage}=atlas.routes.get(id);
  const recipe=project[id].recipe;
  // Keep the offline compiler's mutable Foundation history bounded.
  let world,queries=0;
  function sampleWorld(){
    if(queries++%28===0)world=atlas.surface(id);
    return world;
  }
  const pickups=createRoutePickups(course).map(({x,z})=>sampleWorld().sampleElevation(x,z)+1.15);
  const cells={},fields=[],surfaces=[];
  // Intern repeated operations. Retain their exact ordering, precision and blend modes.
  function intern(list,value){
    const tag=JSON.stringify(value);
    let index=list.indexOf(tag);
    if(index===-1)index=list.push(tag)-1;
    return index;
  }
  function addCell(cx,cz){
    const key=cx+':'+cz;
    if(Object.hasOwn(cells,key))return;
    const {foundation}=sampleWorld().resolveCellAt((cx+.5)*size,(cz+.5)*size);
    const e=foundation.channels.elevation;
    if(e.fields?.length&&!e.operations?.length)throw Error('Unexpected elevation field format');
    const operations=(e.operations??[]).map(({field,scalar,blendMode})=>
      scalar!==undefined?{scalar,blendMode}:{field:intern(fields,field),blendMode});
    cells[key]=intern(surfaces,{baseValue:e.baseValue??0,value:typeof e==='number'?e:e.value??0,operations});
  }
  // A full shoulder on both sides, plus the grid, chase camera and finish runout.
  // The shore already uses its exact analytic function, without any cell work.
  if(id!=='coastal-jungle'){
    const pad=project.terrain.span+24;
    for(let m=-48;m<=stage.goal+384;m+=12){
      const p=line.point(m);
      for(let x=Math.floor((p.x-pad)/size);x<=Math.floor((p.x+pad)/size);x++)
        for(let z=Math.floor((p.z-pad)/size);z<=Math.floor((p.z+pad)/size);z++)addCell(x,z);
    }
  }
  if(!pickups.every(Number.isFinite))throw Error('Invalid height in '+id);
  paths[id]={courseRise:recipe.courseRise,surveyId:project.world.regions[id].surveyId,seed:recipe.seed,revision:recipe.revision,goal:stage.goal,cellSize:size,
    pickups,fields:fields.map(x=>JSON.parse(x)),surfaces:surfaces.map(x=>JSON.parse(x)),cells};
  console.log(id,pickups.length,'pickups',Object.keys(cells).length,'cells',fields.length,'fields',surfaces.length,'surfaces');
  world.dispose();
}
const value={engine:NEXUS_COMMIT,paths};
const doc={id:'heights',version:'1',inputs:{},outputs:{scene:'data'},
  steps:[{id:'bake',version:'1',use:'scene',bind:{config:{value}}}],publish:{scene:'bake.scene'}};
await writeFile(new URL('../scenes/'+project.terrain.heights,import.meta.url),JSON.stringify(doc)+'\n');

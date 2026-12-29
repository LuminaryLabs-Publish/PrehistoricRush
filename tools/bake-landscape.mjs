// Offline only. Keep race contact, jump checks and recovery on the original Foundation sampler.
import {writeFile} from 'node:fs/promises';
import {project} from '../src/shared/project.js';
import {RUNTIME_URLS} from '../src/shared/runtime-versions.js';
import {makeAtlas} from '../src/living/atlas.js';
const T=await import(RUNTIME_URLS.three),atlas=makeAtlas(T);
const survey={interval:12,scale:20,sides:[-95,-35,-12,0,12,35,95],paths:{}};
const {stripes}=project.terrain;
for(const [id,{stage,line}] of atlas.routes){
  const world=atlas.surface(id),profile=[];
  for(let m=0;m<stage.goal+120;m+=survey.interval){
    for(const side of survey.sides){
      const p=line.point(m,side);
      profile.push(Math.round(world.sampleElevation(p.x,p.z)*survey.scale));
    }
  }
  // Encode the actual visual strips once at centimetre precision. The racing
  // surface used for simulation and consensus continues to run at full precision.
  const rows=Math.ceil((stage.goal+384)/2);
  const close=Buffer.alloc(rows*stripes.length*2);
  for(let i=0;i<rows;i++){
    const m=i*2-48,p=line.point(Math.max(m,0)),sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
    for(const [j,d] of stripes.entries()){
      const y=world.sampleElevation(p.x+cs*d+sn*Math.min(0,m),p.z-sn*d+cs*Math.min(0,m));
      if(!Number.isFinite(y))throw Error('Non-finite elevation in '+id);
      close.writeInt16LE(Math.round(y*100),2*(i*stripes.length+j));
    }
  }
  world.dispose();
  if(!profile.every(Number.isFinite)||Math.min(...profile)/survey.scale<project.terrain.base)throw Error('Terrain out of range '+id);
  survey.paths[id]={seed:stage.seed,profile,strip:close.toString('base64')};
  console.log(id,profile.length,'samples',Math.min(...profile)/survey.scale,Math.max(...profile)/survey.scale);
}
survey.stripes=stripes;
const doc={id:'survey',version:'1',inputs:{},outputs:{scene:'data'},steps:[{id:'bake',version:'1',use:'scene',bind:{config:{value:survey}}}],publish:{scene:'bake.scene'}};
await writeFile(new URL('../scenes/survey.nexus',import.meta.url),JSON.stringify(doc)+'\n');


import {strict as assert} from 'node:assert';
import {readFileSync as read,writeFileSync as write,cpSync,existsSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {assembleWorld,systems} from './world.mjs';
import {buildAnimal} from '../../src/field/animal.js';
import {compile,readSources} from './forge.mjs';
import {RUNTIME_URLS} from '../../src/shared/runtime-versions.js';
import {createSculptor} from '../../src/field/sculpt.js';
const root=fileURLToPath(new URL('../../',import.meta.url)),kit='.agent/PrehistoricRush-Kit';
const args=process.argv.slice(2), source=await readSources();
const file=p=>resolve(root,p);
const opening=await compile(source,{only:source.habitats[0],verify:true});
const all=await compile(source,{verify:true});
assert.deepEqual(opening.places[source.habitats[0]],all.places[source.habitats[0]]);
const bad=structuredClone(source);
bad.places[0].trees.push('missing-tree');
await assert.rejects(compile(bad),/tree/);
const variant=structuredClone(source);
variant.places[0].light=variant.places[0].light>2?1.8:2.4;
const changed=await compile(variant);
assert.notEqual(changed.places[source.habitats[0]].lights[0].intensity,opening.places[source.habitats[0]].lights[0].intensity);
assert.deepEqual(changed.actors,all.actors);
for(const id of source.habitats.slice(1))assert.deepEqual(changed.places[id],all.places[id]);
const T=await import(RUNTIME_URLS.three);
const {sculpt}=createSculptor(all.flora);
let meshes=0;
for(const name of Object.keys(all.flora.species))for(let i=0;i<6;i++){
  const g=sculpt(T,name,i);
  assert(g.boundingSphere.radius>0&&g.attributes.position.array.every(Number.isFinite),name);
  g.dispose();meshes++;
}
const assets=[];
for(const id of Object.keys(all.actors)){
  const path='assets/models/racers/'+id+'.glb',b=read(file(path));
  const glb=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  for(const part of ['spine','tail','head'])assert(glb.nodes.some(n=>n.name===id+'-'+part),id+' '+part);
  assert.deepEqual(glb.animations.map(x=>x.name),['idle','run','ability']);
  const model=await buildAnimal(T,b.buffer.slice(b.byteOffset,b.byteOffset+b.length),{collection:all});
  assert.equal(model.object.userData.species,id);
  for(let i=0;i<120;i++){
    const grounded=i<30||i>=75;
    model.update({speed:10,grounded,steer:.5,abilityStatus:i<25?'active':'ready'},1/60);
    if(!grounded||all.actors[id].family==='flyer')assert.equal(model.motion.contact,0);
    if(i===75)assert.equal(model.motion.land,1);
  }
  assert.equal(model.motion.serial>0,all.actors[id].beats.length>0);
  model.object.updateMatrixWorld();
  model.object.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),id));
  model.dispose();
  assets.push(path);
}
const templates=Object.fromEntries(systems.map(k=>[k,JSON.parse(read(file(kit+'/factories/'+k+'.nexus'),'utf8'))]));
const factories=await assembleWorld(templates,all);
if(args.includes('--write'))mkdirSync(file('scenes'),{recursive:true});
for(const [name,doc] of Object.entries(factories)){
  const path=file('scenes/'+name+'.nexus');
  const matches=existsSync(path)&&JSON.stringify(JSON.parse(read(path,'utf8')))==JSON.stringify(doc);
  if(args.includes('--write')&&!matches)write(path,JSON.stringify(doc,null,2)+'\n');
  if(args.includes('--check'))assert.deepEqual(JSON.parse(read(path,'utf8')),doc,name+' needs a rebuild');
}
const scene={id:'reserve',version:'1',inputs:{},outputs:{scene:'data'},steps:[
  {id:'assemble',use:'scene',version:'1',bind:{config:{value:all}}}
],publish:{scene:'assemble.scene'}};
const built=JSON.stringify(scene,null,2)+'\n',target=file('scenes/reserve.nexus');
if(args.includes('--write'))write(target,built);
if(args.includes('--check'))assert.equal(read(target,'utf8'),built,'Rebuild the kit with --write');
if(args.includes('--export')){
  const path=args[args.indexOf('--export')+1];
  assert(path&&!path.startsWith('-'),'Choose a new output directory');
  const out=resolve(path);
  assert(!existsSync(out)&&!out.startsWith(file(kit)+'/'),'Use a fresh directory outside the kit');
  const copied=new Set();
  function copy(p){
    if(copied.has(p))return;
    copied.add(p);
    const dest=resolve(out,p);
    assert(dest.startsWith(out+'/'));
    mkdirSync(dirname(dest),{recursive:true});cpSync(file(p),dest,{recursive:true});
    if(p.startsWith('vendor/')&&p.endsWith('.js')){
      for(const [,sub] of read(file(p),'utf8').matchAll(/["'](\.\/[\w./-]+\.js)["']/g))
        copy(relative(root,resolve(dirname(file(p)),sub)));
    }
  }
  for(const p of [kit,'src/field','src/shared/runtime-versions.js','assets/menu/heading.woff','assets/menu/Barlow-OFL.txt',...assets])copy(p);
  for(const k of ['three','threeGltfLoader','nexusSequence','nexusLights'])copy(relative(root,fileURLToPath(RUNTIME_URLS[k])));
  write(resolve(out,'package.json'),'{"private":true,"type":"module"}\n');
  write(resolve(out,'index.html'),'<meta http-equiv="refresh" content="0;url=./'+kit+'/?field=1">');
  console.log('Independent wildlife game exported to '+out);
}
console.log({animals:assets.length,habitats:source.habitats.length,meshes,sha256:createHash('sha256').update(built).digest('hex')});

// The same sequence runner reads the published site and the local race tests.
import {RUNTIME_URLS} from './runtime-versions.js';
const {createSequence}=await import(RUNTIME_URLS.nexusSequence);
const root=new URL('../../scenes/',import.meta.url);
async function read(file){
  if(!/^(worlds\/)?[a-z-]+\.nexus$/.test(file))throw Error('Invalid scene path '+file);
  const url=new URL(file,root);
  if(url.protocol==='file:')return (await import('node:fs/promises')).readFile(url,'utf8');
  const response=await fetch(url);
  if(!response.ok)throw Error(file+' HTTP '+response.status);
  return response.text();
}
function link({parts}){
  const game=Object.fromEntries(parts.map(({id,scene})=>[id,scene]));
  const {cup,roster,room,menu,effects,race}=game;
  if(Object.keys(game).length!==parts.length||new Set(cup.order).size!==5||
     room.capacity!==12||room.tickRate!==20||room.checkpointTicks!==20||cup.points.length!==room.capacity||roster.profiles.length!==room.capacity||
     new Set(roster.profiles.map(p=>p.id)).size!==room.capacity||
     !roster.profiles.every(p=>race.valleyPace[p.id]?.length===2&&race.valleyPace[p.id].every(Number.isFinite))||
     !roster.profiles.some(p=>p.id===menu.defaultRacer)||!cup.order.includes(menu.defaultWorld)||
     !effects.accepted.every(i=>Number.isInteger(i)&&i>0&&i<126)||
     !Number.isFinite(race.countdown)||race.countdown<0)throw Error('Invalid race project');
  for(const id of cup.order)if(game[id]?.recipe?.id!==id)throw Error('Missing world '+id);
  for(const id of [menu.start,menu.customize,menu.online,room.ready,room.leave,race.pause,race.first,race.finish,game.creator.play,game.creator.back,game.results.retry,game.win.retry])
    if(!Object.hasOwn(game,id))throw Error('Missing transition '+id);
  for(const s of [menu,game.creator,game.race,room])
    if(!/^[a-z]+\.html$/.test(s.page))throw Error('Invalid page');
  const {quorum}=game.authority.settings;
  if(quorum.length!==room.capacity||Array.from({length:room.capacity},(_,i)=>quorum[i]===Math.floor((i+1)/2)+1).includes(false))
    throw Error('A fixed strict majority is required');
  return {game};
}
const op=(id,inputs,outputs,execute)=>({id,version:'1',pure:id!=='load',inputs,outputs,execute});
const operations=[
  op('policy',{settings:'data',rules:'data'},{scene:'data'},({settings,rules})=>({scene:{settings,rules}})),
  op('scene',{config:'data'},{scene:'data'},({config})=>({scene:config})),
  op('world',{recipe:'data',biome:'array'},{scene:'data'},({recipe,biome})=>({scene:{recipe,biome}})),
  op('load',{file:'string'},{part:'data'},async({file})=>{
    const plan=sequence.prepare(await read(file));
    const {scene}=(await plan.run({}));
    return {part:{id:file.split('/').pop().split('.')[0],scene}};
  }),
  op('link',{parts:'array'},{game:'data'},link)
];
const sequence=createSequence({resolve:id=>operations.find(op=>op.id===id)});
function freeze(x){
  if(!x||typeof x!=='object'||Object.isFrozen(x))return x;
  for(const v of Object.values(x))freeze(v);
  return Object.freeze(x);
}
export const project=freeze((await sequence.prepare(await read('project.nexus')).run({})).game);
import {decisions} from './decisions.js';
export const policies=Object.freeze(Object.fromEntries(
  Object.entries(project).filter(([,system])=>system.rules).map(([name,system])=>[name,decisions(system)])
));
export const pageFor=id=>'./'+project[id].page;

export async function loadStages(){
 const {scene}=await sequence.prepare(await read('stages.nexus')).run({});
 for(const id of project.cup.order){
  const {recipe}=project[id],stage=scene[id]?.stage;
  if(!stage||stage.world!==id||stage.goal!==recipe.runtime.goalDistance||stage.seed!==recipe.seed)
   throw Error('Stale stage '+id);
 }
 return freeze(scene);
}

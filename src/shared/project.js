// The same sequence runner reads the published site and the local race tests.
import {RUNTIME_URLS,NEXUS_COMMIT} from './runtime-versions.js';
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
  const {cup,roster,room,menu,effects,race,reserve}=game;
  if(reserve.engine!==NEXUS_COMMIT||!roster.profiles.every(p=>reserve.actors[p.id])||
     !cup.order.every(id=>reserve.places[id]?.trees.every(k=>reserve.flora.species[k])))
    throw Error('Rebuild the field collection for the active release');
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
  const {world,models,terrain,composition,lod,streaming,rendering}=game;
  for(const id of Object.keys(world.regions)){
    const gates=composition.gates[id];
    const peaks=composition.summitHeights[id],light=rendering.settings.atmosphere[id];
    if(!terrain.rockLayers[id]||!effects.airborne[id]||peaks?.length!==gates?.length||
       !peaks.every(h=>Number.isFinite(h)&&h>0)||!(light?.[1]>light?.[0]&&light[1]<terrain.horizon))
      throw Error('Invalid view settings for '+id);
    const region=world.regions[id],recipe=game[id].recipe;
    // The gameplay domain, atlas and both offline bakers see the same grade.
    const rise=terrain.courseRise[id];
    if(!(rise>0&&rise<=1))throw Error('Invalid race grade '+id);
    game[id]={...game[id],recipe:{...recipe,courseRise:rise}};
    if(!region.surveyId||region.trail?.goal!==recipe.runtime.goalDistance||region.trail.spacing!==recipe.route.sampleSpacing)
      throw Error('Invalid kit route for '+id);
    if(!cup.order.includes(id)||!models.species[id]?.every(n=>models.silhouettes[n])||
       !world.regions[id].frame.every(Number.isFinite)||gates?.length!==10||
       gates.some((g,i)=>g.m<=(gates[i-1]?.m||0)||g.m>=game[id].recipe.runtime.goalDistance||Math.abs(g.bank)!==1))
       throw Error('Invalid scenery for '+id);
  }
  if(Math.max(...Object.values(lod.settings.nearBands))>=streaming.settings.compactRadius||
     streaming.settings.compactDistantMetres<=streaming.settings.compactRadius||
     streaming.settings.distantMetres<=streaming.settings.normalRadius||
     !(lod.settings.blendSeconds>0&&lod.settings.crossfadeMetres>0&&effects.particles.capacity>0))
    throw Error('Invalid distance and particle budgets');
  if(Object.keys(world.regions).length!==cup.order.length||!world.regions[menu.defaultWorld]||terrain.spacing<=0||lod.settings.ribs.length!==6||
     streaming.settings.section%terrain.stripMetres||!rendering.settings.desktopFPS||
     world.links.some(([a,b])=>!world.regions[a]||!world.regions[b]))throw Error('Invalid world assembly');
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
  if(scene[id]?.track?.surveyId!==project.world.regions[id].surveyId||!stage||stage.world!==id||stage.goal!==recipe.runtime.goalDistance||stage.seed!==recipe.seed)
   throw Error('Stale stage '+id);
 }
 return freeze(scene);
}

// Survey is a derived terrain asset. Offline races do not need to instantiate it.
export async function loadSurvey(){
  const [{scene},{scene:heights}]=await Promise.all([project.terrain.survey,project.terrain.heights].map(async file=>
    sequence.prepare(await read(file)).run({})));
  if(heights.engine!==NEXUS_COMMIT)throw Error('Rebuild terrain for this engine version');
  if(JSON.stringify(scene.stripes)!==JSON.stringify(project.terrain.stripes)||scene.interval!==12||scene.scale<=0)
    throw Error('Regenerate the terrain survey');
  for(const [id] of Object.entries(project.world.regions)){
    const path=scene.paths[id],recipe=project[id].recipe;
    const plan=heights.paths[id];
    if(plan?.surveyId!==project.world.regions[id].surveyId||path?.surveyId!==plan?.surveyId)throw Error('Rebuild route survey for '+id);
    if(plan?.courseRise!==recipe.courseRise||path?.courseRise!==recipe.courseRise)throw Error('Regrade terrain for '+id);
    if(!plan||plan.seed!==recipe.seed||plan.revision!==recipe.revision||plan.goal!==recipe.runtime.goalDistance||
        !plan.pickups.every(Number.isFinite)||plan.cellSize!==96||
        Object.values(plan.cells).some(i=>!Number.isInteger(i)||!plan.surfaces[i]))
        throw Error('Stale height plan for '+id);
    const bytes=Math.ceil((recipe.runtime.goalDistance+384)/2)*scene.stripes.length*2;
    if(path?.seed!==recipe.seed||path.profile.length<scene.sides.length*Math.ceil(recipe.runtime.goalDistance/scene.interval)
       ||path.strip?.length!==4*Math.ceil(bytes/3)
       ||!path.profile.every(Number.isFinite))throw Error('Stale survey for '+id);
  }
  return freeze({...scene,heights:heights.paths});
}

import {project,policies} from '../../shared/project.js';
// One ordered list of physical gates for race rules, AI, presentation and verification.
import {PREHISTORIC_WORLD_RECIPES as worlds} from "./world-recipes.js";
const eventsConfig=project.hazards.settings;
export const biomes=worlds.map(w=>project[w.id].biome);
// Track coordinates use positive offsets to the racer's left.
export const laneLabel=side=>side===1?"← Left":"Right →";
export function trailFor(seed,goal,offset=0){
  const index=Math.max(0,worlds.findIndex(w=>w.seed===seed));
  const [name,hint,kind,dark,leaf,sand]=biomes[index];
  let state=(seed+offset)>>>0;
  const roll=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const gates=Array.from({length:10},(_,i)=>({
    i,m:i===0?170:Math.round((i+.35+roll()*.28)*goal/10),
    side:(i+index)%2===0?1:-1, phase:Math.round(roll()*7)
  }));
  const stage={world:worlds[index].id,seed,goal,name,kind,hint,dark,leaf,sand,gates};
  stage.events=makeEvents(stage,offset);
  return stage;
}
// Place decisions between fixed scoring gates, never in response to an individual
// racer's speed or rank. The course median pace is about 23.3 metres/second.
export function makeEvents(stage,variant=0) {
  let state=(stage.seed+variant*131+9767)>>>0;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const events=[];
  let prev=0;
  const turns=eventsConfig.turns;
  for(const anchor of [...stage.gates,{m:stage.goal}]){
    const length=anchor.m-prev;
    // A long final straight needs an extra opening, leaving a short clear
    // run to the finish with no new required action.
    const finishing=anchor.i==null&&length>eventsConfig.finalStretch;
    const segments=Math.max(1,Math.round(length/eventsConfig.spacing),finishing?Math.ceil(length/eventsConfig.finalSpacing):1);
    const start=Math.floor(roll()*3);
    let previousSide=events.at(-1)?.side??-anchor.side;
    for(let k=1;k<=segments;k++){
      const gate=k===segments;
      if(gate&&anchor.i==null) break;
      const m=gate?anchor.m:Math.round(prev+(length+(finishing?8:0))*k/segments);
      const type=gate?"gate":!events.length?"pass":turns[(start+k)%3];
      const side=gate?anchor.side:roll()<.77?-previousSide:previousSide;
      const phase=gate?anchor.phase:Math.floor(roll()*8);
      const gap=m-(events.at(-1)?.m??0);
      const warning=Math.min(eventsConfig.warning,gap-16);
      events.push({i:events.length,m,side,type,gate:gate?anchor.i:-1,phase,warning,recovery:eventsConfig.recovery});
      previousSide=side;
    }
    prev=anchor.m;
  }
  return events;
}
export function windowOpen(trail,g,t) {
  const window=eventsConfig.windows[trail.kind];
  if(!window)return false;
  const hz=project.room.tickRate;
  return (Math.round(t*hz)+hz*g.phase)%window.period>window.after;
}
// All racers must be able to clear the same obstacle. The lowest natural
// jump peaks at 0.285 m on the 20 Hz grid. Count the leading foot over
// the inner edge of the obstacle, with the same timing grace for all.
export const stepHeight=eventsConfig.stepHeight;
export function gateClear(trail,g,s,t){
  return policies.hazards.clear(s.jumpHeight>stepHeight,windowOpen(trail,g,t),trail.kind,
    s.paceMode,s.abilityId,s.abilityStatus==='active');
}

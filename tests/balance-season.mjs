import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";

const rotation=process.argv[4]==null?null:Number(process.argv[4]);
const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+"/"):new URL("../",import.meta.url);
const from=path=>import(new URL("src/domains/prehistoric-rush/"+path+".js",base));
const {createRaceField}=await from("race-field");
const {createPrehistoricRushPlayerImplementation}=await from("player-implementation");
const {createPrehistoricRushCourseImplementation}=await from("course-implementation");
const {createPrehistoricRushGameplayImplementation}=await from("gameplay-implementation");
const {getPrehistoricRushWorldRecipe}=await from("world-recipes");
const {listRacerProfiles}=await from("../../racers/racer-catalog");
const recipe=getPrehistoricRushWorldRecipe(process.argv[5]||"jurassic-valley");
const goalDistance=recipe.runtime.goalDistance, dt=0.05;
const profiles=listRacerProfiles({playableOnly:true});
assert.equal(profiles.length,12);
const live=new Set();
const engine={n:{motion:{submitIntent(i){live.add(i.id);},clearIntent(id){live.delete(id);}},
  player:{},character:{has:()=>true},creature:{has:()=>true},world:{},spatial:{}}};
const course=createPrehistoricRushCourseImplementation({engine,config:{seed:recipe.seed,...recipe.route}});
const world={sampleElevation:(x,z)=>Math.sin(z*0.05)+0.02*x};
// Human input is a function of tick alone, never place or opponent decisions.
// name, boost ticks, boost period, ability period, steering length, steering period, jump period
const plans=[
  ["coast",0,1,0,0,1,0],["short boosts",40,175,0,0,1,0],
  ["signature only",0,1,128,0,1,0],["sprint",75,179,0,0,1,239],
  ["clean line",53,142,141,0,1,0],["early attack",63,175,124,4,170,0],
  ["alternating lanes",52,150,180,7,185,253],["wide bends",40,145,168,10,285,320],
  ["recovery",59,172,201,15,546,297],["late burst",77,196,147,5,240,129]
];
const scenarios=plans.map(([name,b,p,a,w,q,j],k)=>{
  const inputs=Array.from({length:6500},(_,i)=>({
    boost:(i+k*7)%p<b,ability:a>0 && i%a===(k===5?8:Math.floor(a*0.59)),
    steer:i>=120 && (i-120)%q<w ? (Math.floor((i-120)/q)%2===0?1:-1):0,
    jump:j>0 && i%j===56
  }));
  return {name,inputs,digest:createHash("sha256").update(JSON.stringify(inputs)).digest("hex")};
});
const round=x=>Number(x.toFixed(3));
const races=[];
for(const profile of profiles) {
  const player=createPrehistoricRushPlayerImplementation({engine,world,course,profile});
  const field=createRaceField({engine,world,course,player,goalDistance,rotation});
  const game=createPrehistoricRushGameplayImplementation({field,player,course,world,goalDistance});
  for(const {name,inputs} of scenarios) {
    game.start();
    const spawns=field.snapshot().standings;
    if(rotation!=null){
      assert.equal(new Set(spawns.map(s=>s.slot)).size,12);
      for(const [i,p] of profiles.entries()) assert.equal(spawns.find(s=>s.id===p.id).slot,(i+rotation)%12);
    }
    let minSpeed=Infinity, peakCommands=0,offSince=null,recoveries=0,maxRecovery=0,steers=0,activations=0,active=false;
    let aiPasses=0, previous=field.order.slice(), humanBumps=0;
    const touching=new Set();
    // Observe each crossing once. A coasting driver gives no evidence of a deliberate choice.
    const choices=field.order.map(e=>({id:e.profile.id,log:[]}));
    const bySlot=new Map(field.order.map((e,i)=>[e.slot,choices[i]]));
    const marks=field.trail.events??field.trail.gates;
    const intents=new Uint8Array(12);
    for(const input of inputs) {
      if(field.complete) break;
      game.setInput(input);
      const run=game.tick(dt);
      assert.ok(live.size<=12);
      peakCommands=Math.max(peakCommands,live.size);
      if(field.countdown>0) continue;
      if(run.status==="game") {
        if(input.steer) {assert.equal(run.steer,input.steer);steers++;}
        if(!active && run.abilityStatus==="active") activations++;
        active=run.abilityStatus==="active";
        if(Math.abs(field.human.track.side)>3.5 && offSince==null) offSince=field.clock;
        if(offSince!=null && Math.abs(field.human.track.side)<2.7) {
          maxRecovery=Math.max(maxRecovery,field.clock-offSince);recoveries++;offSince=null;
        }
      }
      for(let i=0;i<12;i++) {
        const e=field.order[i];
        const row=bySlot.get(e.slot), index=e.eventIndex??e.gate;
        const mark=marks[row.log.length], side=e.track.side;
        if(mark&&mark.m-e.track.metres<=(mark.warning??97)){
          const action=e.intent??e.decision.intent;
          intents[e.slot]|=(action.jump?1:0)|(action.boost?2:0)|(action.ability?4:0)|(Math.abs(action.steer||0)>.08?8:0);
          if(index>row.log.length) {
            const a=intents[e.slot];
            row.log.push([mark.i,round(field.clock),e.place,e.lastChoice?.outcome??(side*mark.side>=1.02&&side*mark.side<=3.56?"attempt":"safe"),round(side),round(e.state.stamina01),
              [(a&1)&&"jump",(a&2)&&"sprint",(a&4)&&"skill",(a&8)&&"steer"].filter(Boolean).join("+")||"none"]);
            intents[e.slot]=0;
          }
        }
        if(e.finish!=null) continue;
        minSpeed=Math.min(minSpeed,e.state.speed);
        if(previous[i]!==e && e.control==="ai" && previous.indexOf(e)>i) aiPasses++;
        if(e.control==="ai" && run.status==="game") {
          const gap=(e.track.metres-field.human.track.metres)/4.8, side=(e.track.side-field.human.track.side)/1.9;
          const near=gap*gap+side*side;
          if(near<1 && !touching.has(e.slot)) {humanBumps++;touching.add(e.slot);}
          if(near>1.3) touching.delete(e.slot);
        }
      }
      for(let i=0;i<12;i++) previous[i]=field.order[i];
    }
    const s=field.snapshot(),finish=s.standings.map(e=>round(e.finishTime??0));
    assert.ok(field.complete && finish.every((t,i)=>t>0 && (!i || t>=finish[i-1])),profile.id+" "+name);
    assert.ok(minSpeed>0 && peakCommands===12);
    assert.ok(choices.every(x=>x.log.length===marks.length));
    races.push({choices:field.order.map(e=>bySlot.get(e.slot)),player:profile.id,playerSlot:field.human.slot,winnerSlot:field.order[0].slot,scenario:name,place:s.place,playerTime:round(s.finishTime),
      clears:s.standings.map(r=>r.clears),misses:s.standings.map(r=>r.misses),gates:s.standings.map(r=>r.gate),gap:round(finish[11]-finish[0]),contacts:s.contacts,humanBumps,passes:s.passes,aiPasses,
      recoveries,maxRecovery:round(maxRecovery),steers,activations,minSpeed:round(minSpeed),peakCommands,
      impacts:s.impacts??0,evades:s.evades??0,playerHits:s.playerHits??0,
      order:s.standings.map(e=>e.id),finish});
  }
  game.start();
  assert.equal(live.size,0);
}
const stats=(rows,k)=>{
 const a=rows.map(r=>r[k]).sort((a,b)=>a-b);
 return {min:a[0],median:round((a[a.length/2-1]+a[a.length/2])/2),mean:round(a.reduce((s,x)=>s+x,0)/a.length),max:a.at(-1)};
};
const summary={races:races.length,finishes:races.reduce((n,r)=>n+r.finish.length,0),stalls:0};
for (const key of ["gap","contacts","humanBumps","passes","aiPasses","maxRecovery","place","impacts","playerHits","evades"]) summary[key]=stats(races,key);
summary.byRacer=profiles.map(({id})=>{
  const r=races.filter(e=>e.player===id);
  return {id,meanPlace:stats(r,"place").mean,best:stats(r,"place").min,wins:r.filter(e=>e.place===1).length,
    time:stats(r,"playerTime").mean,gap:stats(r,"gap").mean,contacts:stats(r,"contacts").mean};
});
const report={rotation,summary,world:recipe.id,seed:recipe.seed,goalDistance,dt,mode:"Headless controller and gameplay with lightweight motion sink and deterministic elevation. Full grid and route.",plans,inputDigests:scenarios.map(s=>s.digest),races};
assert.equal(summary.finishes,1440);
if(process.argv[3]) writeFileSync(process.argv[3],JSON.stringify(report)+"\n");
console.log(JSON.stringify(summary));

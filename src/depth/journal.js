import {RUNTIME_URLS} from "../shared/runtime-versions.js";
import {domains,operations,initialState,validateProfile} from "./kit/lib/operations.mjs";
export const STORAGE_KEY="rush.depth.1";
const read=async path=>{
  const url=new URL(path,import.meta.url);
  if(url.protocol==="file:")return JSON.parse(await (await import("node:fs/promises")).readFile(url,"utf8"));
  const response=await fetch(url);
  if(!response.ok)throw Error("Journal data unavailable: "+response.status);
  return response.json();
};
let pending;
export function prepareJournal(){
  if(!pending)pending=(async()=>{
    const {createSequence}=await import(RUNTIME_URLS.nexusSequence);
    const docs=await Promise.all(["kit/kit.nexus","kit/analysis/experience-audit.nexus",...domains.map(d=>"kit/domains/"+d+"/domain.nexus"),"rush-profile.nexus"].map(readPath=>read("./"+readPath)));
    const op={id:"rush.profile",version:"1",pure:true,inputs:{profile:"object"},outputs:{profile:"object"},execute:({profile})=>({profile:validateProfile(profile)})};
    const definitions=new Map([...operations,op,...docs].map(d=>[d.id,d]));
    const sequence=createSequence({resolve:id=>definitions.get(id)});
    const {profile}=await sequence.prepare("rush.depth-profile").run({});
    return {profile,run:sequence.prepare("game-depth-kit"),audit:sequence.prepare("game-depth-audit")};
  })().catch(e=>{pending=null;throw e});
  return pending;
}
const fresh=()=>({schema:1,state:initialState(),receipts:[],records:{},last:null});
const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,70}$/.test(x);
const count=x=>Number.isInteger(x)&&x>=0&&x<=100;
export function snapshot(storage=localStorage){
  const raw=storage.getItem(STORAGE_KEY);
  if(raw===null)return fresh();
  const data=JSON.parse(raw);
  if(data?.schema!==1||!Array.isArray(data.receipts)||data.receipts.length>512||!data.records||!data.state||data.state.schema!==1||
      !Number.isSafeInteger(data.state.revision)||!domains.every(d=>data.state[d]&&typeof data.state[d]==="object"))throw Error("Journal data is unreadable; not overwritten.");
  return data;
}
let queue=Promise.resolve();
function serialized(fn){
  const task=queue.then(()=>globalThis.navigator?.locks?.request?globalThis.navigator.locks.request(STORAGE_KEY,fn):fn());
  queue=task.catch(()=>{});return task;
}
async function transact(storage,receipt,actions,update){
  return serialized(async()=>{
    const {profile,run}=await prepareJournal();
    const raw=storage.getItem(STORAGE_KEY),old=snapshot(storage);
    if(old.receipts.includes(receipt))return {saved:false,duplicate:true,data:old};
    const next=structuredClone(old);
    for(const [index,action] of actions(old,profile).entries()){
      const event={id:receipt+":"+index,action,ordinal:next.state.revision+1};
      ({state:next.state}=await run.run({profile,state:next.state,event},{record:false}));
    }
    update(next);
    next.receipts=[...next.receipts,receipt].slice(-512);
    if(storage.getItem(STORAGE_KEY)!==raw)throw Error("Journal changed; retry from the menu.");
    storage.setItem(STORAGE_KEY,JSON.stringify(next));
    return {saved:true,data:next};
  });
}
export function recordRace(race,storage=localStorage){
  const {id,world,racer,place,time,clears,moves,misses=0,skills,cupComplete=false}=race;
  if(!validId(id)||!validId(world)||!validId(racer)||!Number.isFinite(time)||time<=0||!Number.isInteger(place)||place<1||place>12||
    !count(clears)||clears>10||!count(moves)||!count(misses)||!count(skills)||typeof cupComplete!=="boolean")return Promise.reject(Error("Invalid final race receipt"));
  return transact(storage,id,(old,profile)=>{
    if(!profile.rules["world-depth"].some(r=>r.action==="world:"+world)||!profile.rules["player-identity"].some(r=>r.action==="racer:"+racer))throw Error("Unknown world or racer");
    const events=["world:"+world,"racer:"+racer];
    if(!clears&&!misses)events.push("safe-finish");
    for(let i=0;i<clears;i++)events.push("shortcut");
    for(let i=0;i<moves;i++)events.push("successful-move");
    for(let i=0;i<skills;i++)events.push("skill-use");
    if(clears>=3)events.push("secret:"+world);
    if(place<=3)events.push("podium");
    if(cupComplete)events.push("cup-finish");
    const visited=old.state["world-depth"].visited;
    if(!visited.includes(world)&&new Set([...visited,world]).size===5)events.push("explore-all");
    return [...events,"finish"];
  },next=>{
    const key=world+"/"+racer,old=next.records[key]??{runs:0,best:null,bestClears:0,podiums:0};
    next.records[key]={runs:old.runs+1,best:old.best===null?time:Math.min(old.best,time),bestClears:Math.max(old.bestClears,clears),podiums:old.podiums+Number(place<=3)};
    next.last={world,racer,place,time,clears,moves,misses,skills};
  });
}
export function claimEmblem(storage=localStorage){
  return transact(storage,"claim-expedition-emblem",old=>{
    if(old.state["player-identity"].cosmetics.includes("expedition-emblem"))throw Error("Emblem already earned.");
    return ["claim-emblem"];
  },()=>{});
}
export function nextGoal(data,world,racer){
  const s=data.state,visits=s["world-depth"].visited,notes=s["world-depth"].secrets;
  if(!visits.includes(world))return "Expedition goal: finish this habitat.";
  if(!notes.includes(world))return "Expedition goal: clear 3 shortcuts in one race.";
  if((s.longevity.objectives[racer]??0)<3)return "Expedition goal: finish 3 races with this racer.";
  if(visits.length<5)return "Expedition goal: explore a new habitat.";
  if((s.longevity.objectives.podiums??0)<5)return "Expedition goal: earn another podium.";
  return "Expedition goal: improve your personal route record.";
}
export function raceReceiptId(cup,round){
  return cup?"cup:"+cup+":"+round:"race:"+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
}

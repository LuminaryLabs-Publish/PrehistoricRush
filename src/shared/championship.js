import {project,pageFor,policies} from './project.js';

import {listRacerProfiles} from "../racers/racer-catalog.js";

const ids=listRacerProfiles({playableOnly:true}).map(p=>p.id);
export const circuit=project.cup.order;
const rewards=policies.rewards;
const destination=cup=>rewards.route(circuit.length-cup.events.length);
const KEY="rush.championship.1";
export const points=project.cup.points;
export function standings(events){
  const board=ids.map(id=>({id,points:0,wins:0,time:0}));
  for(const event of events)for(const entry of board){
    const place=event.results.findIndex(r=>r[0]===entry.id);
    entry.points+=points[place];entry.wins+=Number(place===0);entry.time+=event.results[place][1];
  }
  return board.sort((a,b)=>{
    for(const [key,direction] of project.rewards.settings.tiebreaks){
      if(a[key]!==b[key])return a[key]<b[key]?-direction:direction;
    }
    return 0;
  });
}
function validResults(list){
  return Array.isArray(list)&&list.length===12&&new Set(list.map(r=>r[0])).size===12&&
    list.every(([id,time],i)=>ids.includes(id)&&Number.isFinite(time)&&time>0&&(!i||time>=list[i-1][1]));
}
function valid(c){
  return !c || (typeof c.id==="string"&&ids.includes(c.racer)&&Array.isArray(c.events)&&c.events.length<=circuit.length&&
    c.events.every((e,i)=>e.world===circuit[i]&&validResults(e.results)));
}
const fresh=()=>({cup:null,bests:{},cups:0,medals:0,settings:{...project.cup.settings}});
const safety=KEY+".previous";
let memory,unsaved=false;
const validProgress=obj=>obj&&valid(obj.cup)&&obj.bests&&typeof obj.bests==="object"&&obj.settings&&
  typeof obj.settings==="object"&&Number.isSafeInteger(obj.cups)&&obj.cups>=0&&
  Number.isSafeInteger(obj.medals)&&obj.medals>=0&&obj.medals<=obj.cups;
function readSlot(key){
  try{const obj=JSON.parse(localStorage.getItem(key));return validProgress(obj)?obj:null;}catch{return null;}
}
export function load(){
  if(unsaved)return structuredClone(memory);
  const current=readSlot(KEY);
  if(current)return current;
  const backup=readSlot(safety);
  if(backup){
    try{localStorage.setItem(KEY,JSON.stringify(backup));}catch{}
    return backup;
  }
  return fresh();
}
export function save(progress){
  if(!validProgress(progress))return false;
  memory=structuredClone(progress);
  const encoded=JSON.stringify(progress);
  try{
    const old=readSlot(KEY);
    if(old)try{localStorage.setItem(safety,JSON.stringify(old));}catch{}
    localStorage.setItem(KEY,encoded);
    unsaved=false;
    // Keep an identical intact copy for single-slot corruption. No credentials or peer IDs.
    try{localStorage.setItem(safety,encoded);}catch{}
    return true;
  }catch{unsaved=true;return false;}
}
export function begin(racer){
  const p=load();
  if(!ids.includes(racer))throw Error("Select a racer first.");
  if(!p.cup||destination(p.cup)==='menu'){
    p.cup={id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2),racer,events:[]};
    if(!save(p))return null;
  }
  if(unsaved&&!save(p))return null;
  return cupLink(p);
}
export const cupLink=p=>destination(p.cup)==='menu'?pageFor("menu")+"?standings=1":pageFor("race")+"?"+new URLSearchParams({
  racer:p.cup.racer,world:circuit[p.cup.events.length],round:p.cup.events.length,cup:p.cup.id,view:p.settings.tour?"tour":"full"
});
export function commit({world,racer,results,cup,round}){
  if(!validResults(results)||!circuit.includes(world)||!ids.includes(racer))throw Error("Waiting for final standings");
  const p=load(), c=p.cup, key=world+"/"+racer;
  const time=results.find(r=>r[0]===racer)[1],record=!(p.bests[key]<=time);
  if(cup && (!c||c.id!==cup||c.racer!==racer||c.events.length!==round||circuit[round]!==world))
    return {message:"Already scored or replaced · Check cup standings",next:pageFor("menu")+"?standings=1"};
  if(record)p.bests[key]=time;
  let message=record?"Personal best":"Best "+formatTime(p.bests[key]);
  if(cup){
    c.events.push({world,results});
    const board=standings(c.events),rank=board.findIndex(e=>e.id===racer);
    message+="  ·  Cup "+c.events.length+"/"+circuit.length+"  ·  #"+(rank+1)+" with "+board[rank].points+" pts";
    if(destination(c)==='menu'){
      p.cups++;p.medals+=rewards.medal(rank+1);
      if(rewards.unlock(p.cups))message+="  ·  "+project.rewards.settings.unlock;
    }
  }
  const ok=save(p);
  return {message:ok?message:"Storage unavailable · Progress unsaved",next:cup?(ok?cupLink(p):pageFor("menu")):null};
}
export function formatTime(seconds){
  const t=Math.round(seconds*100);
  return Math.floor(t/6000)+":"+String(Math.floor(t/100)%60).padStart(2,"0")+"."+String(t%100).padStart(2,"0");
}

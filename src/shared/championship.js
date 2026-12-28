import {PREHISTORIC_WORLD_RECIPES as worlds} from "../domains/prehistoric-rush/world-recipes.js";
import {listRacerProfiles} from "../racers/racer-catalog.js";

const ids=listRacerProfiles({playableOnly:true}).map(p=>p.id);
export const circuit=worlds.map(w=>w.id);
const KEY="rush.championship.1";
export const points=[25,20,16,13,11,9,7,5,4,3,2,1];
export function standings(events){
  const board=ids.map(id=>({id,points:0,wins:0,time:0}));
  for(const event of events)for(const entry of board){
    const place=event.results.findIndex(r=>r[0]===entry.id);
    entry.points+=points[place];entry.wins+=Number(place===0);entry.time+=event.results[place][1];
  }
  return board.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.time-b.time||(a.id<b.id?-1:a.id>b.id?1:0));
}
function validResults(list){
  return Array.isArray(list)&&list.length===12&&new Set(list.map(r=>r[0])).size===12&&
    list.every(([id,time],i)=>ids.includes(id)&&Number.isFinite(time)&&time>0&&(!i||time>=list[i-1][1]));
}
function valid(c){
  return !c || (typeof c.id==="string"&&ids.includes(c.racer)&&Array.isArray(c.events)&&c.events.length<=5&&
    c.events.every((e,i)=>e.world===circuit[i]&&validResults(e.results)));
}
const fresh=()=>({cup:null,bests:{},cups:0,medals:0,settings:{tour:true,sound:true,steady:false,gold:true}});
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
  if(!p.cup||p.cup.events.length===5){
    p.cup={id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2),racer,events:[]};
    if(!save(p))return null;
  }
  if(unsaved&&!save(p))return null;
  return cupLink(p);
}
export const cupLink=p=>p.cup.events.length===5?"./menu.html?standings=1":"./game.html?"+new URLSearchParams({
  racer:p.cup.racer,world:circuit[p.cup.events.length],round:p.cup.events.length,cup:p.cup.id,view:p.settings.tour?"tour":"full"
});
export function commit({world,racer,results,cup,round}){
  if(!validResults(results)||!circuit.includes(world)||!ids.includes(racer))throw Error("Waiting for final standings");
  const p=load(), c=p.cup, key=world+"/"+racer;
  const time=results.find(r=>r[0]===racer)[1],record=!(p.bests[key]<=time);
  if(cup && (!c||c.id!==cup||c.racer!==racer||c.events.length!==round||circuit[round]!==world))
    return {message:"Already scored or replaced · Check cup standings",next:"./menu.html?standings=1"};
  if(record)p.bests[key]=time;
  let message=record?"Personal best":"Best "+formatTime(p.bests[key]);
  if(cup){
    c.events.push({world,results});
    const board=standings(c.events),rank=board.findIndex(e=>e.id===racer);
    message+="  ·  Cup "+c.events.length+"/5  ·  #"+(rank+1)+" with "+board[rank].points+" pts";
    if(c.events.length===5){
      p.cups++;p.medals+=Number(rank<3);
      if(p.cups===1)message+="  ·  Amber trim unlocked";
    }
  }
  const ok=save(p);
  return {message:ok?message:"Storage unavailable · Progress unsaved",next:cup?(ok?cupLink(p):"./menu.html"):null};
}
export function formatTime(seconds){
  const t=Math.round(seconds*100);
  return Math.floor(t/6000)+":"+String(Math.floor(t/100)%60).padStart(2,"0")+"."+String(t%100).padStart(2,"0");
}

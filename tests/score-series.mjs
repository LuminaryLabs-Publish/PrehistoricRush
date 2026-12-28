// Feed each recorded finish exactly once through the shipped championship code.
// This verifies the scoring layer independently from browser UI or transport.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
const game=pathToFileURL(resolve(process.argv[2])+'/');
const out=resolve(process.argv[3]);
const {circuit,begin,load,standings,commit,points}=await import(new URL("src/shared/championship.js",game));
const keyOf=(scenario,id)=>[scenario,id].join('/');
const rounds=circuit.map(w=>Array.from({length:12},(_,i)=>{
 const filename=out+'/'+w+'-'+String(i).padStart(2,'0')+'.json';
 const data=JSON.parse(readFileSync(filename,'utf-8'));
 assert.equal(data.rotation,i);assert.equal(data.world,w);
 return new Map(data.races.map(r=>[keyOf(r.scenario,r.player),r]));
}));
const slots=new Map();
globalThis.localStorage={getItem:key=>slots.get(key),setItem:(key,value)=>slots.set(key,value)};
const receipt={mode:"Replayed simulation outputs through installed scoring code. No new races counted.",events:0,seasons:0,medals:0,champions:0,ties:0,awards:0,rejectedRepeats:0,points:0};
for(let base=0;base<12;base++)for(const key of rounds[0][base].keys()){
 const racer=rounds[0][base].get(key).player;
 slots.clear();slots.set("rush.championship.1",JSON.stringify({cup:null,bests:{},cups:0,medals:0,settings:{tour:true}}));
 const first=begin(racer);assert.ok(first.includes("round=0"));
 const cup=load().cup.id,totals=new Map();
 for(const [round,world] of circuit.entries()){
   const row=rounds[round][(base+5*round)%12].get(key);
   const results=row.order.map((id,i)=>[id,row.finish[i]]);
   for(const [i,[id]] of results.entries())totals.set(id,(totals.get(id)||0)+points[i]);
   const req={racer,cup,round,world,results};
   const r=commit(req);receipt.events++;
   assert.ok(r.next.includes(round<4?'round='+(round+1):'standings=1'));
   const p=load();
   assert.equal(p.cup.events.length,round+1);
   assert.equal(p.bests[world+'/'+racer],row.playerTime);
   const repeat=commit(req);assert.match(repeat.message,/Already/);assert.deepEqual(load(),p);receipt.rejectedRepeats++;
 }
 const final=load();assert.equal(final.cups,1);
 const board=standings(final.cup.events);
 for(const [i,entry] of board.entries()){
   assert.equal(entry.points,totals.get(entry.id));
   if(i&&entry.points===board[i-1].points){receipt.ties++;assert.ok(board[i-1].wins>=entry.wins)}
   if(entry.id===racer){receipt.points+=entry.points;receipt.champions+=Number(i===0);assert.equal(final.medals,Number(i<3))}
 }
 assert.equal(Object.keys(final.bests).length,5);
 receipt.seasons++;receipt.awards+=final.cups;receipt.medals+=final.medals;
}
assert.equal(receipt.seasons,1440);assert.equal(receipt.events,7200);
writeFileSync(out+'/scoring.json',JSON.stringify(receipt,null,2)+'\n');
console.log(receipt.seasons,'championships,',receipt.rejectedRepeats,'stale attempts rejected.');

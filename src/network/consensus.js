// Every voter runs the race. No network message may declare another peer's vote.
import {project} from '../shared/project.js';
export const majority=n=>project.authority.settings.quorum[n-1];
export function ballot(ids) {
  const voters=new Set(ids), choices=new Map(), groups=new Map();
  if(!ids.length || ids.length!==voters.size || ids.length>project.room.capacity) throw Error("Invalid voting roster");
  const threshold=majority(ids.length);
  let result=null;
  return {threshold,get result(){return result;}, get count(){return choices.size;},
    get best(){return Math.max(0,...[...groups.values()].map(g=>g.length));},
    vote(peer,value) {
      if(!voters.has(peer)||choices.has(peer)||typeof value!=="string"||!value||value.length>128)return false;
      choices.set(peer,value);
      if(!groups.has(value))groups.set(value,[]);
      const peers=groups.get(value);peers.push(peer);
      if(!result && peers.length>=threshold)result={value,peers};
      return true;
    }};
}

// A state checksum for drift detection. Connection identity supplies the voter.
// Round sub-micrometre float noise before comparing independently simulated states.
export function checksum(data) {
  const s=JSON.stringify(data,(_,v)=>typeof v==="number"?Math.round(v*1e6)/1e6:v);
  let a=2166136261,b=5381;
  for(let i=0;i<s.length;i++) {
    a=Math.imul(a^s.charCodeAt(i),16777619);
    b=Math.imul(b,33)^s.charCodeAt(i);
  }
  return (a>>>0).toString(16).padStart(8,"0")+(b>>>0).toString(16).padStart(8,"0");
}

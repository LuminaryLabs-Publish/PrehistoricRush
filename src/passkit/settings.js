import {accepted} from './selection.js';
export const flags=new Float32Array(126);
const args=new URLSearchParams(globalThis.location?.search||'');
if((args.get('view')==='tour'||args.get('view')==='full'||/game\.html$/.test(globalThis.location?.pathname||'')&&!args.has('view'))&&args.get('passes')!=='off')for(const i of accepted)flags[i]=1;
export const solo=new Float32Array(126);
export function selectMode(query){
  flags.fill(0);
  if(query.get('passes')!=='off')for(const i of accepted)flags[i]=1;
  solo.fill(0);
  if(!query.has('online')&&!query.has('room'))solo.set(flags);
}
if(!args.has('online')&&!args.has('room'))solo.set(flags);

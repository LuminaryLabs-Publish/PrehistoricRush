// Generic, deterministic state reducers; the host retains game-state and effect ownership.
export const domains = ["progression","world-depth","gameplay-depth","living-systems","replayability","player-identity","presentation","narrative","discovery","longevity"];
const clone = x => structuredClone(x);
const own = (o,k) => Object.hasOwn(o,k);
const safeId = x => typeof x === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/.test(x) && !["constructor","prototype","__proto__"].includes(x);
const finite = (x,lo=0,hi=1e6) => typeof x==="number" && Number.isFinite(x) && x>=lo && x<=hi;
const unique = (a,k) => a.includes(k) ? a : [...a,k];
const add = (o,k,n) => { o[k] = Math.min(1e9,(own(o,k)?o[k]:0)+n); };
const required = (o,k) => own(o,k) ? o[k] : undefined;
const check = (condition,message) => { if(!condition) throw new Error(message); };
export const initialState = () => ({schema:1,revision:0,lastEvent:null,profileId:null,recentEvents:[],
  progression:{points:{},unlocks:[]}, "world-depth":{visited:[],secrets:[]},
  "gameplay-depth":{resources:{},choices:{},combos:{}}, "living-systems":{conditions:{},events:[]},
  replayability:{runs:0,variants:[],best:{}}, "player-identity":{achievements:[],cosmetics:[],reputation:{}},
  presentation:{cues:[]}, narrative:{flags:{},history:[]}, discovery:{learned:[],hints:[]},
  longevity:{objectives:{},completed:[]}});

const schemas = {
  progression:["amount","threshold","unlock"],
  "world-depth":["secret"],
  "gameplay-depth":["cost","gain","resource","choice"],
  "living-systems":["delta","condition","trigger"],
  replayability:["variant","score"],
  "player-identity":["achievement","cosmetic","reputation"],
  presentation:["cue","caption"],
  narrative:["flag","value","requiresUnlock"],
  discovery:["hint","requiresVisit","requiresUnlock"],
  longevity:["target","amount","requiresUnlock"]
};
export function validateProfile(profile) {
  check(profile && safeId(profile.id) && typeof profile.intent==="string" && profile.intent.trim(),"Invalid game intent");
  check(Array.isArray(profile.protected) && profile.protected.every(x=>typeof x==="string"),"Protected behavior is required");
  check(profile.rules && typeof profile.rules==="object" && !Array.isArray(profile.rules),"Rules required");
  for(const [domain,rules] of Object.entries(profile.rules)) {
    check(domains.includes(domain) && Array.isArray(rules) && rules.length<=128,"Unknown domain or rule budget exceeded");
    const keys=new Set();
    for(const r of rules) {
      check(r && safeId(r.action) && safeId(r.key) && !keys.has(r.action+":"+r.key),"Invalid/duplicate rule");
      keys.add(r.action+":"+r.key);
      check(Object.keys(r).every(k=>["action","key",...schemas[domain]].includes(k)),"Unknown rule property");
      for(const k of ["amount","threshold","cost","gain","score","target"]) if(own(r,k)) check(finite(r[k],k==="target"?1:0),"Invalid numeric rule");
      for(const k of ["delta","reputation"]) if(own(r,k)) check(finite(r[k],-1e6,1e6),"Invalid signed rule");
      for(const k of ["unlock","resource","choice","condition","trigger","variant","achievement","cosmetic","cue","flag","requiresUnlock","requiresVisit"]) if(own(r,k)) check(safeId(r[k]),"Invalid rule identifier");
      for(const k of ["caption","hint"]) if(own(r,k)) check(typeof r[k]==="string" && r[k].length<=240,"Invalid cue text");
      if(own(r,"secret")) check(typeof r.secret==="boolean","Invalid secret");
      if(own(r,"value")) check(typeof r.value==="boolean"||safeId(r.value),"Invalid narrative value");
      if(domain==="gameplay-depth") check(safeId(r.resource),"Resource required");
      if(domain==="presentation") check(safeId(r.cue)&&typeof r.caption==="string"&&r.caption.trim(),"Accessible cue and caption required");
    }
  }
  return profile;
}
export function analyze(profile, observations={}) {
  validateProfile(profile);
  return domains.map(domain=>{
    const rules=profile.rules[domain]??[];
    const observation=observations[domain];
    return {domain,status:rules.length?"configured":"not-applicable-or-unconfigured",
      evidence:typeof observation==="string"?observation:null,
      next:rules.length?"Test a real player choice and failure/recovery":"Decide applicability from game intent, not feature count"};
  });
}
function eligible(r,s){return !r.requiresUnlock || s.progression.unlocks.includes(r.requiresUnlock)}
function update(domain,s,r,e) {
  const d=s[domain],k=r.key;
  if(!eligible(r,s))return;
  switch(domain){
    case "progression":
      add(d.points,k,r.amount??1);
      if(r.unlock && d.points[k]>=(r.threshold??1))d.unlocks=unique(d.unlocks,r.unlock);
      break;
    case "world-depth":
      d.visited=unique(d.visited,k);if(r.secret)d.secrets=unique(d.secrets,k);break;
    case "gameplay-depth":{
      const balance=required(d.resources,r.resource)??0;
      check(balance>=(r.cost??0),"Insufficient resource: "+r.resource);
      d.resources[r.resource]=Math.min(1e9,balance-(r.cost??0)+(r.gain??0));
      if(r.choice)d.choices[k]=r.choice;add(d.combos,k,1);break;}
    case "living-systems":
      d.conditions[r.condition??k]=Math.max(-1e6,Math.min(1e6,(required(d.conditions,r.condition??k)??0)+(r.delta??1)));
      if(r.trigger)d.events=unique(d.events,r.trigger);break;
    case "replayability":
      d.runs++;if(r.variant)d.variants=unique(d.variants,r.variant);
      if(own(r,"score"))d.best[k]=Math.max(required(d.best,k)??0,r.score);break;
    case "player-identity":
      if(r.achievement)d.achievements=unique(d.achievements,r.achievement);
      if(r.cosmetic)d.cosmetics=unique(d.cosmetics,r.cosmetic);
      if(own(r,"reputation"))d.reputation[k]=Math.max(-1e6,Math.min(1e6,(required(d.reputation,k)??0)+r.reputation));break;
    case "presentation":d.cues.push({id:r.cue,caption:r.caption,event:e.id});break;
    case "narrative":
      d.flags[r.flag??k]=r.value??true;
      d.history.push({event:e.id,key:k,value:r.value??true});if(d.history.length>256)d.history.shift();break;
    case "discovery":
      if(!r.requiresVisit||s["world-depth"].visited.includes(r.requiresVisit)){
        d.learned=unique(d.learned,k);if(r.hint)d.hints=unique(d.hints,r.hint);
      }break;
    case "longevity":
      add(d.objectives,k,r.amount??1);if(d.objectives[k]>=(r.target??1))d.completed=unique(d.completed,k);break;
  }
}
const op = (id,inputs,outputs,execute) => ({id,version:"1",pure:true,fingerprint:"game-depth/0.0.1/"+id,inputs,outputs,execute});
const common={profile:"object",state:"object",event:"object"};
export const operations=[
  op("depth.analyze",{profile:"object",observations:"object"},{report:"array"},({profile,observations})=>({report:analyze(profile,observations)})),
  op("depth.begin",common,{state:"object"},({profile,state,event})=>{
    validateProfile(profile);
    check(state?.schema===1 && Number.isSafeInteger(state.revision) && state.revision>=0 &&
      Array.isArray(state.recentEvents) && state.recentEvents.length<=256 &&
      domains.every(d=>state[d] && typeof state[d]==="object"),"Invalid state envelope");
    check(state.profileId===null||state.profileId===profile.id,"State belongs to a different profile");
    check(safeId(event?.id) && safeId(event?.action) && Number.isSafeInteger(event.ordinal) && event.ordinal===state.revision+1,"Duplicate, stale or out-of-order event");
    check(!state.recentEvents.includes(event.id),"Duplicate event identity");
    check(Object.values(profile.rules).some(rs=>rs.some(r=>r.action===event.action)),"Unsupported action");
    const s=clone(state);s.profileId=profile.id;s.presentation.cues=[];return {state:s};
  }),
  ...domains.map(domain=>op("depth."+domain,common,{state:"object"},({profile,state,event})=>{
    const s=clone(state);for(const r of profile.rules[domain]??[])if(r.action===event.action)update(domain,s,r,event);return {state:s};
  })),
  op("depth.commit",common,{state:"object"},({state,event})=>{
    const s=clone(state);s.revision=event.ordinal;s.lastEvent=event.id;
    s.recentEvents=[...s.recentEvents,event.id].slice(-256);return {state:s};
  })
];

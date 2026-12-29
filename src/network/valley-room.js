import {project} from '../shared/project.js';
import {valleyPace} from "../domains/prehistoric-rush/valley-rules.js";
import {trailFor} from "../domains/prehistoric-rush/trail.js";
import * as M from "./monarch.js";
import {ballot,majority,checksum} from "./consensus.js";
import {openDirectory} from "./peer-rooms.js";
import {createReplica} from "./race-replica.js";
import {listRacerProfiles} from "../racers/racer-catalog.js";

const species=listRacerProfiles({playableOnly:true}).map(p=>p.id);
const now=()=>performance.now();
const valid=rows=>Array.isArray(rows)&&rows.length>0&&rows.length<=project.room.capacity&&
  rows.every(m=>/^pr4-[a-f0-9]{24}$/.test(m?.id)&&species.includes(m.racer))&&
  new Set(rows.map(m=>m.id)).size===rows.length&&new Set(rows.map(m=>m.racer)).size===rows.length;

// Discovery, binding and results use the same rules. Two clients on the
// same road with different warning times must never share a race.
const rulesRevision=project.room.rulesRevision;
// A peer must run the same authored rules, even when its course seed matches.
const simulation=checksum([project.room.tickRate,project.room.checkpointTicks,project.race.countdown,
  project.race.effects,project.roster.profiles,project.flow,project.drivers,project.contacts,project.hazards,project.authority]);
export function roomContract(recipe,trail=trailFor(recipe.seed,recipe.runtime.goalDistance)){
  if(trail.world!==recipe.id||trail.seed!==recipe.seed||trail.goal!==recipe.runtime.goalDistance||
    !Array.isArray(trail.events)||!trail.events.length)throw Error("Invalid event schedule");
  const schedule=checksum([trail.gates,trail.events]);
  const fingerprint=checksum([rulesRevision,"stride-2",recipe.id,recipe.seed,recipe.revision,trail.goal,
    recipe.route,recipe.courseRise,project.world.regions[recipe.id]?.surveyId,trail.kind,schedule,valleyPace,species,simulation]);
  return Object.freeze({rulesRevision,schedule,fingerprint});
}

export function lockRoomTrail(recipe,trail,expected){
  if(roomContract(recipe,trail).fingerprint!==expected)throw Error("Room and local event schedules differ");
  for(const set of [trail.events,trail.gates]){
    for(const item of set)Object.freeze(item);
    Object.freeze(set);
  }
  Object.freeze(trail);
}

export async function joinValley(preference,status,recipe){
  const {schedule,fingerprint}=roomContract(recipe);
  const bus=await openDirectory(status,recipe.id+"-"+fingerprint);
  const {id}=bus;
  let session=M.createSessionRecord({localPeerId:id}),authority;
  let leader=null,term=0,roster=[],round=0,rotation=0,phase="discovering",replica=null;
  let game,engine,loaded=false,willing=false,match="",election=null;
  let joinResolve,joinReject,joinTimer,heartbeat=0,sampled=0,deadline=0;
  let opening=false,notice="",readyAt=0,joinSent=0;
  let assembly=null,requestedStart=null,parkedElection=null;
  const restoring=new Set();
  let nextRepair=0,repairUntil=0;
  // Reliable ordering applies within one data channel only. Other players can
  // already have voted for the grid while this tab is draining the previous round.
  const nextGrid=new Map();
  const nextTerm=[];
  const nextMatch=()=>match.split(":")[0]+":"+(round+1);
  const votes=new Set(),live=new Map(),absent=new Set(),ready=new Map();
  const self=()=>roster.find(m=>m.id===id);
  const member=p=>roster.some(m=>m.id===p);
  const others=()=>roster.filter(m=>m.id!==id);
  const linked=p=>p===id || !!bus.links.get(p)?.open;
  const online=p=>p===id||linked(p)&&now()-(live.get(p)??0)<8500;
  const active=p=>online(p)&&!absent.has(p);
  const send=(who,msg)=>bus.send(who,{...msg,term,match});
  function broadcast(msg){
    const packet={...msg,term,match};
    for(const m of roster)if(m.id!==id)bus.send(m.id,packet);
  }
  function transition(phase,patch){session=M.transitionSession(session,phase,patch);}
  function setAuthority(){
    authority=M.createAuthorityRecord();
    for(const m of roster)authority=M.assignAuthority(authority,{peerId:m.id,role:m.id===leader?"host":"client",
      stateKeys:["input/"+m.racer,...(m.id===leader?["frame-order"]:[])]});
  }
  function remember(){
    bus.save({racer:self()?.racer,round,leader,match});
  }
  function wire(){
    const at=roster.findIndex(m=>m.id===id);
    roster.forEach((m,i)=>{if(i<at&&!linked(m.id))bus.connect(m.id);});
  }
  function mesh(){let count=0;for(const m of roster)if(m.id!==id&&linked(m.id))count++;return count;}
  function offer(who){return member(who)||phase==="lobby"&&roster.length<project.room.capacity;}
  function lobby(){
    if(id!==leader)return;
    setAuthority();wire();
    broadcast({type:"lobby",fingerprint,roster,round,rotation,phase,
      ready:roster.map(m=>[m.id,ready.get(m.id)||null])});
  }
  function acceptLocal(){
    if(!joinResolve)return;
    if(self()?.racer!==preference)notice="Your pick was taken. You have "+self().racer.replaceAll("-"," ")+". Ready up to join.";
    clearTimeout(joinTimer);
    if(session.phase==="waiting")transition("connecting");
    transition("syncing",{sessionId:match,peers:Object.fromEntries(roster.map(m=>[m.id,m.racer]))});
    remember();joinResolve(api);joinResolve=null;
  }
  function joinRequest(){
    joinSent=now();bus.send(leader,{type:"enter",fingerprint,racer:bus.saved?.racer||preference});
  }
  async function discover(index){
    if(opening)return;
    opening=true;
    try {
      leader=await bus.find(index,offer);
      if(leader===id){
        term=1;round=1;phase="lobby";rotation=Math.floor(Math.random()*project.room.capacity);
        match=id+"-"+Date.now().toString(36)+"-"+fingerprint;
        roster=[{id,racer:bus.saved?.racer||preference}];
        if(!species.includes(roster[0].racer))roster[0].racer=preference;
        if(session.phase==="idle"){transition("creating");transition("waiting");}setAuthority();acceptLocal();
      }else{
        if(session.phase==="idle")transition("connecting");
        if(linked(leader))joinRequest();
      }
    }catch(e){joinReject(e);}
    finally{opening=false;}
  }
  function start(resume=false){
    if(!loaded){requestedStart={resume};return;}
    if(!resume)restoring.clear();
    phase="race";requestedStart=null;willing=false;votes.clear();ready.clear();
    absent.clear();parkedElection=null;nextTerm.length=0;setAuthority();remember();
    replica=createReplica({members:roster,id,match,rotation,game,engine,send,broadcast});
    replica.start(resume);
    for(const [who,vote] of nextGrid)receive(who,vote);
    nextGrid.clear();
    sampled=0;deadline=now()+120;
  }
  function localReady(){
    return {loaded,yes:willing,mesh:mesh(),layout:checksum(roster)};
  }
  function requestReady(){
    if(phase==="results"){votes.add(id);broadcast({type:"again",hash:replica.hash});return;}
    if(phase!=="lobby"||!loaded)return;
    willing=!willing;readyAt=0;advertise();
  }
  function advertise(){
    if(phase!=="lobby")return;
    const info=localReady();
    if(leader===id){ready.set(id,info);lobby();}
    else send(leader,{type:"ready",info});
  }
  function countReady() {
    const layout=checksum(roster);
    return roster.filter(m=>{const r=ready.get(m.id);return r?.loaded&&r.yes&&r.mesh===roster.length-1&&r.layout===layout;}).length;
  }
  function leaveLobby(who) {
    if(phase!=="lobby"||id!==leader)return;
    roster=roster.filter(m=>m.id!==who);ready.delete(who);readyAt=0;lobby();
  }
  function beginElection(){
    if(election||!replica||phase==="lobby")return;
    election=parkedElection??{ballot:ballot(roster.map(m=>m.id)),candidate:null,term:term+1};
    parkedElection=null;election.at=now();
    if(session.phase==="ready")transition("connection-lost");
  }
  function electionTick(){
    if(!election)return;
    if(!election.candidate&&now()-election.at>650){
      const m=roster.find(m=>m.id!==leader&&active(m.id));
      if(!m)return;
      election.candidate=m.id;election.ballot.vote(id,m.id);
    }
    if(election.candidate && (!election.sent||now()-election.sent>360)){
      election.sent=now();broadcast({type:"elect",next:election.term,candidate:election.candidate});
    }
    const result=election.ballot.result;
    if(!result||!election.candidate)return;
    // All voters send directly. Relay our last ballot once more before switching terms.
    broadcast({type:"elect",next:election.term,candidate:election.candidate});
    if(leader===id)bus.unpublish();
    leader=result.value;term=election.term;election=null;
    if(session.phase==="connection-lost"){transition("connecting");transition("syncing");transition("ready");}
    setAuthority();remember();replica.migrate();deadline=now()+500;
    // A peer that won its local ballot first may already be at the next
    // checkpoint. Replay only messages for the term we independently elected.
    for(const [who,msg] of nextTerm.splice(0))receive(who,msg);
    if(leader===id)bus.retryDirectory();
    else send(leader,{type:"history",from:replica.confirmed});
  }
  function receive(who,msg){
    if(msg.type==="linked"){
      live.set(who,now());
      if(restoring.delete(who)&&replica&&!replica.joining)
        send(who,{type:"caught",t:replica.confirmed});
      if(!self()&&who===leader)joinRequest();
      if(member(who)&&phase==="lobby")advertise();
      return;
    }
    if(msg.type==="gone"){
      if(!member(who))return;
      live.delete(who);absent.add(who);replica?.forget(who);
      if(phase==="lobby"){
        if(who===leader){notice="Room closed. Finding a new room…";bus.clear();setTimeout(()=>location.reload(),900);}
        else leaveLobby(who);
      }else if(who===leader)beginElection();
      return;
    }
    live.set(who,now());
    if(msg.type==="enter"&&id===leader){
      if(msg.fingerprint!==fingerprint||!offer(who)){send(who,{type:"full"});return;}
      if(!member(who)){
        const used=new Set(roster.map(m=>m.racer));
        const racer=species.includes(msg.racer)&&!used.has(msg.racer)?msg.racer:species.find(r=>!used.has(r));
        roster=[...roster,{id:who,racer}];readyAt=0;
      }
      if(phase==="lobby")lobby();
      else {
        absent.add(who);replica?.forget(who);
        send(who,{type:"resume",fingerprint,roster,round,rotation,phase});
      }
      return;
    }
    if(!self()&&who===leader&&(msg.type==="full"||((msg.type==="lobby"||msg.type==="resume")&&msg.fingerprint!==fingerprint))){
      bus.links.get(who)?.close();leader=null;discover(bus.index+1);return;
    }
    if((msg.type==="lobby"||msg.type==="resume")&&who===leader&&msg.fingerprint===fingerprint&&valid(msg.roster)&&msg.roster.some(m=>m.id===id)&&msg.roster.some(m=>m.id===who)){
      if(phase!=="discovering"&&phase!=="lobby")return;
      if(self()&&msg.roster.find(m=>m.id===id).racer!==self().racer)return;
      ({roster,term,match,round,rotation}=msg);
      phase="lobby";wire();setAuthority();
      for(const [k,v] of msg.ready||[])ready.set(k,v);
      acceptLocal();
      if(msg.type==="resume"){
        // The returning seat can precede every other peer in roster order.
        // Keep missing direct links pending even after a quorum has caught up.
        repairUntil=now()+90000;
        for(const m of others())if(!linked(m.id)){
          restoring.add(m.id);bus.connect(m.id);
        }
        phase="race";start(true);
      }
      return;
    }
    if(!member(who))return;
    if(msg.term!==term){
      if(replica&&msg.match===match&&msg.term===term+1&&nextTerm.length<256&&
         (msg.type==="vote"||msg.type==="frame"))nextTerm.push([who,msg]);
      return;
    }
    if(msg.match!==match){
      if(replica?.done&&msg.match===nextMatch()&&msg.type==="vote"&&msg.t===0&&msg.attempt===0){
        nextGrid.set(who,msg);
      }
      return;
    }
    // A local timeout is only a suspicion. On an intact channel, resume
    // the committed term when its coordinator speaks again. Retain the ballot
    // so another pause cannot grant a second vote in the same election.
    if(election&&who===leader&&linked(who)&&!absent.has(who)&&!election.ballot.result&&
       ["beat","frame","vote"].includes(msg.type)){
      parkedElection=election;election=null;
      if(session.phase==="connection-lost"){transition("connecting");transition("syncing");transition("ready");}
      send(leader,{type:"history",from:replica.confirmed});
      broadcast({type:"catchup"});
    }
    if(msg.type==="beat")return;
    if(msg.type==="elect"&&msg.next===term+1&&member(msg.candidate)&&msg.candidate!==leader){
      if(!online(leader))beginElection();
      const proposal=election??parkedElection;
      proposal?.ballot.vote(who,msg.candidate);
      if(parkedElection?.ballot.result)beginElection();
      return;
    }
    if(msg.type==="ready"&&id===leader&&phase==="lobby"){ready.set(who,msg.info);return;}
    if(msg.type==="go"&&who===leader&&phase==="lobby"&&msg.layout===checksum(roster)&&loaded&&willing){start();return;}
    if(!replica&&phase==="lobby"&&msg.type==="vote"&&msg.t===0&&msg.attempt===0){
      nextGrid.set(who,msg);return;
    }
    // Keep the prior term's ballots while the channel is only delayed.
    if(!replica||(election&&(!linked(leader)||absent.has(leader))))return;
    if(msg.type==="caught"){absent.delete(who);return;}
    if(msg.type==="again"&&replica.done&&msg.hash===replica.hash){votes.add(who);return;}
    if(msg.type==="rematch"&&who===leader&&replica.done&&votes.has(id)){
      if(!valid(msg.members)||msg.members.length<majority(roster.length)||!msg.members.every(m=>roster.some(old=>m.id===old.id&&m.racer===old.racer)))return;
      assembly=msg.members;return;
    }
    replica.receive(who,msg,leader);
  }
  function restart(members){
    roster=members;rotation=(rotation+1)%12;match=nextMatch();round++;
    assembly=null;start();
    if(id!==leader)send(leader,{type:"history",from:0});
  }
  function pump(){
    if(!bus.open)return;
    bus.drain(receive);
    const time=now();
    if(!self()){
      // Directory discovery can succeed while the first data channel fails.
      // Reuse the same leader, seat and admission deadline. The bus deduplicates
      // an in-progress negotiation and the roster still needs its usual votes.
      if(!opening&&leader&&leader!==id&&time-joinSent>1500){
        if(linked(leader))joinRequest();
        else {joinSent=time;bus.connect(leader);}
      }
      return;
    }
    if(restoring.size&&time>=nextRepair){
      nextRepair=time+2000;
      if(time>repairUntil)restoring.clear();
      else for(const who of restoring)if(member(who)&&!linked(who))bus.connect(who);
    }
    if(time-heartbeat>550){
      heartbeat=time;
      if(phase==="lobby"){wire();advertise();}
      else{
        broadcast({type:"beat"});
        if(replica&&replica.blocked)for(const m of others())replica.heartbeat(m.id);
        if(!online(leader)&&leader!==id&&time-(live.get(leader)||0)>8500)beginElection();
      }
    }
    if(phase==="lobby"&&leader===id){
      if(countReady()===roster.length&&others().every(m=>linked(m.id))){
        if(!readyAt)readyAt=time;
        if(time-readyAt>1100){broadcast({type:"go",layout:checksum(roster)});start();}
      }else readyAt=0;
    }
    if(!replica)return;
    if(election){electionTick();return;}
    replica.maintenance(leader);
    if(replica.done) {
      phase="results";
      if(votes.has(id)&&time-sampled>380){
        sampled=time;broadcast({type:"again",hash:replica.hash});
      }
      if(id===leader&&votes.has(id)&&!assembly) {
        const next=roster.filter(m=>active(m.id));
        if(next.length>=majority(roster.length)&&next.every(m=>votes.has(m.id))){
          broadcast({type:"rematch",members:next});assembly=next;
        }
      }
      if(assembly&&assembly.every(m=>votes.has(m.id)))restart(assembly);
      return;
    }
    if(time-sampled>=40){sampled=time;replica.sample(leader);}
    if(id===leader){
      if(replica.blocked){deadline=Math.max(deadline,time);return;}
      for(let i=0;i<4&&deadline<=time;i++){
        if(!replica.produce(active))break;
        deadline=Math.max(time-150,deadline+50);
      }
    }
  }
  function report(){
    return {id,course:recipe.id,seed:recipe.seed,rulesRevision,schedule,fingerprint,room:bus.index+1,leader,term,match,rotation,round,phase,session:session.phase,roster,mesh:mesh(),
      loaded,notice,willing,ready:countReady(),readyIds:roster.filter(m=>ready.get(m.id)?.yes).map(m=>m.id),online:roster.filter(m=>active(m.id)).length,
      again:votes.size,rematch:votes.has(id),election:election?.ballot.best??null,
      transport:"PeerJS",host:authority?.hostPeerId,...replica?.report()};
  }
  const api={report,get racer(){return self()?.racer;},prediction:()=>replica?.prediction(),
    ready:requestReady,bind(g,e){
      lockRoomTrail(recipe,g.field.trail,fingerprint);
      game=g;engine=e;loaded=true;transition("ready");
      if(requestedStart)start(requestedStart.resume);else advertise();
    },disconnect(){clearInterval(interval);clearTimeout(joinTimer);bus.clear();bus.close();},
    leave(){api.disconnect();location.href="./menu.html";}};
  const admitted=new Promise((ok,no)=>{joinResolve=ok;joinReject=no;});
  joinTimer=setTimeout(()=>joinReject(Error("Unable to join a room. Retry or play solo.")),35000);
  const interval=setInterval(pump,12);
  addEventListener("pagehide",()=>clearInterval(interval),{once:true});
  discover(bus.saved?.index||0);
  try{return await admitted;}
  catch(e){clearInterval(interval);bus.close();throw e;}
}

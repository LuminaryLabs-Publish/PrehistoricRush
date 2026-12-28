import {project,policies} from '../shared/project.js';
import * as M from "./monarch.js";
import {ballot,checksum,majority} from "./consensus.js";

const STRIDE=project.room.checkpointTicks,DT=1/project.room.tickRate;
const clean=i=>({steer:Math.sign(Number(i?.steer)||0),boost:!!i?.boost,jump:!!i?.jump,ability:!!i?.ability});
const compact=i=>(i.steer+1)|(i.boost?4:0)|(i.jump?8:0)|(i.ability?16:0);
const unpack=n=>({steer:(n&3)-1,boost:!!(n&4),jump:!!(n&8),ability:!!(n&16)});

// Fixed 20 Hz race. The current coordinator orders inputs. It has no special vote.
// No speculative block is allowed to cross the following checkpoint.
export function createReplica({members,id,match,rotation,game,engine,send,broadcast,now=()=>performance.now()}) {
  const ids=members.map(m=>m.id), seats=members.map(m=>m.racer);
  const field=game.field;
  // Bind the ballots to the actual schedule in this scene, including during
  // recovery. Never accept a snapshot whose events belong to another course.
  const schedule=checksum([field.trail.gates,field.trail.events]);
  const roster=checksum({match,rotation,members,schedule}), required=majority(ids.length);
  let sync=M.createTickSyncRecord({tickRate:project.room.tickRate});
  let inputs=M.createReplicationRecord(),frames=M.createReplicationRecord(),snapshots=M.createReplicationRecord();
  const farVotes=new Map();
  const controls=new Map(),incoming=new Map(),voting=new Map(),snap=new Map(),history=new Map();
  const stats={commits:0,corrections:0,stale:0,replays:0,received:0,takeovers:0,split:0};
  let step=0,confirmed=0,hash="",pending=null,done=false,joining=false,seq=0,attempt=0;
  let lastRequest=-Infinity,lastPing=-Infinity,readyAt=0,base,roundInputs=[],splitAt=0;
  let controlsSeen=new Set(),latestActors=[],confirmedVote=null,lastVote=null,latestInputs=[];
  const signature=(tick,state)=>checksum([roster,tick,state]);
  function start(resume=false) {
    field.setGrid(rotation);game.start();
    joining=resume;
    base=field.checkpoint();
    hash=signature(0,base);snap.set(0,{state:base,hash});
    if(resume)broadcast({type:"catchup"});
    else voteAt(0);
  }
  function book(t,a) {
    const k=t+"/"+a;
    if(!voting.has(k))voting.set(k,ballot(ids));
    return voting.get(k);
  }
  function voteAt(t) {
    const state=field.checkpoint(), digest=signature(t,state);
    pending={t,digest,since:now()};splitAt=0;
    snap.set(t,{state,hash:digest});
    lastVote={type:"vote",t,digest,attempt};
    book(t,attempt).vote(id,digest);
    broadcast(lastVote);
    settle();
  }
  function commit(t,digest,state,repair) {
    if(repair) {
      game.reconcile(state);
      stats.corrections++;
    }
    hash=digest;step=confirmed=t;base=state;
    snap.set(t,{hash,state});
    stats.commits++;
    confirmedVote=lastVote;
    lastVote={type:"vote",t,digest,attempt};
    done=field.complete;
    if(joining) {
      farVotes.clear();joining=false;
      broadcast({type:"caught",t});
    }
    pending=null;attempt=0;roundInputs=[];splitAt=0;
    for(const [k] of voting)if(+k.split("/")[0]<t)voting.delete(k);
    for(const [k] of snap)if(k<t-STRIDE*3)snap.delete(k);
    for(const [k] of incoming)if(k<=t)incoming.delete(k);
    for(const [k] of history)if(k<t-STRIDE*3)history.delete(k);
  }
  function ask(t,result) {
    if(now()-lastRequest<200)return;
    lastRequest=now();
    for(const who of result.peers)if(who!==id)send(who,{type:"request",t,digest:result.value});
  }
  function settle() {
    if(!pending)return;
    const {t,digest}=pending,b=book(t,attempt);
    const action=policies.authority.reconcile(!!b.result,b.result?.value===digest,b.count===ids.length);
    if(action==='commit'&&b.result?.value===digest)commit(t,digest,snap.get(t).state,false);
    else if(action==='request'&&b.result)ask(t,b.result);
    else if(action==='split'&&!splitAt){
      splitAt=now();stats.split++;
    }
  }
  function advance(data) {
    const map={};
    for(const [i,n] of data.entries())if(n!==null)map[seats[i]]=unpack(n);
    game.tick(DT,DT,map);
    engine.tick(DT);
    step++;
    latestActors=Object.keys(map);
    latestInputs=data;
  }
  function drain() {
    while(!joining&&!pending&&!done&&incoming.has(step+1)){
      const f=incoming.get(step+1);incoming.delete(step+1);
      const accepted=M.acceptInputEnvelope(frames,f);
      frames=accepted.record;
      if(!accepted.accepted){stats.stale++;break;}
      roundInputs.push(f.input);
      history.set(f.tick,f);
      advance(f.input);
      if(step%STRIDE===0)voteAt(step);
    }
  }
  function replay(n){
    if(!pending||n!==attempt+1||book(pending.t,attempt).result)return;
    attempt=n;stats.replays++;
    game.reconcile(base);step=confirmed;
    for(const row of roundInputs)advance(row);
    voteAt(step);
  }
  function receive(who,msg,leader) {
    if(!ids.includes(who))return;
    const {type,t,digest}=msg;
    if(type==="input"&&id===leader){
      const f=msg.frame;
      if(f?.peerId!==who || !Number.isSafeInteger(f.tick)||Math.abs(f.tick-step)>80 || !Number.isSafeInteger(f.sequence)||f.sequence<0)return;
      const check=M.acceptInputEnvelope(inputs,f);
      inputs=check.record;
      if(!check.accepted){stats.stale++;return;}
      const prev=controls.get(who),value=clean(f.input);
      value.jump||=!!prev?.jump;value.ability||=!!prev?.ability;
      controls.set(who,value);controlsSeen.add(who);stats.received++;
    }else if(type==="frame"&&who===leader){
      const f=msg.frame;
      if(!f||f.peerId!==leader||!Number.isSafeInteger(f.tick)||f.sequence!==f.tick||f.tick<=step||(!joining&&f.tick>step+160)||
        !Array.isArray(f.input)||f.input.length!==members.length || f.input.some(n=>n!==null&&(!Number.isInteger(n)||n<0||n>30||(n&3)>2)))return;
      if(!incoming.has(f.tick))incoming.set(f.tick,f);
      if(incoming.size>180)incoming.delete(Math.min(...incoming.keys()));
      drain();
    }else if(type==="vote"){
      if(!Number.isSafeInteger(t)||t<confirmed||t%STRIDE||t>100000||!Number.isInteger(msg.attempt)||msg.attempt<0||msg.attempt>32||!/^[0-9a-f]{16}$/.test(digest))return;
      // A suspended client may have missed both retained history and its
      // ballot window. An individual, including the coordinator, cannot
      // force a jump. Require seven independent matching senders at twelve.
      if(!joining&&t>step+STRIDE*4){
        const key=t+"/"+msg.attempt;
        if(!farVotes.has(key)){
          if(farVotes.size>=8)farVotes.delete(farVotes.keys().next().value);
          farVotes.set(key,ballot(ids));
        }
        const group=farVotes.get(key);group.vote(who,digest);
        if(!group.result)return;
        joining=true;voting.clear();
        // The next block's votes can arrive before this block's seventh.
        // Preserve each sender's one ballot in that bounded replay window.
        // Dropping them strands the late seat if the pack already moved on.
        for(const [slot,votes] of farVotes){
          const at=Number(slot.split("/")[0]);
          if(at>=t&&at<=t+STRIDE*4)voting.set(slot,votes);
        }
        pending=null;incoming.clear();readyAt=now();lastRequest=-Infinity;
        frames=M.createReplicationRecord();
      }
      const b=book(t,msg.attempt);b.vote(who,digest);
      if(joining && b.result && (!pending||t>=pending.t)){
        pending={t,digest:null,since:now()};attempt=msg.attempt;
      }
      settle();drain();
    }else if(type==="request"){
      const saved=snap.get(t);
      if(saved?.hash===digest)send(who,{type:"snapshot",frame:M.createSnapshotEnvelope({sequence:t,tick:t,state:saved.state,hash:digest})});
    }else if(type==="snapshot"&&pending) {
      const result=book(pending.t,attempt).result,f=msg.frame;
      if(!result||!result.peers.includes(who)||f?.tick!==pending.t||f.sequence!==f.tick||f.hash!==result.value||
        signature(f.tick,f.state)!==result.value)return;
      const accepted=M.acceptSnapshotEnvelope(snapshots,f);
      if(!accepted.accepted)return;
      snapshots=accepted.record;
      commit(f.tick,f.hash,f.state,true);
      send(leader,{type:"history",from:f.tick});drain();
    }else if(type==="catchup"){
      if(lastVote)send(who,lastVote);
    }else if(type==="history"&&leader===id){
      for(const [k,f] of history)if(k>msg.from)send(who,{type:"frame",frame:f});
    }else if(type==="retry"&&who===leader&&pending?.t===t){
      replay(msg.attempt);
    }else if(type==="ping"&&leader===id){
      send(who,{type:"pong",sent:msg.sent,at:now(),tick:step});
    }else if(type==="pong"&&who===leader&&Number.isFinite(msg.sent)&&msg.sent<=now()&&Number.isFinite(msg.at)&&Number.isSafeInteger(msg.tick)&&msg.tick>=0){
      sync=M.addTimingSample(sync,{localSendMs:msg.sent,remoteReceiveMs:msg.at,remoteSendMs:msg.at,localReceiveMs:now(),localTick:step,remoteTick:msg.tick});
    }
  }
  function sample(leader) {
    if(joining||done)return;
    const local=game.readInput();
    const frame=M.createInputEnvelope({peerId:id,sequence:++seq,tick:step,input:clean(local)});
    const m={type:"input",frame};
    if(leader===id)receive(id,m,leader);else send(leader,m);
    local.jump=local.ability=false;
    if(leader!==id && now()-lastPing>1000){
      lastPing=now();send(leader,{type:"ping",sent:lastPing});
    }
  }
  function produce(active) {
    if(pending||done||joining)return false;
    const packed=ids.map(who=>{
      if(!active(who))return null;
      const val=controls.get(who)||clean({});
      const n=compact(val);
      val.jump=val.ability=false;
      return n;
    });
    for(const [i,x] of packed.entries())if(x===null && latestInputs[i]!=null)stats.takeovers++;
    const frame=M.createInputEnvelope({peerId:id,tick:step+1,sequence:step+1,input:packed});
    const msg={type:"frame",frame};
    broadcast(msg);receive(id,msg,id);
    return true;
  }
  function maintenance(leader) {
    if(joining&&now()-readyAt>700){readyAt=now();broadcast({type:"catchup"});}
    if(pending) {
      settle();
      if(pending&&splitAt&&id===leader&&now()-splitAt>project.authority.settings.retryMs&&attempt<project.authority.settings.maxRetries){
        broadcast({type:"retry",t:pending.t,attempt:attempt+1});replay(attempt+1);
      }
    }
    drain();
  }
  function heartbeat(who) {
    // Peers can still be on the previous ballot after an election. Repeat our
    // own previous vote as well, without changing the threshold or voter ID.
    if(pending&&confirmedVote&&confirmedVote.t===confirmed&&confirmedVote.t!==pending.t&&
       now()-pending.since>300)send(who,confirmedVote);
    if(lastVote)send(who,lastVote);
  }
  function migrate(){
    // Roll all participants back to a majority checkpoint. Old-term traffic
    // cannot change this simulation after the election.
    game.reconcile(base);step=confirmed;pending=null;attempt=0;roundInputs=[];
    incoming.clear();controls.clear();voting.clear();farVotes.clear();history.clear();confirmedVote=lastVote=null;
    frames=M.createReplicationRecord();inputs=M.createReplicationRecord();
    if(!joining)voteAt(confirmed);
  }
  function forget(who) {
    controls.delete(who);delete inputs.lastInputByPeer[who];
  }
  function prediction(){
    const s=field.human.state;
    if(!step||field.countdown>0||done||joining||field.human.finish!=null)return null;
    const dt=Math.min(0.09,0.025+sync.rttMs*0.0005);
    const yaw=s.yaw+game.readInput().steer*field.human.profile.movement.turnRate*dt;
    return {x:s.x+Math.sin(yaw)*s.speed*dt,z:s.z+Math.cos(yaw)*s.speed*dt,yaw};
  }
  return {start,receive,sample,produce,maintenance,heartbeat,migrate,forget,prediction,
    get done(){return done;},get joining(){return joining;},get tick(){return step;},get confirmed(){return confirmed;},
    get hash(){return hash;},get blocked(){return pending!=null;},
    report:()=>({step,confirmed,hash,required,done,joining,pending:pending?.t??null,votes:pending?book(pending.t,attempt).best:required,
      waiting:!!pending&&now()-pending.since>850,split:!!splitAt,stats:{...stats},controlSources:controlsSeen.size,humanDrivers:latestActors.length,inputs:latestInputs,
      rtt:Math.round(sync.rttMs),mappedTick:M.remoteTickToLocalTick(sync,step)})};
}

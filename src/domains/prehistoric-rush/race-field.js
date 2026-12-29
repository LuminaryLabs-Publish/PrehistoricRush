import {project,policies} from '../../shared/project.js';
import {trailFor,gateClear,windowOpen,stepHeight} from "./trail.js";
import { valleyPace, resistance, hasAbilityTarget, resetInteractions, resolveInteractions } from "./valley-rules.js";
import { listRacerProfiles } from "../../racers/racer-catalog.js";
import { installPrehistoricRushPlayerActor } from "./player-actor-binding.js";
import { createPrehistoricRushRacerImplementation } from "./racer-implementation.js";

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const {flow,drivers}=policies;
const driving=project.drivers.settings,contact=project.contacts.settings;
const lanes=driving.lanes;
const angleDelta = (a, b) => Math.atan2(Math.sin(a-b), Math.cos(a-b));

// Use distance along the seeded polyline. Circling or strafing cannot earn finish credit.
import {difficulty,restore as refund} from '../../passkit/feedback.js';
import {solo} from '../../passkit/settings.js';
export function createRaceLine(course) {
  const samples = course.route.samples;
  const length = [0];
  const segments = samples.slice(1).map((b, i) => {
    const a = samples[i], dx = b.x-a.x, dz = b.z-a.z, span = Math.hypot(dx,dz);
    length.push(length[i]+span);
    return {x:a.x, z:a.z, tx:dx/span, tz:dz/span, span};
  });
  const limit=length[length.length-1];
  let origin = 0;
  function locate(state) {
    let near = course.route.nearest(state.x, state.z, state.routeIndex, 3);
    if(near.distance>6||Math.abs(near.index-state.routeIndex)>=3)
      near=course.route.nearest(state.x,state.z,state.routeIndex,12);
    let best;
    for (let i=Math.max(0,near.index-1); i<=Math.min(segments.length-1,near.index); i++) {
      const seg=segments[i], dx=state.x-seg.x, dz=state.z-seg.z;
      const along=clamp(dx*seg.tx+dz*seg.tz,0,seg.span);
      const err=(dx-seg.tx*along)**2+(dz-seg.tz*along)**2;
      if (!best || err<best.err) best={err, metres:length[i]+along-origin,
        side:dx*seg.tz-dz*seg.tx, tx:seg.tx, tz:seg.tz, index:i};
    }
    return best;
  }
  origin = locate(course.startingGrid).metres;
  function point(metres, side=0) {
    const at=clamp(metres+origin,0,limit);
    let lo=0, hi=segments.length;
    while(hi-lo>1) {
      const m=(lo+hi)>>1;
      if (length[m]<=at) lo=m;
      else hi=m;
    }
    const {x,z,tx,tz}=segments[lo], d=at-length[lo];
    return {x:x+tx*d+side*tz,z:z+tz*d-side*tx,yaw:Math.atan2(tx,tz),routeIndex:lo};
  }
  return {point,locate,metres:limit-origin};
}

function aim(entry, line, side) {
  const {state:s, profile, track}=entry;
  const look=clamp(s.speed*0.43,6,13);
  const target=line.point(track.metres+look,side);
  const yaw=Math.atan2(target.x-s.x,target.z-s.z);
  return clamp(angleDelta(yaw,s.yaw)*6.5/profile.movement.turnRate,-1,1);
}

// Predict gaps before committing to an adjacent lane. A trailing racer yields
// to a lane already claimed by a racer ahead. No knowledge of the player's stats.
function planRival(e, entries, line, clock, goal) {
  const {state:s,track,brain}=e;
  const remaining=goal-track.metres;
  if(Math.abs(track.side)>3.35) e.returning=true;
  if(Math.abs(track.side)<2.35) e.returning=false;
  if(clock>=e.rethink) {
    e.rethink=clock+0.28+0.04*(brain%4);
    let best=Infinity,choice=e.lane;
    for(const lane of lanes) {
      if(Math.abs(lane-e.lane)>2.3) continue;
      let cost=lane===e.lane ? 0 : driving.changeCost;
      for(const o of entries) {
        if(o===e || o.finish!=null) continue;
        const gap=o.track.metres-track.metres;
        if(gap < -13 || gap>22) continue;
        const closing=s.speed-o.state.speed;
        const forecast=gap-closing*driving.forecastSeconds;
        const occupied=Math.abs(o.track.side-lane)<1.93;
        const reserved=o.control==="ai" && o.lane===lane;
        if(!occupied && !reserved) continue;
        if(lane!==e.lane && drivers.unsafe(Math.abs(gap),Math.abs(forecast))) { cost=1000;break; }
        if(gap>0) {
          cost+=Math.max(0,15-forecast)*(closing>0.25 ? 1.6 : 0.42);
        }
      }
      if(cost<best) { best=cost;choice=lane; }
    }
    if(choice!==e.lane) {e.changes++;e.rethink=clock+1.5;}
    e.lane=choice;
  }
  let front=Infinity, leadSpeed=0, draft=false;
  for(const o of entries) {
    if(o===e || o.finish!=null || o.state.jumpHeight>1.25) continue;
    const gap=o.track.metres-track.metres;
    if(gap<=0 || gap>17) continue;
    const lateral=Math.abs(o.track.side-track.side);
    if(gap>5 && lateral<1.5) draft=true;
    if(lateral>1.95 && Math.abs(o.track.side-e.lane)>1.9) continue;
    if(gap<front) { front=gap;leadSpeed=o.state.speed; }
  }
  const open=front>10.5;
  const phase=Math.sin(clock*(0.41+brain*0.013)+brain*2.35);
  const window=drivers.window(remaining,phase);
  const eligible=!e.returning && clock>=e.nextAbility && s.abilityStatus==="ready" && s.stamina01>0.38;
  const hasTarget=eligible && hasAbilityTarget(e,entries);
  const action=drivers.action(eligible,hasTarget,window,open,!!e.defensive,!!e.returning,draft,
    s.stamina01>drivers.reserve(remaining));
  const ability=action==='ability',boost=action==='boost';
  if(ability) e.nextAbility=clock+driving.cooldown+brain%5;
  let throttle=clamp(0.974+phase*0.038,0.92,1);
  if(remaining<100 || e.returning) throttle=1;
  if(front<12.4 && s.jumpHeight<1.25 && (!e.casting || s.abilityId!=="charge-ram")) {
    const follow=leadSpeed+1.25*(front-7.48)-Math.max(0,s.speed-leadSpeed)*0.65;
    throttle=Math.min(throttle,clamp(follow/e.pace[0],0.47,1));
  }
  const target=e.returning ? clamp(track.side,-1.5,1.5) : e.lane;
  return {intent:{steer:aim(e,line,target),boost,ability},throttle};
}

export function createRaceField({engine,course,world,player,goalDistance,rotation=null}) {
  const line=createRaceLine(course);
  const trail=trailFor(course.route.snapshot().seed,goalDistance);
  if (goalDistance>line.metres) throw new RangeError("Race exceeds course length.");
  const profiles=listRacerProfiles({playableOnly:true}).filter(p=>p.id!==player.profile.id);
  if (profiles.length!==11) throw new Error("Jurassic Valley needs all twelve racers.");
  // Keep the player at the established spawn. Start the AI in three staggered columns.
  const slots=[0,2,3,4,5,6,7,8,9,10,11];
  const rivals=profiles.map((profile,i)=>{
    const slot=slots[i], home=lanes[slot%3];
    const start=line.point(Math.floor(slot/3)*5.28+(home===0?0:0.62), home);
    installPrehistoricRushPlayerActor(engine,{profile,control:"ai"});
    const controller=createPrehistoricRushRacerImplementation({engine,course,world,profile,initialState:start});
    return {slot,home,profile,controller,control:"ai",state:controller.readState()};
  });
  const human={slot:1,home:0,profile:player.profile,controller:player,control:"player",state:player.readState()};
  const ids=listRacerProfiles({playableOnly:true}).map(p=>p.id);
  const entries=[human,...rivals], order=[...entries];
  for(const e of entries) {
    e.baseSlot=e.slot;
    e.brain=(ids.indexOf(e.profile.id)*5+3)%12;
  }
  // The slot controls only the spawn geometry. Timings travel with the species.
  function setGrid(offset) {
    for(const e of entries) {
      e.slot=offset==null ? e.baseSlot : (ids.indexOf(e.profile.id)+offset)%12;
      e.home=lanes[e.slot%3];
    }
    entries.sort((a,b)=>a.slot-b.slot);
  }
  setGrid(rotation);
  for (const e of entries) {
    e.pace=[...valleyPace[e.profile.id],1];
    e.defensive=["roar-shockwave","ground-stomp","tail-slam","tail-sweep"].includes(e.state.abilityId);
  }
  let impacts,evades,playerHits,notice,events;
  function notify(text,kind,priority=1) {
    if (notice && clock<notice.until && notice.priority>priority) return;
    notice={text,kind,priority,until:clock+1.05};
  }
  function recordEffect(source,target,kind,air) {
    if(air) evades++; else impacts++;
    if(events.length>=12) events.shift();
    events.push({clock,source:source.profile.id,target:target.profile.id,kind,air});
    if(source===human) {
      playerHits++;
      notify(kind+" · "+target.profile.displayName,"move",3);
    } else if(target===human && !air) notify(source.profile.displayName+" · "+kind,"hit",2);
  }
  let clock, countdown, contacts, passes, recoveries, runId, activeContacts;
  const byPlace=(a,b)=> (a.finish??Infinity)-(b.finish??Infinity) ||
    b.track.metres-a.track.metres || a.slot-b.slot;
  function rank() {
    order.sort(byPlace);
    order.forEach((e,i)=>{e.place=i+1;});
  }
  function reset(id) {
    clock=0; countdown=project.race.countdown; contacts=0; passes=0; recoveries=0; runId=id;
    activeContacts=new Set();
    impacts=evades=playerHits=0; notice=null; events=[];
    for (const e of entries) {
      const pos=line.point(Math.floor(e.slot/3)*5.28+(e.home===0?0:0.62),e.home);
      e.controller.reset(pos);
      e.control=e===human?"player":"ai";
      resetInteractions(e);
      Object.assign(e,{eventIndex:0,eventWins:0,lastChoice:null,bestMove:null,committed:null,footClear:false,gate:0,clears:0,misses:0,surge:0,drag:0,returning:false,track:line.locate(e.state),lane:e.home,rethink:0.7+e.brain*0.03,
        nextAbility:2.4+e.brain*0.6,finish:null,changes:0,offCourse:false});
    }
    rank();
  }
  function separate(dt) {
    const now=new Set();
    for(let i=0;i<entries.length;i++) for(let j=i+1;j<entries.length;j++) {
      const a=entries[i], b=entries[j];
      if (a.finish!=null || b.finish!=null || Math.abs(a.state.jumpHeight-b.state.jumpHeight)>contact.vertical) continue;
      const along=a.track.metres-b.track.metres;
      if(Math.abs(along)>contact.reach) {if(Math.abs(along)<contact.release&&activeContacts.has(i*12+j))now.add(i*12+j);continue;}
      const side=a.track.side-b.track.side;
      const radius=1.72*Math.sqrt(1-(along/4.6)**2);
      const overlap=radius-Math.abs(side);
      const key=i*12+j;
      // Keep one contact until the pair has actually separated.
      if(overlap<=0) {if(overlap>-.28&&activeContacts.has(key))now.add(key);continue;}
      now.add(key);
      if(!activeContacts.has(key)) contacts++;
      const sign=Math.abs(side)>0.03 ? Math.sign(side) : (a.slot<b.slot?-1:1);
      const push=sign*Math.min(overlap,dt*5.5);
      const share=resistance(b)/(resistance(a)+resistance(b));
      // Only deflect the racing line. Never take away steering, speed or input.
      for (const [e,d] of [[a,push*share],[b,-push*(1-share)]]) {
        e.controller.separate(d*e.track.tz,-d*e.track.tx);
        e.track=line.locate(e.state);
      }
    }
    activeContacts=now;
  }
  function trackDecision(e) {
    const g=trail.events[e.eventIndex], m=e.track.metres;
    let slip=false;
    for(let i=e.place-2;i>=0;i--){
      const o=order[i],gap=o.track.metres-m;
      if(o.finish!=null||gap>=16)break;
      if(gap>7.8&&Math.abs(o.track.side-e.track.side)<1.48){slip=true;break;}
    }
    // Drafting rewards the line taken, regardless of grid slot, species or driver.
    e.pace[2]=(clock<e.drag ? 0.78 : clock<e.surge ? 1.155 : 1)*(slip?1.026:1);
    if(!g||m<g.m-g.warning||m>=g.m)return;
    if(e.intent || e.returning)return;
    const hazard=g.type==="cut"||g.type==="gate";
    const room=g.m-m;
    // AI picks from the same two visible lines. It cannot predict contacts after
    // commitment. A solo racer still weighs speed against a clean, free exit.
    if(e.committed===null){
      const side=g.side*e.track.side;
      const willing=g.type==="rest"?e.state.stamina01<.85:
        g.type==="pass"?true:((e.brain+g.i*5)%4===0||side>1.22&&e.state.stamina01>.4);
      const reachable=side>-.6 || room>62;
      const clear=!entries.some(o=>o!==e&&o.finish==null&&Math.abs(o.track.side-2.18*g.side)<1.96&&Math.abs(o.track.metres-m)<9);
      e.committed=willing&&reachable&&clear?"side":"safe";
    }
    if(room>47)return;
    const risk=e.committed==="side";
    const lane=risk?2.18*g.side:e.lane*g.side>1||g.side*e.track.side>1?0:e.lane;
    const free=!entries.some(o=>o!==e&&o.finish==null&&Math.abs(o.track.side-lane)<1.96&&Math.abs(o.track.metres-m)<8);
    if(free&&Math.abs(e.track.side-lane)<2.55)e.decision.intent.steer=aim(e,line,lane);
    const takeoff=trail.kind==="dune"?8.3:Math.max(2.8,e.state.speed*Math.min(.31,e.profile.movement.jumpImpulse/e.profile.movement.gravity));
    if(hazard&&risk&&room<takeoff){
      if(trail.kind==="dune")e.decision.intent.boost=true;
      else if(!windowOpen(trail,g,clock+room/Math.max(1,e.state.speed)))e.decision.intent.jump=true;
    }
  }
  function cross(e) {
    const g=trail.events[e.eventIndex];
    if(!g)return;
    if(e.track.metres<g.m){
      // Keep the successful airborne contact until the body clears the mark.
      if(g.m-e.track.metres<=2.3 && e.state.jumpHeight>stepHeight && g.side*e.track.side>=1.02 && g.side*e.track.side<=3.56)e.footClear=true;
      return;
    }
    e.eventIndex++;
    const checkpoint=g.gate>=0;
    if(checkpoint)e.gate++;
    const side=g.side*e.track.side;
    let outcome="safe",value=0;
    if(side>=1.02&&side<=3.56){
      if(g.type==="rest"){
        e.controller.restoreStamina(.13);
        outcome="clear";value=1;
      }else if(g.type==="pass"){
        const blocked=entries.some(o=>o!==e&&o.finish==null&&o.track.metres>e.track.metres&&
          o.track.metres-e.track.metres<8&&Math.abs(o.track.side-e.track.side)<1.96);
        outcome=blocked?"blocked":"clear";
        if(!blocked){e.surge=Math.max(e.surge,clock+.68);value=2;}
      }else if(e.footClear||gateClear(trail,g,e.state,clock)){
        if(checkpoint)e.clears++;
        const credit=refund(e.state.stamina01,checkpoint,solo);
        if(credit>0)e.controller.restoreStamina(credit);
        e.surge=Math.max(e.surge,clock+(checkpoint?2.5:1.15));
        outcome="clear";value=checkpoint?4:3;
      }else{
        if(checkpoint)e.misses++;
        e.drag=clock+(checkpoint?1.1:.55);outcome="miss";
      }
    }
    const mark={i:g.i,type:g.type,outcome,time:clock,value};
    e.lastChoice=mark;
    e.footClear=false;
    e.committed=null;
    if(value>0){
      e.eventWins++;
      if(!e.bestMove||value>e.bestMove.value)e.bestMove=mark;
    }
    if(e===human&&outcome!=="safe"){
      const hit=outcome==="miss";
      notify(hit?trail.name+" · Slowed":outcome==="blocked"?"Lane occupied":g.type==="rest"?"Stamina restored":
        g.type==="pass"?"Clean pass · Boost":trail.name+" · Speed boost",hit?"hit":"move",4);
    }
  }
  const motionBatch=engine.n.motion.submitRaceIntents?[]:null;
  function tick(dt,input,wallDt=dt,drivers=null) {
    if(countdown>0) {
      countdown=Math.max(0,countdown-wallDt);
      if(flow.phase(countdown,false,0)==='wait') return;
    }
    if(motionBatch)motionBatch.length=0;
    const previous=entries.map(e=>e.track.metres);
    // The same ordered simulation runs from every seat, including the coordinator.
    for(const e of entries) {
      const intent=drivers ? drivers[e.profile.id] : e===human ? input : null;
      e.intent=intent;
      e.control=intent ? e===human?"player":"remote" : "ai";
    }
    for(const e of order) if(!e.intent && e.finish==null) e.decision=planRival(e,entries,line,clock,goalDistance);
    for(const e of entries) {
      if(e.finish!=null) {
        if(flow.phase(0,true,clock-e.finish)==='coast') e.controller.tick(dt,{steer:aim(e,line,e.lane)},project.flow.settings.coastThrottle,e.pace,motionBatch);
        continue;
      }
      trackDecision(e);
      if(e.intent) {
        const edge=e.offCourse?0.9:2.15;
        const steer=e.intent.steer || aim(e,line,clamp(e.track.side,-edge,edge));
        e.controller.tick(dt,{...e.intent,steer},1,e.pace,motionBatch);
      } else e.controller.tick(dt,e.decision.intent,e.decision.throttle/difficulty(e.gate,solo),e.pace,motionBatch);
    }
    if(motionBatch?.length)engine.n.motion.submitRaceIntents(motionBatch);
    for (const e of entries) e.track=line.locate(e.state);
    resolveInteractions(entries,line,clock,dt,recordEffect);
    separate(dt);
    const last=human.place;
    for(const [i,e] of entries.entries()) {
      if(e.finish!=null) continue;
      if (Math.abs(e.track.side)>3.5) e.offCourse=true;
      if (e.offCourse && Math.abs(e.track.side)<2.7) { recoveries++; e.offCourse=false; if(e===human) notify("Back on track","recovery",2); }
      const m=e.track.metres;
      cross(e);
      if(flow.finish(e.gate===trail.gates.length,goalDistance-m,Math.abs(e.track.side))) {
        e.finish=clock+dt*clamp((goalDistance-previous[i])/Math.max(0.00001,m-previous[i]),0,1);
      }
    }
    clock+=dt;
    rank();
    passes+=Math.max(0,last-human.place);
    if(last>human.place) notify(human.place===1?"In the lead":"Pass  +"+(last-human.place),"pass");
    if(notice && clock>=notice.until) notice=null;
  }
  const sharedKeys=["gate","eventIndex","eventWins","lastChoice","bestMove","committed","footClear","clears","misses","surge","drag","lane","returning","rethink","nextAbility","finish","changes","offCourse","casting","sideVelocity","protectedUntil","flashUntil","used"];
  function checkpoint(){
    return {stage:trail.world,clock,countdown,contacts,recoveries,impacts,evades,active:[...activeContacts],
      racers:entries.map(e=>({id:e.profile.id,slot:e.slot,driver:clock>0&&e.control!=="ai",body:e.controller.saveRace(),
        logic:sharedKeys.map(k=>e[k]),hits:[...e.hitTargets]}))};
  }
  function restore(c) {
    if(c.stage!==trail.world||c.racers.length!==12 || entries.some((e,i)=>c.racers[i].id!==e.profile.id || c.racers[i].slot!==e.slot)) throw Error("Wrong race grid");
    ({clock,countdown,contacts,recoveries,impacts,evades}=c);
    activeContacts=new Set(c.active);events=[];notice=null;
    entries.forEach((e,i)=>{
      const saved=c.racers[i];
      e.controller.loadRace(saved.body);
      e.track=line.locate(e.state);
      e.control=saved.driver ? e===human?"player":"remote" : "ai";
      e.hitTargets=new Set(saved.hits);
      sharedKeys.forEach((k,j)=>e[k]=saved.logic[j]);
    });
    rank();
  }
  function snapshot() {
    return {runId,clock,countdown,contacts,passes,recoveries,goalDistance,impacts,evades,playerHits,notice,events:events.slice(),
      place:human.place,progress:human.track.metres,finishTime:human.finish,
      standings:order.map(e=>({id:e.profile.id,name:e.profile.displayName,actor:e.controller.actorId,
        gate:e.gate,eventIndex:e.eventIndex,eventWins:e.eventWins,lastChoice:e.lastChoice,clears:e.clears,misses:e.misses,slot:e.slot,place:e.place,control:e.control,progress:e.track.metres,finishTime:e.finish,
        x:e.state.x,y:e.state.y,z:e.state.z,speed:e.state.speed,yaw:e.state.yaw,
        steering:e.state.steer,boost:e.state.paceMode==="sprint",ability:e.state.abilityStatus,
        lane:e.lane,laneChanges:e.changes,side:e.track.side}))};
  }
  return {trail,setGrid,checkpoint,restore,get notice(){return notice;},get events(){return events;},reset,tick,snapshot,rivals,human,order,goalDistance,finishLine:line.point(goalDistance),point:line.point,
    get countdown(){return countdown;},get clock(){return clock;},
    get complete(){return order.every(e=>e.finish!=null);}};
}

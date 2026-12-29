import {project,pageFor} from '../shared/project.js';
import {windowOpen,stepHeight,laneLabel} from "../domains/prehistoric-rush/trail.js";
import {load,save,commit,circuit,formatTime} from "../shared/championship.js";

import {flags as passFlags} from '../passkit/settings.js';
export function raceCompanion(field,room,query,details,session){
  const signal=session?.signal;
  const habitat=project.reserve.places[field.trail.world];
  const progress=load(),prefs=progress.settings,hero=field.human,cup=!room&&query.get("cup");
  const round=Number(query.get("round")),cupStage=cup?"Cup "+(round+1)+"/"+circuit.length+" · ":"";
  const root=document.querySelector("#valley-race"),$=sel=>root.querySelector(sel);
  // Journal state is local-only and never participates in the simulation or cup scoring.
  const depth=import("../depth/journal.js").then(async mod=>{await mod.prepareJournal();return mod;}).catch(()=>null);
  let journalId=null,journalGoal="",journalRun=null;
  const audio=new Audio(new URL("../../"+project.race.music,import.meta.url).href);audio.preload="none";audio.loop=true;audio.volume=project.race.volume;
  let sound,unlocked=false,paused=false;
  audio.setAttribute("data-tour-sound","");audio.hidden=true;root.append(audio);
  function unlock(){
    if(!prefs.sound||document.hidden||paused)return;
    unlocked=true;
    if(audio.paused)audio.play().catch(()=>{});
    if(window.AudioContext){sound??=new AudioContext();if(sound.state==="suspended")sound.resume().catch(()=>{});}
  }
  function cue(hz,len=.13){
    if(!prefs.sound||!sound||sound.state!=="running")return;
    const t=sound.currentTime,o=sound.createOscillator(),vol=sound.createGain();
    o.type="sine";o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(hz*1.15,t+len);
    vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(.085,t+.012);vol.gain.exponentialRampToValueAtTime(.0001,t+len);
    o.connect(vol).connect(sound.destination);o.start(t);o.stop(t+len+.01);
  }
  addEventListener("pointerdown",unlock,{signal});addEventListener("keydown",unlock,{signal});
  signal?.addEventListener('abort',()=>{audio.pause();audio.removeAttribute("src");audio.load();sound?.close().catch(()=>{});},{once:true});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)audio.pause();else if(unlocked)unlock();},{signal});
  addEventListener("pagehide",e=>{audio.pause();if(!e.persisted)sound?.close().catch(()=>{});},{signal});
  root.insertAdjacentHTML("beforeend",`
  <style>
  .tour-tip,.tour-shortcuts{position:absolute;left:50%;transform:translateX(-50%);text-align:center;background:#0e2923ed;color:#ffedbc;border-radius:10px;padding:8px 13px;font:800 13px/1.35 system-ui}
  .tour-tip{font-variant-emoji:text;max-width:90vw}
  .tour-shortcuts{left:9px;top:44%;transform:none;display:flex;flex-direction:column;gap:7px;padding:4px}
  .tour-shortcuts button,.tour-shortcuts a,.tour-pad button{font:800 11px system-ui;color:#ffedbc;text-decoration:none;background:transparent;border:none;cursor:pointer;pointer-events:auto;padding:7px}
  .tour-state{position:absolute;left:50%;transform:translateX(-50%);font:850 11px/1 system-ui;letter-spacing:.09em;color:#082820;background:#91edcb;white-space:nowrap}
  .tour-state[data-slow]{color:#4a1c13;background:#ffa977}
  .tour-summary{color:#99e1b0;font-size:13px;margin:6px 0 12px}
  .tour-pad{display:none;touch-action:none;user-select:none}
  .tour-pad button{touch-action:none;background:#0c2721e8;min-height:46px;min-width:48px;border-radius:12px;border:1px solid #f8e3ab77;font-size:13px}
  .tour-pad button:active{background:#cc6633}
  [data-amber] .vr-place{border-color:#ff913d;background:linear-gradient(120deg,#84421a,#482719)}
  [data-amber] .vr-course{background:#542e1af5}
  @media(pointer:coarse){
    .tour-pad{display:flex;gap:6px;position:absolute;bottom:7px;left:8px;right:8px}
    .tour-pad button:nth-child(3){margin-left:auto}
    .vr-skill{bottom:65px}.vr-hint{display:none}
    #valley-race #vr-energy{bottom:80px}body #prehistoric-stamina{bottom:65px!important}
  }
  @media(max-width:720px){.tour-shortcuts{left:2px}.tour-tip{font-size:11px;width:max-content;max-width:80vw}.tour-shortcuts button,.tour-shortcuts a{font-size:10px;padding:6px 3px}}
  body[data-room=lobby] .tour-tip,body[data-room=lobby] .tour-pad,body[data-room=lobby] .tour-shortcuts{display:none}
  .tour-stop{width:min(380px,85vw);color:#fff0ce;background:#0d2823;border:1px solid #ffdf9466;padding:24px;border-radius:15px;text-align:center;font:700 15px system-ui;pointer-events:auto}
  .tour-stop::backdrop{background:#0c1f1bbe}.tour-stop h2{margin:0 0 8px;font-size:30px}.tour-stop a,.tour-stop button{display:inline-block;cursor:pointer;color:#112724;background:#ffce60;font:800 14px system-ui;border:none;border-radius:10px;margin:6px;padding:10px 15px;text-decoration:none}.tour-stop a{color:#fff1cb;background:#1e4238}
  .tour-tip{--tint:var(--amber,#ffcf60);min-width:0;width:max-content;box-sizing:border-box;overflow:hidden;bottom:max(60px,11%);border:0;border-radius:7px;padding:7px 11px 10px;font-variant-numeric:tabular-nums;box-shadow:0 2px 6px #0018103d}
  .tour-tip:after{content:"";background:var(--tint);position:absolute;bottom:0;left:0;width:100%;height:3px;transform-origin:left;transform:scaleX(var(--remaining,1))}
  .tour-tip[data-type=pass]{--tint:var(--draft,#73d9ff)}
  .tour-tip[data-type=rest]{--tint:var(--safe,#75f8a9)}
  .tour-tip b{color:var(--tint);text-transform:uppercase;letter-spacing:.06em;font-size:.88em}
  .tour-tip span:not(:empty){margin:0 10px;color:white}
  .tour-tip small{display:inline-block;font-size:.93em;color:var(--tint)}
  .tour-tip[data-act=set]{box-shadow:inset 0 0 0 1px var(--tint)}
  .tour-tip[data-act=now]{background:var(--tint);color:var(--ink)}
  .tour-tip[data-act=now] :is(b,span,small){color:var(--ink)}
  .tour-tip[data-act=now]:after{background:var(--ink)}
  .tour-state{bottom:calc(max(60px,11%) + 43px);border-radius:6px;padding:6px 10px}
  .tour-summary small{display:block;color:#ffda8d;font-size:12px;margin-top:4px}
  @media(pointer:coarse){
    .net-chip{bottom:105px!important}.tour-tip{bottom:calc(var(--cue-base,100px) + 1px)}
    .tour-state{bottom:calc(var(--cue-base,100px) + 42px)}.vr-skill{right:6px}
    #valley-race .tour-tip{font-size:12px;max-width:90vw}
  }
  @media(max-width:690px){body[data-room] #valley-race{--cue-base:134px}}
  @media(max-width:690px) and (pointer:fine){body[data-room] .tour-tip{bottom:92px}body[data-room] .tour-state{bottom:134px}}
  @media(max-height:450px){
    #valley-race .tour-tip{padding:5px 9px 8px;font-size:11px}
    #valley-race .tour-state{font-size:10px;padding:4px 6px}
  }
  @media(pointer:coarse) and (min-width:691px){.valley-online .net-chip{bottom:auto!important}}
  @media(pointer:coarse) and (max-height:450px) and (min-width:700px){
    #valley-race .tour-tip{bottom:13px;max-width:calc(100vw - 400px)}
    #valley-race .tour-state{bottom:45px}
    .valley-online .net-chip{top:10px;bottom:auto!important}
  }
  
  </style>
  <div class="tour-state" hidden></div><div class="tour-tip" hidden><b></b><span></span><small></small></div>
  <div class="tour-shortcuts"><button type="button" id="music"></button>${room?"":'<button type="button" id="pause">Pause</button>'}</div>
  <div class="tour-pad">${[["ArrowLeft","◀︎"],["ArrowRight","▶︎"],["KeyW","Boost"],["Space","Jump"],["KeyE","Skill"]].map(([code,name])=>`<button data-key="${code}">${name}</button>`).join("")}</div>`);
  root.toggleAttribute("data-amber",!!progress.cups&&prefs.gold);
  $(".vr-card h2").insertAdjacentHTML("afterend",'<div class="tour-summary" role="status"></div>');
  const text=$(".tour-summary"),primary=$(".vr-card button"),tip=$(".tour-tip"),toggle=$("#music");
  function label(){toggle.textContent=prefs.sound?"Mute":"Sound";toggle.setAttribute("aria-pressed",String(prefs.sound));}
  label();
  if(session)session.applyPreferences=settings=>{
    Object.assign(prefs,settings);
    root.toggleAttribute("data-amber",!!progress.cups&&prefs.gold);
    label();
    if(!prefs.sound)audio.pause();
    else if(unlocked)unlock();
  };
  toggle.onclick=()=>{prefs.sound=!prefs.sound;const p=load();p.settings.sound=prefs.sound;save(p);label();if(prefs.sound)unlock();else audio.pause();toggle.blur();};
  for(const button of root.querySelectorAll("button[data-key]")){
    const send=event=>window.dispatchEvent(new KeyboardEvent(event,{code:button.dataset.key}));
    button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);send("keydown");};
    button.onlostpointercapture=()=>send("keyup");
    button.onpointercancel=()=>send("keyup");
    button.setAttribute("aria-label",button.dataset.key==="ArrowLeft"?"Steer left":button.dataset.key==="ArrowRight"?"Steer right":button.textContent);
  }
  if(!room){
    const panel=document.createElement("dialog");
    panel.className="tour-stop";panel.innerHTML=`<h2></h2><p></p><button>Resume</button><a href="${pageFor(project[project.race.pause].back)}">Exit to menu</a>`;panel.querySelector("h2").textContent=project[project.race.pause].title;
    panel.querySelector("p").textContent=cupStage+project[field.trail.world].recipe.name+" · "+hero.profile.displayName+(cup?" · Progress saves after each race.":"");
    root.append(panel);
    function pause(){
      if(paused||hero.finish!=null)return;
      paused=true;audio.pause();window.dispatchEvent(new Event("blur"));panel.showModal();
    }
    $("#pause").onclick=pause;
    panel.querySelector("button").onclick=()=>panel.close();
    if(session){
      for(const [label,action] of [['Restart',()=>{panel.close();session.restart()}],['Settings',session.settings]]){
        const b=document.createElement('button');b.textContent=label;b.onclick=action;panel.insertBefore(b,panel.querySelector('a'));
      }
    }
    panel.onclose=()=>{paused=false;$("#pause").blur();if(unlocked)unlock();};
    addEventListener("keydown",e=>{if(e.code==="Escape"&&!e.repeat&&!paused){e.preventDefault();pause();}},{signal});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();},{signal});
  }
  if (passFlags[115] && navigator.vibrate && new URLSearchParams(location.search).get('view')==='tour') {
    const btn=document.createElement('button');
    function labelHaptic(){const yes=localStorage.getItem('rush.haptics')==='on';btn.textContent=yes?'Haptics on':'Haptics off';btn.setAttribute('aria-pressed',String(yes))}
    btn.onclick=()=>{localStorage.setItem('rush.haptics',localStorage.getItem('rush.haptics')==='on'?'off':'on');labelHaptic();btn.blur()};
    labelHaptic();toggle.parentElement.append(btn)
  }
  const feedback=$(".tour-state");
  const [direction,action,range]=tip.children;
  const set=(node,label)=>{if(node.textContent!==label)node.textContent=label;};
  let next=null,recorded=false,id=-1,lastCue=0,lastUsed=0,warned=-1,heard=-1;
  function approach(mark,metres){
    const {side,type,i,warning}=mark;
    const {kind,hint}=field.trail;
    const x=hero.track.side*side,inLane=x>=1.02&&x<=3.56;
    const timed=kind==="shore"||kind==="basalt";
    const flight=Math.min(.32,hero.profile.movement.jumpImpulse/hero.profile.movement.gravity);
    const near=metres<=Math.min(14,Math.max(7,hero.state.speed*(kind==="dune"?.51:flight+.19)));
    let prompt=metres>32?habitat.obstacle:habitat.action||hint,urgent=false;
    if(type==="rest"){
      prompt=hero.state.stamina01>=.995?"Stamina full":"Refill stamina";
    }else if(type==="pass"){
      const blocked=inLane&&field.order.some(o=>o!==hero&&o.finish==null&&
        o.track.metres>hero.track.metres&&o.track.metres-hero.track.metres<8&&
        Math.abs(o.track.side-hero.track.side)<1.96);
      prompt=blocked?"Blocked · leave space":"Clear lane boost";
    }else{
      const open=timed&&windowOpen(field.trail,mark,field.clock);
      const skill=kind==="shore"&&hero.state.abilityId==="water-rush"&&hero.state.abilityStatus==="active";
      const ready=open||skill||hero.footClear||hero.state.jumpHeight>stepHeight||(kind==="dune"&&hero.state.paceMode==="sprint");
      if(ready&&!open&&!skill)prompt='Clear';
      if(open)prompt=kind==="shore"?"Low tide":"Vent clear";
      if(skill)prompt="Water rush";
      if(inLane&&near&&!ready){
        prompt=kind==="dune"?"Boost now":"Jump now";
        urgent=true;
      }
    }
    if(i>warned){
      warned=i;
      cue(type==="pass"?605:type==="rest"?495:315,.10);
    }
    tip.dataset.type=type;
    tip.dataset.act=urgent?"now":inLane?"set":"";
    tip.style.setProperty("--remaining",String(Math.max(0,Math.min(1,metres/warning))));
    set(direction,laneLabel(side));
    set(action,prompt);set(range,Math.ceil(metres)+" m");
    tip.hidden=false;
  }
  function resolution(ended){
    const last=hero.lastChoice;
    if(last&&last.i>heard){
      heard=last.i;
      if(last.outcome==="clear")cue(last.type==="rest"?640:760);
      if(last.outcome==="miss")cue(144);
    }
    const slow=hero.drag>field.clock,fast=hero.surge>field.clock;
    const fresh=last&&field.clock>=last.time&&field.clock-last.time<project.reserve.response.noticeSeconds;
    let signal="";
    if(slow||fast){
      const title=slow?"SLOWED":last?.type==="pass"?"CLEAR LANE":"SHORTCUT BOOST";
      signal=title+" · "+((slow?hero.drag:hero.surge)-field.clock).toFixed(1)+" s";
    }else if(fresh&&last.type==="rest"&&last.outcome==="clear")signal="STAMINA PICKUP";
    else if(fresh&&last.outcome==="blocked")signal="LANE BLOCKED";
    else if(fresh&&last.outcome==="miss")signal="MISSED · CENTER IS SAFE";
    feedback.hidden=ended||!signal;
    if(!feedback.hidden){
      feedback.toggleAttribute("data-slow",slow||last?.outcome==="blocked");
      set(feedback,signal);
    }
  }
  return {
    get paused(){return paused;},
    advance(){
      if(next){if(session)session.navigate(next);else location.href=next;return true;}
      return Boolean(cup&&hero.finish!=null);
    },
    update(run){
      if(id!==run.runId){id=run.runId;next=null;recorded=false;text.textContent="";lastCue=0;lastUsed=0;warned=heard=-1;journalId=null;journalGoal="";journalRun=run.runId;const started=journalRun;depth.then(mod=>{if(!mod||journalRun!==started)return;try{journalId=mod.raceReceiptId(cup,query.get("round"));journalGoal=mod.nextGoal(mod.snapshot(),field.trail.world,hero.profile.id);}catch{}});}
      const done=field.complete&&(!room||room.report().done);
      const finished=hero.finish!=null;
      for(const sel of [".tour-pad",".tour-shortcuts"])$(sel).hidden=finished;
      const mark=field.trail.events[hero.eventIndex];
      const gap=mark?mark.m-hero.track.metres:Infinity;
      if(field.countdown>0){
        const touch=matchMedia("(pointer:coarse)").matches;
        const hint=cupStage+(touch?"← → steer · Skill ":"A / D steer · E ")+details.activeName+" · Center is safe"+(journalGoal?" · "+journalGoal:"");
        const count=Math.ceil(field.countdown);if(count!==lastCue){cue(380);lastCue=count;}
        tip.hidden=false;tip.dataset.type="";tip.dataset.act="";
        tip.style.removeProperty("--remaining");
        set(direction,"");set(action,hint);set(range,"");
      }else{
        if(lastCue){cue(710,.24);lastCue=0;}
        if(!finished&&mark&&gap>=0&&gap<=mark.warning)approach(mark,gap);
        else tip.hidden=true;
      }
      if(hero.used>lastUsed){cue(480);lastUsed=hero.used;}
      if(cup&&finished&&!done){primary.disabled=true;primary.textContent="Waiting for finishers…";}
      resolution(finished);
      if(!done||recorded)return;
      recorded=true;cue(940,.4);
      const before=load().cup;
      const eligible=!cup||(before?.id===cup&&before.racer===hero.profile.id&&before.events.length===round&&project.cup.order[round]===field.trail.world);
      const former=load().bests[field.trail.world+"/"+hero.profile.id];
      const result=commit({world:field.trail.world,racer:hero.profile.id,cup,round,results:field.order.map(e=>[e.profile.id,e.finish])});
      if(eligible){
        const runId=run.runId,receipt={world:field.trail.world,racer:hero.profile.id,place:field.order.indexOf(hero)+1,time:hero.finish,clears:hero.clears,moves:hero.eventWins,misses:hero.misses??0,skills:hero.used??0,cupComplete:Boolean(cup&&round===circuit.length-1)};
        const receiptId=journalId;
        depth.then(async mod=>{
          if(!mod)return null;
          return mod.recordRace({...receipt,id:receiptId??mod.raceReceiptId(cup,round)});
        }).then(saved=>{
          if(id!==runId)return;
          const status=document.createElement("small");
          if(saved?.saved){
            const marks=saved.data.state["gameplay-depth"].resources["trail-marks"]??0;
            status.textContent="Expedition recorded · "+marks+(marks===1?" trail mark":" trail marks");
          }else status.textContent=saved?.duplicate?"Expedition already recorded":"Expedition journal unavailable";
          text.append(status);
        }).catch(()=>{if(id===runId){const status=document.createElement("small");status.textContent="Journal not saved · race result unchanged";text.append(status);}});
      }
      next=result.next;text.textContent=result.message+" · "+hero.clears+" / "+field.trail.gates.length+" shortcuts";
      if(!room&&!cup)primary.textContent='Race again';
      if(!room&&Number.isFinite(former)&&Number.isFinite(hero.finish)){
        const delta=hero.finish-former;
        const comparison=document.createElement('small');
        comparison.textContent=delta===0?'Matched your best':formatTime(Math.abs(delta))+(delta<0?' faster than your best':' behind your best');
        text.append(comparison);
      }
      const best=hero.bestMove;
      const chosen=best&&field.trail.events[best.i];
      if(chosen){
        const label=best.type==="rest"?"Stamina pickup":best.type==="pass"?"Clear lane boost":"Shortcut boost";
        const detail=document.createElement("small");
        detail.textContent=laneLabel(chosen.side)+" at "+chosen.m.toLocaleString("en-US")+" m · "+label+" · "+
          hero.eventWins+(hero.eventWins===1?" successful move":" successful moves");
        text.append(detail);
      }
      if(cup){
        const destination=new URL(next,location.href);
        const world=destination.searchParams.get("world");
        primary.disabled=false;
        primary.textContent=circuit.includes(world)?"Next · "+project[world].recipe.name:destination.searchParams.has("standings")?"Cup standings":"Return to menu";
        $(".vr-card a").textContent="Menu";
      }
    }
  };
}

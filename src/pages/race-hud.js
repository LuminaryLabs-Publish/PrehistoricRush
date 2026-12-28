import {project,pageFor} from '../shared/project.js';
function raceTime(seconds) {
  const ticks = Math.round(seconds*100);
  const digits = n => String(n).padStart(2,"0");
  return digits(Math.floor(ticks/6000))+":"+digits(Math.floor(ticks/100)%60)+"."+digits(ticks%100);
}

export function createRaceHud(field, details, restart,recipe) {
  const hud=document.querySelector("[data-race-hud]");
  const root=document.createElement("div");
  root.id="valley-race";
  root.innerHTML=`
    <style>
    #prehistoric-racer-badge{display:none}
    #prehistoric-stamina{width:min(52vw,460px)!important;bottom:23px!important;border:2px solid #132c25}
    #valley-race{--ink:#102824;--cream:#fff5d5;--sun:#ffcc52;position:absolute;inset:0;font-family:system-ui,sans-serif;color:var(--cream);font-weight:850;font-variant-numeric:tabular-nums}
    #valley-race [hidden]{display:none!important}
    .vr-place,.vr-course,.vr-skill,.vr-hint{background:#102824ee;position:absolute;display:flex;align-items:center;box-shadow:0 3px 0 #001f1733}
    .vr-place,.vr-course{top:clamp(12px,3vh,28px);height:62px}
    .vr-place{left:0;padding:0 29px 0 19px;gap:14px;clip-path:polygon(0 0,100% 0,94% 100%,0 100%);border-left:5px solid var(--sun)}
    .vr-place span{font-size:15px;color:#c5d6c8;white-space:nowrap}
    .vr-place strong{font:bold italic 38px/1 system-ui;letter-spacing:-2px;color:var(--sun);margin-right:4px}
    .vr-place b,.vr-course b,.vr-skill,.vr-hint{font-size:11px;text-transform:uppercase;letter-spacing:1.1px}
    .vr-place b span{font-size:12px;color:var(--cream);white-space:normal}.vr-place b{max-width:155px;line-height:1.2;overflow-wrap:anywhere}
    .vr-place small,.vr-course small{display:block;font-size:10px;letter-spacing:1.6px;color:#9acbb1;margin-bottom:3px}
    .vr-course{right:0;flex-direction:column;justify-content:center;align-items:flex-end;padding:0 20px 0 30px;clip-path:polygon(8% 0,100% 0,100% 100%,0 100%)}
    .vr-course span{font-size:16px;letter-spacing:0.2px}
    .vr-course em{color:var(--sun);font-style:normal;margin-left:10px}
    .vr-course i{position:absolute;background:var(--sun);bottom:0;left:0;height:4px;width:100%;transform-origin:left}
    .vr-go{position:absolute;left:50%;top:2.2%;transform:translateX(-50%) skew(-8deg);font-size:clamp(40px,7.5vh,70px);font-weight:1000;line-height:1;color:var(--sun);-webkit-text-stroke:2px var(--ink);text-shadow:0 4px 0 var(--ink)}
    .vr-skill,.vr-hint{bottom:14px;padding:8px 12px;border-radius:6px;gap:8px}
    .vr-skill{right:14px}
    .vr-skill b,.vr-card button{color:var(--ink);background:var(--sun);border-radius:4px;padding:3px 7px}
    .vr-hint{left:14px}
    .vr-results{position:absolute;inset:0;display:grid;place-items:center;background:#07191577;pointer-events:auto;overflow:auto}
    .vr-card{margin:12px auto;background:#102824fa;padding:20px 25px;border-top:5px solid var(--sun);border-radius:12px;text-align:center;width:min(630px,85vw);box-sizing:border-box}
    .vr-card header{font-size:11px;letter-spacing:2px}
    .vr-card h2{color:var(--sun);margin:5px 0 13px;font-size:clamp(24px,5vh,45px);font-style:italic;line-height:1.15}
    .vr-order{display:grid;grid-template-rows:repeat(6,auto);grid-auto-flow:column;gap:2px 16px;font-size:13px;margin-bottom:15px}
    .vr-row{display:flex;gap:9px;align-items:center;padding:6px 8px;text-align:left;background:#ffffff09;border-radius:3px}
    .vr-row i{width:17px;color:#add0b8}.vr-row time{margin-left:auto;font-size:11px}
    .vr-row[data-you]{background:var(--sun);color:var(--ink)}.vr-row[data-you] i{color:inherit}
    .vr-card button:disabled{opacity:.65;cursor:wait}
    .vr-card button,.vr-card a{cursor:pointer;border:0;font:inherit;padding:10px 15px;text-decoration:none}
    .vr-card a{color:var(--cream)}
    .vr-notice{position:absolute;left:0;top:calc(clamp(12px,3vh,28px) + 68px);padding:7px 20px 7px 16px;color:#122921;background:#ffcf61;clip-path:polygon(0 0,100% 0,calc(100% - 11px) 100%,0 100%);font-size:13px;letter-spacing:.04em;font-weight:900;text-transform:uppercase}
    .vr-notice[data-kind=hit]{background:#ff9776}
    .vr-notice[data-kind=pass],.vr-notice[data-kind=recovery]{background:#92e5b4}
    .vr-split{position:absolute;right:0;top:calc(clamp(12px,3vh,28px) + 68px);font-size:12px;line-height:1.2;color:#fff7da;background:#122921cb;clip-path:polygon(10px 0,100% 0,100% 100%,0 100%);padding:7px 18px 7px 22px}
    .vr-skill[data-mode=active]{color:var(--sun);box-shadow:0 0 0 2px var(--sun)}
    .vr-skill[data-mode=cooldown] b{background:#96b6a6}
    .vr-skill[data-mode=low] b{background:#f58365}
    .vr-skill{overflow:hidden}
    .vr-skill i{position:absolute;bottom:0;left:0;width:100%;height:3px;transform-origin:left;background:var(--sun)}
    #vr-energy{position:absolute;left:50%;bottom:42px;transform:translateX(-50%);text-shadow:0 1px 5px #132c25,0 1px 2px #132c25;font-size:10px;letter-spacing:.14em}
    @media(max-width:720px){
      .vr-split{display:none}.vr-notice{font-size:10px;top:72px}.vr-skill b{font-size:10px}
      .vr-place,.vr-course{height:49px;padding:0 13px}.vr-place strong{font-size:30px}
      .vr-place b,.vr-hint,.vr-skill span{display:none}.vr-course span{font-size:12px}
      .vr-skill{right:5px;padding:5px;bottom:15px}
      .vr-go{top:16%}.vr-order{display:block;font-size:12px}.vr-card{padding:13px;width:94vw}.vr-row{padding:4px}.vr-card button,.vr-card a{font-size:13px;padding:9px}
    }
    </style>
    <div class="vr-place"><span><strong id="vr-rank"></strong>/ 12</span><b><small>Position</small><span id="vr-name"></span></b></div>
    <div class="vr-course"><small>${recipe.name.toUpperCase()}</small><span><time id="vr-timer"></time><em id="vr-left"></em></span><i id="vr-progress"></i></div>
    <div class="vr-go" role="status"></div>
    <div class="vr-notice" role="status" hidden></div>
    <div class="vr-split" hidden></div>
    <div id="vr-energy">STAMINA</div>
    <div class="vr-hint">↑ Boost &nbsp; Space Jump</div>
    <div class="vr-skill"><b>E</b><span></span><i></i></div>
    <section class="vr-results" hidden><div class="vr-card"><header>${recipe.name.toUpperCase()} &nbsp; / &nbsp; ${recipe.runtime.goalDistance.toLocaleString("en-US")} M</header><h2></h2>
      <div class="vr-order"></div><button type="button">Race again · Enter</button><a href="${pageFor(project.results.back)}">Change racer</a>
    </div></section>`;
  hud.appendChild(root);
  const $=q=>root.querySelector(q);
  const rank=$("#vr-rank"), timer=$("#vr-timer"), remain=$("#vr-left"), progress=$("#vr-progress");
  const signal=$(".vr-go"), results=$(".vr-results"), skill=$(".vr-skill span");
  const notice=$(".vr-notice"), split=$(".vr-split"),energy=$("#vr-energy");
  const skillBox=$(".vr-skill"), reload=$(".vr-skill i"), key=$(".vr-skill b");
  let maxCooldown=0,runId=0;
  $("#vr-name").textContent=field.human.profile.displayName;
  $(".vr-card button").onclick=restart;
  const rows=field.order.map(()=>{
    const row=document.createElement("div");
    row.className="vr-row";
    row.innerHTML="<i></i><span></span><time></time>";
    $(".vr-order").appendChild(row);
    return row;
  });
  function update(run) {
    const human=field.human;
    const distance=Math.max(0,Math.ceil(field.goalDistance-human.track.metres));
    rank.textContent=String(human.place);
    timer.textContent=raceTime(run.elapsed);
    remain.textContent=distance.toLocaleString("en-US")+" m";
    progress.style.transform="scaleX("+Math.max(0,1-distance/field.goalDistance)+")";
    const count=field.countdown>0?String(Math.ceil(field.countdown)):field.clock<0.85?"GO!":"";
    if(signal.textContent!==count) signal.textContent=count;
    const s=human.state;
    if(runId!==run.runId) {runId=run.runId;maxCooldown=0;}
    const event=field.notice;
    notice.hidden=!event || run.status!=="game";
    if(!notice.hidden) {
      if(notice.textContent!==event.text) notice.textContent=event.text;
      notice.dataset.kind=event.kind;
    }
    split.hidden=run.status!=="game" || field.clock<0.9;
    if(!split.hidden) {
      const ahead=human.place>1;
      const other=field.order[ahead?human.place-2:1];
      const gap=Math.abs(Math.min(field.goalDistance,other.track.metres)-human.track.metres);
      split.textContent=other.profile.displayName+"  ·  "+Math.round(gap)+" m "+(ahead?"ahead":"behind");
    }
    energy.textContent=s.paceMode==="sprint"?"BOOSTING":"STAMINA";
    const cooling=s.abilityStatus==="cooldown";
    maxCooldown=cooling?Math.max(maxCooldown,s.abilityCooldown):0;
    const mode=s.abilityStatus==="ready" && s.stamina<s.abilityCost?"low":s.abilityStatus;
    key.textContent=cooling?s.abilityCooldown.toFixed(1)+"s":"E";
    skillBox.dataset.mode=mode;
    skill.textContent=mode==="low"?"Low stamina":details.activeName;
    reload.style.transform="scaleX("+(cooling ? 1-s.abilityCooldown/maxCooldown : mode==="low" ? s.stamina/s.abilityCost : 1)+")";
    results.hidden=human.finish==null;
    if(results.hidden) return;
    $(".vr-card h2").textContent=(human.place===1?project[project.race.first].title:project[project.race.finish].title+" "+human.place+" / "+project.room.capacity)+"  ·  "+raceTime(human.finish);
    field.order.forEach((e,i)=>{
      const row=rows[i];
      row.toggleAttribute("data-you",e===human);
      row.children[0].textContent=e.place;
      row.children[1].textContent=e.profile.displayName;
      row.children[2].textContent=e.finish==null?Math.ceil(field.goalDistance-e.track.metres)+" m":raceTime(e.finish);
    });
  }
  return {update};
}

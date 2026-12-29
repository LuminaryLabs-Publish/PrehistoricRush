import {load,save,begin,standings,formatTime} from "../shared/championship.js";
import {PREHISTORIC_WORLD_RECIPES as worlds} from "../domains/prehistoric-rush/world-recipes.js";
import {listRacerProfiles} from "../racers/racer-catalog.js";
const names=Object.fromEntries(listRacerProfiles().map(p=>[p.id,p.displayName]));
export function paddock(racer,refresh,run){
  const shell=document.querySelector(".menu-shell");
  shell.insertAdjacentHTML("beforeend",`
    <style>
    .hint,.scene-status{display:none}
    .tour-actions{position:absolute;top:clamp(16px,3vw,40px);right:2.5vw;z-index:5;display:flex;gap:7px}
    .tour-actions button,.tour-sheet button{background:#112e25ee;color:#fff3cf;border:1px solid #fbefc149;padding:11px 15px;border-radius:10px;font:850 12px system-ui;cursor:pointer}
    button.tour-amber{background:#fec857;color:#102820}
    .tour-sheet{border:1px solid #fdefb94a;color:#fff1cf;background:#0b251f;border-radius:19px;padding:22px;width:min(490px,94vw);max-height:92dvh;font:550 14px/1.45 system-ui;box-shadow:0 18px 52px #0008}
    .tour-sheet::backdrop{background:#071719b9;backdrop-filter:blur(6px)}
    .tour-sheet h2{font-size:28px;font-weight:950;letter-spacing:-.04em;margin:0;color:#ffd16b}
    .tour-sheet p{color:#c2d8c3;margin:10px 0 16px}
    .tour-sheet aside,.tour-sheet label{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid #ffffff12}
    .tour-sheet b,.tour-sheet strong{color:#ffcd5b}
    .tour-sheet .dismiss{float:right;padding:6px 10px}
    .tour-sheet input{width:18px;height:18px;accent-color:#87d799}
    .tour-sheet #begin{margin-top:15px;width:100%;font-size:15px}
    @media(max-width:620px){.tour-actions{gap:4px;flex-direction:column;top:10px}.tour-actions button{font-size:11px;padding:6px 10px}}
    @media(max-height:550px) and (min-width:621px){.topbar{top:14px}.brand{font-size:32px}.tour-actions{top:12px}.roster-panel{top:65px;max-height:calc(100dvh - 235px);overflow-y:auto}.roster-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.racer-button{min-height:34px}.controls{bottom:8px;gap:6px}.character-panel{min-height:76px;padding:7px}}
    @media(max-width:620px){
      .roster-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
      .racer-button strong{font-size:clamp(7px,2.2vw,10px)}
      .roster-panel{max-height:calc(100dvh - 270px);overflow:auto}
      .character-copy strong{overflow-wrap:anywhere}
    }
    @media(max-width:370px){.brand{font-size:28px}.tour-actions button{padding:6px 7px;font-size:10px}}
    </style>
    <div class="tour-actions"><button id="open-guide">Guide & journal</button><button class="tour-amber" id="open-cup">Valley Cup</button></div>
    <dialog class="tour-sheet" aria-label="Racing guide, journal and championship"></dialog>`);
  const dialog=shell.querySelector("dialog.tour-sheet"),$=s=>shell.querySelector(s);
  function open(type){
    const p=load(),c=p.cup,progress=c?.events.length||0,active=c&&progress<5;
    const who=racer().id;
    dialog.innerHTML='<button type="button" class="dismiss">Close</button>';
    if(type==="journal"){
      const section=document.createElement("section");section.textContent="Opening expedition journal…";dialog.append(section);
      import("../depth/journal-view.js").then(({mountJournal})=>{if(section.isConnected)mountJournal(section,worlds,names,who);}).catch(()=>{section.textContent="Journal unavailable. Racing and cup progress are unaffected.";});
    }else if(type==="cup"){
      const board=progress?standings(c.events):[];
      dialog.insertAdjacentHTML("beforeend",`<h2>Valley Cup</h2>
        <p>Solo · Five events · ${p.cups} cups · ${p.medals} podiums<br>Earn 25 points for first, 20 for second and 16 for third. Ties go to most wins, then fastest total time, then racer ID. Everyone scores, down to 1 point for twelfth.</p>
        ${worlds.map((w,i)=>`<aside>${i+1} &nbsp; ${w.name}<b>${i<progress?"#"+(1+c.events[i].results.findIndex(r=>r[0]===c.racer)):i===progress?"Up next":"—"}</b></aside>`).join("")}
        ${progress?'<p class="cup-position"></p>':""}
        <button class="tour-amber" id="begin">${active?"Resume · "+names[c.racer]:"Start cup · "+names[who]}</button>
        <p>${p.cups?"Amber trim unlocked":"Finish a cup to unlock amber trim."}</p>
        ${progress?`<strong>${progress===5?"Final standings":"Standings"} · ${names[c.racer]}</strong>`+board.map((b,i)=>`<aside><span>${i+1} &nbsp; ${names[b.id]}${b.id===c.racer?" · You":""}</span><b>${b.points} pts</b></aside>`).join(""):""}`);
      if(progress){
        const i=board.findIndex(r=>r.id===c.racer),b=board[i];
        const gap=board[0].points-b.points;
        $(".cup-position").textContent=names[b.id]+" · #"+(i+1)+" with "+b.points+" points · "+(i===0?(progress===5?"Cup champion":"Leading"):gap?gap+" behind "+names[board[0].id]:"Tied on points");
      }
      $("#begin").onclick=()=>{const link=begin(who);if(link){dialog.close();if(run)run(link);else location.href=link;}else $("#begin").textContent="Enable browser storage to start a cup";};
    }else{
      const settings=[["tour","Lightweight 3D · Off for cinematic"],["sound","Music and race cues"],["steady","Steady camera"],...(p.cups?[["gold","Amber trim"]]:[])];
      dialog.insertAdjacentHTML("beforeend",`<h2>Race guide</h2>
        <p>Run automatically. Steer with A / D or the arrows. Hold W to boost, release to recover. Space jumps. E activates your racer’s skill. On touchscreens use the track buttons.</p>
        <p>Follow the middle for safety. Take the marked side lane and clear its obstacle for a burst of speed. Draft behind a rival before overtaking.</p>
        ${settings.map(([key,title])=>`<label>${title}<input data-pref="${key}" type="checkbox" ${p.settings[key]?"checked":""}></label>`).join("")}
        <p>Tap a control or press a key to start audio. Use Escape to pause a solo race.</p><button type="button" id="open-journal">Expedition journal</button><p>Personal bests · ${names[who]}</p>
        ${worlds.map(w=>{const best=p.bests[w.id+"/"+who];return `<aside>${w.name}<b>${best?formatTime(best):"—"}</b></aside>`}).join("")}`);
      $("#open-journal").onclick=()=>open("journal");
      for(const box of dialog.querySelectorAll("input"))box.onchange=()=>{const d=load();d.settings[box.dataset.pref]=box.checked;save(d);refresh();};
    }
    $(".dismiss").onclick=()=>dialog.close();if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  }
  function reflectCup(){
    const cup=load().cup,round=cup?.events.length;
    $("#open-cup").textContent=cup&&round<5?"Resume cup · "+(round+1)+"/5":"Valley Cup";
  }
  reflectCup();addEventListener("pageshow",reflectCup);addEventListener("storage",reflectCup);
  $("#open-cup").onclick=()=>open("cup");$("#open-guide").onclick=()=>open("guide");
  if(new URLSearchParams(location.search).has("standings"))open("cup");
  return {open,reflectCup};
}

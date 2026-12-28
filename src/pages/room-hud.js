import {project,pageFor} from '../shared/project.js';
export function createRoomHud(room,field,recipe){
  const host=document.createElement("div");
  host.className="valley-online";
  host.innerHTML=`
    <style>
      .valley-online{position:fixed;inset:0;z-index:8;pointer-events:none;color:#fff6d5;font:750 13px/1.35 system-ui,sans-serif;letter-spacing:.02em}
      .valley-online [hidden]{display:none!important}
      .valley-online button,.valley-online a{font:inherit;cursor:pointer;pointer-events:auto;border:0;text-decoration:none}
      .net-chip{position:absolute;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:6px 13px;background:#0b2825eb;border-radius:16px;font-size:11px;border:1px solid #afdfbf59}
      .net-chip:before{content:"";display:block;width:7px;height:7px;border-radius:50%;background:#78eaae}
      .net-chip a{color:#f9d572}
      .net-lobby{pointer-events:auto;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,90vw);max-height:92vh;overflow:auto;padding:23px 26px;border-radius:18px;border:1px solid #c7e99f55;border-top:4px solid #ffd15c;background:linear-gradient(150deg,#183d32f7,#071f1dfc);box-shadow:0 14px 90px #03271fb0}
      .net-lobby header{font-size:10px;letter-spacing:.18em;color:#a4dfba;text-transform:uppercase}
      .net-lobby h2{font-weight:950;font-size:28px;letter-spacing:-.04em;margin:3px 0 12px}
      .net-list{display:grid;grid-template-columns:1fr 1fr;gap:5px 10px}
      .net-list div{font-size:11px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:23px;border-bottom:1px solid #cedabb20}
      .net-list [data-self]{color:#ffd15c}
      .net-list [data-empty]{color:#96ae9e}
      .net-list [data-ready]:before{content:"✓ ";color:#7ce8b0}
      .net-ready{border-radius:8px;background:#ffd15c;color:#122c23;padding:11px 20px;min-width:145px}
      .net-leave{margin-left:22px;color:#e1f4d5}
      .net-lobby p{font-weight:550;font-size:12px;color:#b9d4c6;margin:15px 0}
      .net-state{position:absolute;left:50%;top:23%;transform:translateX(-50%);padding:10px 18px;border-radius:10px;background:#0b2825ef;color:#ffda72;text-align:center}
      body[data-room="lobby"] .vr-go{visibility:hidden}
      @media(max-width:690px){.net-chip{top:auto;bottom:58px;white-space:nowrap}.net-lobby{padding:15px}.net-list div{font-size:10px}}
    </style>
    <div class="net-chip"><span></span><a href="${pageFor(project.room.leave)}">Leave</a></div>
    <section class="net-lobby" aria-label="Multiplayer room">
      <header></header><h2>${recipe.name}</h2><div class="net-list"></div><p></p>
      <button class="net-ready">Ready</button><a class="net-leave" href="${pageFor(project.room.leave)}">Leave room</a>
    </section><div class="net-state" role="status" hidden></div>`;
  document.body.appendChild(host);
  const $=s=>host.querySelector(s),lobby=$(".net-lobby"),pill=$(".net-chip span"),state=$(".net-state");
  const rows=Array.from({length:project.room.capacity},()=>$(".net-list").appendChild(document.createElement("div")));
  $(".net-ready").onclick=()=>room.ready();
  for(const a of document.querySelectorAll(".valley-online a,.vr-card a"))a.onclick=e=>{e.preventDefault();room.leave();};
  const names=new Map(field.order.map(e=>[e.profile.id,e.profile.displayName]));
  return function update(){
    const r=room.report();
    document.body.dataset.room=r.phase;
    lobby.hidden=r.phase!=="lobby";
    $(".net-chip").hidden=!lobby.hidden;
    if(!lobby.hidden){
      $("header").textContent="Room "+String(r.room).padStart(2,"0")+"    /    "+r.roster.length+" of 12 racers";
      rows.forEach((el,i)=>{
        const m=r.roster[i],local=m?.id===r.id;
        el.toggleAttribute("data-empty",!m);el.toggleAttribute("data-self",local);
        el.toggleAttribute("data-ready",!!m&&r.readyIds.includes(m.id));
        el.textContent=m?names.get(m.racer)+(local?" · You":""):"Open · AI fill";
      });
      $(".net-ready").textContent=r.willing?"Cancel ready":"Ready to race";
      $("p").textContent=r.notice||r.ready+" of "+r.roster.length+" ready. Wait for friends before you ready up. AI fills open places at the start.";
    }
    const remaining=12-(r.humanDrivers||r.online);
    pill.textContent="Room "+r.room+"  ·  "+(12-remaining)+" live  ·  "+remaining+" AI";
    const message=r.election!==null?"Choosing a coordinator…":r.joining?"Restoring agreed race…":
      r.split?"Split vote · Replaying last section":r.waiting?"Waiting for agreement · "+r.votes+"/"+r.required:
      field.human.finish!=null&&!r.done?"Across the line · Confirming results…":"";
    state.textContent=message;state.hidden=!message;
    const board=document.querySelector(".vr-results");
    board.hidden=!r.done;
    board.querySelector("button").textContent=r.rematch?"Ready · "+r.again+"/"+r.online:"Rematch · Enter";
  };
}

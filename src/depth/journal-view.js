import {snapshot,claimEmblem,prepareJournal,nextGoal} from "./journal.js";
export function mountJournal(container,worlds,names,selected){
  container.replaceChildren();
  const el=(tag,text,parent=container)=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;};
  const row=(label,value)=>{const item=el("aside","");el("span",label,item);el("b",String(value),item);};
  try{
    const data=snapshot(),s=data.state,p=s.progression,identity=s["player-identity"],world=s["world-depth"],life=s.longevity,game=s["gameplay-depth"],rank=["scout","pathfinder","veteran"].filter(k=>p.unlocks.includes(k)).at(-1)??"rookie";
    el("h2","Expedition journal");
    el("p","The valley routes are a record of your racing career. All rewards are journal-only; every racer remains equally available.");
    row("Explorer rank",rank[0].toUpperCase()+rank.slice(1));row("Completed races",life.objectives.career??0);row("Route mastery",p.points["route-mastery"]??0);
    row("Habitats explored",world.visited.length+" / 5");row("Race & habitat records",Object.keys(data.records).length+" / 60");
    row("Successful moves",s["living-systems"].conditions["successful-moves"]??0);row("Skill activations",s["living-systems"].conditions["skill-uses"]??0);
    row("Trail marks",game.resources["trail-marks"]??0);
    const unlocked=identity.cosmetics.includes("expedition-emblem");
    const claim=el("button",unlocked?"◆ Expedition emblem earned":"Unlock expedition emblem · 8 marks");
    claim.disabled=unlocked||(game.resources["trail-marks"]??0)<8;
    claim.onclick=async()=>{claim.disabled=true;try{await claimEmblem();mountJournal(container,worlds,names,selected);}catch(e){claim.textContent="Could not save emblem";claim.disabled=false;}};
    el("h3","Field notes");
    for(const w of worlds){
      const records=Object.entries(data.records).filter(([k])=>k.startsWith(w.id+"/")),best=Math.max(0,...records.map(([,r])=>r.bestClears));
      row(w.name,world.secrets.includes(w.id)?"Field note found":world.visited.includes(w.id)?"Visited · "+best+"/3 clears":"Unexplored");
      if(world.secrets.includes(w.id)){const hint=s.discovery.hints.find(h=>h===({
        "jurassic-valley":"Read forest lanes early; jump the marked obstacle.",
        "desert-plains":"Commit boost before the dune crest; recover on straights.",
        "swamp-basin":"Keep a safe line when the obstacle is not clear.",
        "volcanic-highlands":"Watch the vent window before taking the side lane.",
        "coastal-jungle":"Time the tide window or use Water Rush when available."
      })[w.id]);if(hint)el("p",hint);}
    }
    el("h3","Racer mastery");for(const [id,name] of Object.entries(names))row(name,Math.min(3,life.objectives[id]??0)+" / 3");
    el("h3","Long-term challenges");
    for(const [key,label,target] of [["career","Finish races",25],["shortcuts","Clear shortcuts",30],["podiums","Earn podiums",5],["cups","Complete cups",3]])row(label,Math.min(target,life.objectives[key]??0)+" / "+target);
    row("Explore every habitat",world.visited.length+" / 5");
    el("h3","Expedition chapters");
    el("p",s.narrative.flags["veteran-chapter"]?"Veteran: the circuit knows your name.":s.narrative.flags["pathfinder-chapter"]?"Pathfinder: you read the land as well as the race.":s.narrative.flags["scout-chapter"]?"Scout: three races have opened the first field chapter.":"Rookie: complete three races to become a scout.");
    if(identity.achievements.length)el("p","Badges: "+identity.achievements.map(x=>({"first-finish":"First finish","podium":"Podium","cup-racer":"Cup racer","five-worlds":"Explorer"})[x]??x).join(" · "));
    if(selected&&worlds.length)el("p",nextGoal(data,worlds.find(w=>!world.visited.includes(w.id))?.id??worlds[0].id,selected));
    prepareJournal().catch(()=>{el("p","Journal engine unavailable; race progress remains independent.");claim.disabled=true;});
  }catch{el("p","Journal storage is unavailable or unreadable. Existing championship progress is unaffected.");}
}

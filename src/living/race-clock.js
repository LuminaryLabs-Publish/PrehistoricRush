// Rendering may run faster or slower than the game clock. A short stall leaves
// debt for the next frame. A hidden tab or a restart must never fast-forward.
export function raceClock({simulationHz,stepsPerFrame,maxDebt}){
  const step=1/simulationHz;
  if(!(step>0&&step<=.05&&Number.isInteger(stepsPerFrame)&&stepsPerFrame>0&&maxDebt>=step))throw Error('Invalid race pacing');
  let debt=0;
  return {
    reset(){debt=0},
    advance(seconds,simulate){
      debt=Math.min(maxDebt,debt+Math.max(0,seconds));
      const count=Math.min(stepsPerFrame,Math.floor(debt/step+1e-8));
      for(let i=0;i<count;i++)simulate(step,i===count-1);
      debt=Math.max(0,debt-count*step);
      return Math.min(1,debt/step);
    }
  };
}

function copyPose(out,s){
  out.x=s.x;out.y=s.y;out.z=s.z;out.yaw=s.yaw;out.jumpHeight=s.jumpHeight;
}
// Keep presentation entirely outside the simulation, checkpoints and voting.
export function racePoses(field,roomHz){
  const rows=new Map([field.human,...field.rivals].map(e=>[e,{from:{},to:{},view:{}}]));
  const views=new Map();
  let stamp=-Infinity,tick=-1;
  const capture=()=>{for(const [e,row] of rows)copyPose(row.from,e.state)};
  function present(player,alpha,now){
    const online=!!roomHz,clock=field.clock;
    const fresh=online&&tick!==clock;
    if(fresh){
      stamp=now;
      // Snap at a reset, a rejoin, or a large discontinuity.
      if(tick<0||clock<tick||clock-tick>2.1/roomHz)stamp=-Infinity;
      tick=clock;
    }
    if(online)alpha=Math.min(1,(now-stamp)*roomHz/1000);
    const snap=clock<=0||field.complete||alpha>=1;
    for(const [e,row] of rows){
      const s=e===field.human?player:e.state,{from,to,view}=row;
      if(fresh&&Number.isFinite(stamp))copyPose(from,view);
      if(!online||fresh)copyPose(to,s);
      if(snap||from.x===undefined||
         Math.abs(to.x-from.x)+Math.abs(to.z-from.z)>5){
        copyPose(view,s);
      }else{
        view.x=from.x+(to.x-from.x)*alpha;
        view.y=from.y+(to.y-from.y)*alpha;
        view.z=from.z+(to.z-from.z)*alpha;
        view.jumpHeight=from.jumpHeight+(to.jumpHeight-from.jumpHeight)*alpha;
        const turn=to.yaw-from.yaw;
        view.yaw=from.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*alpha;
      }
      view.speed=s.speed;view.abilityStatus=s.abilityStatus;
      view.abilityId=s.abilityId;view.abilityElapsed=s.abilityElapsed;
      views.set(e,view);
    }
    return views;
  }
  return {capture,present};
}

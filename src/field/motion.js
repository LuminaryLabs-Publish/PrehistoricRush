// Layer a reversible pose over the native animation clips. Sample ground contacts
// from the same phase as the run clip even when distant actors update less often.
export function gait(T,root,id,a,feedback){
  const joints=[];
  const find=name=>{
    const bone=root.getObjectByName(id+'-'+name);
    if(bone)joints.push([bone,new T.Vector3(),new T.Quaternion()]);
    return bone;
  };
  const spine=find('spine'),head=find('head'),tail=find('tail'),neck=find('neck');
  const legs=['left','right','front-left','front-right'].map(side=>find(side+'-leg')).filter(Boolean);
  const wings=[find('wing-left'),find('wing-right')].filter(Boolean);
  let phase=0,clock=0,air=0,steer=0,land=0,applied=false,wasAir=false;
  const state={serial:0,contact:0,side:0,weight:a.mass,air:0,land:0,family:a.family,phase:0};
  const before=()=>{
    if(applied)for(const [o,p,q] of joints){o.position.copy(p);o.quaternion.copy(q)}
    applied=false;
  };
  function advance(s,dt,action){
    before();clock+=dt;
    const previous=phase;
    const speed=Number(s.speed)||0,moving=speed>.8;
    const airborne=s.grounded===false||s.jumpHeight>.05;
    air+=(Number(airborne)-air)*(1-Math.exp(-13*dt));
    steer+=((s.steer||0)-steer)*(1-Math.exp(-10*dt));
    land=wasAir&&!airborne?1:land*Math.exp(-10*dt);wasAir=airborne;
    if(moving)phase+=Math.min(3.65,speed/a.stride)*dt*(1-air*.75);
    if(action){action.timeScale=0;action.time=phase%1*action.getClip().duration}
    state.phase=phase%1;state.air=air;state.land=land;state.contact=0;
    if(moving&&!airborne&&air<.4)for(let i=0;i<a.beats.length;i++){
      const b=a.beats[i];
      if(Math.floor(phase-b)>Math.floor(previous-b)){
        state.contact=++state.serial;state.side=i<(a.beats.length/2)?-1:1;
      }
    }
  }
  function after(s,blend){
    for(const [o,p,q] of joints){p.copy(o.position);q.copy(o.quaternion)}
    applied=true;
    const wave=Math.sin(phase*2*Math.PI),step=Math.cos(phase*4*Math.PI);
    const breath=Math.sin(clock*2.35/Math.sqrt(a.mass));
    const bank=steer*a.lean,charge=s.paceMode==='sprint'||s.boosting?1:0;
    const drop=land*feedback.groundPulse*a.mass;
    spine.position.y+=.014*breath*(1-blend)-.026*step*blend*a.mass-.29*drop;
    spine.rotation.z+=bank*.45+wave*a.sway*.21*blend;
    spine.rotation.x+=.055*charge-.087*air+.17*drop;
    tail.rotation.y+=.59*bank-wave*a.sway*blend;
    tail.rotation.x-=.16*air+.025*breath;
    neck.rotation.x+=.022*breath+.35*drop;
    head.rotation.y+=.39*bank+.035*breath*(1-blend);
    head.rotation.z-=bank*.38;
    for(let i=0;i<legs.length;i++)legs[i].rotation.x+=a.reach*(air*(i>1?-1:1)-drop);
    for(let i=0;i<wings.length;i++){
      const sweep=feedback.wingLift*(Math.sin(clock*4.6)*(1-air)+.5*air);
      wings[i].rotation.z+=(i?-1:1)*sweep+bank*.44;
    }
  }
  return {state,advance,after};
}

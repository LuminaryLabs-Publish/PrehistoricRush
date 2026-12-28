import {project} from '../../shared/project.js';
export const {valleyPace,effects}=project.race;
export function resistance(e) {
  const passive=e.state.passiveId;
  const mass=passive==="line-holder" ? (Math.abs(e.state.steer)<0.28 ? 1.9 : 1.15) :
    passive==="heavy-momentum" ? 1.75 : passive==="wide-stability" ? 1.65 :
    passive==="armored-recovery" ? 1.55 : passive==="long-stride" ? 1.4 : 1;
  return mass*(e.state.abilityEffect==="forward-displacement"?3:1);
}

function targetScore(e,other,rule) {
  if(e===other || other.finish!=null) return Infinity;
  const gap=other.track.metres-e.track.metres;
  const side=Math.abs(other.track.side-e.track.side);
  if(rule.air) return e.state.jumpHeight>1.25 && other.state.grounded &&
    Math.abs(gap)<3.5 && side<1.85 ? Math.abs(gap)+side : Infinity;
  if(!other.state.grounded || gap < -rule.rear || gap>rule.front || side>rule.width) return Infinity;
  const distance=Math.hypot(gap,side);
  return rule.radius && distance>rule.radius ? Infinity : distance;
}

export function hasAbilityTarget(e,entries) {
  const rule=effects[e.state.abilityId];
  if(rule.air) return entries.some(o=>o!==e && o.finish==null && o.track.metres>e.track.metres &&
    o.track.metres-e.track.metres<9 && Math.abs(o.track.side-e.track.side)<2);
  return entries.some(o=>targetScore(e,o,rule)<Infinity);
}

export function resetInteractions(e) {
  e.hitTargets=new Set();
  e.casting=false;
  e.sideVelocity=0;
  e.protectedUntil=0;
  e.flashUntil=0;
  e.used=0;
}

// One continuous lateral impulse per distinct target per activation. A short
// guard limits stacked hits. The controller keeps full forward and steering input.
export function resolveInteractions(entries,line,clock,dt,record) {
  for(const e of entries) {
    const s=e.state;
    if(e.finish!=null || s.abilityStatus!=="active") { e.casting=false;continue; }
    if(!e.casting) { e.hitTargets.clear(); e.casting=true; e.used++; }
    const rule=effects[s.abilityId];
    if(rule.duration && s.abilityElapsed>rule.duration) continue;
    if(rule.single && e.hitTargets.size) continue;
    if(s.abilityId==="momentum-run" && Math.abs(s.steer)>0.38) continue;
    let nearest=null, best=Infinity;
    for(const other of entries) {
      if(e.hitTargets.has(other.slot) || (!rule.air && other.protectedUntil>clock)) continue;
      const d=targetScore(e,other,rule);
      if(!Number.isFinite(d)) continue;
      if(rule.single) {
        if(d<best) { best=d;nearest=other; }
      } else hit(e,other,rule);
    }
    if(nearest) hit(e,nearest,rule);
  }
  function hit(e,other,rule) {
    e.hitTargets.add(other.slot);
    if(!rule.air) {
      const lateral=other.track.side-e.track.side;
      const sign=Math.abs(lateral)>0.08 ? Math.sign(lateral) : (e.state.steer || (other.slot%2?1:-1))>0 ? 1 : -1;
      const power=rule.push/resistance(other);
      other.sideVelocity=sign*power*6.4;
      other.protectedUntil=clock+1.1;
      other.flashUntil=clock+0.36;
    }
    record(e,other,rule.kind,Boolean(rule.air));
  }
  for(const e of entries) {
    if(e.finish!=null || Math.abs(e.sideVelocity)<0.02) continue;
    const decay=Math.exp(-6.4*dt);
    const d=e.sideVelocity*(1-decay)/6.4;
    e.sideVelocity*=decay;
    e.controller.separate(d*e.track.tz,-d*e.track.tx);
    e.track=line.locate(e.state);
  }
}

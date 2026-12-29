import {project,policies} from '../shared/project.js';
const lens=project.lens.settings,response=project.reserve.response;
import {clamp} from './feedback.js';
export function pose(T,object,world,F){
 const bones=[];
 object.traverse(o=>{if(o.name)bones.push(o)});
 const find=n=>bones.find(o=>o.name.endsWith(n));
 const neck=find('-neck'),tail=find('-tail'),head=find('-head');
 const legs=['left','right','front-left','front-right'].map(side=>[find(side+'-leg'),find(side+'-foot')]).filter(a=>a.every(Boolean));
 const saved=[];
 let used=0;
 const remember=o=>{
  if(!o)return;
  const slot=saved[used++]??= [null,new T.Vector3(),new T.Quaternion(),new T.Vector3()];
  slot[0]=o;slot[1].copy(o.position);slot[2].copy(o.quaternion);slot[3].copy(o.scale);
 };
 const pos=new T.Vector3(),footP=new T.Vector3();
 function restore(){for(let i=0;i<used;i++){const [o,p,q,s]=saved[i];o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s)}used=0}
 function apply(s){
  const {time:t,age,steer,grounded,steady}=s;
  if(steady)return;
  remember(object);remember(neck);remember(tail);remember(head);
  const wave=Math.sin(t*4.1),land=Math.exp(-s.landAge*9);
  if(F[71]&&tail)tail.rotation.y+=wave*.24-steer*.16;
  if(F[72]&&neck&&s.gap<14)neck.rotation.x-=.24*clamp(1-s.gap/14);
  if(F[73]&&tail)tail.rotation.x+=Math.sin(age*18)*Math.exp(-age*4)*.42;
  if(F[74])object.scale.multiply(pos.set(1+.07*land,1-.13*land,1+.07*land));
  if(F[76])object.rotation.z-=steer*.155;
  if(F[78]&&head&&s.idle){head.rotation.y+=Math.sin(t*1.9)*.3;neck&&(neck.rotation.x+=wave*.09)}
  if(F[80])object.rotation.x+=s.pulse*(s.last==='miss'?-.17:.085);
  if(grounded&&s.fly!==true)for(const [leg,foot] of legs){
   remember(leg);remember(foot.parent);remember(foot);
   foot.getWorldPosition(pos);const y=world.sampleElevation(pos.x,pos.z),d=clamp(y+.09-pos.y,-.17,.17);
   if(F[75]){
    // Two-link sagittal solution. Preserve the airborne phase of each stride.
    const shin=foot.parent,hip=leg.getWorldPosition(footP);
    const A=shin.position.length(),B=foot.position.length();
    const dz=(pos.x-hip.x)*Math.sin(s.yaw)+(pos.z-hip.z)*Math.cos(s.yaw);
    const knee=r=>Math.acos(clamp((r*r-A*A-B*B)/(2*A*B),-1,1));
    const flex=clamp(knee(Math.hypot(dz,hip.y-pos.y-d))-knee(Math.hypot(dz,hip.y-pos.y)),-.48,.48);
    if(pos.y-y<.34){
     shin.rotation.x+=flex;
     leg.rotation.x-=flex*B/(A+B);
     foot.rotation.x-=flex*A/(A+B);
    }
   }
   if(F[77]){
    foot.getWorldPosition(pos);
    const dx=.3*Math.sin(s.yaw),dz=.3*Math.cos(s.yaw);
    const grade=(world.sampleElevation(pos.x+dx,pos.z+dz)-world.sampleElevation(pos.x-dx,pos.z-dz))/.6;
    if(pos.y-y<.34){
     pos.y+=clamp(y+.108-pos.y,-.15,.15);
     foot.position.copy(foot.parent.worldToLocal(pos));
     foot.rotation.x-=Math.atan(grade);
    }
   }
  }
 }
 return {apply,restore}
}
// Use the road tangent and an explicit screen anchor. Never accumulate camera
// state on the render camera itself, which can be reused for secondary views.
export function cameraRig(T,cam,world,F,field){
 let prev=null,trail=null;
 const ground=(x,z)=>world.sampleElevation(x,z);
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 function apply(s,dt){
  const {x,y,z,yaw,steady}=s,p=cam.position;
  const m=field?.human.track.metres??0,v=clamp(s.speed01??s.speed/25);
  const cut=!prev||m<prev.m-1||Math.hypot(x-prev.x,z-prev.z)>6||s.time<prev.time;
  const smooth=(rate)=>cut||!F[82]?1:1-Math.exp(-clamp(dt,.001,.1)*rate);
  const pulse=steady?0:(s.pulse||0)*project.effects.particles.shake,steer=s.steer||0;
  let fov=cam.fov,heading=yaw,rise=4;
  const shake=policies.lens.pulse(!!steady,!!F[84])?pulse:0;
  if(F[86]){
   // Interpolate an 18 metre route chord to avoid stepping through segment angles.
   const k=Math.floor(m/4)*4;
   if(!trail||trail.k!==k){
    const point=n=>{const a=field.point(Math.max(0,n));return {...a,y:ground(a.x,a.z)}};
    trail={k,a:point(k-4),b:point(k),c:point(k+14),d:point(k+18)};
   }
   const {a,b,c,d}=trail,u=clamp((m-k)/4);
   const span=key=>(1-u)*(c[key]-a[key])+u*(d[key]-b[key]);
   const route=Math.atan2(span('x'),span('z'));
   const grade=clamp(span('y')/18,-.52,.52);
   const aim=F[88]?yaw+.74*clamp(wrap(route-yaw),-.38,.38):yaw;
   heading=cut?aim:prev.heading+wrap(aim-prev.heading)*smooth(9);
   const opening=policies.lens.opening(!!steady,!!F[91])?lens.openingHeight*(1-clamp(s.time/lens.openingSeconds))**2:0;
   const jump=Math.max(0,s.jumpHeight||0);
   // Cap vertical lag on high launches so the race leader stays on screen.
   const height=y+1.06+(s.fly?1.65:0)+jump-Math.min(.79,jump*.32);
   const back=policies.lens.back(!!s.fly)+opening*.6+clamp(1.16-cam.aspect,0,.65)*2.4;
   const sx=Math.sin(heading),cz=Math.cos(heading);
   const desired=4.08-6.6*grade+opening+(s.fly?.15:0);
   rise=clamp(desired,2.55,7.4);
   if(F[85]){
    // Clear the sight line before orienting the lens. Short climbs need
    // a faster response than the return from a crest.
    for(let i=1;i<=4;i++){
     const q=i/4,terrain=ground(x-sx*back*q,z-cz*back*q);
     rise=Math.max(rise,(terrain+.78-height)/q);
    }
   }
   if(!cut){
    const eased=prev.rise+(rise-prev.rise)*smooth(rise>prev.rise?response.horizonEase*1.22:response.horizonEase*.65);
    rise=Math.max(eased,rise-.38);
   }
   // Keep every impulse local to the presentation camera. A reward opens the
   // view while a blocked lane pulls it in. Both settle without changing pace.
   const boost=s.sprint?response.boostFov:0;
   const lunge=(s.hit?1:-response.subtle)*lens.pulseFov*pulse;
   const hFov=lens.baseFov+(F[83]&&!steady?lens.speedFov*v+boost:0)-(F[89]?lunge:0);
   const weight=clamp(s.weight??1,.5,1.6);
   const compression=steady||s.fly?0:response.landKick*weight*Math.exp(-12*(s.landAge??4));
   const recoil=steady||!s.hit?0:response.impactKick*pulse*pulse;
   fov=cut?hFov:prev.fov+(hFov-prev.fov)*smooth(5);
   const lean=!steady&&F[88]?steer*lens.lean:0;
   const bias=cut?lean:prev.bias+(lean-prev.bias)*smooth(Math.abs(lean)>Math.abs(prev.bias)?12:8);
   const sway=lens.shakeX*shake*Math.sin(s.age*40);
   p.set(x-back*sx+cz*sway,height+rise-compression+recoil+lens.shakeY*shake*Math.cos(s.age*37),z-back*cz-sx*sway);
   const pitch=Math.atan2(rise-compression+recoil,back)-Math.atan(.258*Math.tan(fov*Math.PI/360));
   cam.lookAt(p.x+Math.sin(heading+bias),p.y-Math.tan(pitch),p.z+Math.cos(heading+bias));
   prev={m,x,z,heading,rise,fov,bias,time:s.time};
  }else{
   // Independently usable framing effects for projects without the chase rig.
   if(!cut&&prev.raw)p.lerp(prev.raw,1-smooth(16));
   if(!steady&&F[83])fov+=v*3;
   p.x+=.06*shake*Math.sin(s.age*40);p.y+=.04*shake*Math.cos(s.age*37);
   if(F[85])p.y=Math.max(p.y,ground(p.x,p.z)+1.35);
   if(!steady&&F[88])cam.rotateY(-steer*lens.lean);
   if(F[89])fov-=1.05*pulse;
   if(!steady&&F[91])p.y+=1.18*(1-clamp(s.time/2.2))**2;
   prev={m,x,z,heading,rise,fov,bias:0,time:s.time,raw:p.clone()};
  }
  cam.fov=clamp(fov,38,94);cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 return {apply,reset(){prev=trail=null}}
}

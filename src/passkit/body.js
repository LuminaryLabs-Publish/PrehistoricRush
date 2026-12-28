import {clamp} from './feedback.js';
export function pose(T,object,world,F){
 const bones=[];
 object.traverse(o=>{if(o.name)bones.push(o)});
 const find=n=>bones.find(o=>o.name.endsWith(n));
 const neck=find('-neck'),tail=find('-tail'),head=find('-head');
 const legs=['left','right','front-left','front-right'].map(side=>[find(side+'-leg'),find(side+'-foot')]).filter(a=>a.every(Boolean));
 const saved=[];
 const remember=o=>{if(o)saved.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()])};
 const pos=new T.Vector3(),footP=new T.Vector3();
 function restore(){for(const [o,p,q,s] of saved){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s)}saved.length=0}
 function apply(s){
  const {time:t,age,steer,grounded,steady}=s;
  if(steady)return;
  remember(object);remember(neck);remember(tail);remember(head);
  const wave=Math.sin(t*4.1),land=Math.exp(-s.landAge*9);
  if(F[71]&&tail)tail.rotation.y+=wave*.24-steer*.16;
  if(F[72]&&neck&&s.gap<14)neck.rotation.x-=.24*clamp(1-s.gap/14);
  if(F[73]&&tail)tail.rotation.x+=Math.sin(age*18)*Math.exp(-age*4)*.42;
  if(F[74])object.scale.multiply(new T.Vector3(1+.07*land,1-.13*land,1+.07*land));
  if(F[76])object.rotation.z-=steer*.155;
  if(F[78]&&head&&s.idle){head.rotation.y+=Math.sin(t*1.9)*.3;neck&&(neck.rotation.x+=wave*.09)}
  if(F[80])object.rotation.x+=s.pulse*(s.last==='miss'?-.17:.085);
  if(grounded&&s.fly!==true)for(const [leg,foot] of legs){
   remember(leg);remember(foot);
   foot.getWorldPosition(pos);const y=world.sampleElevation(pos.x,pos.z),d=clamp(y+.09-pos.y,-.17,.17);
   if(F[75]){
    // Solve one joint in the sagittal plane, constrain the residual at the foot.
    const local=leg.worldToLocal(pos.clone());const r=Math.hypot(local.y,local.z);
    const target=leg.worldToLocal(footP.set(pos.x,pos.y+d,pos.z));
    const current=Math.atan2(local.z,-local.y);
    leg.rotation.x+=clamp(current-Math.atan2(target.z,-target.y),-.25,.25);
    if(r&&Math.abs(d)>.001)foot.position.y+=d*.32;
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
export function cameraRig(T,cam,world,F){
 let prev=null;
 function apply(s,dt){
 const {x,y,z,yaw,speed01:v,steady}=s;
 const p=cam.position,raw=p.clone();
 let fov=cam.fov;
 if(!steady){
  if(F[82]&&prev&&prev.distanceTo(p)<5)p.lerp(prev,Math.exp(-dt*16));
  if(F[83])fov+=v*5;
  if(F[84]){p.x+=.17*s.pulse*Math.sin(s.age*50);p.y+=.11*s.pulse*Math.cos(s.age*44)}

  if(F[89]&&s.age<.6)fov-=3*s.pulse;
  if(F[91]&&s.time<1.2)p.y+=1.85*(1-clamp(s.time/1.2))**2;
 }
 if(F[86]){
  const dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz),height=y+1.06+s.jumpHeight*.45+(s.fly?.85:0);
  const scale=Math.min(1,8.12/Math.max(d,1));
  p.set(x+dx*scale,height+Math.max(2.21,Math.min(3.62,(p.y-height)*.54)),z+dz*scale);
  cam.lookAt(x+Math.sin(yaw)*6.5,height-.35,z+Math.cos(yaw)*6.5);
  fov=Math.min(57,fov);
 }
 if(F[85]){
  for(let i=1;i<=6;i++){
   const q=i/6,terrain=world.sampleElevation(x+(p.x-x)*q,z+(p.z-z)*q);
   const low=y+1.8+(p.y-y-1.8)*q;
   if(low<terrain+.54)p.y+=(terrain+.54-low)/q
  }
 }
 if(!steady&&F[88])cam.rotateY(-s.steer*.043);
 prev=raw;
 cam.fov=clamp(fov,38,94);cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 return {apply,reset(){prev=null}}
}

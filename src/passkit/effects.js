import {clamp} from './feedback.js';
export function clouds(T,scene,F,field,world){
 const root=new T.Group();scene.add(root);root.name='Race signals';
 const shapes=[new T.IcosahedronGeometry(1),new T.RingGeometry(.88,1,32),new T.BoxGeometry(),new T.OctahedronGeometry(1),new T.ConeGeometry(1,1,4)];
 const pools=shapes.map(geometry=>{const m=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}),380);m.count=0;m.frustumCulled=false;root.add(m);return m});
 const glow=new T.PointLight(0xffa22c,0,6);root.add(glow);
 const p=new T.Object3D(),c=new T.Color(),rand=i=>Math.abs(Math.sin(i*737.21)*714.19)%1;
 const trail=field.trail;
 function draw(s){
  const {x,y,z,yaw,speed01:v,time:t,age,steady}=s,ca=Math.cos(yaw),sa=Math.sin(yaw);
  const put=(k,u,h,f,w,a,b,col,rot=0)=>{
   const m=pools[k];if(m.count>=380)return;
   p.position.set(x+u*ca+f*sa,y+h,z+f*ca-u*sa);
   p.rotation.set(k===1?-1.571:rot,yaw,rot,'YXZ');p.scale.set(w,a,b);p.updateMatrix();
   m.setMatrixAt(m.count,p.matrix);m.setColorAt(m.count++,c.setHex(col))
  };
  pools.forEach(m=>m.count=0);
  const water=['shore','marsh'].includes(trail.kind),hit=s.last==='miss';
  const tone=hit?0xff723e:0xffdc6b,wet=0x76e5e8;
  const ground=s.jumpHeight<.18;
  glow.intensity=F[60]?s.pulse*13:0;glow.position.set(x,y+.85,z);
  if(F[97]&&age<.39&&s.last&&!hit){
   const life=steady?.25:age/.39;
   for(let i=0;i<8;i++){const a=i*.7854;put(3,Math.cos(a)*(1+life),1.24+Math.sin(a)*(1+life),0,.09,.28*(1-life),.09,0x6bffbd,a)}
  }
  if(!steady){
   if(F[56])for(let i=0;i<84;i++){
    const u=(rand(i*11)*2-1)*16,f=rand(i*3)*23-4,a=(rand(i+8)+t*.17)%1,r=.058*Math.sin(Math.PI*a);
    if(F[122]&&Math.abs(u)<3.5)continue;
    put(3,u+.68*Math.sin(i+t*.86),a*7.5,f,r,.09*Math.sin(Math.PI*a),r,trail.kind==='basalt'?0xff9b33:0xfff7a5,t+i);
   }
   if(ground)for(let i=1;i<=20;i++){
    const f=(t*2+i/20)%1,r=.077*(F[68]?(1-f)**1.7:1);
    put(0,(i%2?1:-1)*.5+(F[59]?.43*Math.sin(t*6+i*4)*f:0),.14+f*.51,-.82-3*f,r,r,r,F[57]?(water?wet:trail.sand):0xd3ae6b);
   }
   if(F[61]&&v>.83&&s.pulse>.48)for(let i=0;i<10;i++)for(let side of [-1,1])
    put(2,side*(.68+.12*Math.sin(t*6+i*.32)),.43+s.jumpHeight+.08*Math.cos(i*.5),-1-i*.26,.075*(1-i/11),.055*(1-i/11),.23,0xffdd8f);
   if(F[64])for(let i=1;i<=(F[122]?42:112);i++){
    const rain=water||trail.kind==='forest';
    if(F[122]&&Math.abs(rand(i)-.5)<.12)continue;
    put(2,rand(i)*30-15+Math.sin(i+t),((rand(i+10)*16+t*(rain?-9:1.2))%16+16)%16,rand(4*i)*34-7,.027,rain?.19:.064,.03,rain?0xa7d6db:trail.leaf,.19)
   }
   if(water&&F[65]&&ground&&!s.fly){
    for(let i=0;i<4;i++){const life=(t*1.8+i*.25)%1;put(1,0,.15,-life*4,.4+life,.22+life,.2,wet)}
   }
   if(age<.65){
    const life=age/.65;
    if(F[63])put(1,0,.28,-life,1+life*3,1+life*3,1,tone);
    for(let i=1;i<=22;i++){
     const a=i*2.4,dist=life*(2+rand(i)*2);
     if(F[58])put(3,Math.cos(a)*dist,1+Math.sin(a)*dist,-1,.1,.23,.1,tone,a);
     if(F[66]&&hit)put(2,Math.cos(a)*dist,.2+4*life*(1-life)*(1+rand(i)),Math.sin(a)*dist,.22,.32,.2,0x925331,life*8);
     if(F[67]&&life>.24)put(0,Math.sin(a)*dist,life*3+rand(i),-1-rand(i),.06,.06,.06,0xffffa6);
    }
   }
  }
  const mark=s.next;
  if(mark&&s.gap<48&&s.gap>0){
   const d=mark.side*2.15,f=s.gap;
   const pt=field.point(mark.m,d),h=world.sampleElevation(pt.x,pt.z)-y;
   const side=(pt.x-x)*ca-(pt.z-z)*sa,along=(pt.x-x)*sa+(pt.z-z)*ca;
   if(F[102])for(const l of [-1,1]){
    const col=mark.type==='rest'?0x66ffbe:mark.type==='pass'?0x5ecfff:0xffbe32;
    put(2,side+l*1.1,h+.78,along,.15,1.56,.15,col);
    put(3,side+l*1.1,h+1.67,along,.27,.32,.27,col);
   }
   if(F[69]&&s.gap<24)for(const k of [0,1]){
    const r=1.12+.21*Math.sin(steady?0:t*7)+k*.29;
    put(1,side,h+.26,along,r,r*1.4,.1,0xffcc57);
   }
   if(F[98])for(let i=0;i<3;i++)put(3,side,h+1.65+.22*i,along-i*1.22,.23,.31,.23,0xffdc68);
   if(F[103])for(let i=0;i<3;i++)for(const sign of [-1,1])put(2,side+sign*.39,h+.19,along-i*1.12-2,.92,.14,.31,0xffe8ac,sign*.46);
   if(F[100]&&['gate','cut'].includes(mark.type)&&!s.destroyed)
    for(let i=0;i<7;i++)put(2,side-1+i*.32,h+.34,along,.13,.65,.15,0x9b6336,.12*Math.sin(i));
  }
  if(F[100]&&hit&&age<.52&&s.broken){
    for(let i=0;i<7;i++)put(2,(i-3)*(.31+age),.35+age*(6-i*.17)-9*age*age,-age*6,.13,.65,.15,0x9b6336,i*age*6)
  }
  if(F[101]&&hit&&age<.7)for(let i=0;i<5;i++){
   const q=clamp((age-i*.085)*4);if(q>0&&q<1)put(1,(i-2)*.66,.42,i*.63,q*1.4,q*1.4,1,tone);
  }
  if(F[90]&&s.staminaFraction<.98)for(let i=0;i<Math.ceil(s.staminaFraction*8);i++)put(2,(i-3.5)*.19,.26,-1.88,.14,.06,.21,0x7cebaa);
  if(F[99]&&!hit&&age<.8)for(let i=-2;i<=2;i++)put(3,i*.44,2.3+(steady?0:age*1.72)-Math.abs(i)*.16,0,.14,.26,.14,tone);
  if(F[123]&&s.steady&&mark&&s.gap<56){const left=mark.side;for(let i=0;i<3;i++)put(4,left*(1.25+i*.3),2.8,1,.19,.36,.19,0xfff8dc,-left*Math.PI/2)}
  for(const m of pools){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
 }
 return {draw,pools}
}

import {project} from '../shared/project.js';
import {noise} from './sculpt.js';
import {clamp} from '../passkit/feedback.js';

const {particles:cfg,response,airborne}=project.effects;
const {weatherLength:length,weatherBehind:behind,weatherAhead:ahead}=project.streaming.settings;
// Parse the five source palettes once outside the particle upload loop.
const colors=Object.fromEntries(Object.entries(airborne).map(([id,p])=>[id,{
  ...p,mote:parseInt(p.mote.slice(1),16),weather:parseInt(p.weather.slice(1),16),soil:parseInt(p.soil.slice(1),16)
}]));
const dyes=Object.fromEntries(['amber','draft','rush','safe'].map(k=>[k,parseInt(project.reserve.look[k].slice(1),16)]));
const TAU=Math.PI*2,fract=x=>x-Math.floor(x);

// Stable seeds in route cells. Moving the camera cannot translate a mote.
// A cell may be retired and visited again without changing any trajectories.
export function weather(field,land,put,F){
  const {trail}=field,air=colors[trail.world],cells=new Map();
  let cell=-Infinity,shown=0;
  function create(n){
    const row=[];
    for(let i=0;i<cfg.perCell;i++){
      const k=trail.seed+n*cfg.perCell+i;
      const side=(noise(k+.19)>.5?1:-1)*(3.9+noise(k+.27)*12);
      const m=(n+noise(k+.1))*length;
      const p=field.point(Math.max(0,m),side);
      const rain=i%3===0;
      const speed=rain?air.fall:.43+.81*noise(k+.96);
      row.push({m,x:p.x+Math.sin(p.yaw)*Math.min(0,m),z:p.z+Math.cos(p.yaw)*Math.min(0,m),
        y:land.groundHeight(m,side)??0,phase:noise(k+.63),size:.022+noise(k+.31)*.019,rain,speed});
    }
    return row;
  }
  function draw(m,t){
    const current=Math.floor(m/length);
    if(current!==cell){
      cell=current;
      for(const k of cells.keys())if(k<current-behind||k>current+ahead)cells.delete(k);
      for(let k=current-behind;k<=current+ahead;k++)if(!cells.has(k))cells.set(k,create(k));
    }
    shown=0;
    for(const row of cells.values())for(const b of row){
      if(!F[b.rain?64:56])continue;
      const span=b.rain?12:7,age=fract(b.phase+t*b.speed/span);
      const wave=b.phase*TAU+t*.91;
      const x=b.x+air.wind*(Math.sin(wave)*.46+age-.5),z=b.z+.34*Math.cos(wave);
      const y=b.y+.26+age*span;
      const fade=clamp(Math.min(age,1-age)*9)*clamp((b.m-m+behind*length)/10)*clamp((m+ahead*length-b.m)/12);
      if(fade<=0)continue;
      const r=b.size*fade;
      put(b.rain?2:3,x,y,z,r,b.rain&&air.fall< -2?r*4.8:r*1.35,r,0,b.rain?air.weather:air.mote,
        b.rain?.14:wave,b.rain?1:1.48);
      shown++;
    }
  }
  return {draw,get shown(){return shown},get cells(){return cells.size}};
}

// Time is the race clock. Birth coordinates are copied once. No particle
// reads a moving parent's transform again after launch.
export function traces(field,world,put,F,glow){
  const {trail,human}=field,air=colors[trail.world];
  const wet=trail.kind==='marsh'||trail.kind==='shore';
  const slots=Array.from({length:cfg.capacity},()=>({life:0}));
  const totals={stride:0,boost:0,impact:0,land:0,clear:0,brush:0};
  const flash={x:0,y:0,z:0,time:-10,strength:0};
  const old={time:-1,x:0,y:0,z:0,fast:false,air:0};
  let pointer=0,serial=0,lastFoot=0,side=1,alive=0,reported=-1,lastHit=-1,contact=false;
  function reset(){
    for(const b of slots)b.life=0;
    old.time=-1;old.air=0;old.fast=false;flash.time=-10;
    pointer=serial=alive=lastFoot=0;reported=lastHit=-1;side=1;contact=false;
    for(const k in totals)totals[k]=0;
    glow.intensity=0;
  }
  function launch(k,x,y,z,t,vx,vy,vz,life,r,color,shine=1,pitch=0,bank=0){
    const b=slots[pointer];
    pointer=(pointer+1)%slots.length;
    Object.assign(b,{k,x,y,z,t,vx,vy,vz,life,r,color,shine,pitch,bank});
  }
  function burst(kind,x,y,z,yaw,t,power=1){
    const [amount,width,force]=response[kind],stride=kind==='stride',boost=kind==='boost';
    const hit=kind==='impact',landed=kind==='land',clear=kind==='clear';
    const sn=Math.sin(yaw),cs=Math.cos(yaw),base=++serial*29;
    const tone=hit?dyes.rush:clear?dyes.safe:boost?dyes.amber:wet?dyes.draft:air.soil;
    totals[kind]++;
    if(!stride&&kind!=='brush'){
      Object.assign(flash,{x,y:y+.47,z,time:t,strength:power*(hit?9:landed?6:boost?5:3)});
      glow.position.set(flash.x,flash.y,flash.z);glow.color.set(tone);
      if(F[63]&&(hit||landed||clear)){
        const h=(dx,dz)=>world.sampleElevation(x+dx,z+dz);
        const pitch=Math.atan((h(0,-.5)-h(0,.5))),bank=Math.atan((h(.5,0)-h(-.5,0)));
        launch(1,x,y+.085,z,t,0,0,0,.25,width*power,tone,1.52,pitch,bank);
      }
    }
    if(stride&&wet&&F[65]&&serial%3===1)launch(1,x,y+.05,z,t,0,0,0,.29,.34,0x7debff);
    for(let i=0;i<amount;i++){
      const k=base+i,a=TAU*noise(k),d=force*(.38+.58*noise(k+.5))*power;
      const speed=boost?-d*1.52:stride?-1.45:Math.sin(a)*d;
      const lateral=Math.cos(a)*d*(boost?.37:1);
      const spark=!stride&&F[58]&&(i%3===0||clear);
      const size=(.66+noise(k+.75)*.65)*cfg.footRadius*(spark?.75:stride?1:1.42);
      const u=boost?(i%2?-.36:.36):Math.cos(a)*width*.13;
      const life=(stride?.28:cfg.burstSeconds)*(.78+.43*noise(k+.1));
      launch(spark?3:hit&&i%2&&F[66]?2:0,x+u*cs,y+(boost?.29:spark?.24:.083),z-u*sn,t,
        cs*lateral+sn*speed,(.34+.7*noise(k+.3))*force*power,-sn*lateral+cs*speed,
        life,size,spark||boost?tone:air.soil,spark?2.35:boost?1.6:1);
    }
  }
  function draw(s){
    const {time:t,x,y,z,yaw}=s;
    if(t<old.time||t-old.time>1.2||s.idle||s.steady){
      if(old.time>=0||alive)reset();
    }
    if(s.idle||s.steady||s.status!=='game'){glow.intensity=0;return}
    const ground=s.grounded&&s.jumpHeight<.08&&!s.fly;
    const fast=s.paceMode==='sprint'||human.surge>t;
    if(t>old.time){
      if(ground&&old.air>.14)burst('land',x,y,z,yaw,t,clamp(.51+old.air*.24+(s.weight??1)*.17,.66,1.18));
      old.air=ground?0:Math.max(old.air,s.jumpHeight);
      if(fast&&!old.fast&&F[61])burst('boost',x,y+s.jumpHeight,z,yaw,t);
      if(ground&&s.step){
        const sn=Math.sin(yaw),cs=Math.cos(yaw),u=s.step*(.26+.09*s.weight);
        const px=x+u*cs-sn*.5,pz=z-u*sn-cs*.5;
        const py=world.sampleElevation(px,pz);
        burst('stride',px,py,pz,yaw,t,clamp((fast?.95:.7)*s.weight,.55,1.22));
        if(fast&&F[61])launch(2,px,py+.2,pz,t,-sn*2.9,.37,-cs*2.9,.19,.04,dyes.amber,2,0,yaw);
      }else if(ground&&s.step===undefined&&old.time>=0){
        // Consumers without an articulated model use a distance fallback.
        const d=Math.hypot(x-old.x,z-old.z);
        // Spawn along the travelled segment, independent of display cadence.
        if(d>0&&d<14){
          let distance=cfg.footSpacing-lastFoot;
          for(;distance<=d;distance+=cfg.footSpacing){
            const f=distance/d,sn=Math.sin(yaw),cs=Math.cos(yaw),u=side*.36;
            const px=old.x+(x-old.x)*f+u*cs-sn*.59,pz=old.z+(z-old.z)*f-u*sn-cs*.59;
            const py=old.y+(y-old.y)*f,time=old.time+(t-old.time)*f;
            burst('stride',px,py,pz,yaw,time,fast?1.16:.8);
            if(fast&&F[61])launch(2,px,py+.26,pz,time,-sn*2.9,.37,-cs*2.9,.21,.045,0xffcd54,2,0,yaw);
            side=-side;
          }
          lastFoot=d-distance+cfg.footSpacing;
        }else if(d>=14)lastFoot=0;
      }
      if(s.event){
        const hit=s.event==='miss'||s.event==='blocked';
        const mark=trail.events[human.lastChoice.i],p=mark?field.point(mark.m,mark.side*2.18):s;
        burst(hit?'impact':'clear',p.x,world.sampleElevation(p.x,p.z),p.z,p.yaw,t,hit?1:.88);
        if(hit)lastHit=t;
      }
      // The field only reports confirmed abilities, including peer results.
      for(const e of field.events??[]){
        if(e.air||e.clock<=reported||t-e.clock>.24)continue;
        const target=e.target===human.profile.id?human:field.rivals.find(r=>r.profile.id===e.target);
        if(!target||Math.abs(target.track.metres-human.track.metres)>32)continue;
        const r=target.state;
        burst('impact',r.x,r.y+r.jumpHeight,r.z,r.yaw,e.clock,target===human?1:.75);
        lastHit=t;
      }
      reported=field.events?.at(-1)?.clock??reported;
      const near=ground&&field.rivals.find(r=>r.finish==null&&r.state.jumpHeight<.12&&
        ((r.track.metres-human.track.metres)/4.6)**2+((r.track.side-human.track.side)/1.72)**2<1.01);
      if(near&&!contact&&t-lastHit>cfg.cooldown){
        const r=near.state;
        burst('brush',(x+r.x)*.5,(y+r.y)*.5,(z+r.z)*.5,yaw,t);
      }
      contact=!!near;
      Object.assign(old,{time:t,x,y,z,fast});
    }
    glow.intensity=F[60]?flash.strength*clamp(1-(t-flash.time)/project.reserve.response.groundPulse)**2:0;
    alive=0;
    for(const b of slots){
      const age=t-b.t;
      if(!b.life||age<0||age>=b.life)continue;
      const f=age/b.life;
      if(b.k===1){
        const radius=b.r*(.23+f*.85);
        put(1,b.x,b.y-f*.012,b.z,radius,radius,1,0,b.color,0,(1-f)*b.shine,b.pitch,b.bank);
      }else{
        const r=b.r*(1-f)**(F[68]?1.24:.77),streak=b.k===2&&b.shine===2;
        const h=b.y+age*(b.vy-.5*cfg.gravity*age);
        put(b.k,b.x+age*b.vx,h,b.z+age*b.vz,r,b.k===3?r*1.66:r,streak?r*4.1:r,
          streak?b.bank:f*5,b.color,streak?0:f*6,b.shine);
      }
      alive++;
    }
  }
  return {draw,reset,flash,snapshot:()=>({alive,emissions:{...totals},anchor:[flash.x,flash.y,flash.z],birth:flash.time})};
}

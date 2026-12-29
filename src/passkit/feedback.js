// Bounded event envelopes. All time quantities are seconds.
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export function pace(speed,want,response,dt,air,F){
 const w=F[95]?1-Math.exp(-response*dt*(want>speed?1.16:.92)):clamp(dt*response);
 return speed+(want-speed)*w*(F[96]&&air&&speed>want?.47:1)
}
export function timing(hit,bonus,steady,F){
 if(steady)return 1;
 if(F[92]&&hit<.048)return 0;
 return F[93]&&bonus<.35?.68+.32*clamp(bonus/.35):1
}
export function queueJump(stamp,now,grounded,F){
 return !!F[94]&&grounded&&now>=stamp&&now-stamp<.13
}
export function restore(stamina,win,F){
 return F[105]&&win?Math.min(.035,Math.max(0,1-stamina)):0
}
export function difficulty(count,F){
 return F[104]?clamp(1.12-count*.014,.986,1.12):1
}
export function haptic(kind,enabled,steady,buzz){
 if(!enabled||steady||!buzz)return false;
 return buzz(kind==='miss'?[22,35,18]:[13])
}
export function music(level,speed,age,F){
 return clamp(level+(F[112]?clamp(speed)*.095:0),0,.45)*(F[114]?1-.56*clamp(1-age/.42):1)
}
const buffers=new WeakMap();
export function voice(c,F,{kind='forest',pan=0,blocked=false,step=1,impact=false,ambience=false,habitat,weight=1}={}){
 let bank=buffers.get(c);
 if(!bank){bank=new Map();buffers.set(c,bank)}
 const t=c.currentTime,buf=(d,seed)=>{
 const size=Math.round(c.sampleRate*d),key=size+':'+seed;
 if(bank.has(key))return bank.get(key);
 const b=c.createBuffer(1,size,c.sampleRate),a=b.getChannelData(0);
 bank.set(key,b);
 for(let i=0;i<a.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;a[i]=seed/2147483648-1}return b};
 const mix=c.createGain(),spatial=c.createStereoPanner(),filter=c.createBiquadFilter();
 mix.gain.value=F[114]?.58:1;spatial.pan.value=F[106]?clamp(pan,-1,1):0;
 filter.frequency.value=F[108]&&blocked?460:11000;
 filter.connect(spatial).connect(mix).connect(c.destination);
 // One room response per context, shared by all spatial voices.
 if(F[107]){
   if(!bank.reverb){
     const reverb=c.createConvolver(),ir=buf(habitat?.decay??(kind==='basalt'?.48:.23),44),a=ir.getChannelData(0);
     for(let i=0;i<a.length;i++)a[i]*=(1-i/a.length)**3;
     reverb.buffer=ir;const wet=c.createGain();wet.gain.value=F[114]?.16:.29;
     reverb.connect(wet).connect(c.destination);bank.reverb=reverb;
   }
   spatial.connect(bank.reverb);
 }
 const variation=F[111]?1+.094*Math.sin(step*4.1):1;
 const freq=F[110]?(habitat?.tone??820)*(ambience?1.8:impact?.75:1.25)/Math.sqrt(weight):820;
 const layers=ambience?(F[109]?[.55,1.6]:[]):impact&&F[113]?[1,.16,2.7]:[1];
 for(const scale of layers){
 const src=c.createBufferSource(),g=c.createGain(),tone=c.createBiquadFilter(),len=ambience?1.45:impact?.21:.102;
 src.buffer=buf(len+.12,F[111]?step%6+8:8);src.playbackRate.value=variation;
 tone.frequency.value=freq*scale*variation;tone.type=ambience?'bandpass':'lowpass';
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(ambience?.011:impact?.13:.06,t+(ambience?.27:.008));
 g.gain.exponentialRampToValueAtTime(.0001,t+len);src.connect(tone).connect(g).connect(filter);src.start(t);src.stop(t+len+.02)
 }
}
import {project} from '../shared/project.js';
export function soundscape(F,field,enabled,steady,signal){
 const habitat=project.reserve.places[field.trail.world];
 let ctx,nextStep=0,step=0,wind=0,clock=-1,age=10;
 const audio=document.querySelector('[data-tour-sound]');
 const unlock=()=>{if(enabled()&&window.AudioContext){ctx??=new AudioContext();ctx.resume().catch(()=>{})}};
 addEventListener('keydown',unlock,{signal});addEventListener('pointerdown',unlock,{signal});
 const hush=()=>{ctx?.suspend().catch(()=>{});if(F[115]&&navigator.vibrate)navigator.vibrate(0)};
 addEventListener('blur',hush,{signal});addEventListener('pagehide',hush,{signal});
 signal?.addEventListener('abort',()=>ctx?.close().catch(()=>{}),{once:true});
 return function(s){
  if(clock>s.time){wind=nextStep=step=0;age=10}
  clock=s.time;
  if(!enabled()||document.hidden){if(ctx?.state==='running')hush();return}
  if(s.event)age=0;else age+=s.dt;
  if(audio)audio.volume=music(.25,s.speed01,age,F);
  if(s.event)haptic(s.event,F[115]&&localStorage.getItem('rush.haptics')==='on',steady(),navigator.vibrate?.bind(navigator));
  if(!ctx||ctx.state!=='running'||s.status!=='game')return;
  const opts={kind:field.trail.kind,step,habitat,weight:s.weight??1,blocked:field.human.offCourse,
    pan:clamp((s.steer||0)*.34-(s.step||0)*.32,-1,1)};
  if(s.time>wind&&F[109]){wind=s.time+1.05;voice(ctx,F,{...opts,ambience:true})}
  if(s.event||s.landing&&!s.fly){
    const mark=s.event&&field.trail.events[field.human.lastChoice?.i];
    voice(ctx,F,{...opts,impact:true,pan:mark?-mark.side*.53:0});
  }else if(!s.fly&&s.grounded&&!s.idle&&(s.step===undefined?s.time>=nextStep&&s.speed>1:s.step)){
    nextStep=s.time+clamp(4.4/s.speed,.16,.46);step++;voice(ctx,F,opts)
  }
 }
}

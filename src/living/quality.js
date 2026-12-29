import {project,policies} from '../shared/project.js';
const rules=project.rendering.settings;
export function budget(surface,compact){
  const r=surface.renderer;
  let start=0,samples=0,avg=0,recovered=0;
  const mobile=()=>matchMedia('(pointer:coarse)').matches||innerWidth<650;
  let target=1000/(mobile()?rules.mobileFPS:rules.desktopFPS);
  let w=innerWidth,h=innerHeight,frame=0;
  const ceiling=()=>Math.min(devicePixelRatio,1.65,Math.sqrt((compact?rules.compactPixels:rules.fullPixels)/(innerWidth*innerHeight)));
  r.userData??={};r.userData.performanceMode=mobile()||compact;
  r.setPixelRatio(ceiling());
  return function tune(now,sun){
    const delta=now-start;start=now;
    if(w!==innerWidth||h!==innerHeight){
      w=innerWidth;h=innerHeight;recovered=avg=samples=0;
      target=1000/(mobile()?rules.mobileFPS:rules.desktopFPS);
      r.setPixelRatio(Math.min(ceiling(),Math.max(r.getPixelRatio(),ceiling()*rules.minimumRatio)));
      if(mobile())r.userData.performanceMode=true;
    }
    if(delta<3||document.hidden||delta>1500)return;
    avg+=Math.min(120,delta);
    if(++samples===rules.samples){
      const ratio=avg/(samples*target);
      const gain=policies.rendering.scale(ratio);
      recovered=ratio<1.04?recovered+1:0;
      if(ratio>1.19)r.userData.performanceMode=true;
      if(!compact&&recovered>=rules.recovery)r.userData.performanceMode=false;
      const old=r.getPixelRatio(),hi=ceiling();
      const next=Math.max(hi*rules.minimumRatio,Math.min(hi,old*(gain>1&&recovered<rules.recovery?1:gain)));
      if(Math.abs(next-old)>.014)r.setPixelRatio(next);
      avg=samples=0;
    }
    if(sun){
      sun.shadow.autoUpdate=false;
      sun.shadow.needsUpdate=frame++%rules.shadowCadence===0;
    }
  };
}

import {getRacerRosterDetails} from "../racers/racer-roster.js";

// A lightweight live course map for multiplayer on machines without a free
// WebGL context. Uses the same world, player, camera target and simulation.
export function mapSurface(host){
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{alpha:false});
  canvas.style.cssText="width:100%;height:100%;display:block";
  host.appendChild(canvas);
  function setSize(w,h){canvas.width=w;canvas.height=h;}
  setSize(innerWidth,innerHeight);
  return {canvas,ctx,setSize};
}
export function createMapView(THREE,{renderSurface,gameplay,world}){
  const {canvas,ctx:g}=renderSurface;
  const field=gameplay.field,camera=new THREE.OrthographicCamera(-1,1,1,-1,0.1,100);
  const colors=new Map(field.order.map(e=>[e,getRacerRosterDetails(e.profile.id).accent]));
  let last=-Infinity;
  function disc(x,y,r,fill){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();
  }
  function draw(pose,framing) {
    const time=performance.now();
    if(time-last<62)return;
    last=time;
    const w=canvas.width,h=canvas.height,hero=field.human,m=hero.track.metres;
    const yaw=field.point(m).yaw,c=Math.cos(yaw),s=Math.sin(yaw);
    const zoom=Math.min(h/49,w/28);
    camera.position.set(pose.x,pose.y+40,pose.z);
    const pt=({x,z})=>[w/2-((x-pose.x)*c-(z-pose.z)*s)*zoom,
      h*0.69-((z-pose.z)*c+(x-pose.x)*s)*zoom];
    const screen=(at,side)=>pt(field.point(at,side));
    g.fillStyle="#244f3c";g.fillRect(0,0,w,h);
    const first=Math.floor((m-25)/3),end=first+26;
    for(let i=first;i<end;i++)for(const sign of [-1,1])for(let k=0;k<4;k++){
      const f=Math.sin((i*7+k*59)*sign),r=zoom*(1.65+f*0.72);
      const [x,y]=screen(i*3+1.2*f,(7.5+4.3*k+f*1.8)*sign);
      disc(x+4,y+5,r,"#163c30");disc(x,y,r,f>0?"#32714b":"#397a4b");
      disc(x-r*0.18,y-r*0.24,r*0.7,f>0?"#559355":"#488551");
    }
    for(const [size,color] of [[10.2,"#366343"],[8.9,"#83a654"],[7.4,"#c6a363"],[6.9,"#e4c782"]]){
      g.beginPath();g.strokeStyle=color;g.lineWidth=size*zoom;g.lineJoin="round";
      for(let i=first;i<end;i++)g.lineTo(...screen(3*i,0));g.stroke();
    }
    for(let i=first;i<end;i++)for(const sign of [-1,1]){
      const [x,y]=screen(i*3,sign*3.45);
      disc(x,y,zoom*0.14,i%2?"#fff1b4":"#947347");
    }
    if(m>field.goalDistance-40){
      for(let i=0;i<14;i++){
        const [x,y]=screen(field.goalDistance,(i-6.5)*0.5);
        g.fillStyle=i%2?"#122e25":"white";g.fillRect(x-zoom*0.25,y,zoom*0.52,zoom);
      }
    }
    for(const e of [...field.rivals,hero]){
      const local=e===hero,r=local?pose:e.state;
      let [x,y]=pt(r);
      if(y< -30||y>h+30)continue;
      const radius=Math.max(6,zoom*(local?1.07:0.93));
      disc(x+2,y+3,radius,"#162b2480");y-=r.jumpHeight*zoom*0.7;
      if(e.flashUntil>field.clock||r.abilityStatus==="active")disc(x,y,radius+6,"#a7ffdaaf");
      disc(x,y,radius+2,local?"#ffce45":"#17332b");
      disc(x,y,radius,colors.get(e));
      g.fillStyle="#102824";g.font="900 "+Math.max(10,radius*1.15)+"px system-ui";
      g.textAlign="center";g.textBaseline="middle";g.fillText(e.place,x,y);
      if(local){g.font="900 11px system-ui";g.fillStyle="#142d23";g.fillText("YOU",x,y+radius+12);}
    }
  }
  return {renderer:renderSurface,camera,draw,qualityProfile:{rendererPreference:"map"},
    snapshot:()=>({playerPresentation:"course-map",map:true,terrainPatchCount:0,activeForestPatches:0,
      treeFidelityPackageCount:0,playerElevation:world.sampleElevation(field.human.state.x,field.human.state.z)})};
}

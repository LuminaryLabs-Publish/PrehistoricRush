import {project} from '../shared/project.js';
import {mapShot} from './director.js';
import {laneLabel} from '../domains/prehistoric-rush/trail.js';

const $=s=>document.querySelector(s);
const config=project.world.atlas;
const slide=t=>t*t*(3-2*t);

// Use the same WebGL canvas throughout. Render the map only while the camera
// is moving or a selection changes, then leave the final frame in place.
export function cartography(T,ctx){
  const {camera,scene,renderer}=ctx.surface,box=$('#map-frame'),canvas=renderer.domElement;
  let detail=false,active=null,move=0,background,finish,view,ratio;
  const stamps=$('#stations'),hidden=[];
  function isolate(){
    // Ground-level streamed meshes occlude the relief when seen from above.
    for(const child of scene.children){
      if(child!==ctx.atlas.base&&!child.isLight&&child.visible){hidden.push(child);child.visible=false}
    }
  }
  function square(){
    const {left,top,width}=box.getBoundingClientRect(),s=Math.floor(width);
    Object.assign(canvas.style,{position:'absolute',left:left+'px',top:top+'px'});
    // Supersample static contour and route ink within a fixed pixel budget.
    const pixels=Math.min(2*s,project.rendering.settings.atlas.maxPixels);
    renderer.setSize(s,s);
    if(renderer.getPixelRatio()!==pixels/s)renderer.setPixelRatio(pixels/s);
    camera.aspect=1;
  }
  function stop(){
    cancelAnimationFrame(move);finish?.();finish=null;
  }
  function reset(){
    if(!active)return;
    stop();active=null;detail=false;
    ctx.atlas.ink(false);scene.background=background;
    for(const child of hidden.splice(0))child.visible=true;
    Object.assign(canvas.style,{position:'',left:'',top:''});
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
  }
  function display(id,zoom=false,animate=true){
    const opening=!active;
    stop();
    if(opening){ratio=renderer.getPixelRatio();isolate();background=scene.background;scene.background=new T.Color(project.terrain.sea)}
    const old=view;
    active=id;detail=zoom;
    box.dataset.detail=String(zoom);
    $('#scale-toggle').textContent=zoom?'−  Whole world':'+  Inspect route';
    $('#scale-toggle').setAttribute('aria-expanded',String(zoom));
    const {stage}=ctx.atlas.routes.get(id);
    square();
    view=mapShot(T,ctx,id,zoom);
    const {position,target,labels,marks,width}=view;
    const scale=zoom?250:1000;
    $('#distance-key').textContent=zoom?'250 m':'1 km';
    $('#distance-key').style.width=scale/width*100+'%';
    const place=(el,v)=>{
      const p=v.clone().project(camera);
      el.style.left=(p.x+1)*50+'%';el.style.top=(1-p.y)*50+'%';
    };
    for(const label of labels){
      const el=$('[data-pin="'+label.id+'"]');
      place(el,label.point);
      el.setAttribute('aria-pressed',String(label.id===id));
      el.title=project[label.id].recipe.name;
    }
    stamps.replaceChildren();
    if(detail)marks.forEach((point,i)=>{
      const gate=stage.gates[i-1],el=document.createElement(gate?'button':'span');
      if(gate){
        const name=project.composition.gates[id][i-1].name;
        el.title=name+' · '+gate.m+' m · '+laneLabel(gate.side);
        el.setAttribute('aria-label',el.title);
        el.onclick=()=>{
          $('#risk').textContent=el.title+' · '+stage.hint+' or stay in the middle.';
          for(const b of stamps.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===el));
        };
      }else{
        el.className=i?'flag':'start';
        el.textContent=i?'Finish':'Start';
      }
      place(el,point);stamps.append(el);
    });
    scene.fog=null;
    const draw=()=>{camera.updateMatrixWorld();renderer.render(scene,camera)};
    const steady=document.documentElement.dataset.prehistoricReducedMotion==='true';
    if(!animate||opening||steady||old.position.distanceTo(position)<1){
      draw();box.removeAttribute('aria-busy');return Promise.resolve();
    }
    box.setAttribute('aria-busy','true');
    const start=performance.now(),pivot=new T.Vector3();
    return new Promise(resolve=>{
      finish=resolve;
      function step(stamp){
        const t=slide(Math.max(0,Math.min(1,(stamp-start)/config.zoomMs)));
        camera.position.lerpVectors(old.position,position,t);
        camera.position.y+=Math.sin(t*Math.PI)*old.target.distanceTo(target)*.44;
        camera.lookAt(pivot.lerpVectors(old.target,target,t));draw();
        if(t<1)move=requestAnimationFrame(step);
        else{box.removeAttribute('aria-busy');finish=null;resolve()}
      }
      move=requestAnimationFrame(step);
    });
  }
  return {display,reset,get detail(){return detail},get active(){return active}};
}

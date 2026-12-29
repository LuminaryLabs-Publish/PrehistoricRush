import {project,policies} from '../shared/project.js';
const lod=project.lod.settings;
// Reduce each rigid articulated part in its own coordinates. Reuse the painted vertex
// channels, bones and animation. No visual mesh enters the simulation or room state.
function simplify(T,g,level){
  const source=g.userData.fullDetail??=g.index;
  if(!level||source.count<42)return source;
  const slots=g.userData.meshLevels??=[];
  if(slots[level])return slots[level];
  const p=g.attributes.position;
  if(!g.boundingBox)g.computeBoundingBox();
  const min=g.boundingBox.min,size=g.boundingBox.getSize(new T.Vector3());
  const k=lod.divisions[level]/Math.max(size.x,size.y,size.z,.0001);
  const group=new Map(),map=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=Math.round((p.getX(i)-min.x)*k),y=Math.round((p.getY(i)-min.y)*k),z=Math.round((p.getZ(i)-min.z)*k);
    const code=(x<<16)+(y<<8)+z;
    if(!group.has(code))group.set(code,i);
    map[i]=group.get(code);
  }
  const ids=[];
  for(let i=0;i<source.count;i+=3){
    const a=map[source.getX(i)],b=map[source.getX(i+1)],c=map[source.getX(i+2)];
    if(a!==b&&a!==c&&b!==c)ids.push(a,b,c);
  }
  return slots[level]=ids.length>=12?new T.BufferAttribute(new source.array.constructor(ids),1):source;
}
export function updateRacers(T,pack,hero,camera,dt){
  const factor=innerHeight/(2*Math.tan(camera.fov*Math.PI/360));
  for(const [id,model] of pack){
    const o=model.object,record=o.userData;
    if(!o.visible)continue;
    const size=record.size;
    const pixels=factor*Math.max(size.y,size.x*.82)/Math.max(1,o.position.distanceTo(camera.position));
    const old=record.level??0;
    const target=id===hero?0:policies.lod.level(pixels);
    const level=id===hero||target===old?target:policies.lod.level(pixels*(1+Math.sign(target-old)*lod.hysteresis));
    if(old!==level){
      record.elapsed=(record.elapsed||0)+dt;
      if(id!==hero&&record.elapsed<.1)continue;
      record.level=level;record.elapsed=0;
      o.traverse(node=>{
        if(node.isMesh&&node.geometry.index)node.geometry.setIndex(simplify(T,node.geometry,level));
      });
    }else record.elapsed=0;
  }
}

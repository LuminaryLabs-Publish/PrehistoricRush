import {project} from '../shared/project.js';
import {listRacerProfiles} from '../racers/racer-catalog.js';
import {fetchRacerModelAsset} from '../services/racer-model-service.js';
import {createThreePrebuiltRacerModel} from '../render/three-prebuilt-racer-model.js';

export const racers=listRacerProfiles({playableOnly:true});
const palette=project.models.dyes,defaults={skin:0,belly:0,accent:0,motif:0,feature:1};
const key=id=>'rush.livery.1.'+id;
export function preset(id){
  let raw;
  try{raw=JSON.parse(localStorage.getItem(key(id)))}catch{}
  const result={...defaults};
  for(const k in result){
    const n=raw?.[k],max=k==='feature'?3:k==='motif'?project.models.patterns.length:palette.length;
    if(Number.isInteger(n)&&n>=0&&n<max)result[k]=n;
  }
  return result;
}
export function saveLook(id,look){
  try{localStorage.setItem(key(id),JSON.stringify(look));return true}catch{return false}
}
export function paint(T,model,options=defaults){
  const {skin,belly,accent,motif,feature}=options;
  const primary=new T.Color(),base=new T.Color(),mark=new T.Color(palette[accent||2]);
  model.object.traverse(node=>{
    if(node.name.endsWith('-head-surface'))node.scale.setScalar((node.userData.headRatio??1)*project.models.featureScale[feature]);
    if(!node.isMesh)return;
    const g=node.geometry,a=g.attributes.color,p=g.attributes.position;
    if(!a)return;
    const source=g.userData.original??=a.clone();
    if(!g.boundingBox)g.computeBoundingBox();
    const box=g.boundingBox;
    const width=Math.max(.001,box.max.y-box.min.y);
    for(let i=0;i<a.count;i++){
      base.fromBufferAttribute(source,i);
      const bright=Math.max(base.r,base.g,base.b),low=Math.min(base.r,base.g,base.b);
      // Leave highlights, claws, pupils and teeth intact. The source has painted vertex colors.
      if(bright>.032&&low<.76&&bright-low>.023){
        const y=(p.getY(i)-box.min.y)/width,x=p.getX(i),z=p.getZ(i);
        const band=motif===1?Math.cos(15*z+2*y)>.37:motif===2?Math.sin(18*z)*Math.cos(14*x+y*9)>.52:motif===3&&y>.68;
        const slot=y<.29?belly:skin;
        if(slot)base.lerp(primary.set(palette[slot]).multiplyScalar(.52+bright),.76);
        if(y>.34&&band)base.lerp(mark,.76);
        else if(accent&&y>.82)base.lerp(mark,.57);
      }
      a.setXYZ(i,base.r,base.g,base.b);
    }
    a.needsUpdate=true;
  });
}
export async function actors(T){
  const pack=new Map();
  await Promise.all(racers.map(async profile=>{
    const {modelBuffer,record}=await fetchRacerModelAsset(profile.id);
    const model=await createThreePrebuiltRacerModel(T,modelBuffer,{transform:record.runtimeTransform,name:profile.id});
    model.object.userData.racerId=profile.id;pack.set(profile.id,model);
    model.object.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(model.object);
    model.object.userData.size=bounds.getSize(new T.Vector3());
    model.object.userData.center=bounds.getCenter(new T.Vector3());
    paint(T,model,preset(profile.id));
  }));
  return pack;
}
export function resetPack(pack){
  for(const model of pack.values()){
    const o=model.object;o.visible=true;delete o.userData.keyLight;o.userData.control='preview';o.removeFromParent();
    o.traverse(n=>{if(n.isMesh){
      n.castShadow=false;
      const mat=n.material;
      if(mat.transparent){mat.transparent=false;mat.needsUpdate=true}
      mat.opacity=1;mat.depthWrite=true;
    }});
  }
}
export function releaseSet(scene,pack,atlas){
  resetPack(pack);atlas.base.removeFromParent();
  const materials=new Set(),geometries=new Set();
  scene.traverse(n=>{
    if(n.geometry)geometries.add(n.geometry);
    if(n.material)for(const m of [n.material].flat())materials.add(m);
    if(n.isInstancedMesh)n.dispose();
    n.shadow?.dispose();
  });
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
  scene.environment=null;scene.clear();
}

import {compile,readSources,recipe} from './forge.mjs';
import {createSculptor} from '../../src/field/sculpt.js';
import {buildAnimal} from '../../src/field/animal.js';
import {RUNTIME_URLS} from '../../src/shared/runtime-versions.js';
const T=await import(RUNTIME_URLS.three);
const initial=await readSources(), source=structuredClone(initial);
const $=id=>document.getElementById(id);
const field=new URL(location.href).searchParams.has('field');
$('edit').hidden=field;$('quiz').hidden=!field;
const canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const camera=new T.PerspectiveCamera(34,1,.05,90);
const pack=await compile(source),ids=Object.keys(pack.actors);
for(const p of source.places)$('place').add(new Option(p.name,p.id));
for(const [id,a] of Object.entries(pack.actors))$('species').add(new Option(a.label,id));
const resize=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
new ResizeObserver(resize).observe(canvas);resize();
let scene,model,revision=0,angle=1.06,start=0,last=0,radius=5,focus=1;
const models=new Map();
async function animal(id,collection){
  const buffer=await (await fetch('../../assets/models/racers/'+id+'.glb')).arrayBuffer();
  return buildAnimal(T,buffer,{name:id,collection});
}
const place=()=>source.places[$('place').selectedIndex];
async function draw(){
  const rev=++revision,id=$('species').value,h=place();
  document.body.dataset.ready='loading';
  const compiled=await compile(source,{only:h.id,verify:true});
  const a=compiled.actors[id],p=compiled.places[h.id],c=p.colors;
  if(!models.has(id))models.set(id,animal(id,compiled));
  const next=await models.get(id);
  if(rev!==revision)return;
  if(scene){
    scene.remove(model.object);
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.shadow?.dispose()});
  }
  model=next; scene=new T.Scene();
  $('stride').value=a.stride;$('metres').value=a.stride.toFixed(1)+' m';
  $('head').value=a.head;$('ratio').value=a.head.toFixed(2);
  scene.background=new T.Color(c.fog);scene.fog=new T.FogExp2(c.fog,.047);
  const [key,fill]=p.lights;
  const sun=new T.DirectionalLight(key.color,key.intensity);sun.position.fromArray(key.position);
  sun.castShadow=key.castsShadow;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0005;
  scene.add(sun,new T.HemisphereLight(fill.color,fill.metadata.ground,fill.intensity));
  const {sculpt,noise}=createSculptor(pack.flora);
  const ground=new T.Mesh(new T.CircleGeometry(28,64),new T.MeshStandardMaterial({color:c.earth,roughness:1}));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const lod=+$('detail').value;
  for(let i=0;i<52;i++){
    const dist=i<30?6+noise(i)*12:3.8+noise(i)*3;
    const az=i*2.39;
    const name=i>=30?(i%3?'grove':'rubble'):p.trees[i%p.trees.length];
    const plant=new T.Mesh(sculpt(T,name,lod,p,pack.look),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.82}));
    plant.scale.setScalar(i<30?1.5+noise(i+80)*3.9:.32+noise(i)*.66);
    plant.position.set(Math.sin(az)*dist,0,Math.cos(az)*dist);
    plant.rotation.y=az;plant.receiveShadow=true;scene.add(plant);
  }
  const obj=model.object;obj.position.set(0,0,0);obj.scale.setScalar(1);
  const box=new T.Box3().setFromObject(obj),size=box.getSize(new T.Vector3());
  const scale=3.5/Math.max(size.z,size.x,size.y);
  obj.scale.setScalar(scale);obj.position.y=-box.min.y*scale;
  focus=.5*size.y*scale;radius=Math.max(4.8,2.6*size.y*scale);
  scene.add(obj);
  $('name').textContent=field?'Identify this visitor':a.label;
  $('kind').textContent=field?'Observation '+(round+1):a.family+'  /  '+a.feature+'  /  '+a.stride+' m stride';
  $('region').textContent=p.name;$('level').value='LOD '+lod;
  $('meter').value=p.light.toFixed(2);
  $('checks').textContent='Recipe verified • '+p.trees.length+' tree species. Drag to rotate.';
  document.body.dataset.ready=p.id;
}
const safe=()=>draw().catch(e=>{$('checks').textContent=e.message;console.error(e)});
const reset=()=>{$('sun').value=place().light;$('leaf').value=place().colors.leaf;return safe()};
$('place').onchange=reset;
$('species').onchange=$('detail').onchange=safe;
$('sun').oninput=()=>{$('meter').value=Number($('sun').value).toFixed(2)};
$('sun').onchange=$('leaf').onchange=()=>{place().light=+$('sun').value;place().colors.leaf=$('leaf').value;safe()};
$('restore').onclick=()=>{const i=$('place').selectedIndex;source.places[i]=structuredClone(initial.places[i]);reset()};
const species=()=>recipe(source,'fauna')[$('species').value];
async function reshape(){
  const id=$('species').value;
  document.body.dataset.ready='loading';
  const old=models.get(id);models.delete(id);
  await safe();
  if(old&&(await old)!==model)(await old).dispose();
}
$('stride').oninput=()=>{$('metres').value=Number($('stride').value).toFixed(1)+' m'};
$('head').oninput=()=>{$('ratio').value=Number($('head').value).toFixed(2)};
$('stride').onchange=$('head').onchange=()=>{
  Object.assign(species(),{stride:+$('stride').value,head:+$('head').value});
  return reshape();
};
$('resetAnimal').onclick=()=>{
  const id=$('species').value;
  Object.assign(species(),recipe(initial,'fauna')[id]);return reshape();
};
$('saveAnimal').onclick=()=>download('fauna.nexus',source.docs.find(d=>d.id==='source.fauna'));
$('save').onclick=()=>download(place().id+'.json',place());
async function download(filename,data){
  const h=place();await compile(source,{only:h.id,verify:true});
  const link=document.createElement('a');link.download=filename;
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
let round=0;
const shuffled=list=>{const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const queue=shuffled(ids);
async function question(){
  $('progress').textContent=round+' / '+source.habitats.length+' recorded';
  $('answers').replaceChildren();$('hint').textContent='';
  if(round===source.habitats.length){
    $('hint').textContent='Survey complete. You identified a species in every habitat.';
    $('name').textContent=pack.actors[queue[round-1]].label;
    $('again').hidden=false;$('again').onclick=()=>location.reload();return;
  }
  const id=queue[round];$('place').selectedIndex=round;$('species').value=id;
  await reset();
  for(const k of shuffled([id,...shuffled(ids.filter(x=>x!==id)).slice(0,2)])){
    const b=document.createElement('button');b.textContent=pack.actors[k].label;
    b.onclick=()=>{if(id!==k){b.disabled=true;b.style.opacity=.4;$('hint').textContent='Look for the '+pack.actors[id].feature+'.';return}
      round++;question()};
    $('answers').append(b);
  }
}
if(field)await question();else await reset();
canvas.onpointerdown=e=>{start=e.clientX;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){angle-=(e.clientX-start)*.01;start=e.clientX}};
renderer.setAnimationLoop(now=>{
  if(!scene)return;
  const dt=Math.min(.05,(now-last)*.001);last=now;
  const mode=$('move').value;
  model.update({speed:mode==='idle'?0:8,grounded:mode!=='air',abilityStatus:mode==='ability'?'active':'ready'},dt);
  const r=radius*Math.max(1,1.4/camera.aspect);
  camera.position.set(Math.sin(angle)*r,focus+r*.19,Math.cos(angle)*r);
  camera.lookAt(0,focus,0);renderer.render(scene,camera);
});

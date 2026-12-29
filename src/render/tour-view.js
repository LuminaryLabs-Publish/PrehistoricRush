import {updateRacers} from '../living/detail.js';
import {canopy} from '../living/ecology.js';
import {budget} from '../living/quality.js';
import {project} from '../shared/project.js';
import {uploadInstances,atmosphere} from '../passkit/biomes.js';
import {install} from '../passkit/rush.js';
import {flags as F} from '../passkit/settings.js';
import {soundscape} from '../passkit/feedback.js';
import {windowOpen} from "../domains/prehistoric-rush/trail.js";
import {stages} from "./stages.generated.js";
import {createThreePrebuiltRacerModel} from "./three-prebuilt-racer-model.js";
import {createRaceFieldView} from "./race-field-view.js";

export function compactSurface(T,host){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.15,300);
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:"high-performance",alpha:false});
  const ceiling=()=>Math.min(1,devicePixelRatio,Math.sqrt(940000/(innerWidth*innerHeight)));
  renderer.setPixelRatio(ceiling());
  renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;
  host.append(renderer.domElement);
  return {scene,camera,renderer,qualityProfile:{rendererPreference:"webgl2",preset:"tour"}};
}

// Sparse landmark instances and route-matched gate meshes are shared by both renderers.
export function courseDressing(T,scene,field,world,compact,living=false,stripHeight){
  const {stage:g,dressing}=stages[field.trail.world];
  if(g.seed!==field.trail.seed||JSON.stringify(g.gates)!==JSON.stringify(field.trail.gates))throw Error("Terrain recipe and gate plan differ");
  if(!g.events?.length||JSON.stringify(g.events)!==JSON.stringify(field.trail.events))throw Error("Race and scenery schedules differ");
  const habitat=project.reserve.places[field.trail.world],look=project.reserve.look;
  const hex=value=>parseInt(value.slice(1),16);
  const palette=[hex(habitat.colors.bank),hex(habitat.colors.shade)];
  const group=new T.Group();group.name="Stage · "+g.name;scene.add(group);
  const batches={},transform=new T.Object3D(),c=new T.Color();
  for(const [key,geom] of Object.entries({boulder:new T.DodecahedronGeometry(1,0),cut:new T.CylinderGeometry(.65,1,1,6),crown:new T.IcosahedronGeometry(1,0),box:new T.BoxGeometry(),plume:new T.ConeGeometry(1,1,5)})){
    const mesh=new T.InstancedMesh(geom,new T.MeshLambertMaterial({flatShading:true}),512);
    mesh.frustumCulled=false;mesh.count=0;mesh.name="Tour · "+key;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);batches[key]=mesh;group.add(mesh);
  }
  const at=(m,d)=>{const p=field.point(m,d);p.y=world.sampleElevation(p.x,p.z);return p;};
  // Surface paint follows the grade and crossfall at each footprint. Keep the
  // slope in track space even when the arrow itself turns across the lane.
  function ground(m,d){
    const p=at(m,d);
    p.grade=(at(m+1.4,d).y-at(m-1.4,d).y)/2.8;
    p.bank=(at(m,d+1).y-at(m,d-1).y)*.5;
    return p;
  }
  function prop(key,p,y,w,h,d,col,turn=0,lean=0,dx=0,dz=0){
    const mesh=batches[key],i=mesh.count++;
    if(i>=512)throw Error("Dressing capacity");
    transform.position.set(p.x+dx,p.y+y,p.z+dz);transform.scale.set(w,h,d);
    if(p.grade!==undefined){
      transform.rotation.set(-Math.atan(p.grade),p.yaw,Math.atan(p.bank),"YXZ");
      if(turn)transform.rotateY(turn);
    }else transform.rotation.set(0,p.yaw+turn,lean,"YXZ");
    transform.updateMatrix();
    mesh.setMatrixAt(i,transform.matrix);mesh.setColorAt(i,c.setHex(col));
  }
  const stripe=project.terrain.stripes;
  let last=-999;
  const patches=[];
  // A moving, contiguous strip of indexed 3D terrain with banks and painted shoulders.
  if(compact){
    const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,flatShading:true});
    for(let b=0;b<12;b++){
      const geom=new T.BufferGeometry(),ix=[],size=13*stripe.length;
      for(let i=0;i<12;i++)for(let j=0;j<stripe.length-1;j++){
        const n=i*stripe.length+j,l=n+stripe.length;ix.push(n,l,n+1,n+1,l,l+1);
      }
      geom.setAttribute('position',new T.BufferAttribute(new Float32Array(size*3),3));
      geom.setAttribute('color',new T.BufferAttribute(new Float32Array(size*3),3));
      geom.setIndex(ix);
      const patch=new T.Mesh(geom,material);group.add(patch);patch.name="Ground "+b;patches.push(patch);
    }
  }
  // Legacy views do not preload the survey. Warm their next strip a row at a time.
  let warming=-Infinity,warmRow=0;
  function warmStrip(chunk){
    if(stripHeight||!compact||g.kind==='shore')return;
    if(warming!==chunk){warming=chunk;warmRow=0}
    if(warmRow>12)return;
    const m=chunk*24+2*warmRow++,q=field.point(Math.max(0,m));
    const cs=Math.cos(q.yaw),sn=Math.sin(q.yaw);
    for(const d of stripe)world.sampleElevation(q.x+d*cs,q.z-d*sn);
  }
  function stripY(s,m,d){
    const bank=Math.max(0,Math.abs(d)-6)*(.16+.11*Math.sin(m*.037+d)+.05*Math.sin(m*.118));
    if(g.kind==='shore'&&d< -5.5)return 0;
    return (g.kind==='marsh'&&Math.abs(d)>10?s-.55:s+bank)-.045;
  }
  function surface(chunk){
    const patch=patches[(chunk%12+12)%12];
    if(patch.userData.chunk===chunk)return;
    patch.userData.chunk=chunk;
    const geom=patch.geometry,{position,color}=geom.attributes;
    for(let i=0;i<=12;i++){
      const m=chunk*24+i*2, p=field.point(Math.max(m,0));
      for(const [j,d] of stripe.entries()){
        const x=p.x+d*Math.cos(p.yaw)+Math.sin(p.yaw)*Math.min(0,m);
        const z=p.z-d*Math.sin(p.yaw)+Math.cos(p.yaw)*Math.min(0,m);
        const D=Math.abs(d),s=stripHeight?.(m,j)??world.sampleElevation(x,z);
        const coast=(g.kind==="shore"&&d< -5.5)||(g.kind==="marsh"&&D>10);
        const path=D<3.5,idx=i*stripe.length+j;
        position.setXYZ(idx,x,stripY(s,m,d),z);
        c.setHex(coast?0x42adad:path?g.sand:D<4?0xffdc8e:palette[Number(d>0)]);
        c.multiplyScalar((path?.94:.89)+Math.sin(m*.54+d)*.048+(D<2?.09:0));
        color.setXYZ(idx,c.r,c.g,c.b);
      }
    }
    position.needsUpdate=color.needsUpdate=true;geom.computeVertexNormals();geom.computeBoundingSphere();
  }
  function plant(item){
    const {m,side,height:h,shape:s,turn:a}=item;
    const p=at(m,side);
    if(compact)p.y+=Math.max(0,Math.abs(side)-6)*(.16+.11*Math.sin(m*.037+side)+.05*Math.sin(m*.118));
    if(g.kind==="shore"&&side<0){
      if(s===1)prop("boulder",p,-.65,2.4,1.5,2,0x466860,a);
      return;
    }
    const rock=g.kind==="basalt"||g.kind==="dune";
    if(rock){
      for(let k=0;k<3;k++){
        const z=k*.77,j=h*(1-k*.22),r=1.8-k*.3;
        prop("cut",p,j*.40-.6,r,j*.9,r*.94,k===0?g.dark:g.sand,a,.04,k*1.4,z);
        prop("cut",p,j*.86-.65,r*.7,.45,r*.68,g.leaf,a,.04,k*1.4,z);
      }
      if(g.kind==="basalt"&&s===1)prop("boulder",p,.5,3,.7,3,0xf04d24,a);
    }else{
      const palm=g.kind==="shore"||s===2;
      prop("cut",p,h*.35-.4,.56,h*.92,.56,0x744226,a,.06);
      if(palm){
        for(let k=0;k<6;k++){
          const f=a+k*Math.PI/3;
          prop("crown",p,h*.76,2.45,.56,.86,k%2?g.dark:g.leaf,-f-p.yaw,.24,Math.cos(f)*1.45,Math.sin(f)*1.45);
        }
      }else{
        prop("boulder",p,h*.7,h*.45,h*.37,h*.44,g.dark,a);
        prop("boulder",p,h*.89,h*.39,h*.32,h*.41,g.leaf,a+.36);
      }
    }
    const edge=Math.sign(side)*(5.75+s*.44);
    const shrub=at(m,edge);
    if(compact)shrub.y+=Math.max(0,Math.abs(edge)-6)*(.16+.11*Math.sin(m*.037+edge)+.05*Math.sin(m*.118));
    for(let j=-1;j<=1;j++)prop("plume",shrub,.34,.33,1.3,.34,rock?0x98944c:g.leaf,a,j*.46,j*.16,0);
    if(s===0)prop("boulder",shrub,.06,.9,.75,.85,rock?g.dark:0x65705b,a);
  }
  function bankDetail(m,side){
    const d=side*(4.3+.48*Math.cos(m*3.1)),p=at(m,d);
    const ocean=g.kind==="shore"&&side<0;
    if(ocean)return;
    for(let i=0;i<3;i++){
      const size=.09+.18*(1+Math.cos(m*9.17+i));
      if(g.kind==="dune"||g.kind==="basalt")prop("boulder",p,.04,size,.3*size,size*.78,i?g.dark:g.leaf,m,0,i*.15,0);
      else prop("plume",p,size*.56,.095,size*1.9,.085,i?g.leaf:g.dark,m,.48*(i-1),i*.065,0);
    }
  }
  // The center stays unmarked. All colored lane markings follow the actual
  // track tangent and sit within the 1.02–3.56 m optional lane.
  const amber=hex(look.amber),jade=hex(look.safe),blue=hex(look.draft),ivory=hex(look.cream);
  const bark=hex(look.bark),accent=hex(habitat.colors.leaf);
  // One plant or outcrop on each gate post, using the existing instance pools.
  function crest(p,h){
    switch(habitat.shape){
      case 'palm':
      case 'fern': {
        const spread=habitat.shape==='palm'?.7:.47;
        for(const k of [-1,0,1])prop('plume',p,h+.76,.112,.69,.11,k?accent:jade,0,-k*spread,k*.2*Math.cos(p.yaw),-k*.2*Math.sin(p.yaw));
        break;
      }
      case 'reed':
        for(const k of [-1,0,1])accentBar(p,h+.77,k*.21,.086,k?.52:.83,.09,accent);break;
      case 'mesa':
        for(let i=0;i<3;i++)accentBar(p,h+.63+i*.13,0,1.56-.31*i,.135,.19,i===1?amber:hex(habitat.colors.earth));break;
      case 'basalt':
        for(const k of [-1,0,1])accentBar(p,h+.72,k*.23,.18,k?.48:.86,.2,k?hex(look.rush):amber,0,-k*.22);
    }
  }
  function accentBar(p,y,x,w,h,d,color,angle=0,lean=0){
    prop("box",p,y+x*(p.bank||0),w,h,d,color,angle,lean,x*Math.cos(p.yaw),-x*Math.sin(p.yaw));
  }
  function trailSign(mark){
    const {m,side,type}=mark;
    const rest=type==="rest",pass=type==="pass",gate=type==="gate";
    const color=rest?jade:pass?blue:amber;
    const ink=rest?0x105134:pass?0x15385d:0x69321c;
    const post=at(m,4.23*side),h=gate?3.65:2.48;
    prop("cut",post,h*.45,.15,h+.75,.15,bark);
    if(gate)crest(post,h);
    prop("box",post,h,1.23,1.22,.17,ink);
    prop("box",post,h,1.04,1.03,.19,color);
    if(rest){
      prop("box",post,h,.70,.22,.22,ink);
      prop("box",post,h,.22,.71,.22,ink);
    }else{
      for(const hand of [-1,1])accentBar(post,h,hand*.19,.58,.19,.22,ink,0,-hand*.72);
      if(pass)for(const hand of [-1,1])accentBar(post,h-.28,hand*.19,.58,.15,.22,ink,0,-hand*.72);
    }
    if(gate){
      const safe=at(m,-4.23*side);
      prop("cut",safe,1.91,.15,4.55,.15,0x69412a);
      prop("box",safe,h,1.08,1.03,.15,0x136e58);
      for(const hand of [-1,1])accentBar(safe,h,hand*.18,.11,.77,.2,ivory);
    }
    for(let k=0;k<4;k++){
      const p=ground(m-4-k*3.1,side*2.29);
      prop("box",p,.049,2.18,.052,2.84,ink);
      if(rest){
        prop("box",p,.101,1.23,.045,.43,color);
        prop("box",p,.101,.42,.045,1.68,color);
      }else{
        for(const hand of [-1,1]){
          if(pass)accentBar(p,.107,.41*hand,1.18,.055,.35,color,hand*.72);
          else accentBar(p,.107,.41*hand,.71,.055,.48,k%2?color:ivory);
        }
      }
    }
    if(rest||pass){
      const p=ground(m,side*2.29);
      for(const x of [-1.07,1.07])accentBar(p,.06,x,.16,.10,4,color);
      prop("box",p,.057,2.1,.055,.45,color);
      return;
    }
    const q=g.kind==="forest"?at(m,side*2.29):ground(m,side*2.29);
    if(g.kind==="forest"){
      prop("cut",q,.235,.34,2.52,.34,bark,0,Math.PI/2);
      for(const x of [-.93,-.61,.28,.72])accentBar(q,.47,x,.13,.083,.35,accent);
      prop("box",q,.44,2.54,.1,.5,0x8a532d);
      for(const x of [-.78,.65])prop("cut",q,.58,.13,.46,.13,0x966139,0,x*.52,x*Math.cos(q.yaw),-x*Math.sin(q.yaw));
      for(const x of [-1.10,1.10])accentBar(q,.26,x,.11,.47,.65,0xd69c58);
    }else if(g.kind==="marsh"){
      // The clear lane crosses a low reed mat at the far edge of the pool.
      prop("box",q,.065,2.54,.11,3.45,0x533625);
      for(let j=0;j<6;j++){
        const dx=(j-2.5)*.34;
        prop("boulder",q,.13,.33,.16,.25,0x976038,0,0,dx*Math.cos(q.yaw),-dx*Math.sin(q.yaw));
      }
      for(let k=-5;k<=5;k++){
        const p=ground(m+k*.52,-side*1.24);
        prop("box",p,.045,4.2,.085,.48,k%2?0xd9b574:0xd09d59);
        for(const x of [-1.9,1.9])accentBar(p,.094,x,.1,.032,.54,0x674d2b);
      }
    }else if(g.kind==="shore"){
      prop("box",q,.055,2.54,.11,3.45,0x1eafb6);
      for(const x of [-1.16,1.16])accentBar(q,.12,x,.14,.06,3.35,0xfffdda);
    }else if(g.kind==="dune"){
      for(let k=-2;k<=2;k++){
        const p=at(m+k*.88,side*2.29);
        prop("boulder",p,.04,1.23,.42-.08*Math.abs(k),1.17,k%2?0xe39340:0xbe6322);
      }
    }else{
      prop("boulder",q,.02,1.22,.16,1.36,0x322d41);
      for(let j=-1;j<=1;j++)accentBar(q,.155,j*.53,.18,.07,1.5,0xff6320);
    }
  }
  // Reuse one pool of moving foam / steam for every visible timed obstacle.
  const tide=g.kind==="shore", timed=tide||g.kind==="basalt";
  const active=[];
  let pulses;
  if(timed){
    pulses=new T.InstancedMesh(tide?new T.IcosahedronGeometry(1,0):new T.ConeGeometry(.88,1,6),
      new T.MeshLambertMaterial({color:tide?0xf4fffc:0xffe8bc,transparent:true,opacity:tide?.92:.69,depthWrite:false}),48);
    pulses.count=0;pulses.frustumCulled=false;pulses.name=tide?"Breaking waves":"Steam vents";
    pulses.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(pulses);
  }
  function signal(){
    if(!pulses)return;
    pulses.count=0;
    const steady=document.documentElement.dataset.prehistoricReducedMotion==="true";
    for(const {mark,q} of active){
      if(windowOpen(g,mark,field.clock)){
        // An open channel stays legible even with motion reduced or color removed.
        for(const side of [-1,1]){
          transform.rotation.set(0,q.yaw,0);
          transform.scale.set(.085,.09,tide?1.7:1.3);
          transform.position.set(q.x+side*Math.cos(q.yaw),q.y+.19,q.z-side*Math.sin(q.yaw));
          transform.updateMatrix();pulses.setMatrixAt(pulses.count++,transform.matrix);
        }
        continue;
      }
      const phase=steady?0:field.clock;
      if(tide){
        for(let j=-2;j<=2;j++){
          const x=j*.44,z=.48*Math.sin(phase*5+j*.6);
          transform.rotation.set(0,q.yaw,0);
          transform.position.set(q.x+x*Math.cos(q.yaw)+z*Math.sin(q.yaw),q.y+.23,q.z-x*Math.sin(q.yaw)+z*Math.cos(q.yaw));
          transform.scale.set(.4,.38+.09*Math.sin(phase*6+j),.47);
          transform.updateMatrix();pulses.setMatrixAt(pulses.count++,transform.matrix);
        }
      }else{
        const height=2.48+.22*Math.sin(phase*10);
        transform.rotation.set(0,q.yaw,0);
        transform.scale.set(1,height,1);transform.position.set(q.x,q.y+height*.5,q.z);
        transform.updateMatrix();pulses.setMatrixAt(pulses.count++,transform.matrix);
      }
    }
    uploadInstances(pulses);
  }
  function landmark(mark){
    // Distinct silhouettes at the side of each gate, outside the playable lane.
    const side=-mark.side,d=side*7.4,p=at(mark.m+6,d),accent=g.leaf;
    if(compact)p.y+=(Math.abs(d)-6)*(.16+.11*Math.sin((mark.m+6)*.037+d)+.05*Math.sin((mark.m+6)*.118));
    if(g.kind==="forest"){
      for(let k=0;k<6;k++){
        const t=k*.29;
        prop("cut",p,1.05+k*.86,.48,1.52,.52,0xe3cf96,0,-side*t,side*(k*k*.095),0);
      }
    }else if(g.kind==="marsh"){
      for(let k=-1;k<2;k++){
        prop("cut",p,1.6,.18,3.8,.18,0x625530,0,k*.14,.45*k,0);
        prop("boulder",p,3.7,1.6,1.23,1.75,k?0xbc6246:0xffd68a,0,0,k*.6,0);
      }
    }else if(g.kind==="shore"){
      for(let k=-1;k<2;k++){
        prop("cut",p,.8,.15,2.8,.15,0x583d34,0,.11,k*.64,0);
        prop("plume",p,2.86,.87,2.6,.57,k===0?0xffbd46:0xff7450,0,0,k*.64,0);
      }
    }else{
      for(let k=0;k<4;k++){
        prop("cut",p,k*1.15+.15,1.88-k*.29,1.4,1.88-k*.29,k%2?g.dark:accent,.17*k);
      }
      prop("plume",p,5.26,.7,2.22,.7,g.kind==="basalt"?0xff5826:0xf8daa3);
    }
  }
  function update(){
    const metre=field.human.track.metres,cell=Math.floor(metre/24);
    if(cell===last){warmStrip(cell+10);signal();return;}
    last=cell;
    for(const mesh of Object.values(batches))mesh.count=0;
    if(compact)for(let i=cell-2;i<cell+10;i++)surface(i);
    if(compact&&!living){
      for(let m=cell*24-12;m<cell*24+106;m+=4){
        if(Math.abs(Math.cos(m))>.24)bankDetail(m,1);
        if(Math.abs(Math.sin(m))>.24)bankDetail(m,-1);
      }
    }
    for(const item of dressing){
      if(item.m<cell*24-22||item.m>cell*24+181)continue;
      if(!living&&!F.some(Boolean)&&(compact||item.m%18===0||g.kind==="basalt"||g.kind==="dune"))plant(item);
      if(item.m>=0)for(const s of [-1,1])prop('box',at(item.m,s*3.53),.085,.13,.1,1.58,0xffe5a8);
    }
    active.length=0;
    for(const mark of g.events){
      if(mark.m<=cell*24-16||mark.m>=cell*24+160)continue;
      trailSign(mark);
      if(!living&&mark.type==="gate")landmark(mark);
      if(timed&&(mark.type==="cut"||mark.type==="gate"))active.push({mark,q:at(mark.m,mark.side*2.29)});
    }
    signal();
    for(const mesh of Object.values(batches)){
      uploadInstances(mesh);
    }
  }
  update();
  // Match scenery roots to the rendered triangle strip, including cliff edges and banks.
  function groundHeight(m,d){
    if(!patches.length)return null;
    const n=Math.floor(m/24),patch=patches[(n%12+12)%12];
    if(Math.abs(d)>project.terrain.span)return null;
    const t=(m-n*24)/2,i=Math.floor(t),a=t-i;
    let j=1;while(j<stripe.length-1&&d>stripe[j])j++;
    const b=(d-stripe[j-1])/(stripe[j]-stripe[j-1]);
    // Use the same two triangles even when prefetch runs ahead of the mesh ring.
    // Height must not depend on which frame happened to prepare a tree.
    const h=stripe.length,base=i*h+j-1;
    const pos=patch.userData.chunk===n?patch.geometry.attributes.position:null;
    const at=(row,col)=>{
      if(pos)return pos.getY(base+row*h+col);
      const metre=n*24+2*(i+row),side=j-1+col;
      const value=stripHeight?.(metre,side);
      return value==null?NaN:Math.fround(stripY(value,metre,stripe[side]));
    };
    const y=a+b<1?at(0,0)*(1-a-b)+at(1,0)*a+at(0,1)*b:
      at(1,1)*(a+b-1)+at(1,0)*(1-b)+at(0,1)*(1-a);
    return Number.isFinite(y)?y:null;
  }
  return {groundHeight,update,group,patches,dispose(){group.removeFromParent();group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})}};
}

// WebGL2 for small devices or several simultaneous viewpoints. Retain the twelve
// original animated GLBs and the same terrain samples as the cinematic view.
export async function createTourView(T,{surface,field,world,assets,session}){
  const {scene,camera,renderer}=surface;
  const data=stages[field.trail.world],sky=data.track.sky;
  scene.background=new T.Color(sky.background);scene.fog=new T.Fog(sky.fogColor,32,146);
  scene.add(new T.HemisphereLight(sky.skyLight,sky.groundLight,1.86));
  const sun=new T.DirectionalLight(sky.sunColor,2.37);sun.position.set(28,56,-23);scene.add(sun);
  const player=session?.pack.get(field.human.profile.id)??await createThreePrebuiltRacerModel(T,assets.getRacerModelBuffer(),{transform:assets.getRacerModelRecord().runtimeTransform});
  const hero=field.human;
  player.object.visible=true;
  if(session)session.atlas.attach(scene,field.trail.world);
  player.object.name=hero.profile.id;scene.add(player.object);
  const pack=await createRaceFieldView(T,scene,field,world,player.object,session?.pack);
  const land=courseDressing(T,scene,field,world,true,!!session,session?.atlas.routes.get(field.trail.world).stripHeight);
  const ecology=session&&canopy(T,scene,field,world,renderer,camera,session.compact,land);
  const adjust=session&&budget(surface,session.compact);
  const kit=F.some(Boolean)?install(T,{scene,camera,renderer,field,world,land,player,sun,ecology}):null;
  if(session){
    const q=project.rendering.settings;
    sun.shadow.mapSize.setScalar(q.shadows[session.compact?0:1]);
    atmosphere(scene,field.trail.world,session.compact);
    camera.far=Math.min(project.terrain.horizon,(scene.fog?.far??project.terrain.horizon)+80);camera.near=.13;camera.updateProjectionMatrix();
  }
  const steady=()=>document.documentElement.dataset.prehistoricReducedMotion==='true';
  const speaker=soundscape(F,field,()=>document.getElementById('music')?.getAttribute('aria-pressed')==='true',steady,session?.signal);
  let lastEvent=null,wasGrounded=true,landed=-4,stamp=-4,lastTime=-1;
  function enrich(s,dt){
    const t=field.clock,choice=hero.lastChoice;
    const contact=player.motion;
    const committed=field.countdown<=0&&t>lastTime;
    if(t<lastTime){wasGrounded=true;lastEvent=null;landed=stamp=-4;kit.screen.reset();kit.rig.reset()}
    lastTime=t;
    const event=choice&&choice.i!==lastEvent&&choice.outcome!=='safe'?choice.outcome:null;
    if(choice)lastEvent=choice.i;
    if(event)stamp=t;
    const landing=committed&&!wasGrounded&&s.grounded;
    if(landing)landed=t;
    wasGrounded=s.grounded;
    const next=field.trail.events[hero.eventIndex],gap=next?next.m-hero.track.metres:999;
    const hit=choice?.outcome==='miss'||choice?.outcome==='blocked';
    const sprint=hero.surge>t||s.paceMode==='sprint';
    const duration=project.reserve.response.signalFade*(hit?1:1.55);
    return {...s,dt,next,gap,age:t-stamp,pulse:Math.max(0,1-(t-stamp)/duration),landAge:t-landed,steady:steady(),time:t,
     hit,sprint,landing,weight:contact?.weight??1,step:!contact?undefined:committed&&contact.contact?contact.side:0,
     broken:choice?.type==="gate"||choice?.type==="cut",idle:field.countdown>0,event,last:choice?.outcome,staminaFraction:hero.state.stamina01,fly:hero.profile.id==='pteranodon'};
  }
  let frames=0,lastDraw=0,measured=0,totalTime=0,good=0;
  const fixedSampling=new URLSearchParams(location.search).has("captureInterval");
  renderer.userData??={};
  // React to sustained pressure. Ignore loads, focus returns and isolated hitches.
  const tune=now=>{
    const cost=now-lastDraw;
    if(fixedSampling||document.hidden||frames<4||cost<3||cost>1500)return;
    totalTime+=Math.min(90,cost);
    if(++measured<18)return;
    const ms=totalTime/measured;totalTime=measured=0;
    const max=Math.min(devicePixelRatio,1,Math.sqrt(940000/(innerWidth*innerHeight)));
    const old=renderer.getPixelRatio(),min=max*.69;
    good=ms<18?good+1:0;
    if(ms>32)renderer.userData.performanceMode=true;
    else if(good>=6&&old>=max*.98)renderer.userData.performanceMode=false;
    const next=Math.max(min,Math.min(max,ms>24?old*.86:good>=4?old*1.06:old));
    if(Math.abs(next-old)>.018)renderer.setPixelRatio(next);
  };
  function draw(s,f,dt,display){
    const now=performance.now();if(adjust)adjust(now,sun);else tune(now);
    const seconds=Math.min(.22,lastDraw?(now-lastDraw)/1000:dt);lastDraw=now;
    player.object.position.set(s.x,s.y+s.jumpHeight+hero.profile.presentation.rootOffsetY+(hero.profile.id==="pteranodon"?1.65:0),s.z);
    player.object.rotation.y=s.yaw;
    player.update(s.status==="game"&&field.countdown<=0?s:{speed:0},seconds);
    camera.position.fromArray(f.position);camera.lookAt(...f.target);
    if(f.fov&&f.fov!==camera.fov){camera.fov=f.fov;camera.updateProjectionMatrix();}
    land.update();pack.draw(seconds,display);
    if(session)updateRacers(T,session.pack,hero.profile.id,camera,seconds);
    if(ecology&&!kit)ecology.update(hero.track.metres,s,seconds);
    // Three resets on each render by default, masking the world behind the final quad.
    const autoReset=renderer.info.autoReset;
    renderer.info.autoReset=false;
    renderer.info.reset();
    try {
    if(kit){const enriched=enrich(s,dt);speaker(enriched);kit.frame(enriched,dt)}else renderer.render(scene,camera);frames++;
    }finally{renderer.info.autoReset=autoReset;}
  }
  return {scene,camera,renderer,draw,qualityProfile:surface.qualityProfile,
    snapshot(){const stream=ecology?.snapshot();return {gait:player.motion&&{...player.motion},atlasTiles:session?.atlas.tiles,stream,effects:kit?.effects.snapshot(),playerPresentation:'tour-glb-'+hero.profile.id,frames,world:field.trail.world,
      backend:'webgl2',resolutionScale:renderer.getPixelRatio(),opponents:pack.snapshot(),terrainPatchCount:land.patches.length,
      terrainPatchIds:land.patches.map(m=>m.userData.chunk),treeFidelityPackageCount:0,
      activeForestPatches:land.patches.length,activeForestPatchIds:land.patches.map(m=>m.userData.chunk),
      forestTargetPatchCount:land.patches.length,treeCount:stream?.instances??land.group.children.filter(o=>o.isInstancedMesh).reduce((n,o)=>n+o.count,0),
      grassCount:0,vegetationEnabled:true,triangles:renderer.info.render.triangles,draws:renderer.info.render.calls};},
    dispose(){kit?.dispose();if(session)return;land.dispose();pack.dispose();player.dispose();renderer.dispose()}
  };
}

import {distantCourse,nearLimit} from './distance.js';
import {project,policies} from '../shared/project.js';
import {RUNTIME_URLS} from '../shared/runtime-versions.js';
import {sculpt,noise} from './sculpt.js';
import {stages} from '../render/stages.generated.js';
import {uploadInstances} from '../passkit/biomes.js';
const {createInstanceBatchService}=await import(RUNTIME_URLS.nexusRenderBatch);
const {models,composition:layout,lod:{settings:lod},streaming:{settings:stream},rendering:{settings:budget}}=project;
const section=m=>Math.floor(m/stream.section);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function canopy(T,scene,field,world,renderer,camera,compact,land){
  const id=field.trail.world,{stage,dressing}=stages[id],habitat=project.reserve.places[id],species=habitat.trees,gates=layout.gates[id];
  const library=new Map(),resident=new Map(),root=new T.Group(),matrix=new T.Object3D(),tint=new T.Color();
  const batches=createInstanceBatchService();
  const radius=compact?stream.compactRadius:stream.normalRadius;
  root.name='Living '+project[id].recipe.name;scene.add(root);
  const clock={value:0},gust={value:0};
  const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:models.roughness,flatShading:true});
  surface.onBeforeCompile=s=>{
    s.uniforms.wind=gust;s.uniforms.now=clock;
    s.vertexShader='uniform float wind;attribute vec3 blend;varying vec3 change;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      change=blend;
      if(color.g>color.r*1.13)transformed.x+=wind*.015*max(0.,position.y)*sin(instanceMatrix[3].x+position.z*5.);
    `);
    s.fragmentShader='uniform float now;varying vec3 change;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float age=(now-change.x)/${lod.blendSeconds.toFixed(3)};
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(grain>=change.z)discard;
      if((change.y>0.&&grain>age)||(change.y<0.&&grain<=age))discard;
      diffuseColor.rgb*=.964+.06*grain;
    `);
  };
  function pool(name,level){
    const key=name+'@'+level;
    if(!library.has(key)){
      const g=sculpt(T,name,level,habitat,project.reserve.look),limit=name.includes(':')?2:160;
      g.setAttribute('blend',new T.InstancedBufferAttribute(new Float32Array(limit*3),3));
      g.attributes.blend.setUsage(T.DynamicDrawUsage);
      const mesh=new T.InstancedMesh(g,surface,limit);
      mesh.name=key;mesh.visible=false;mesh.count=0;mesh.receiveShadow=level<3;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);library.set(key,mesh);
    }
    return library.get(key);
  }
  const sources=new Map();
  dressing.forEach((d,i)=>{
    const n=section(d.m);
    if(!sources.has(n))sources.set(n,[]);
    sources.get(n).push({...d,i});
  });
  function* scatter(n,place){
    let count=0;
    for(const d of sources.get(n)||[]){
      if(count && count%stream.sourceSlice===0)yield;
      count++;
      const {m,side,height,turn,i,shape}=d,sign=Math.sign(side);
      const shore=stage.kind==='shore'&&sign<0,dry=stage.kind==='dune',hot=stage.kind==='basalt';
      const clearing=gates.some(g=>Math.abs(g.m-m)<(g.form==='glade'?layout.gladeRadius+6:8));
      if(clearing)continue;
      // Keep the same species group from the skyline to the roadside.
      const band=Math.floor((m+sign*7)/habitat.groupLength);
      const family=Math.floor(noise(band*19+sign)*species.length);
      const name=shore?'rubble':(hot||dry)&&shape!==2?(hot?'basalt':'mesa'):species[(family+(i%4===1?shape:0))%species.length];
      const h=shore?height*.12:height;
      const offset=Math.max(Math.abs(side),models.minimumClearance+h*.29)*sign;
      place(m,offset,name,h,turn);
      if(!shore&&i%3===0)for(let j=0;j<layout.distantStands;j++){
        const tall=height*(1.21+noise(i+j)*.74);
        place(m+j*3.8,sign*(28+noise(i-j*3)*28),name,tall,turn+j);
      }
      if(shore)continue;
      if(!hot&&!dry){
        for(let k=0;k<2;k++)place(m+noise(i+k)*4,sign*(7.3+k*2.1),k?'leaf':'grove',1.32+noise(k+i)*1.4,turn+k);
        if(i%2===0)place(m-2.1,sign*(11+noise(i+3)*5),species[(family+1)%species.length],height*.76,turn+2);
      }
      const [low,high]=layout.groundCover;
      const ground=i%41===0&&!hot&&!dry?'nest':habitat.cover[(Math.abs(band)+(i%4===1?1:0))%habitat.cover.length];
      for(let k=0;k<3;k++)place(m+k*1.28,sign*(low+noise(i*6+k)*(high-low)),k?ground:i%27===0?'bone':ground,.24+.83*noise(i+k),turn+k);
    }
    for(const g of gates)if(section(g.m)===n)place(g.m,g.bank*layout.gateDistance,g.form+':'+stage.kind+':'+g.height,1,0,g.bank,true);
  }
  const far=distantCourse(T,root,field,land,compact,scatter,stage);
  // A section is published atomically. Prepare a few sources at a time so
  // dense stands can yield without showing half a gate or a missing cluster.
  const building=new Map();
  function* prepare(n){
    const data=[],rows=[];
    function place(m,side,name,h,angle,ratio=1,isGate=false){
      if(Math.abs(side)<layout.lane)return;
      const p=field.point(m,side),D=Math.abs(side);
      const bank=Math.max(0,D-project.terrain.shoulder)*(layout.slope+.11*Math.sin(m*.037+side)+.05*Math.sin(m*.118));
      const y=land.groundHeight(m,side)??(stage.kind==='shore'&&side<0?0:world.sampleElevation(p.x,p.z)+(stage.kind==='marsh'&&D>10?-.55:bank));
      matrix.position.set(p.x,y-.09,p.z);
      matrix.rotation.set(0,p.yaw+angle,0);
      matrix.scale.set(ratio*h,h,h);
      matrix.updateMatrix();
      const index=rows.length;
      rows.push({name,m,limit:nearLimit(name,h,isGate),h:isGate?Number(name.split(':')[2]):h,gate:isGate,level:-1,previous:-1,changed:-1,brightness:.84+.26*noise(m*4+side)});
      data.push({id:n+'/'+index,matrix:matrix.matrix.toArray(),scale:matrix.scale.toArray()});
    }
    yield* scatter(n,place);
    // Monarch validates transform records and owns the stable cell slots.
    if(data.length)yield;
    const key='section-'+n;
    batches.createBatch({id:key,capacity:Math.max(1,data.length)});
    batches.replaceCell(key,key,data);
    const packet=batches.flush(key);
    for(const w of packet.writes)for(const [j,d] of w.instances.entries())rows[j+w.start].matrix=new T.Matrix4().fromArray(d.matrix);
    rows.start=clock.value<.1?-1:clock.value;
    far.mark(n,rows.start);
    resident.set(n,rows);
  }
  function emit(row,level,sign,distance,weight){
    const mesh=pool(row.name,level),i=mesh.count;
    if(i>=mesh.instanceMatrix.count)throw Error('Instance limit for '+row.name);
    mesh.setMatrixAt(i,row.matrix);
    mesh.setColorAt(i,tint.setScalar(row.brightness));
    mesh.geometry.attributes.blend.setXYZ(i,row.changed,sign,weight);
    if(level<=2&&distance<budget.shadowRange&&!renderer.userData.performanceMode)mesh.castShadow=true;
    mesh.count++;
  }
  const lens=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere();
  let previous=-Infinity,changes=false,peak=0,instances=0,pending=0,focus,loads=0;
  let previousShot=null,previousWindow='',queue=[],yields=0;
  function update(m,s,dt=.016){
    clock.value+=dt;gust.value=s.steady?0:Math.sin(clock.value*1.6);
    const center=section(m),first=section(m-stream.behind),visibleEnd=section(m+radius);
    const ahead=Math.max(policies.streaming.lookahead(s.speed||0),(s.speed||0)*stream.leadSeconds);
    focus=section(m+ahead);
    const last=visibleEnd+Math.min(stream.prefetchSections,Math.ceil(ahead/stream.section));
    const windowKey=[center,first,focus,last].join('/');
    if(windowKey!==previousWindow){
      previousWindow=windowKey;
      for(const n of building.keys())if(n<first||n>last)building.delete(n);
      for(const n of resident.keys())if(n<first-1||n>last+1){resident.delete(n);far.mark(n,1e9);batches.removeBatch('section-'+n)}
      const order=new Set([center,center+1,center-1,focus]);
      for(let i=first;i<=last;i++)order.add(i);
      queue=[...order].filter(n=>n>=first&&n<=last&&!resident.has(n));
    }
    const cold=!resident.has(center);
    const deadline=performance.now()+stream.budgetMs;
    let added=0;
    while(queue.length&&added<(cold?stream.preload:stream.steps)){
      const n=queue[0];
      if(!building.has(n))building.set(n,prepare(n));
      if(building.get(n).next().done){
        building.delete(n);queue.shift();loads++;added++;
      }
      if(!cold&&performance.now()>=deadline){yields++;break}
    }
    peak=Math.max(peak,resident.size);
    if(peak>stream.maxSections)throw Error('Scenery residency exceeded');
    pending=queue.length;
    // Reuse instance buffers when the preview is paused or the race camera
    // has not moved far enough to change any visible section.
    let sameShot=!s.subject;
    if(s.subject){
      const eye=camera.position,t=s.subject;
      sameShot=previousShot&&previousShot.eye.distanceToSquared(eye)<.0001&&previousShot.t.distanceToSquared(t)<.0001;
      if(!sameShot){
        previousShot??={eye:new T.Vector3(),t:new T.Vector3()};
        previousShot.eye.copy(eye);previousShot.t.copy(t);
      }
    }
    if(!added&&!changes&&sameShot&&Math.abs(m-previous)<1.9)return;
    previous=m;changes=false;far.update(m,clock.value,!!s.subject);
    camera.updateMatrixWorld();
    lens.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const mesh of library.values()){mesh.count=0;mesh.castShadow=false}
    const factor=innerHeight/(2*Math.tan(camera.fov*Math.PI/360));
    const eye=camera.position,dx=s.subject?s.subject.x-eye.x:0,dz=s.subject?s.subject.z-eye.z:0;
    const detail=(compact?.83:1)*(renderer.userData.performanceMode?.79:1);
    const lengthSquared=Math.max(1,dx*dx+dz*dz);
    instances=0;
    for(const rows of resident.values())for(const r of rows){
      const ds=r.m-m,d=Math.max(2,Math.abs(ds));
      if(ds<=-stream.behind||ds>=r.limit)continue;
      const arrival=(clock.value-rows.start)/lod.blendSeconds;
      const weight=Math.min(1,arrival,(r.limit-ds)/lod.crossfadeMetres,(ds+stream.behind)/lod.behindBlend);
      if(arrival<1)changes=true;
      if(weight<=0)continue;
      const a=r.matrix.elements;
      // Include a safety margin for motion between updates. Preserve nearby
      // off-axis shadow casters and oversized landmark arches.
      if(!r.gate&&(d>budget.shadowRange||renderer.userData.performanceMode)){
        bounds.center.set(a[12],a[13]+r.h*.45,a[14]);
        bounds.radius=4+r.h*(r.name==='grove'?1.8:1.14);
        if(!lens.intersectsSphere(bounds))continue;
      }
      // Keep foliage and arches outside the preview lens and the sightline to the
      // dinosaur. The race view keeps its original course and obstacle cues.
      if(s.subject){
        const x=a[12]-eye.x,z=a[14]-eye.z;
        const t=clamp((x*dx+z*dz)/lengthSquared,0,1);
        const clearance=r.gate?15:2.75+Math.min(9,r.h*.54);
        if((x-t*dx)**2+(z-t*dz)**2<clearance**2)continue;
      }
      const distance=Math.max(1,Math.hypot(a[12]-camera.position.x,a[14]-camera.position.z));
      const px=r.h*factor/distance;
      let level=policies.lod.level(px*detail);
      if(r.level>=0&&level!==r.level)level=policies.lod.level(px*detail*(1+Math.sign(level-r.level)*lod.hysteresis));
      if(r.level!==level&&clock.value-r.changed>lod.blendSeconds){
        r.previous=r.level;r.level=level;r.changed=r.previous<0?-1:clock.value;
      }
      const fading=r.previous>=0&&clock.value-r.changed<lod.blendSeconds;
      if(fading){changes=true;emit(r,r.previous,-1,d,weight)}
      emit(r,r.level,fading?1:0,d,weight);instances++;
    }
    for(const mesh of library.values()){
      uploadInstances(mesh);
      if(mesh.count){
        mesh.computeBoundingSphere();
        const blend=mesh.geometry.attributes.blend;
        blend.clearUpdateRanges();blend.addUpdateRange(0,mesh.count*3);
        blend.needsUpdate=true;
      }
    }
  }
  return {update,root,snapshot:()=>({instances,distant:far.shown,coverage:far.count,farMetres:far.extent,farTriangles:far.triangles,loads,pending,peak,yields,focus,sections:[...resident.keys()],levels:[...new Set([...library.values()].filter(x=>x.count).map(x=>+x.name.split('@')[1]))],landmarks:gates.length})};
}

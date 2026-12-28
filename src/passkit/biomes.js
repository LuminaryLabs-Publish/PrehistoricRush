// All palettes use sRGB hex. Terrain and roadside instances share the route coordinates.
// Cull empty pools and upload just the live prefix, including after a hidden frame.
export function uploadInstances(mesh){
 mesh.visible=mesh.count>0;
 if(!mesh.visible)return;
 const dirty=attribute=>{
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0,mesh.count*attribute.itemSize);
  attribute.needsUpdate=true;
 };
 dirty(mesh.instanceMatrix);
 if(mesh.instanceColor)dirty(mesh.instanceColor);
}
const biomeData={
 basalt:[0x442952,0xc87b6b,0x46324b,0x231c34,0x301e36,0xffc08a,0x352c60,0x7a4247,0x52304a],
 dune:[0x197bc3,0xffe2ac,0xecaa61,0xc56b3d,0xba633e,0xffedba,0x86cdff,0xe88042,0x923e3b],
 forest:[0x1e96bc,0x99d5e7,0xd49253,0x6b993a,0x488039,0xffefbd,0x9bdcfe,0x126452,0x15423d],
 marsh:[0x324777,0xcb9fb2,0x8d6270,0x36585c,0x27626e,0xffb67a,0x9bbfff,0x146077,0x253f52],
 shore:[0x037fd3,0xa1ddd9,0xf0c77d,0x65b63d,0x1e9ba2,0xfff0be,0x9eeaff,0x008179,0x127584]
};
export function palette(kind){
 const [zenith,haze,road,bank,edge,sun,sky,far,stone]=biomeData[kind];
 return {zenith,haze,road,bank,edge,sun,sky,far,stone};
}
const hash=x=>{const n=Math.sin(78.233*x+1.73)*43758.546;return n-Math.floor(n)};
const tau=Math.PI*2;
export function horizon(T,scene,field,sun,F,r){
 const kind=field.trail.kind,p=palette(kind),hot=kind==='basalt',mist=kind==='marsh';
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 hemi.color.setHex(p.sky);hemi.groundColor.setHex(hot?0xe15630:mist?0x944775:0xcd865c);hemi.intensity=hot?1.78:1.64;
 sun.color.setHex(p.sun);sun.intensity=hot?3.25:3.15;
 scene.fog=new T.Fog(p.haze,hot?31:mist?29:42,hot?133:mist?136:152);
 const direction=new T.Vector3(-.62,hot?.56:.83,.58).normalize();
 scene.add(sun.target);
 r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
 Object.assign(sun.shadow.camera,{left:-22,right:22,bottom:-22,top:22,near:1,far:115});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.043;sun.shadow.bias=-.00029;
 const sky=new T.Mesh(new T.SphereGeometry(226,32,16),new T.ShaderMaterial({
  depthWrite:false,side:T.BackSide,uniforms:{high:{value:new T.Color(p.zenith)},low:{value:new T.Color(p.haze)},hot:{value:+hot},crags:{value:new T.Color(p.far)},layers:{value:1},t:{value:0}},
  vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
   varying vec3 ray; uniform vec3 high,low,crags;uniform float t,hot,layers;
   float h(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
   float fb(vec2 p){return .52*n(p)+.26*n(p*2.17)+.14*n(p*4.8)+.08*n(p*10.1);}
   void main(){
    vec3 d=normalize(ray);float x=atan(d.x,d.z),y=d.y;
    float a=mod(x+.33,2.094395)-.33; if(a>1.0472)a-=2.094395;
    float u=a+.12;
    vec3 c=mix(low,high,pow(smoothstep(-.035,.48,y),.44));
    vec2 cloud=vec2(x*5.+t*.014,y*14.);float w=fb(cloud);
    c=mix(c,mix(vec3(1.45,1.09,.84),vec3(.35,.13,.22),hot),smoothstep(.52,.72,w)*.66);
    float dst=length(vec2(a-.39,y-.145));
    c+=vec3(1.,.55,.21)*(.21*exp(-8.*dst)+1.9*(1.-smoothstep(.047,.05,dst)));
    if(layers>.5){
     for(int j=0;j<3;j++){
      float i=float(j),b=fb(vec2(x*8.+11.*i,7.+i));
      float ridge=-.048+(b-.29)*(.48-.076*i);
      c=mix(c,mix(low,crags,.39+.22*i),1.-smoothstep(ridge,ridge+.003,y));
     }
     if(hot>.5){
      float dist=abs(u);float smoke=fb(vec2(23.*u-y*3.,y*10.-t*.19));
      float plume=(.027+max(0.,y-.18)*.55)*(.35+smoke*1.3);
      c=mix(c,mix(vec3(.16,.057,.1),vec3(.61,.15,.08),smoke),smoothstep(.135,.23,y)*(1.-smoothstep(plume*.45,plume,abs(u-(y-.19)*.47))));
      float top=.203-.61*max(0.,dist-.044)+.025*(n(vec2(x*104.,2.))-.5);
      vec3 lava=vec3(2.6,.33,.018);
      c+=lava*.72*exp(-21.*length(vec2(u,y-.2)));
      float ch=n(vec2((u/(.267-y+.00001))*19.,4.0)+n(vec2(y*53.,x*2.))*.9);
      vec3 slope=mix(vec3(.116,.047,.115),vec3(.59,.14,.095),ch*.7);
      slope+=lava*(smoothstep(.80,.93,ch)*smoothstep(-.04,.13,y)+smoothstep(.175,.209,y));
      if(y<top&&y>-.09)c=mix(c,slope,smoothstep(-.09,.08,y));
     }
    }
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`
 }));
 sky.name='Distant ranges';sky.frustumCulled=false;sky.renderOrder=15;scene.add(sky);
 return (s,cam)=>{
  sky.position.copy(cam.position);sky.material.uniforms.t.value=s.steady?0:s.time;sky.material.uniforms.layers.value=F[51];
  sun.castShadow=!!F[5];sun.target.position.set(s.x+7*Math.sin(s.yaw),s.y,s.z+7*Math.cos(s.yaw));
  sun.position.copy(sun.target.position).addScaledVector(direction,56);
 };
}
// Author reusable silhouettes as vertex-coloured triangles. One draw per species.
function shape(T,type,seed){
 const points=[],colors=[],C=new T.Color();
 function tri(a,b,c,tint){points.push(...a,...b,...c);C.setScalar(tint);for(let i=0;i<3;i++)colors.push(C.r,C.g,C.b)}
 function quad(a,b,c,d,tint){tri(a,b,c,tint);tri(a,c,d,tint*.96)}
 if(type==='cliff'||type==='mesa'||type==='log'){
  const mesa=type==='mesa',count=type==='log'?7:10;
  const profile=type==='log'?[[-.49,1.5],[.23,.73],[.55,.61],[1,.39]]:mesa?[[-.4,1.22],[.24,1],[.29,.84],[.51,.86],[.54,.72],[.78,.71],[.82,.83],[.96,.8],[1,.68]]:[[-.45,1.35],[.18,1.09],[.56,.9],[.88,.76],[.99,.61],[1,.21]];
  let prev;
  for(const [j,[y,w]] of profile.entries()){
   const row=[];
   for(let i=0;i<count;i++){
    const a=i*tau/count,r=w*(.77+.28*hash(seed+i)+.09*hash(i+j));
    row.push([r*Math.cos(a)+y*.16,y+(mesa?.025:.15)*(hash(i+seed*13)-.5),r*Math.sin(a)+.07*Math.sin(4*y)]);
   }
   if(prev)for(let i=0;i<count;i++){
    const k=(i+1)%count;
    quad(prev[i],row[i],row[k],prev[k],(.52+.42*y+.17*hash(i+77))*(mesa&&j%2===0?1.32:1));
   }
   prev=row;
  }
  for(let i=0;i<count;i++)tri(prev[i],prev[(i+1)%count],[.16,1.02,0],1.21);
 }else if(['fan','flat','fringe','blade','spike','tuft'].includes(type)){
  // Folded leaves and arching racemes. Each species has its own silhouette.
  const fan=type==='fan',broad=type==='blade',spike=type==='spike',fringe=type==='fringe',flat=type==='flat';
  const count=fan?11:broad?7:spike?5:fringe?14:flat?17:8;
  for(let j=0;j<count;j++){
   const k=hash(43*j+seed),a=fan?(j/count-.5)*2.85:j*2.4;
   const c=Math.cos(a),s=Math.sin(a),r=.46+.51*k;
   function blade(t,d=0,lift=0){
    const reach=fan?t*Math.sin(a):r*t;
    const y=fan?t*(.43+.51*c):fringe?.02-.94*t*t:flat?.03+.33*Math.sin(t*2.1)-t*t*.31:
     spike?t*(.63+.36*k):broad?(1.68-.057*j)*t-.87*r*t*t:t*(.61+.3*k)-.29*t*t;
    return fan?[reach+c*d,y-s*d+lift,.12*t*t+.18*d]:[c*reach-s*d,y+lift,s*reach+c*d];
   }
   const w=fan?.127:spike?.045:flat?.27:broad?.21:fringe?.082:.093;
   for(let l=0;l<2;l++){
    const t=l*.5,u=t+.5,b=l===0?.06:1,e=l===0?1:fan?.76:0;
    for(let side of [-1,1]){
     const tint=(.49+.23*l+.41*k)*(side>0?1:.76);
     quad(blade(t,0,.33*w*b),blade(u,0,.33*w*e),blade(u,w*e*side),blade(t,w*b*side),tint);
    }
   }
   if(spike)for(let k=0;k<3;k++){
    const t=.64+k*.13;
    tri(blade(t,-.16),blade(t+.19),blade(t,.16),1.22-k*.09);
   }
  }
 }else if(type==='fork'){
  // A fluted trunk with a spreading bifurcation.
  for(const side of [-1,0,1]){
   let prev;
   for(let j=0;j<=3;j++){
    const t=j/3,h=side?.39+.53*t:t,center=side*.77*t*t+.08*t,r=side?.125-.08*t:.36/(1+3.6*t);
    const row=Array.from({length:7},(_,k)=>[center+r*Math.cos(k*tau/7),h-.04,.24*side*t+r*Math.sin(k*tau/7)]);
    if(prev)for(let k=0;k<7;k++)quad(prev[k],row[k],row[(k+1)%7],prev[(k+1)%7],.58+.34*h+.17*hash(k));
    prev=row;
   }
  }
 }else if(type==='crown'||type==='bloom'){
  // Each twig carries a folded leaf pair and a light-catching bud.
  const bloom=type==='bloom',N=bloom?7:21;
  for(let j=0;j<N;j++){
   const a=j*2.39996,r=hash(j+seed*3),c=Math.cos(a),s=Math.sin(a);
   const base=bloom?.67:.04+.68*(j/N),len=bloom?.9:(1.-.53*base)*(.77+.49*r);
   const v=(t,d,h)=>[len*t*c-s*d,base+h+(bloom?.31:.74)*t-(bloom?.13:.82)*t*t,len*t*s+c*d];
   const mid=v(.54,0,.12),tip=v(1,0,0),o=v(0,0,0);
   for(let k of [-1,1]){
    const point=v(.51,k*(bloom?.37:.21),0),l=(.45+base*.63+.28*r)*(k>0?1.16:.78);
    tri(o,point,mid,l);tri(mid,point,tip,l*1.28);
   }
   if(!bloom)tri([0,-.27,0],v(.47,-.055,.04),v(.47,.055,.04),.35);
  }
 }else{
  // Curved, split fronds with central ribs. Pair opposite colors for variation at distance.
  const grass=type==='rush',palm=type==='palm',fern=type==='fern';
  const count=palm?10:grass?7:8,segments=grass?2:5;
  for(let j=0;j<count;j++){
   const a=j*2.4,s=Math.sin(a),c=Math.cos(a),r=hash(j+seed),reach=.53+.46*r;
   function V(t,d=0,rib=0){
    let f=t*reach;
    let y=grass?t*(.57+r*.44):Math.sin(t*1.83)*(.56+hash(j*3)*.58)-(palm?.98:.55)*t*t;
    return [f*c-s*d,y+rib,f*s+c*d];
   }
   for(let i=0;i<segments;i++){
    const l=i/segments,u=(i+1)/segments,w=(grass?.049:palm?.145:.11)*Math.sin(Math.PI*(l*.91+.055));
    const tint=.39+.72*u+.22*r;
    for(const side of [-1,1]){
     if(!grass && i>0){
      const base=V(l,0,w*.4),rib=V(u,0,w*.25);
      const tip=V(u+.085,side*w*(palm?1.65:1.2),-.07);
      const fold=V(l+.056,side*w*.83,.013);
      tri(base,fold,tip,tint*.78);tri(base,rib,fold,tint);tri(rib,tip,fold,tint*1.16);
      continue;
     }
     const v=V(l,0,w*.55),b=V(u,0,w*.32);
     quad(v,b,V(u,side*w*(i===segments-1?0:fern?.12:.72)),V(l,side*w),tint*(side>0?1.15:.83));
    }
   }
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
export function biosphere(T,scene,field,world,F){
 const kind=field.trail.kind,p=palette(kind),hot=kind==='basalt',dry=kind==='dune',swamp=kind==='marsh',coast=kind==='shore';
 const group=new T.Group();group.name='Biomes';scene.add(group);
 const mtx=new T.Object3D(),rgb=new T.Color(),pools=new Map(),wind={value:0};
 function pool(name){
  if(pools.has(name))return pools.get(name);
  const type=name.split('_')[0],plant=['palm','fern','rush','crown','bloom','spike','tuft','fan','blade','fringe','flat'].includes(type);
  const geom=type==='stone'?new T.DodecahedronGeometry(1,0):type==='bud'?new T.OctahedronGeometry():shape(T,type,name.length);
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:!!geom.attributes.color,flatShading:true});
  if(plant||hot)mat.onBeforeCompile=sh=>{
   sh.uniforms.gust=wind;sh.uniforms.trans={get value(){return F[35]}};
   sh.vertexShader='uniform float gust;varying float baseY;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    baseY=position.y;${plant?'transformed.x+=gust*.083*position.y*sin(instanceMatrix[3].x);':''}`);
   sh.fragmentShader='uniform float trans;varying float baseY;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
    ${plant?'outgoingLight+=diffuseColor.rgb*.38*max(0.,baseY)*trans;':''}
    ${hot&&!plant?'outgoingLight+=vec3(.021,.017,.026)+vec3(.69,.057,.009)*exp(-6.*max(.0,baseY))*.75;':''}
    #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=>plant?"foliage":hot?"ember":"rock";
  const mesh=new T.InstancedMesh(geom,mat,640);mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=['log','fork','crown','cliff','mesa','flat','palm'].includes(type);mesh.receiveShadow=true;group.add(mesh);pools.set(name,mesh);return mesh;
 }
 let last='',clearance=100,prior='',rebuilds=0;
 const cache=new Map(),hue=new T.Color(hot||dry?p.stone:field.trail.leaf);
 function emit(rows){
  for(const row of rows){
   const {mesh,transform,color,margin}=row,index=mesh.count++;
   if(index>=640)throw Error('Biome capacity '+mesh.name);
   mesh.setMatrixAt(index,transform);mesh.setColorAt(index,color);
   clearance=Math.min(clearance,margin);
  }
 }
 function update(m,s){
  wind.value=!s.steady&&F[79]?Math.sin(s.time*2):0;
  const cell=Math.floor(m/12);
  let signature=0;
  for(let i=41;i<=55;i++)signature=signature*2+F[i];
  for(let i=116;i<=122;i++)signature=signature*2+F[i];
  if(prior!==signature){cache.clear();prior=signature;last=''}
  if(last===cell)return;last=cell;
  for(const [key,entry] of cache)if(Math.abs(entry.i-cell)>13)cache.delete(key);
  pools.forEach(o=>o.count=0);clearance=100;
  for(let i=cell-1;i<=cell+11;i++)for(const sign of [-1,1]){
   const cacheKey=i+':'+sign+':'+(i-cell<5?0:i-cell<6?1:2);
   let cached=cache.get(cacheKey);
   if(cached){emit(cached.rows);continue}
   const rows=[];cache.set(cacheKey,{i,rows});rebuilds++;
   const R=n=>hash(i*139.2+sign*53+n+field.trail.seed);
   const grove=hash(Math.floor(i/3)*31+sign+field.trail.seed);
   const at=i*12+2+R(3)*8,side=sign*(10.4+R(6)*5.8);
   const put=(name,d,z,w,h,col,y=0,angle=0,depth=w,lean=0)=>{
    const q=field.point(Math.max(0,z),d);
    const bank=Math.max(0,Math.abs(d)-6)*(.16+.11*Math.sin(z*.037+d)+.05*Math.sin(z*.118));
    const mesh=pool(name);
    // Sea stacks share the beach sampler used by the water vertices.
    const anchor=q;
    const surface=water?0:world.sampleElevation(anchor.x,anchor.z)+bank;
    mtx.position.set(q.x,surface+y,q.z);
    mtx.scale.set(w,h,depth);mtx.rotation.set(0,q.yaw+angle,lean,'YXZ');mtx.updateMatrix();

    rgb.setHex(col);
    if(F[116]&&!water&&name!=='bloom')rgb.lerp(hue,.125);
    if(F[121]){
     // Consistent cool shadows below the canopy and warmer leaf tips.
     const k=Math.min(1,Math.max(0,(h+y)/6));
     rgb.r*=.74+.43*k;rgb.g*=.79+.34*k;rgb.b*=1.14-.28*k;
    }
    rgb.multiplyScalar(.8+.36*R(z*.34+side));
    rows.push({mesh,transform:mtx.matrix.clone(),color:rgb.clone(),margin:Math.abs(d)-Math.max(w,depth)*1.35});
   };
   const water=coast&&sign<0;
   if(F[54]&&(!water||R(8)<.28)){
    const wall=hot||dry||water||R(2)<.36;
    if(wall&&(!F[55]||i%3!==0)){
     const n=dry?3:hot?6:3;
     for(let j=0;j<n;j++){
      const h=(dry?14:hot?10:7)*(.28+R(5+j))*(.8+.2*Math.sin(i*.72));
      const d=sign*(11+R(11+j)*6);
      put(dry?'mesa':'cliff',d,at-5+2*j,1.6+R(j+32)*2.1,h,j%2?p.stone:dry?0xdf6638:hot?0x332743:0x335253,-1.5,R(21+j)*4,2.8,sign*.12);
     }
    }
    if(!hot&&!dry&&!water){
     const distant=i-cell>=6;
     const count=distant?1:1+Math.floor(R(82)*3);
     for(let j=0;j<count;j++){
      const key=31*j,z=at+R(27+key)*8-4;
      const d=side+sign*(j?3+6*R(7+key):R(33)*1.25);
      const family=R(67+key)*.72+.28*grove;
      const h=4.6+R(20+key)*7.6,w=2.56+R(78+key)*1.64,turn=R(key+40)*tau;
      const shade=R(key+66),green=swamp?[0x195859,0x087771,0x309280]:[0x11664a,0x30813b,0x749b2a];
      const leaf=green[Math.floor(shade*3)],light=swamp?0x7db743:0xa5bf38;
      if(F[47]&&!distant){
       put('stone',d,z,1.74,.77,0x40362b,-.19,turn,1.38);
       put('flat',d,z,1.92,1.21,0x438043,.22,turn);
      }
      if(family<(coast?.61:.19)){
       put('log',d,z,.31,h,0x986344,-.18,turn);
       put(distant?'flat':'palm',d,z,w,2.2,leaf,h-.4,turn);
       if(!distant)put('blade',d,z,2.2,1.66,light,h-.59,turn+.5);
      }else if(family<.67){
       put('fork',d,z,1.86,h,0x704130,-.08,turn);
       put('flat',d,z,w,3.16,leaf,h*.82,turn,w*.87);
       put('crown',d,z,w*.83,1.81,light,h*.93,turn+.65);
       if(!distant){
        put('fringe',d,z,w*.87,swamp?4.64:1.72,leaf,h*.86,turn);
        put('flat',d,z,w*.73,1.62,green[0],h*.67,turn+.84);
       }
      }else{
       put('log',d,z,.5,h,0x593725,-.12,turn);
       const layers=distant?2:3;
       for(let b=0;b<layers;b++){
        const r=w*(1-.27*b);
        put('crown',d,z,r,h*.28,b===layers-1?light:green[b],h*(.47+.21*b),turn+b*1.67,r*.88);
       }
      }
     }
    }
   }
   if(water){
    if(R(7)>.51){
     const dist=-23-R(1)*17,h=3.8+R(12)*5;
     put('cliff',dist,at,5.8,h,0x405665,-.7,R(16),4.9);
     put('crown',dist,at,3.1,2.24,0x539e50,h-.97,R(4));
    }
    emit(rows);continue;
   }
   // Uneven colonies. Leave stretches of exposed bank near approach signs.
   const near=i-cell<5;
   const sparse=F[122]&&field.trail.events.some(e=>Math.abs(e.m-at)<9);
   const patch=R(94),offset=sign*(7.26+R(24)*1.63);
   if(near&&F[47]){
    put('stone',offset,at,1.52,.63,hot?0x481d29:dry?0x99542e:0x394a32,-.23,R(53)*6,1.45);
    if(!hot)put('flat',offset,at,1.42,.87,dry?0x938441:0x558a27,.23,R(59)*6);
   }
   if(near&&F[42]&&patch>.21&&!sparse){
    const h=.87+R(55)*1.82;
    if(patch<.59){
     put('log',offset,at,.27,h,0x603d2a,-.12);
     put(hot?'spike':dry?'blade':'palm',offset,at,2.23,1.61,hot?0xc65926:dry?0x79944c:0x3b9736,h-.29,R(44)*tau);
    }else{
     put('fan',offset,at,2.15,h+1,hot?0x93343b:dry?0x7c983a:swamp?0x308477:0x157e40,-.15,R(71)*tau);
     put('blade',offset,at,1.74,h,hot?0x73252a:dry?0xbca946:0x8fbd31,-.13,R(17)*tau);
    }
   }
   if(near&&F[49]&&R(31)>.69&&!hot){
    // A clutch of pale eggs in a nest on the bank.
    const d=sign*5.59;
    for(let k=0;k<7;k++)put('stone',d+.78*Math.cos(k*.897),at+.73*Math.sin(k*.897),.36,.32,0x785033,.17,k);
    for(let k=0;k<3;k++)put('stone',d+.38*Math.cos(k*2.1),at+.38*Math.sin(k*2.1),.32,.55,0xffe8bf,.47,k);
   }
   const density=sparse?2:!near?2:F[55]?3+Math.floor(6*R(74)):7;
   for(let j=0;j<density;j++){
    const t=R(201+j),size=.48+.77*R(75+j),z=at+(t-.5)*(patch>.44?7:11);
    const d=sign*(5.46+R(42+j)*2.43);
    if(hot){
     put('cliff',d+sign*.85,z,size*.62,size*(.54+R(j)),j%3?p.stone:0x922f32,-.26,R(8+j)*6);
     continue;
    }
    const plant=swamp?0x18a090:dry?0xd39a40:0x67b521;
    const type=F[117]&&patch>.55?'blade':R(33+j)>.45?'rush':'tuft';
    put(type,d,z,size,size*(swamp?1.41:.84),j%2?plant:dry?0xa25e22:0x1f8446,-.12,R(j)*tau);
    if(!near||sparse)continue;
    if(F[120]&&j%3===0)put('blade',d+sign*1.37,z,1.6,2.52*size,dry?0x91a25c:swamp?0x16a99b:0x489d26,-.21,R(j+41)*tau);
    if(F[44]&&j===1)put('fern',d+sign*.94,z,1.67,dry?.95:2,dry?0x60833f:swamp?0x18b894:0x73bc2e,-.18,R(j)*5);
    if(grove>.52&&j%2===0){
     const color=dry?0xffc64d:swamp?0xde72c8:patch>.56?0xff5530:0xffb72c;
     put('spike',d,z,.58,.88+size*.55,color,-.09,R(j)*6);
    }
   }
   if(F[52]&&(i+sign)%5===0){
    // A weathered rib cage on the outside of the bend.
    for(let j=0;j<6;j++)for(let b=0;b<5;b++){
     const a=b*.34,k=1-.1*j;
     put('log',sign*(9.2-(1-Math.cos(a))*1.85*k),at+j*.72,.16,.9*k,0xffda9e,Math.sin(a)*2.3*k-.2,0,.21,sign*a);
    }
   }
   emit(rows);
  }
  pools.forEach(uploadInstances);
 }
 return {update,get generatedSections(){return rebuilds},get clearance(){return clearance},group};
}

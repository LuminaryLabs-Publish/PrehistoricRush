// All palettes use sRGB hex. Terrain and roadside instances share the route coordinates.
const biomeData={
 basalt:[0x442952,0xff9064,0x46324b,0x231c34,0x301e36,0xffc08a,0x352c60,0x7a4247,0x52304a],
 dune:[0x197bc3,0xffe2ac,0xecaa61,0xc56b3d,0xba633e,0xffedba,0x86cdff,0xe88042,0x923e3b],
 forest:[0x1e96bc,0xffedac,0xd49253,0x6b993a,0x488039,0xffefbd,0x9bdcfe,0x126452,0x15423d],
 marsh:[0x324777,0xf7ab92,0x8d6270,0x36585c,0x27626e,0xffb67a,0x9bbfff,0x146077,0x253f52],
 shore:[0x037fd3,0xfff5cd,0xf0c77d,0x65b63d,0x1e9ba2,0xfff0be,0x9eeaff,0x008179,0x127584]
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
 scene.fog=new T.Fog(p.haze,12,hot?103:122);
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
    c+=vec3(1.,.55,.21)*(.38*exp(-6.*dst)+1.9*(1.-smoothstep(.047,.05,dst)));
    if(layers>.5){
     for(int j=0;j<3;j++){
      float i=float(j),b=fb(vec2(x*8.+11.*i,7.+i));
      float ridge=-.048+(b-.29)*(.59-.09*i);
      c=mix(c,mix(low,crags,.27+.18*i),1.-smoothstep(ridge,ridge+.003,y));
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
 }else if(type==='crown'||type==='bloom'){
  // Each twig carries a folded leaf pair and a light-catching bud.
  const bloom=type==='bloom',N=bloom?7:36;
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
  const count=palm?14:grass?17:11,segments=grass?3:7;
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
  const type=name.split('_')[0],plant=['palm','fern','rush','crown','bloom'].includes(type);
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
  mat.customProgramCacheKey=()=>name;
  const mesh=new T.InstancedMesh(geom,mat,640);mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=!['rush','bud'].includes(type);mesh.receiveShadow=true;group.add(mesh);pools.set(name,mesh);return mesh;
 }
 let last='',clearance=100;
 function update(m,s){
  wind.value=!s.steady&&F[79]?Math.sin(s.time*2):0;
  const cell=Math.floor(m/12),key=[cell,F[44],F[46],F[49],F[52],F[54],F[55],F[42],F[47],F[116],F[117],F[120],F[121],F[122]].join('/');
  if(last===key)return;last=key;
  pools.forEach(o=>o.count=0);clearance=100;
  for(let i=cell-1;i<=cell+11;i++)for(const sign of [-1,1]){
   const R=n=>hash(i*72+sign*53+n+field.trail.seed);
   const at=i*12+4+R(3)*4,side=sign*(10.8+R(6)*3);
   const put=(name,d,z,w,h,col,y=0,angle=0,depth=w,lean=0)=>{
    const q=field.point(Math.max(0,z),d);
    const bank=Math.max(0,Math.abs(d)-6)*(.16+.11*Math.sin(z*.037+d)+.05*Math.sin(z*.118));
    const mesh=pool(name),index=mesh.count++;
    if(index>=640)throw Error('Biome capacity '+name);
    // Sea stacks share the beach sampler used by the water vertices.
    const anchor=q;
    const surface=water?0:world.sampleElevation(anchor.x,anchor.z)+bank;
    mtx.position.set(q.x,surface+y,q.z);
    mtx.scale.set(w,h,depth);mtx.rotation.set(0,q.yaw+angle,lean,'YXZ');mtx.updateMatrix();
    mesh.setMatrixAt(index,mtx.matrix);
    rgb.setHex(col);
    if(F[116]&&!water&&name!=='bloom')rgb.lerp(new T.Color(hot||dry?p.stone:field.trail.leaf),.16);
    if(F[121])rgb.multiplyScalar(.84+.26*Math.min(h/4,1));
    mesh.setColorAt(index,rgb.multiplyScalar(.81+.32*R(z*.34+side)));
    clearance=Math.min(clearance,Math.abs(d)-Math.max(w,depth)*1.35);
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
     for(let j=0;j<(i-cell<6?3:1);j++){
      const z=at+j*4,d=j?side+sign*(5+R(j)*6):side,h=4+R(20+j)*6;
      if(swamp||!coast){
       if(F[47])for(let k=0;k<5;k++)put('log',d,z,.22,1.56,0x603c28,.79,k*1.257,.27,.8);
       put('log',d,z,.56,h,0x54352b,-.28,R(j)*4);
       put('palm',d,z,3.8,2.5,swamp?0x218974:0x63a315,h*.61,R(j)*6);
       if(j===0)put('fern',d,z,3.4,3.1,swamp?0x258886:0x387e33,-.3,R(j+7));
       for(let b=0;b<4;b++){
        const v=h*(.54+.14*b),w=3.9-.43*b;
        put('crown',d,z,w,2.37,swamp?[0x0c5455,0x13847a,0x60a543,0xa6c339][b]:[0x174431,0x20773d,0x5daa25,0xb4ca39][b],v,1.3*b+R(17),w);
       }
      }else{
       put('log',d,z,.33,h,0x8d5737,-.2,R(j));
       put('crown',d,z,1.5,1.24,0xa1be22,h-.57,R(j)*5);
       put('palm',d,z,4,2.48,j%2?0x58a51c:0x168547,h-.55,R(j)*4);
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
    continue;
   }
   // Group understory around rooted cycads, leaving openings in the verge.
   if(F[42]||F[120])for(let j=0;j<3;j++){
    const d=sign*(7.6+R(21+j)*1.7),z=at-3+R(25+j)*7;
    if(F[42]&&j===0){
     const h=dry?1.1:hot?1.3:2.2;
     put('log',d,z,.37,h,0x584332,-.17);
     put('palm',d,z,2.18,1.42,hot?0xbb4834:dry?0x678859:0x5aaf3c,h-.35,R(7)*6);
    }
    if(F[120]&&i-cell<5)put('fern',d,z,1.83,2.12,hot?0x982726:dry?0x828d45:0x269b64,-.12,R(j+3)*6);
   }
   if(F[49]&&i%4===0){
    // A clutch of eggs inside a low stone nest.
    for(let k=0;k<10;k++)put('stone',sign*(6.8+Math.cos(k*.628)),at+Math.sin(k*.628),.42,.37,0x674a35,.14,k);
    for(let k=0;k<3;k++)put('stone',sign*(6.8+.46*Math.cos(k*2.1)),at+.46*Math.sin(k*2.1),.37,.62,0xffdf98,.47,k);
   }
   for(let j=0;j<(i-cell<5?10:3);j++){
    if((F[122]&&i-cell>=4&&j%2)||(F[55]&&R(j+3)<.22))continue;
    const z=at-6+j*1.2+.76*R(53+j),d=sign*(5.36+R(42+j)*1.91);
    if(hot){
     const size=.18+.61*R(14+j);put('cliff',d+sign*.85,z,size,size*(1+R(j)),j%3?p.stone:0x922f32,-.17,R(8+j)*6);
    }else{
     const plant=swamp?0x18a090:dry?0xd39a40:0x67b521;
     put(F[117]&&j%3===0?'crown':'rush',d,z,.42+.51*R(j),.35+R(j+12)*(swamp?1.56:.7),j%2?plant:dry?0xa25e22:0x16834b,-.11,R(j)*5);
     if(F[44]&&j%3===0)put('fern',d+sign*.9,z,1.49,dry?.87:1.7,dry?0x60833f:swamp?0x18b894:0x73bc2e,-.18,R(j)*5);
    }
    if(j%3===0&&i-cell<6){
     const color=hot?0xff5224:dry?0xffcf49:swamp?0xe6a4fc:0xff7334;
     if(!hot){
      put('log',d,z,.036,.78,0x609236,-.07);
      put('bloom',d,z,.38,.49,color,.34,R(j)*5);
      put('bud',d,z,.115,.15,0xffde59,.73);
     }
    }
   }
   if(F[52]&&(i+sign)%5===0){
    // A weathered rib cage on the outside of the bend.
    for(let j=0;j<6;j++)for(let b=0;b<5;b++){
     const a=b*.34,k=1-.1*j;
     put('log',sign*(9.2-(1-Math.cos(a))*1.85*k),at+j*.72,.16,.9*k,0xffda9e,Math.sin(a)*2.3*k-.2,0,.21,sign*a);
    }
   }
  }
  pools.forEach(o=>{o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true});
 }
 return {update,get clearance(){return clearance},group};
}

// The terrain retains the original grade, footprint, biome and lane vertex colors.
export function terrain(T,land,F){
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,flatShading:true,roughness:.86});
 mat.onBeforeCompile=shader=>{
  shader.uniforms.features={value:F};
  shader.vertexShader="varying vec3 terrainP;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nterrainP=position;");
  shader.fragmentShader=`
 varying vec3 terrainP;uniform float features[126];
 float hash21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*437.5453);}
 float heightAt(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);return mix(mix(hash21(a),hash21(a+vec2(1,0)),b.x),mix(hash21(a+vec2(0,1)),hash21(a+vec2(1,1)),b.x),b.y);}
 `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 vec3 wp=terrainP; vec2 earth=wp.xz;
 vec3 planeN=normalize(cross(dFdx(wp),dFdy(wp)));
 vec3 viewDir=normalize(cameraPosition-wp);
 float layer=heightAt(earth*.46);
 if(features[31]>.5){vec2 par=earth;for(int q=0;q<6;q++){if(float(q)/6.>heightAt(par*2.))break;par-=viewDir.xz*.024/max(.4,abs(viewDir.y));}
 diffuseColor.rgb*=1.+.18*(heightAt(par*2.)-.5);}
 if(features[27]>.5){roughnessFactor=clamp(roughnessFactor,.45,.74);diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(.025),vec3(.84));metalnessFactor=0.;}
 if(features[28]>.5)roughnessFactor=clamp(.33+layer*.61,.3,.98);
 if(features[29]>.5)diffuseColor.rgb*=.90+.18*heightAt(earth*8.);
 if(features[30]>.5){float h=heightAt(earth*3.);vec3 tn=normalize(vec3(h-heightAt(earth*3.+vec2(.19,0)),1.,h-heightAt(earth*3.+vec2(0,.19))));
 normal=normalize(normal+mat3(viewMatrix)*(tn-vec3(0.,1.,0.))*.84);}
 if(features[32]>.5)diffuseColor.rgb+=vec3(.082,.051,.022)*smoothstep(.009,.075,length(fwidth(planeN))+length(fwidth(vColor.rgb)));
 if(features[33]>.5)diffuseColor.rgb*=1.-.28*smoothstep(.42,.95,layer)*(.5+.5*abs(planeN.y));
 if(features[34]>.5){float wet=smoothstep(.60,.85,heightAt(earth*.18));roughnessFactor=mix(roughnessFactor,.16,wet);diffuseColor.rgb*=1.-.24*wet;}
 if(features[36]>.5)diffuseColor.rgb+=vec3(.10,.16,.19)*pow(1.-abs(dot(viewDir,planeN)),3.);
 if(features[37]>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.24,.087),.23*smoothstep(.41,.73,layer+1.-abs(planeN.y)));
 if(features[38]>.5)diffuseColor.rgb*=.86+.28*heightAt(earth*.36+heightAt(earth*.075)*8.);
 if(features[39]>.5){vec3 w=pow(abs(planeN),vec3(3.));w/=max(.001,dot(w,vec3(1.)));diffuseColor.rgb*=.88+.24*dot(w,vec3(heightAt(wp.zy),heightAt(wp.xz),heightAt(wp.xy)));}
 if(features[40]>.5){vec2 cell=floor(earth*1.4);vec2 uv=fract(earth*1.4)-.5;
 uv.y+=.24*uv.x;float fleck=1.-smoothstep(.072,.115,length(uv*vec2(.46,1.9)));diffuseColor.rgb*=1.-.34*fleck*step(.61,hash21(cell));}
 if(features[53]>.5){float sandy=smoothstep(.05,.31,vColor.r-vColor.g);float seam=4.*sandy*(1.-sandy);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.39,.12),.36*seam*layer);}
 `);
 };
 land.patches.forEach(p=>p.material=mat);
 return mat;
}
const noise=x=>{const n=Math.sin(x*123.07)*4173.5;return n-Math.floor(n)};
export function dressing(T,scene,field,world,land,F){
 const g=new T.Group();scene.add(g);g.name='Pass Kit · trail';
 const biome=field.trail;
 const mats=[biome.dark,biome.leaf,0xb47543,0xf5ba58,0x644433,0x93afa2,0xe5dac2].map(color=>new T.MeshStandardMaterial({color,roughness:.84,flatShading:true}));
 const geo=[new T.DodecahedronGeometry(1),new T.ConeGeometry(1,1,5),new T.BoxGeometry(),new T.CylinderGeometry(.76,1,1,7),new T.OctahedronGeometry(),new T.TorusGeometry(.8,.17,6,12),new T.CylinderGeometry(.65,1,1,8)];
 const batches=new Map(),cursor=new T.Object3D(),rgb=new T.Color();
 let cell=-100,signature='',clearance=Infinity;
 const prop=(shape,m,side,y,w,h,d,mat,roll=0,yaw=0)=>{
  let mesh=batches.get(shape);
  if(!mesh){mesh=new T.InstancedMesh(geo[shape],mats[mat].clone(),480);mesh.material.color.set(0xffffff);mesh.count=0;mesh.frustumCulled=false;g.add(mesh);batches.set(shape,mesh)}
  if(mesh.count>=480)return;
  const p=field.point(Math.max(0,m),side),k=Math.max(0,Math.abs(side)-6)*(.16+.11*Math.sin(m*.037+side)+.05*Math.sin(m*.118));
  const ground=world.sampleElevation(p.x,p.z)+k;
  cursor.position.set(p.x,ground+y,p.z);cursor.rotation.set(0,p.yaw+yaw,roll,'YXZ');cursor.scale.set(w,h,d);
  cursor.updateMatrix();mesh.setMatrixAt(mesh.count,cursor.matrix);rgb.copy(mats[mat].color);
  if(F[116])rgb.lerp(mats[mat===3?2:0].color,.17);
  if(F[121])rgb.multiplyScalar(.91);
  mesh.setColorAt(mesh.count++,rgb);clearance=Math.min(clearance,Math.abs(side)-Math.max(w,d));
 };
 function update(metre){
  const next=Math.floor(metre/12),sig=Array.from(F).join('');
  if(cell===next&&sig===signature)return;
  cell=next;signature=sig;clearance=Infinity;
  batches.forEach(o=>o.count=0);
  for(let i=cell;i<=cell+10;i++)for(const sign of [-1,1]){
   const m=i*12+6,rand=noise(i*sign+biome.seed),side=sign*(5.9+(F[46]?rand*1.7:0));
   const gate=biome.events.some(e=>Math.abs(e.m-m)<10);
   if(F[50]&&(gate||i%4===2))continue;
   if(F[55]&&i%3===1&&sign<0)continue;
   const h=F[48]?2.05:1.6+rand*1.45;
   const foot=F[47]?-.16:0;
   prop(F[41]?6:2,m,side,h*.5+foot,.34,h,.34,4);
   prop(F[117]?4:2,m,side,h+.07,.35,.38,.35,3);
   if(F[42])for(const s of [-1,1])prop(1,m,side+s*.26,h+.21,.18,.84,.2,6,-s*.56);
   if(F[43]){prop(0,m,side,.18,.64,.43,.63,2);prop(3,m,side,h-.3,.44,.18,.44,2)}
   if(F[44])for(let j=0;j<6;j++)prop(1,m+2,side+.27*Math.sin(j),.48,.29,1.31,.32,j%2,j*.37-1);
   if(F[45])for(let j=0;j<9;j++)prop(0,m+noise(i+j)*6,sign*(4.6+noise(i-j)*.88),.083,.22,.14,.17,2+j%3);
   if(F[49]&&i%3===1){for(let j=0;j<5;j++)prop(3,m+3+.39*j,sign*7,.55,.13,1.2-.12*j,.14,6,.74*sign);prop(0,m+2.3,sign*7,.46,.69,.47,.74,6)}
   if(F[51])prop(1,m+34,sign*(31+rand*15),5,14,24+rand*18,15,5);
   if(F[52]&&i%3===1){prop(3,m,side+sign*2,2.6,.94,5.4,1,4);prop(5,m,side+sign*2,6,1.42,1.42,1.42,3)}
   if(F[54])for(let j=0;j<3;j++)prop(0,m+5*j,sign*(11+j*3),1.8+j,3,2.6+j,3,j%2);
   if(F[120]&&i<cell+4)for(let j=0;j<3;j++)prop(3,m,side,.53+j*.22,.4,.074,.4,3);
   if(F[122]&&i>cell+4)continue;
   if(!F[122]||i<=cell+1)prop(4,m+1,sign*5.2,.27,.22,.38,.22,3);
  }
  batches.forEach(o=>{o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true;o.material.roughness=F[121]?.96:.74});
 }
 return {update,get clearance(){return clearance},group:g};
}

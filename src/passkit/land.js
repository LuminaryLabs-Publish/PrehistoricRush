// The terrain retains the original grade, footprint, biome and lane vertex colors.
import {project} from '../shared/project.js';
import {palette,uploadInstances} from './biomes.js';
export function terrain(T,land,F,kind){
 const p=palette(kind),flow={value:0};
 const lateral=[-95,-35,-12,-5.6,-3.72,-3.42,-2.9,-1.1,1.1,2.9,3.42,3.72,5.6,12,35,95];
 for(const patch of land.patches){
  const geo=patch.geometry;
  geo.setAttribute('lateral',new T.Float32BufferAttribute(Array.from({length:geo.attributes.position.count},(_,i)=>lateral[i%16]),1));
  patch.receiveShadow=true;
 }
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,flatShading:true,roughness:.86});
 mat.userData.flow=flow;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.flow=flow;
  shader.uniforms.paintGrain={value:project.reserve.look.grain};
  shader.uniforms.moisture={value:kind==='marsh'?.92:kind==='shore'?.7:kind==='forest'?.36:.09};
  shader.uniforms.road={value:new T.Color(p.road)};
  shader.uniforms.bank={value:new T.Color(p.bank)};
  shader.uniforms.features={value:F};
  shader.vertexShader="attribute float lateral;varying float sideD;varying vec3 terrainP;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nterrainP=position;sideD=lateral;");
  shader.fragmentShader=`
 varying vec3 terrainP;varying float sideD;uniform float paintGrain,moisture;uniform vec3 road,bank;uniform float flow;uniform float features[126];
 float hash21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*437.5453);}
 float heightAt(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);return mix(mix(hash21(a),hash21(a+vec2(1,0)),b.x),mix(hash21(a+vec2(0,1)),hash21(a+vec2(1,1)),b.x),b.y);}
 `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 vec3 wp=terrainP; vec2 earth=wp.xz;
 vec3 planeN=normalize(cross(dFdx(wp),dFdy(wp)));
 vec3 viewDir=normalize(cameraPosition-wp);
 float layer=heightAt(earth*.46);
 float wide=heightAt(earth*.19),grain=heightAt(earth*12.);
 float dist=abs(sideD),edge=dist+(layer-.5)*.94+.28*(grain-.5);
 float rim=smoothstep(3.23,3.72,edge);
 float lane=min(abs(dist-1.84),abs(dist-2.32));
 float tracks=1.-smoothstep(.08,.28,lane+wide*.17);
 diffuseColor.rgb=mix(road,bank,rim)*(.74+.41*wide+.32*(layer-.5)+paintGrain*(grain-.5)-.14*tracks);
 diffuseColor.rgb*=1.-.44*smoothstep(3.02,4.2,dist)*(1.-wide*.7);
 diffuseColor.rgb+=vec3(.16,.095,.032)*(1.-smoothstep(.0,.09,abs(dist-3.34)))*smoothstep(.28,.54,layer);
 float flecks=heightAt(floor(earth*vec2(8.,14.)));
 diffuseColor.rgb*=1.-.28*smoothstep(.74,.86,flecks)*(.58+rim*.42);
 
 if(features[31]>.5&&distance(wp,cameraPosition)<22.){vec2 par=earth;for(int q=0;q<3;q++){if(float(q)/3.>heightAt(par*2.))break;par-=viewDir.xz*.046/max(.4,abs(viewDir.y));}
 diffuseColor.rgb*=1.+.43*(heightAt(par*2.)-.5);}
 if(features[27]>.5){roughnessFactor=clamp(roughnessFactor,.45,.74);diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(.025),vec3(.84));metalnessFactor=0.;}
 if(features[28]>.5)roughnessFactor=clamp(.33+layer*.61,.3,.98);
 if(features[29]>.5)diffuseColor.rgb*=.78+.44*heightAt(earth*8.);
 if(features[30]>.5&&distance(wp,cameraPosition)<38.){float h=heightAt(earth*3.);vec3 tn=normalize(vec3(h-heightAt(earth*3.+vec2(.19,0)),1.,h-heightAt(earth*3.+vec2(0,.19))));
 normal=normalize(normal+mat3(viewMatrix)*(tn-vec3(0.,1.,0.))*.84);}
 if(features[32]>.5)diffuseColor.rgb+=vec3(.154,.098,.048)*smoothstep(.009,.075,length(fwidth(planeN))+length(fwidth(vColor.rgb))+.083*tracks+.13*max(0.,1.-abs(dist-3.28)*3.));
 if(features[33]>.5)diffuseColor.rgb*=1.-.28*smoothstep(.42,.95,layer)*(.5+.5*abs(planeN.y));
 if(features[34]>.5){float wet=moisture*smoothstep(.60,.85,heightAt(earth*.18));roughnessFactor=mix(roughnessFactor,.16,wet);diffuseColor.rgb*=1.-.24*wet;}
 if(features[36]>.5)diffuseColor.rgb+=vec3(.10,.16,.19)*pow(1.-abs(dot(viewDir,planeN)),3.);
 if(features[37]>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.24,.087),.23*smoothstep(.41,.73,layer+1.-abs(planeN.y)));
 if(features[38]>.5)diffuseColor.rgb*=.77+.46*heightAt(earth*.36+heightAt(earth*.075)*8.);
 if(features[39]>.5){vec3 w=pow(abs(planeN),vec3(3.));w/=max(.001,dot(w,vec3(1.)));diffuseColor.rgb*=.76+.48*dot(w,vec3(heightAt(wp.zy),heightAt(wp.xz),heightAt(wp.xy)));}
 if(features[40]>.5){vec2 cell=floor(earth*1.4);vec2 uv=fract(earth*1.4)-.5;
 uv.y+=.24*uv.x;float fleck=1.-smoothstep(.072,.115,length(uv*vec2(.46,1.9)));diffuseColor.rgb*=1.-.34*fleck*step(.61,hash21(cell));}
 if(features[53]>.5){float seam=4.*rim*(1.-rim);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.39,.12),.77*seam*(.5+.5*layer));}
 `).replace('#include <opaque_fragment>',`
 if(${kind==='basalt'?'true':'false'}){
  float fault=abs(heightAt(earth*1.21+layer*.52)-.52);
  float crack=1.-smoothstep(.012,.034,fault);
  float river=1.-smoothstep(.68,1.08,abs(edge-5.67+wide*.82));
  float heat=heightAt(earth*vec2(1.32,.68)+flow*vec2(.06,.27));
  float crust=smoothstep(.23,.37,heat+crack*.18);
  vec3 fire=mix(vec3(1.46,.032,.004),vec3(3.4,.65,.028),smoothstep(.36,.79,heat+.3*crack));
  // Cool bounce keeps the cracks readable in deep shade between the cliffs.
  outgoingLight*=1.-.35*crack;
  outgoingLight+=vec3(.036,.031,.045)*(1.-smoothstep(.02,.17,outgoingLight.g))*(.75+.4*wide);
  outgoingLight+=fire*(river*crust+.14*crack*smoothstep(2.88,4.5,dist));
  outgoingLight+=vec3(.6,.048,.004)*exp(-1.74*abs(dist-5.18));
 }else if(${kind==='marsh'?'dist>6.1':kind==='shore'?'sideD< -4.1':'false'}){
  float start=${kind==='marsh'?'7.1':'5.1'};
  float waves=sin(dist*6.+layer*4.+wide*2.+flow*.83);
  float foam=1.-smoothstep(.04,.24,abs(dist-start+.42*waves+.31*grain));
  vec3 sea=mix(vec3(.017,.67,.62),vec3(.009,.144,.32),smoothstep(start,17.,dist));
  sea+=vec3(.54,.63,.66)*smoothstep(.88,1.,waves)*smoothstep(.52,.73,grain);
  if(${kind==='shore'?'true':'false'}){
   vec2 uv=earth*vec2(.82,2.7)+flow*vec2(.28,-.44);
   float ripple=heightAt(uv+vec2(wide,layer)*1.4);
   float shelf=smoothstep(5.,24.,dist+3.*layer+2.*ripple);
   sea=mix(vec3(.035,.81,.66),vec3(.002,.156,.44),shelf)*(.75+.42*ripple);
   sea+=vec3(.23,.34,.29)*smoothstep(.67,.87,ripple)*smoothstep(.28,.65,wide);
   float wash=dist-5.33+layer*.85+.34*sin(flow*1.64+wide*5.);
   foam=(1.-smoothstep(.04,.34,abs(wash)))*(.41+.62*grain);
   foam+=smoothstep(.83,.98,ripple)*.79+smoothstep(.973,1.,sin(wash*3.9+flow*2.3))*smoothstep(.54,.76,ripple)*.54;
   outgoingLight=mix(outgoingLight,road*(.56+.31*layer),smoothstep(4.04,4.48,dist));
  }
  outgoingLight=mix(outgoingLight,sea*${kind==='marsh'?'.48':'1.'}+foam, smoothstep(start-.7,start-.11,edge));
 }
 #include <opaque_fragment>`);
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
  const next=Math.floor(metre/12);
  let sig=0;
  for(let k=41;k<=55;k++)sig=sig*2+F[k];
  for(let k=116;k<=122;k++)sig=sig*2+F[k];
  if(cell===next&&sig===signature)return;
  cell=next;signature=sig;clearance=Infinity;
  batches.forEach(o=>o.count=0);
  for(let i=cell-1;i<=cell+10;i++)for(const sign of [-1,1]){
   const m=i*12+6,rand=noise(i*sign+biome.seed),side=sign*(5.9+(F[46]?rand*1.7:0));
   const gate=biome.events.some(e=>Math.abs(e.m-m)<10);
   if((biome.kind==='shore'&&sign<0)||i%2!==0||sign!==(i%4===0?-1:1))continue;
   if(F[50]&&gate)continue;
   if(F[55]&&i%3===1&&sign<0)continue;
   const h=F[48]?2.05:1.6+rand*1.45;
   const foot=F[47]?-.16:0;
   prop(F[41]?6:2,m,side,h*.5+foot,.34,h,.34,4);
   prop(F[117]?4:2,m,side,h+.07,.35,.38,.35,3);
   if(F[42])for(const s of [-1,1])prop(1,m,side+s*.26,h+.21,.18,.84,.2,6,-s*.56);
   if(F[43]){prop(0,m,side,.18,.64,.43,.63,2);prop(3,m,side,h-.3,.44,.18,.44,2)}
   if(F[45])for(let j=0;j<9;j++)prop(0,m+noise(i+j)*6,sign*(4.6+noise(i-j)*.88),.083,.22,.14,.17,2+j%3);
   if(F[49]&&i%3===1){for(let j=0;j<5;j++)prop(3,m+3+.39*j,sign*7,.55,.13,1.2-.12*j,.14,6,.74*sign);prop(0,m+2.3,sign*7,.46,.69,.47,.74,6)}
   if(F[120]&&i<cell+4)for(let j=0;j<3;j++)prop(3,m,side,.53+j*.22,.4,.074,.4,3);
   if(F[122]&&i>cell+4)continue;
   if(!F[122]||i<=cell+1)prop(4,m+1,sign*5.2,.27,.22,.38,.22,3);
  }
  batches.forEach(o=>{uploadInstances(o);o.material.roughness=F[121]?.96:.74});
 }
 return {update,get clearance(){return clearance},group:g};
}

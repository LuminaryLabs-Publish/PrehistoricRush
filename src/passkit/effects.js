import {uploadInstances} from './biomes.js';
import {project} from '../shared/project.js';
import {weather,traces} from '../living/particles.js';

export function clouds(T,scene,F,field,world,land){
  const root=new T.Group();scene.add(root);root.name='Race signals';
  const rules=project.effects.particles,scale=rules.signalScale;
  const shapes=[new T.IcosahedronGeometry(1),new T.RingGeometry(.87,1,24),
    new T.BoxGeometry(),new T.OctahedronGeometry(1),new T.ConeGeometry(1,1,4)];
  const pools=shapes.map((geometry,i)=>{
    const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}),384);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name=['Footfalls','Ground response','Splinters','Sparks','Route cues'][i];
    mesh.count=0;mesh.frustumCulled=false;root.add(mesh);return mesh;
  });
  const glow=new T.PointLight(0xffa22c,0,4.6);root.add(glow);
  const p=new T.Object3D(),c=new T.Color();
  function put(k,x,y,z,w,h,d,yaw,color,turn=0,shine=1,pitch=0,bank=0){
    const mesh=pools[k];
    if(mesh.count>=mesh.instanceMatrix.count)return;
    p.position.set(x,y,z);
    if(k===1)p.rotation.set(pitch-Math.PI/2,yaw,bank,'ZYX');
    else p.rotation.set(turn,yaw,turn,'YXZ');
    p.scale.set(w,h,d);p.updateMatrix();
    mesh.setMatrixAt(mesh.count,p.matrix);
    mesh.setColorAt(mesh.count++,c.set(color).multiplyScalar(shine));
  }
  const air=weather(field,land,put,F),trail=traces(field,world,put,F,glow);
  let shown=0;
  function draw(s){
    for(const pool of pools)pool.count=0;
    const {next:mark,steady,gap,time:t}=s;
    if(!steady)air.draw(field.human.track.metres,t);
    shown=steady?0:air.shown;
    trail.draw(s);
    // Road cues follow the actual mark and tangent. The player's movement
    // can change when the sign is visible, never its position or heading.
    if(mark&&gap<48&&gap>0){
      const side=mark.side*2.15,pt=field.point(mark.m,side);
      const ca=Math.cos(pt.yaw),sa=Math.sin(pt.yaw),y=world.sampleElevation(pt.x,pt.z);
      const color=mark.type==='rest'?0x66ffbe:mark.type==='pass'?0x5ecfff:0xffbe32;
      function cue(k,x,h,z,w,a,b,col,roll=0){
        put(k,pt.x+ca*x+sa*z,y+h,pt.z+ca*z-sa*x,w*scale,a*scale,b*scale,pt.yaw,col,roll);
      }
      if(F[102])for(const l of [-1,1]){
        cue(2,l*1.1,.63,0,.13,1.6,.13,color);
        cue(3,l*1.1,1.35,0,.26,.29,.26,color);
      }
      if(F[69]&&gap<24){
        const r=1.08+.11*Math.sin(steady?0:t*7);
        cue(1,0,.12,0,r,r*1.3,.1,color);
      }
      if(F[98])for(let i=0;i<3;i++)cue(3,0,1.34+.18*i,-i*1.22,.22,.28,.22,0xffdc68);
      if(F[103])for(let i=0;i<3;i++)for(const sign of [-1,1])
        cue(2,sign*.32,.14,-i*1.12-2,.92,.12,.28,0xffe8ac,sign*.46);
      if(F[100]&&['gate','cut'].includes(mark.type)&&!s.destroyed)
        for(let i=0;i<7;i++)cue(2,-1+i*.32,.27,0,.13,.65,.15,0x9b6336,.12*Math.sin(i));
      if(F[123]&&steady)cue(4,0,2.3,0,.27,.51,.27,0xfff8dc,-mark.side*Math.PI/2);
    }
    pools.forEach(uploadInstances);
  }
  return {draw,pools,snapshot:()=>({weather:shown,cells:air.cells,...trail.snapshot()})};
}

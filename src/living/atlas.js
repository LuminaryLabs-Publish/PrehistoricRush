import {addRidges} from './ridges.js';
import {project} from '../shared/project.js';
import {RUNTIME_URLS as urls} from '../shared/runtime-versions.js';
import {createPrehistoricRushCourseImplementation as course} from '../domains/prehistoric-rush/course-implementation.js';
import {createPrehistoricRushWorldImplementation as foundation} from '../domains/prehistoric-rush/world-implementation.js';
import {createRaceLine} from '../domains/prehistoric-rush/race-field.js';
import {stages} from '../render/stages.generated.js';

const {regions,links}=project.world, terrain=project.terrain;
const [Nexus,World,Spatial,FoundationSampling]=await Promise.all(
  [urls.nexus,urls.nexusWorld,urls.nexusSpatial,urls.nexusFoundationSampling].map(id=>import(id)));
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
export function place(id,{x,z}){
  const [a,b,yaw]=regions[id].frame;
  return yaw===90?[a+z,b-x]:[a-x,b-z];
}
export function makeAtlas(T,survey){
  const base=new T.Group(),lines=new T.Group(),routes=new Map(),tiles=[];
  base.name='Continental shelf';lines.name='Circuit survey';base.add(lines);
  const geoEngine=Nexus.createEngine({kits:[...(Nexus.createCompositionDomain?.()??[]),Spatial.createSpatialKit(),World.createWorldDomain()]});
  const all=[],step=terrain.spacing;
  for(const [id,config] of Object.entries(regions)){
    const {recipe}=project[id],{stage}=stages[id];
    const route=course({engine:geoEngine,config:{seed:recipe.seed,...recipe.route}});
    const line=createRaceLine(route);
    const sample=(m,d=0)=>{
      if(!survey)return 0;
      const {interval,scale,sides,paths}=survey,profile=paths[id].profile,n=sides.length;
      const t=Math.min(profile.length/n-1.001,Math.max(0,m/interval)),i=Math.floor(t);
      let j=1;while(j<n-1&&d>sides[j])j++;
      const f=clamp((d-sides[j-1])/(sides[j]-sides[j-1]));
      const row=k=>profile[k*n+j-1]*(1-f)+profile[k*n+j]*f;
      return (row(i)*(1-t+i)+row(i+1)*(t-i))/scale;
    };
    const path=[],tint=new T.Color(config.tint);
    for(let m=0;m<=stage.goal;m+=10){
      const [x,z]=place(id,line.point(m));path.push([x,z]);
      if(m%80===0)all.push({x,z,tint,id,y:sample(m)});
    }
    const packed=survey?.paths[id].strip;
    const cells=packed?new DataView(Uint8Array.from(atob(packed),x=>x.charCodeAt(0)).buffer):null;
    function stripHeight(m,j){
      const at=((m+48)*.5*terrain.stripes.length+j)*2;
      if(cells&&at>=0&&at+2<=cells.byteLength)return cells.getInt16(at,true)*.01;
    }
    routes.set(id,{id,course:route,heights:survey?.heights[id],line,path,stage,tint,sample,stripHeight});
  }
  const [x0,z0,x1,z1]=terrain.bounds,nx=Math.ceil((x1-x0)/step),nz=Math.ceil((z1-z0)/step);
  const count=(nx+1)*(nz+1),heights=new Float32Array(count),colors=new Float32Array(count*3);
  const near=new Float32Array(count).fill(Infinity),tags=new Uint16Array(count);
  for(const [i,p] of all.entries()){
    const X=Math.round((p.x-x0)/step),Z=Math.round((p.z-z0)/step);
    for(let j=Math.max(0,Z-37);j<=Math.min(nz,Z+37);j++)for(let k=Math.max(0,X-37);k<=Math.min(nx,X+37);k++){
      const n=j*(nx+1)+k,d=(x0+k*step-p.x)**2+(z0+j*step-p.z)**2;
      if(d<near[n]){near[n]=d;tags[n]=i}
    }
  }
  const mix=new T.Color();
  const basins=[...routes.values()].map(r=>({...r,samples:r.path.filter((_,i)=>i%24===0)}));
  function blend(x,z){
    // All regions contribute across a boundary. A ground tile has one owner and no skirt seam.
    let total=0;mix.setScalar(0);
    for(const area of basins){
      let edge=Infinity;
      for(let i=0;i<area.samples.length;i++){
        const q=area.samples[i];
        edge=Math.min(edge,(q[0]-x)**2+(q[1]-z)**2);
      }
      const w=1/(1+edge/180000)**1.64;
      mix.r+=area.tint.r*w;mix.g+=area.tint.g*w;mix.b+=area.tint.b*w;total+=w;
    }
    return mix.multiplyScalar(1/Math.max(1e-12,total));
  }
  const col=new T.Color(),dry=new T.Color('#cbac61'),moss=new T.Color('#64934d'),salt=new T.Color('#ffdfac'),water=new T.Color(terrain.sea);
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const k=j*(nx+1)+i,x=x0+i*step,z=z0+j*step;
    const a=Math.sin(x*.003+Math.sin(z*.006))+Math.sin(z*.005+.8*Math.cos(x*.007));
    const b=Math.cos((x+z)*.012)+Math.sin((z-x)*.019)+.45*Math.sin(z*.041+x*.052);
    const d=Math.sqrt(near[k]),p=all[tags[k]],outside=smooth((d-195)/690);
    // Broad terraces share edge samples. The race ribbon supplies the precise top layer.
    const sea=smooth((x-6550+z*.46+a*190+b*68)/470)*smooth((d-120)/410);
    const mountain=(.51+.18*a+.096*b)*terrain.ridgeHeight*(x<0&&z>1100?1.55:1);
    const floor=Math.max(terrain.base,p.y-65);
    heights[k]=floor*(1-outside)+outside*(1-sea)*Math.max(3,mountain)-sea*15;
    col.copy(d<245?p.tint:blend(x,z)).lerp(moss,.23*smooth((d-600)/1950))
      .lerp(salt,smooth((mountain-235)/280)*outside*.8).lerp(water,sea)
      .multiplyScalar(.77+.11*a+.045*b+.10*Math.sin(x*.007+z*.013));
    col.toArray(colors,k*3);
  }
  const mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.94});
  for(let z=0;z<nz;z+=24)for(let x=0;x<nx;x+=24){
    const v=[],c=[],ind=[],w=Math.min(24,nx-x),h=Math.min(24,nz-z);
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const k=(j+z)*(nx+1)+x+i,n=j*(w+1)+i;
      v.push(x0+(x+i)*step,heights[k],z0+(z+j)*step);
      c.push(colors[3*k],colors[3*k+1],colors[3*k+2]);
      if(i<w&&j<h)ind.push(n,n+w+1,n+1,n+1,n+w+1,n+w+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    g.setIndex(ind);g.computeVertexNormals();g.computeBoundingSphere();
    // Fill the depth buffer with racers and the road first. Hidden shelf
    // and mountain fragments can then fail the depth test before shading.
    const tile=new T.Mesh(g,mat);tile.renderOrder=6;tile.matrixAutoUpdate=false;
    base.add(tile);tiles.push(tile);
  }
  // Drape unscored links onto the same grid instead of lengthening any race.
  function elevation(x,z){
    const u=(x-x0)/step,v=(z-z0)/step,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=j*(nx+1)+i;
    return (heights[k]*(1-a)+heights[k+1]*a)*(1-b)+(heights[k+nx+1]*(1-a)+heights[k+nx+2]*a)*b;
  }
  function strip(path,width,color,y,overlay=false){
    const pos=[],ix=[];
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],a=path[Math.max(i-1,0)],b=path[Math.min(i+1,path.length-1)];
      const f=Math.atan2(b[0]-a[0],b[1]-a[1]);
      for(const s of [-1,1]){
        const u=x+s*Math.cos(f)*width,v=z-s*Math.sin(f)*width;
        pos.push(u,elevation(u,v)+y,v);
      }
      const k=i*2;if(i)ix.push(k-2,k-1,k,k,k-1,k+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color,depthTest:!overlay,depthWrite:!overlay}));
    mesh.renderOrder=overlay?20+y:0;
    (overlay?lines:base).add(mesh);return mesh;
  }
  for(const [from,to,kind] of links){
    const start=routes.get(from).path.at(-1),end=routes.get(to).path[0],path=[];
    for(let i=0;i<=100;i++){
      const t=i/100,meander=Math.sin(t*Math.PI)*Math.cos(10*t)*85;
      path.push([start[0]+(end[0]-start[0])*t+meander,end[1]*t+start[1]*(1-t)+meander*.48]);
    }
    const wet=kind==='river'||kind==='delta';
    strip(path,wet?terrain.riverWidth:28,wet?terrain.fjord:'#a97c52',12).name=kind;
  }
  // A permanent lower-resolution surface follows each course. The active 2 m strips
  // overlap this shelf and win the depth test. Jumps in camera position never retire it.
  function bed(r){
    const offsets=[-180,-95,-35,-12,-3.6,0,3.6,12,35,95,180],w=offsets.length;
    const road=new T.Color(r.stage.sand);
    for(let start=-48;start<r.stage.goal+72;start+=384){
      const p=[],colors=[],ix=[];
      for(let j=0;j<=32;j++){
        const m=start+j*12;
        for(let i=0;i<w;i++){
          const d=offsets[i],D=Math.abs(d);
          const q=r.line.point(Math.max(0,m),d);
          if(m<0){q.x+=Math.sin(q.yaw)*m;q.z+=Math.cos(q.yaw)*m}
          const [x,z]=place(r.id,q);
          const coast=r.stage.kind==='shore'&&d< -5.5;
          const bank=Math.max(0,D-6)*(.16+.11*Math.sin(m*.037+d)+.05*Math.sin(m*.118));
          const column=terrain.stripes.indexOf(d);
          const ground=(column>=0?r.stripHeight(m,column):undefined)??r.sample(m,d);
          const surface=coast?0:r.stage.kind==='marsh'&&D>10?ground-.55:ground+bank;
          const y=D>100?elevation(x,z)-6:surface-(D<5?1.2:Math.max(1.75,D*.034));
          p.push(x,y,z);col.copy(D<4?road:(coast||r.stage.kind==='marsh'&&D>10)?water:r.tint).multiplyScalar(.89+.11*Math.sin(m*.21));
          colors.push(col.r,col.g,col.b);
          if(j<32&&i<w-1){const k=j*w+i;ix.push(k,k+w,k+1,k+1,k+w,k+w+1)}
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,mat);mesh.renderOrder=3;mesh.matrixAutoUpdate=false;mesh.name='Shelf '+r.id+' '+start;base.add(mesh);
    }
  }
  for(const r of routes.values()){
    if(survey){bed(r);addRidges(T,base,r,place)}
    r.edge=strip(r.path,terrain.routeWidth,'#162f2d',4,true);
    r.paint=strip(r.path,terrain.routeWidth*.62,'#fff1c1',6,true);
    const pin=r.path[Math.floor(r.path.length*.54)];
    r.anchor=new T.Vector3(pin[0],48,pin[1]);
  }
  let active;
  function attach(scene,id){
    const [x,z,yaw]=regions[id].frame;
    base.rotation.y=-yaw*Math.PI/180;
    base.position.set(-x,0,-z).applyQuaternion(base.quaternion);
    scene.add(base);base.updateMatrixWorld(true);active=id;lines.visible=false;
  }
  function surface(id){
    const {recipe}=project[id];
    const engine=Nexus.createEngine({kits:[...(Nexus.createCompositionDomain?.()??[]),Spatial.createSpatialKit(),World.createWorldDomain()]});
    return foundation({engine,World,FoundationSampling,recipe,cellSize:96,heights:routes.get(id).heights});
  }
  function overview(camera,id){
    lines.visible=true;
    // Reserve the left column for the circuit list. In portrait, rotate the
    // entire continent so both ends of the chain still fit between the controls.
    const ratio=camera.aspect,tall=ratio<1.06;
    const focus=tall?new T.Vector3(2150,0,0):new T.Vector3(-330,0,610);
    const h=tall?Math.max(18600,8700/ratio):Math.max(10100,15900/ratio);
    const eye=focus.clone().add(tall?new T.Vector3(.18*h,h,0):new T.Vector3(0,h,h*.18));
    const labels=[];
    for(const r of routes.values()){
      r.paint.material.color.set(r.id===id?'#ffb629':'#fffbdb');
      labels.push({id:r.id,point:base.localToWorld(r.anchor.clone())});
    }
    return {position:base.localToWorld(eye),target:base.localToWorld(focus),up:new T.Vector3(0,1,0),labels};
  }
  return {base,attach,overview,lines,routes,surface,get active(){return active},tiles:tiles.length};
}

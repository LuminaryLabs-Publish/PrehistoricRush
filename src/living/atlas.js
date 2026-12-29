import {shapeShelf,farTrees,chartMaterial} from './relief.js';
import {addRidges} from './ridges.js';
import {project} from '../shared/project.js';
import {RUNTIME_URLS as urls} from '../shared/runtime-versions.js';
import {createPrehistoricRushCourseImplementation as course} from '../domains/prehistoric-rush/course-implementation.js';
import {createPrehistoricRushWorldImplementation as foundation} from '../domains/prehistoric-rush/world-implementation.js';
import {createRaceLine} from '../domains/prehistoric-rush/race-field.js';
import {stages} from '../render/stages.generated.js';

const {regions,atlas:chart}=project.world, terrain=project.terrain;
const inkColors=project.rendering.settings.atlas;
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
      if(m%40===0)all.push({x,z,tint,id,y:sample(m)});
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
    for(let j=Math.max(0,Z-17);j<=Math.min(nz,Z+17);j++)for(let k=Math.max(0,X-17);k<=Math.min(nx,X+17);k++){
      const n=j*(nx+1)+k,d=(x0+k*step-p.x)**2+(z0+j*step-p.z)**2;
      if(d<near[n]){near[n]=d;tags[n]=i}
    }
  }
  const {survey:edges,woods}=shapeShelf(T,routes,all,near,tags,nx,nz,heights,colors);
  const col=new T.Color(),water=new T.Color(terrain.fjord);
  farTrees(T,base,woods);
  const mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.94});
  const print=chartMaterial(T,mat);
  const size=project.streaming.settings.atlasTile;
  for(let z=0;z<nz;z+=size)for(let x=0;x<nx;x+=size){
    const v=[],c=[],uv=[],ind=[],w=Math.min(size,nx-x),h=Math.min(size,nz-z);
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const k=(j+z)*(nx+1)+x+i,n=j*(w+1)+i;
      v.push(x0+(x+i)*step,heights[k],z0+(z+j)*step);
      uv.push(edges[2*k],edges[2*k+1]);
      c.push(colors[3*k],colors[3*k+1],colors[3*k+2]);
      if(i<w&&j<h)ind.push(n,n+w+1,n+1,n+1,n+w+1,n+w+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    g.setIndex(ind);g.computeVertexNormals();g.computeBoundingSphere();
    g.setAttribute('survey',new T.Float32BufferAttribute(uv,2));
    // Fill the depth buffer with racers and the road first. Hidden shelf
    // and mountain fragments can then fail the depth test before shading.
    const tile=new T.Mesh(g,mat);tile.renderOrder=6;tile.matrixAutoUpdate=false;
    base.add(tile);tiles.push(tile);
  }
  // Sample the same vertices at the outer shoulder.
  function elevation(x,z){
    const u=(x-x0)/step,v=(z-z0)/step,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=j*(nx+1)+i;
    return (heights[k]*(1-a)+heights[k+1]*a)*(1-b)+(heights[k+nx+1]*(1-a)+heights[k+nx+2]*a)*b;
  }
  function strip(r,width,color,y){
    const path=r.path;
    const pos=[],ix=[];
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],a=path[Math.max(i-1,0)],b=path[Math.min(i+1,path.length-1)];
      const f=Math.atan2(b[0]-a[0],b[1]-a[1]);
      for(const s of [-1,1]){
        const u=x+s*Math.cos(f)*width,v=z-s*Math.sin(f)*width;
        pos.push(u,r.sample(i*10)+y,v);
      }
      const k=i*2;if(i)ix.push(k-2,k-1,k,k,k-1,k+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color,depthTest:false,depthWrite:false}));
    mesh.renderOrder=20+y;
    lines.add(mesh);return mesh;
  }
  // A permanent lower-resolution surface follows each course. The active 2 m strips
  // overlap this shelf and win the depth test. Jumps in camera position never retire it.
  const shoulders=new T.Group();
  shoulders.name='Race shoulders';base.add(shoulders);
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
      const mesh=new T.Mesh(g,mat);mesh.renderOrder=3;mesh.matrixAutoUpdate=false;mesh.name='Shelf '+r.id+' '+start;shoulders.add(mesh);
    }
  }
  for(const r of routes.values()){
    if(survey){bed(r);addRidges(T,base,r,place)}
    r.edge=strip(r,terrain.routeWidth,inkColors.ink,4);
    r.paint=strip(r,terrain.routeWidth*.64,inkColors.route,6);
    const [cx,cz]=regions[r.id].centre;
    r.anchor=new T.Vector3(cx,70,cz);
    r.marks=[0,...r.stage.gates.map(g=>g.m),r.stage.goal].map(m=>{
      const [x,z]=place(r.id,r.line.point(m));
      return new T.Vector3(x,r.sample(m)+6,z);
    });
  }
  function ink(on){
    for(const tile of tiles)tile.material=on?print:mat;
    shoulders.visible=!on;lines.visible=on;
  }
  let active;
  function attach(scene,id){
    const [x,z,yaw]=regions[id].frame;
    base.rotation.y=-yaw*Math.PI/180;
    base.position.set(-x,0,-z).applyQuaternion(base.quaternion);
    scene.add(base);base.updateMatrixWorld(true);active=id;ink(false);
  }
  function surface(id){
    const {recipe}=project[id];
    const engine=Nexus.createEngine({kits:[...(Nexus.createCompositionDomain?.()??[]),Spatial.createSpatialKit(),World.createWorldDomain()]});
    return foundation({engine,World,FoundationSampling,recipe,cellSize:96,heights:routes.get(id).heights});
  }
  function overview(camera,id,detail=false){
    ink(true);
    const region=regions[id],r=routes.get(id);
    const focus=detail?new T.Vector3(region.centre[0],0,region.centre[1]):new T.Vector3();
    const width=detail?region.span+chart.padding:chart.extent;
    const d=width/(2*Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect));
    const angle=chart.tilt+(detail ? .13 : 0);
    const eye=focus.clone().add(new T.Vector3(0,d*Math.cos(angle),d*Math.sin(angle)));
    const labels=[];
    for(const area of routes.values()){
      const chosen=area.id===id;
      area.paint.material.color.set(chosen?inkColors.selected:inkColors.route);
      area.paint.visible=area.edge.visible=!detail||chosen;
      labels.push({id:area.id,point:base.localToWorld(area.anchor.clone())});
    }
    const marks=r.marks.map(p=>base.localToWorld(p.clone()));
    return {width,position:base.localToWorld(eye),target:base.localToWorld(focus),labels,marks};
  }
  return {base,attach,overview,ink,lines,routes,surface,get active(){return active},tiles:tiles.length};
}

import {project} from '../shared/project.js';
import {sculpt} from './sculpt.js';
const {world,terrain,composition:{upland},rendering:{settings:{atlas:palette}}}=project;
const {atlas}=world;
const smooth=x=>(x=Math.min(1,Math.max(0,x)),x*x*(3-2*x));
const {sin,cos}=Math;

// Rivers and overland passes cut into the common heightfield. Only their
// centre lines come from the kit. Never drape water over the race surface.
function corridors(nx,nz,step,x0,z0){
  const dist=new Float32Array((nx+1)*(nz+1)).fill(Infinity),type=new Int8Array(dist.length);
  for(const [,,kind,points] of world.links){
    const wet=kind==='river'||kind==='delta';
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[c,d]=points[i],n=Math.ceil(Math.hypot(c-a,d-b)/10);
      for(let k=0;k<=n;k++){
        const t=k/n,w=Math.sin(t*Math.PI)*17,x=a+t*(c-a)+w,z=b+t*(d-b)-w;
        const u=Math.round((x-x0)/step),v=Math.round((z-z0)/step);
        for(let j=Math.max(0,v-7);j<=Math.min(v+7,nz);j++)for(let h=Math.max(0,u-7);h<=Math.min(u+7,nx);h++){
          const p=j*(nx+1)+h,r=(x0+step*h-x)**2+(z0+step*j-z)**2;
          if(r<dist[p]){dist[p]=r;type[p]=wet?1:-1}
        }
      }
    }
  }
  return {dist,type};
}

export function shapeShelf(T,routes,all,near,tags,nx,nz,heights,colors){
  const [x0,z0]=terrain.bounds,step=terrain.spacing;
  const {dist,type}=corridors(nx,nz,step,x0,z0);
  const col=new T.Color(),water=new T.Color(terrain.sea),foam=new T.Color(terrain.fjord);
  const sand=new T.Color('#fadd92'),snow=new T.Color('#fff0cd'),pass=new T.Color('#cf914e');
  const zones=[...routes.values()].map(r=>({...world.regions[r.id],id:r.id,tint:r.tint}));
  const survey=new Float32Array(near.length*2),woods=[];
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const k=j*(nx+1)+i,x=x0+i*step,z=z0+j*step;
    const a=sin(x*.003+sin(z*.006))+sin(z*.005+.8*cos(x*.007));
    const b=cos((x+z)*.012)+sin((z-x)*.019)+.45*sin(z*.041+x*.052);
    const h=sin(x*.026-z*.011)*cos(x*.008+z*.019);
    const noise=78*a+29*b+23*h;
    let shore=atlas.shore-Math.hypot(x,z)+noise;
    let best=Infinity,next=Infinity,owner,second;
    for(const zone of zones){
      const [cx,cz]=zone.centre;
      const r=Math.hypot(x+a*42+b*6-cx,z+a*22+b*14-cz);
      if(r<best){second=owner;next=best;owner=zone;best=r}
      else if(r<next){second=zone;next=r}
      shore=Math.max(shore,zone.peninsula-r+noise*.7);
    }
    for(const [u,v,r] of atlas.islets)shore=Math.max(shore,r-Math.hypot(x-u,z-v)+b*19);
    const d=Math.sqrt(near[k]),p=all[tags[k]],out=smooth((d-105)/222);
    shore=Math.max(shore,200-d);
    const margin=next-best;
    const channel=Math.sqrt(dist[k]),wet=type[k]===1;
    const cut=(1-smooth((channel-terrain.riverWidth*.5)/104))*out;
    const edge=smooth(shore/195);
    const shelf=atlas.waterline,rocks=owner.relief;
    const mountain=terrain.ridgeHeight*rocks*(.48+.18*a+.112*b+.056*h);
    const ridge=Math.max(12,mountain);
    const land=(ridge*(1-cut)+(wet?0:32)*cut)*edge+shelf*(1-edge);
    const floor=Math.max(terrain.base,p.y-29+Math.min(1,d/95)*(b*5+a*5));
    const y=heights[k]=floor*(1-out)+land*out;
    col.copy(owner.tint).lerp(second.tint,.5*(1-smooth(margin/(2*atlas.seam))))
      .lerp(p.tint,(1-out)*.82).lerp(snow,smooth((y-186)/140)*.87)
      .lerp(wet?foam:pass,cut*(1-smooth((channel-terrain.riverWidth)/18)))
      .multiplyScalar(.82+.082*a+.058*b+.06*h+.12*cos(x*.005+z*.006));
    if(shore<66)col.lerp(sand,1-smooth(shore/66));
    if(shore<13)col.lerp(foam,1-smooth(shore/13)).lerp(water,smooth(-shore/218));
    col.toArray(colors,k*3);
    survey[2*k]=shore;survey[2*k+1]=margin;
    // Distant tree stands stay fixed to terrain vertices. The streamed forest
    // owns the inner shoulder. One instanced silhouette batch covers the rest.
    if(i%upland.spacing===0&&j%upland.spacing===0&&d>upland.minimumOffset&&shore>upland.minimumShore&&channel>57&&y<176&&owner.cover>0&&
        ((Math.imul(k,2654435761)>>>0)/4294967296)<owner.cover*(.58+h*.62+b*.18))
      woods.push([x,y,z,Math.max(12,upland.treeHeight+14*h+9*a),owner.id]);
  }
  return {survey,woods};
}

export function farTrees(T,base,woods){
  if(!woods.length)return;
  const mat=new T.MeshStandardMaterial({flatShading:true,vertexColors:true,side:T.DoubleSide,roughness:project.models.roughness});
  const m=new T.Matrix4(),ink=new T.Color();
  for(const [id,name] of Object.entries(project.models.uplandSpecies)){
    const stand=woods.filter(w=>w[4]===id);
    if(!stand.length)continue;
    const geo=sculpt(T,name,project.lod.settings.uplandLevel,project.reserve.places[id],project.reserve.look);
    const forest=new T.InstancedMesh(geo,mat,stand.length);
    for(const [i,[x,y,z,size]] of stand.entries()){
      m.makeRotationY(i*2.4).scale(new T.Vector3(size*1.25,size,size*1.25)).setPosition(x,y-size*.19,z);
      forest.setMatrixAt(i,m);forest.setColorAt(i,ink.setScalar(.82+.18*Math.sin(i)));
    }
    forest.name='Upland '+id;forest.renderOrder=7;forest.computeBoundingSphere();base.add(forest);
  }
}

// Cartographic ink is evaluated on the actual shelf in world metres. It costs
// no extra overlay meshes and is completely absent from the race material.
export function chartMaterial(T,ground){
  const material=ground.clone();
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 survey; varying vec3 vAtlas;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vAtlas=vec3(survey,position.y);');
    shader.fragmentShader='varying vec3 vAtlas;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float beach = vAtlas.x;
      float side = vAtlas.y;
      float land = smoothstep(4.,27.,beach);
      float t = mix(-beach/147.,vAtlas.z/${terrain.contourMetres.toFixed(1)},land);
      float width = max(fwidth(t),.001);
      float ink = (1.-smoothstep(.1,.99,abs(fract(t+.5)-.5)/width))*(1.-smoothstep(.35,.9,width));
      float border = land*(1.-smoothstep(8.,23.,side));
      float rim = 1.-smoothstep(.1,1.55,abs(beach)/max(fwidth(beach),.01));
      outgoingLight=mix(outgoingLight,vec3(.79,.93,.67),ink*mix(${palette.soundings},${palette.contours},land));
      outgoingLight=mix(outgoingLight,vec3(1.,.94,.67),max(rim*.87,border*.49));
      #include <opaque_fragment>`);
  };
  return material;
}

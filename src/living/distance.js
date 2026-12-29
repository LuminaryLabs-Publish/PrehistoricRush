import {project} from '../shared/project.js';
import {sculpt,noise} from './sculpt.js';
const {models,lod:{settings:lod},streaming:{settings:stream}}=project;
const {nearBands:bands}=lod;
export const nearLimit=(name,h,gate)=>gate?bands.landmark:h<1.3?bands.cover:
  name==='grove'||h<3?bands.shrub:bands.tree;

// One indexed draw for the distant course. Every source uses the near
// generator's exact metre, bank, angle, height, variation and landmark ID.
// These vertices stay put, even if a streaming request is interrupted.
export function distantCourse(T,root,field,land,compact,scatter,stage){
  const habitat=project.reserve.places[field.trail.world],c=habitat.colors;
  const paint={...models.distantPaint,leaf:c.leaf,crown:c.leaf,pine:c.shade,trunk:project.reserve.look.bark};
  const positions=[],colors=[],ids=[],bands=[],ranges=[],tint=new T.Color();
  const start=-1,end=Math.ceil((stage.goal+96)/stream.section);
  const extent=compact?stream.compactDistantMetres:stream.distantMetres;
  const focus={value:0},now={value:0};
  let count=0,metre,limit,light,px,py,pz,cs,sn;
  function v(x,y,z,color,k=1){
    positions.push(px+x*cs+z*sn,py+y,pz+z*cs-x*sn);
    if(typeof color==='string'||typeof color==='number')tint.set(color);
    else tint.copy(color);
    tint.multiplyScalar(light*k);
    colors.push(tint.r,tint.g,tint.b);
    bands.push(metre,limit);
    return positions.length/3-1;
  }
  // Low-poly volumes retain a silhouette from either side of a turn.
  function crown(y,r,h,color,wide=1){
    const bottom=v(0,y,0,color,.62),top=v(0,y+h,0,color,1.26);
    for(let i=0;i<3;i++){
      const a=i*2.0943951;
      v(r*Math.cos(a),y+h*.32,r*Math.sin(a)*wide,color,.86+i*.1);
    }
    for(let i=0;i<3;i++){
      const a=top+1+i,b=top+1+(i+1)%3;
      ids.push(bottom,a,b,b,a,top);
    }
  }
  function place(m,side,name,h,angle,ratio=1,gate=false){
    if(Math.abs(side)<project.composition.lane)return;
    const p=field.point(m,side);
    metre=m;limit=nearLimit(name,h,gate);count++;
    light=.84+.26*noise(m*4+side);
    px=p.x;py=(land.groundHeight(m,side)??0)-.09;pz=p.z;
    cs=Math.cos(p.yaw+angle);sn=Math.sin(p.yaw+angle);
    if(gate){
      const g=sculpt(T,name,5,habitat,project.reserve.look),a=g.attributes.position,c=g.attributes.color;
      const source=new T.Color(),base=positions.length/3;
      for(let i=0;i<a.count;i++)v(a.getX(i)*ratio,a.getY(i),a.getZ(i),source.fromBufferAttribute(c,i));
      for(const i of g.index.array)ids.push(base+i);
      g.dispose();return;
    }
    const tree=models.silhouettes[name];
    if(tree){
      const pine=tree==='pine',snag=tree==='snag',low=tree==='cycad';
      const w=h*(tree==='column'?.10:.065),y=h*(low?.38:pine?.43:.75);
      const a=v(-w,-.08*h,0,paint.trunk);
      v(w,-.08*h,0,paint.trunk);v(0,y+h*.12,0,paint.trunk);
      v(0,-.08*h,-w,paint.trunk);v(0,-.08*h,w,paint.trunk);
      ids.push(a,a+1,a+2,a+3,a+4,a+2);
      crown(y-.13*h,h*(snag?.18:pine?.29:low?.53:.43),h*(pine?.65:snag?.24:.35),paint[tree]??paint.crown);
    }else if(name==='mesa'||name==='basalt'){
      crown(-.1*h,.48*h,1.05*h,paint[name]);
    }else{
      const w=(name==='bone'?.33:name==='grove'?1:.75)*h,color=paint[name]??paint.leaf;
      const a=v(-w,0,0,color,.76);
      v(w,0,0,color);v(0,h*.91,0,color,1.2);
      v(0,0,-w,color,.65);v(0,0,w,color);
      ids.push(a,a+1,a+2,a+3,a+4,a+2);
    }
  }
  function marker(m,side,height,color,cutoff){
    const p=field.point(m,side);
    px=p.x;py=land.groundHeight(m,side)??0;pz=p.z;
    cs=Math.cos(p.yaw);sn=Math.sin(p.yaw);
    light=1;metre=m;limit=-cutoff;
    const a=v(-.15,0,0,paint.trunk);v(.15,0,0,paint.trunk);v(0,height,0,paint.trunk);
    ids.push(a,a+1,a+2);
    crown(height-.45,.62,.97,color);
  }
  for(let n=start;n<=end;n++){
    ranges.push({at:ids.length,vertex:positions.length/3,count});
    for(const _ of scatter(n,place)){/* share the placement iterator without creating scene nodes */}
    for(const event of stage.events)if(Math.floor(event.m/stream.section)===n){
      marker(event.m,4.23*event.side,event.type==='gate'?3.65:2.48,
        event.type==='rest'?0x58ec99:event.type==='pass'?0x4bcfff:0xffbb24,160);
      if(event.type==='gate')marker(event.m,-4.23*event.side,3.65,0x136e58,160);
    }
    for(let i=n*4;i<n*4+4;i+=2){
      const m=i*12+6,side=i%4===0?-1:1;
      if(stage.kind==='shore'&&side<0||stage.events.some(e=>Math.abs(e.m-m)<10))continue;
      const r=Math.sin((i*side+stage.seed)*123.07)*4173.5;
      marker(m,side*(5.9+(r-Math.floor(r))*1.7),2.05,0xf5ba58,lod.markerMetres);
    }
  }
  ranges.push({at:ids.length,vertex:positions.length/3,count});
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('band',new T.Float32BufferAttribute(bands,2));
  const arrival=new T.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1e9),1);
  arrival.setUsage(T.DynamicDrawUsage);geo.setAttribute('arrival',arrival);
  geo.setIndex(ids);geo.computeBoundingSphere();
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{focus,now});
    s.vertexShader=`uniform float focus,now;attribute float arrival;attribute vec2 band;varying float nearWeight;\n`+
      s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float ahead=band.x-focus;
        float progress=clamp((now-arrival)/${lod.blendSeconds.toFixed(3)},0.,1.);
        float front=clamp((band.y-ahead)/${lod.crossfadeMetres.toFixed(1)},0.,1.);
        float back=clamp((ahead+${stream.behind.toFixed(1)})/${lod.behindBlend.toFixed(1)},0.,1.);
        nearWeight=min(min(front,back),progress);
        if(band.y<0.){
          float stepM=band.y< -150.?24.:12.;
          nearWeight=1.-step(-band.y,band.x-floor(focus/stepM)*stepM);
        }
      `).replace('#include <project_vertex>',`#include <project_vertex>
        if(nearWeight>=1.)gl_Position=vec4(2.,2.,2.,1.);
      `);
    s.fragmentShader='varying float nearWeight;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<nearWeight)discard;
    `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.renderOrder=2;mesh.name='Survey silhouettes';mesh.frustumCulled=false;
  root.add(mesh);
  let shown=0;
  const ix=m=>Math.max(0,Math.min(ranges.length-1,Math.floor(m/stream.section)-start));
  function update(m,time,preview){
    now.value=time;focus.value=m;
    const a=ranges[ix(m-(preview?extent:stream.behind))],b=ranges[ix(m+extent)+1]??ranges.at(-1);
    geo.setDrawRange(a.at,b.at-a.at);shown=b.count-a.count;
  }
  function mark(n,time){
    if(n<start||n>end)return;
    const a=ranges[n-start].vertex,b=ranges[n-start+1].vertex;
    if(b<=a)return;
    arrival.array.fill(time,a,b);arrival.addUpdateRange(a,b-a);arrival.needsUpdate=true;
  }
  return {update,extent,count,mark,
    get shown(){return shown},get triangles(){return geo.drawRange.count/3}};
}

import {project} from '../shared/project.js';

// Local metres relative to a surveyed gate. Both LODs reuse the same outer
// footprint, ledges and skyline. The close mesh adds relief within each face.
export function addRidges(T,base,route,place){
  const {terrain,composition}=project, style=terrain.rockLayers[route.id];
  if(!style)return;
  const heights=composition.summitHeights[route.id],gates=composition.gates[route.id];
  const n=terrain.ridgelineRings,mesa=style.shape==='mesa',wet=style.shape==='karst';
  const ink=new T.Color(style.shadow),face=new T.Color(style.face),cap=new T.Color(style.crown);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,flatShading:true,side:T.DoubleSide});
  const rand=i=>{const r=Math.sin(i*17.19+route.stage.seed)*7823.593;return r-Math.floor(r)};
  const local=(m,side)=>place(route.id,route.line.point(m,side));
  // Only geometry below the shoulder may meet the race ribbon. The track
  // stays on its exact original surface, including on climbing approaches.
  for(const [index,gate] of gates.entries()){
    const {m,bank}=gate,high=heights[index],vent=['crater','caldera'].includes(gate.form);
    const island=style.shape==='headland'&&bank<0;
    const span=style.reach*(.77+.26*rand(index)),offset=(island?1.19:1)*span;
    const [x,z]=local(m,bank*offset),y=island?0:route.sample(m);
    const origin=new T.Vector3(x,y,z),lod=new T.LOD();
    lod.name='Ridge · '+route.id+' · '+gate.name;
    lod.position.copy(origin);
    lod.userData={route:route.id,metres:m,bank,peak:high,anchor:[x,y,z]};
    const profile=mesa?[[0,1],[.27,.76],[.31,.60],[.72,.57],[.76,.50],[.95,.50],[1,.45]]:
      vent?[[0,1],[.34,.72],[.68,.36],[.94,.19],[1,.18],[.97,.11]]:
      wet?[[0,1],[.22,.66],[.32,.44],[.77,.34],[.94,.32],[1,.19]]:
      [[0,1],[.26,.76],[.46,.62],[.51,.53],[.76,.35],[.94,.17],[1,.064]];
    const ring=[],c=new T.Color();
    for(const [j,[rise,radius]] of profile.entries()){
      const row=[];
      for(let k=0;k<n;k++){
        const a=2*Math.PI*k/n+.34*index;
        const spine=(.87+.13*rand(k+13*index))*(1+.09*Math.sin(3*a));
        const reach=radius*span*spine;
        const foot=m+Math.cos(a)*reach*(island?.73:1.05);
        const side=bank*Math.max(island?46:24,offset+Math.sin(a)*reach);
        const [u,v]=local(foot,side);
        const band=(mesa?.015:vent?.023:.078)*(rand(k+index*19)-.45);
        const h=j?y+high*rise*(1+band):(island?-12:Math.min(y,route.sample(foot,side))-19);
        c.copy(ink).lerp(face,.2+.73*rise);
        if(j>=profile.length-2||(!vent&&j===3))c.lerp(cap,.52+.38*rand(k+3));
        c.multiplyScalar((.77+.28*rand(11*k+index))*(j===2?.84:1));
        if(vent&&(j===5||j>0&&k%5===1&&j>2))c.setHex(j===5?0xff6925:0xbe4731);
        row.push({p:[u-x,h-y,v-z],color:c.toArray()});
      }
      ring.push(row);
    }
    function body(detail){
      const pos=[],col=[],ix=[];
      const point=({p,color})=>{pos.push(...p);col.push(...color);return pos.length/3-1};
      const rows=ring.map(row=>row.map(point));
      for(let j=1;j<rows.length;j++)for(let k=0;k<n;k++){
        const next=(k+1)%n,a=rows[j-1][k],b=rows[j][k],c=rows[j][next],d=rows[j-1][next];
        if(!detail){ix.push(a,b,c,a,c,d);continue}
        // Split a face without introducing a boundary vertex or moving its corners.
        const scale=1+.065*rand(index*241+j*31+k),tint=.78+.39*rand(83*j+k);
        const mid=point({p:[0,1,2].map(i=>(pos[a*3+i]+pos[c*3+i])*.5*(i===1?1:scale)),
          color:[0,1,2].map(i=>(col[a*3+i]+col[c*3+i])*.5*tint)});
        ix.push(a,b,mid,b,c,mid,c,d,mid,d,a,mid);
      }
      const top=rows.at(-1),tip=point({p:[0,high*(vent?.92:1),0],color:vent?[2,.18,.008]:cap.toArray()});
      for(let k=0;k<n;k++)ix.push(top[k],tip,top[(k+1)%n]);
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
      geo.setIndex(ix);geo.computeVertexNormals();geo.computeBoundingSphere();
      const rock=new T.Mesh(geo,material);rock.renderOrder=4;rock.matrixAutoUpdate=false;
      rock.name=lod.name+(detail?' · face':' · crest');
      return rock;
    }
    lod.addLevel(body(true),0);
    lod.addLevel(body(false),project.lod.settings.ridgeDetail,project.lod.settings.hysteresis);
    base.add(lod);
  }
}

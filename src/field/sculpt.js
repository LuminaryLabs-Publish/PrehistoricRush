export function createSculptor(flora){
const models={seed:flora.seed,silhouettes:flora.species},quality=flora;
const tau=Math.PI*2;
function noise(n){const f=Math.sin(n*34.762+models.seed)*27423.381;return f-Math.floor(f)}
// One vertex-painted, indexed silhouette for a species and detail level.
// Ring profiles give roots, cut ridges and leaf midribs actual depth in side shots.
function sculpt(T,name,level,habitat,look){
  const palette=habitat?.colors;
  const verts=[],tints=[],indices=[],c=new T.Color();
  const edges=quality.ribs[level],branches=quality.branches[level],steps=quality.rings[level];
  const seed=Array.from(name).reduce((s,c)=>s+c.charCodeAt(0),0);
  function point(x,y,z,tint,k=1){
    verts.push(x,y,z);c.set(tint).multiplyScalar(k);tints.push(c.r,c.g,c.b);
    return verts.length/3-1;
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  function limb(rows,tint,sides=edges,rugged=.05){
    let last;
    for(const [j,[x,y,z,r,depth=r]] of rows.entries()){
      const start=verts.length/3;
      for(let i=0;i<sides;i++){
        const a=tau*i/sides+.09*j,rough=1+rugged*(noise(i+seed+.58*j)*2-1);
        point(x+Math.cos(a)*r*rough,y,z+Math.sin(a)*depth*rough,tint,(.68+.34*j/rows.length+.15*noise(i*2+seed))*(j%2?.95:1));
      }
      if(last!==undefined)for(let i=0;i<sides;i++){
        const k=(i+1)%sides;quad(last+i,start+i,start+k,last+k);
      }
      last=start;
    }
    for(let i=1;i<sides-1;i++)indices.push(last,last+i+1,last+i);
  }
  function rock(x,z,w,h,d,tint,shift=0,base=-.15){
    const profile=level<3?[[0,1.15],[.42,1],[.63,.94],[.65,.86],[.89,.92],[1,.66]]:[[0,1.14],[.7,.9],[1,.69]];
    limb(profile.map(([y,r])=>[x+shift*y,base+y*h,z+Math.sin(y*3.5)*.05*w,w*r,d*r]),tint,edges,.25);
  }
  function leaf(x,y,z,a,len,width,lift,droop,color){
    const cs=Math.cos(a),sn=Math.sin(a);
    let prev;
    const N=Math.max(2,steps);
    for(let i=0;i<=N;i++){
      const t=i/N,u=width*(.04+Math.sin(Math.PI*t)**.75),v=y+t*lift-t*t*droop;
      const row=verts.length/3;
      for(const side of [-1,0,1]){
        const l=len*t-Math.abs(side)*u*.39;
        point(x+l*cs+u*sn*side,v+(side===0?u*.42:0),z+l*sn-u*cs*side,color,.56+.49*t+(side?.02:.17));
      }
      if(i)for(let k=0;k<2;k++)quad(prev+k,row+k,row+k+1,prev+k+1);
      if(i&&level<2&&i<N&&len>.17){
        for(const s of [-1,1]){
          const tip=point(x+len*t*cs+u*sn*s*1.7,v-.03,z+len*t*sn-u*cs*s*1.7,color,.86);
          indices.push(prev+1,row+1+s,tip);
        }
      }
      prev=row;
    }
  }
  function tree(x,z,h,type,angle=0){
    const trunk=type==='snag'?0xbc9264:look?.bark??0x805132,palm=['palm','fern','cycad','fan'].includes(type);
    const top=type==='cycad'?.38:type==='reed'?.94:.78;
    const tilt=(type==='palm'?.15:.05)*h*Math.cos(angle+.21*seed);
    const w=(type==='column'?.105:type==='reed'?.036:.057)*h;
    limb([[x,-.1*h,z,w*1.85],[x,.17*h,z,w],[x+tilt*.6,.56*h*top,z,w*.9],[x+tilt,h*top,z,.58*w]],trunk);
    if(level<3)for(let i=0;i<4;i++){
      const a=i*1.572+angle;
      limb([[x+.13*h*Math.cos(a),-.025*h,z+.13*h*Math.sin(a),w*.6],[x,.29*h,z,.53*w]],0x684732,4);
    }
    if(type==='snag'){
      for(let i=0;i<4;i++){
        const a=i*2.4,dx=.22*h*Math.cos(a),dz=.22*h*Math.sin(a);
        limb([[x+tilt*.6,h*(.4+.06*i),z,.036*h],[x+dx,.68*h,z+dz,.025*h],[x+dx*1.12,h*(.76+.06*i),z+dz,.012*h]],trunk,4);
      }return;
    }
    if(palm||type==='reed'){
      const reach=type==='fan'?.36:type==='cycad'?.54:type==='fern'?.42:type==='reed'?.14:.39;
      for(let i=0;i<branches+2;i++){
        const u=noise(i*18+seed),a=angle+i*2.399;
        leaf(x+tilt,h*top,z,a,h*reach*(.62+u*.56),reach*h*(type==='fan'?.35:.21),
          h*(.28+.19*u),h*(.14+.34*noise(seed+i)),[0x9ab937,palette?.leaf??0x52a442,palette?.shade??0x398451,palette?.leaf??0xb2ca47][i%4]);
      }
    }else{
      const pine=type==='pine';
      for(let i=0;i<(pine?4:Math.max(2,Math.round(branches*.48)));i++){
        const a=i*2.4+seed,off=pine?0:h*.16*(i%3===0?.12:1),k=pine?.25-i*.042:type==='broad'?.246:.15;
        const cx=x+tilt+off*Math.cos(a),cz=z+off*Math.sin(a),base=h*(pine?.24+i*.157:.63+.16*noise(i+seed));
        limb([[cx,base-.05*h,cz,k*h*.5],[cx,base,cz,k*h],[cx,base+(pine?.29:.18)*h,cz,k*h*(pine?.04:.65)]],
          [palette?.shade??0x387f45,palette?.leaf??0x589b33,0x9fbc47,palette?.leaf??0x67a942][i%4],edges,.26);
      }
    }
  }
  if(Object.hasOwn(models.silhouettes,name))tree(0,0,1,models.silhouettes[name]);
  else if(name==='grove'){
    for(let i=0;i<Math.max(8,branches*2);i++){
      const a=2.397*i,x=Math.cos(a)*noise(i),z=Math.sin(a)*noise(i+1),k=noise(i*3);
      leaf(x,-.11,z,a,.22+.6*k,.08+.07*noise(i+2),.45+.58*noise(i+11),.19,
        i%11===0?0xfba844:i%2?(palette?.leaf??0x82b83f):(palette?.shade??0x468b40));
    }
  }
  else if(['leaf','bloom','reed'].includes(name)){
    for(let i=0;i<Math.max(4,branches);i++)leaf(0,0,0,i*2.4,.7,.15,.56+.65*noise(i),.33,name==='bloom'&&i%3===0?0xff9e41:i%2?0x7bb235:0x4d9038);
  }else if(name==='mushroom'||name==='nest'){
    for(let i=0;i<4;i++){
      const a=i*2.4,x=.44*Math.sin(a),z=.44*Math.cos(a),h=.54+.35*noise(i);
      limb([[x,0,z,.12],[x,h*.67,z,.16],[x,h,z,.074]],0xffedc7,6);
      if(name==='mushroom')limb([[x,h*.65,z,.42],[x,h,z,.25]],0xe75222,6);
    }
    if(name==='nest')for(let i=0;i<14;i++)rock(.72*Math.sin(i*.46),.72*Math.cos(i*.46),.23,.56,.24,0x966235);
  }else if(name==='bone')limb([[0,0,0,.18],[.2,.67,0,.12],[.62,.93,0,.08]],0xffedbd,5);
  else if(name==='rubble')rock(0,0,1,1,.82,0xb29a7e);
  else if(name==='mesa'||name==='basalt')rock(0,0,.37,1,.42,name==='mesa'?0xc36733:0x594553,.07);
  else{
    // Landmark units are metres. The origin is on the chosen bank, positive X away from the road.
    const [form,kind,size]=name.split(':'),h=Number(size),dry=kind==='dune',hot=kind==='basalt',shore=kind==='shore';
    const stone=hot?0x483548:dry?0xc8763d:shore?0xbb9563:0x89604a;
    const moss=hot?0xfc7035:dry?0xf0bb57:0x799d37;
    const pillar=(x,z,r,H,lean=0,tone=stone)=>{
      rock(x,z,r,H+4,r*.88,tone,lean,-5);
      rock(x+lean,z,r*.84,.56,r*.78,moss,0,H-1.21);
    };
    const pool=(r,tint=0x2dc0b1)=>limb([[2,-.46,0,r,r*.72],[2,.34,0,r,r*.72]],tint,edges+3);
    if(form==='arch'){
      for(const x of [0,-24])pillar(x,0,4.2,h*.85,x===0?-1.8:1.8);
      for(const x of [-6,-18])rock(x,0,7.8,h*.24,3.7,stone,x===-6?-.3:.2,h*.71);
      const crown=verts.length;
      for(let j=0;j<9;j++)tree(-23+noise(j)*22,-1,2+noise(j+4)*2,'fern',j);
      // Lift the crown to the lintel after sculpting the masonry.
      for(let i=crown;i<verts.length;i+=3)verts[i+1]+=h*.91;
    }else if(form==='fern'){
      for(let j=0;j<9;j++)tree(j%3*4-2,(Math.floor(j/3)-1)*6,h*(.42+.26*(j%3)),'fern',j);
    }else if(form==='falls'){
      pillar(5,0,6,h,0);pool(5);
      for(const z of [-2,2])limb([[-1,0,z,1.18,2],[-.76,h*.74,z,.57,1.74],[1,h*.95,z,.48,1.6]],dry?0xdcb281:0x8be5df,6);
    }else if(form==='root'||form==='ribs'||form==='jaw'){
      for(let i=0;i<(form==='root'?3:6);i++){
        const H=h*(1-.11*i),z=2*i-4;
        limb([[0,-1,z,.68],[.6,H*.45,z,.48],[2.2,H*.81,z,.36],[4,H,z,.14]],form==='root'?0x71482c:0xeacc91,6);
      }
    }else if(form==='glade'||form==='red'){
      for(const z of [-1,1])tree(0,z*(form==='red'?4:13),h,form==='red'?'column':'broad');
    }else if(form==='pool'){pool(5);pillar(5,1,2.4,h)}
    else if(form==='tooth'){pillar(0,0,3,h,2.8);pillar(3,4,1.73,h*.54)}
    else if(form==='knees'||form==='willow'||form==='stilts'||form==='snag'){
      if(form==='knees'){
        tree(0,0,h,'broad');
        for(let j=0;j<5;j++){
          const x=2*Math.sin(j*1.27),z=2*Math.cos(j*1.27);
          limb([[x,-1.4,z,.8],[x,.34,z,.44],[x+.32,1.4+noise(j),z,.07]],0x9d7138,5);
        }
      }else if(form==='willow'){
        tree(0,0,h,'snag');tree(2,1,h*.73,'broad');
        for(let j=0;j<11;j++){
          const x=2.8*Math.sin(j*.58)+1,z=2.7*Math.cos(j*.58);
          limb([[x,1+noise(j)*3,z,.07],[x,h*.58,z,.17]],0x749f58,3);
        }
      }else if(form==='stilts'){
        for(let j=0;j<7;j++)tree(2*Math.sin(j*4),j*2-6,h*(.84+noise(j)*.3),'reed');
      }else tree(0,0,h,'snag');
    }else if(form==='reeds'||form==='delta'||form==='narrows'){
      if(form==='delta'){
        for(let j=-1;j<=1;j++)rock(2,j*9,6,.87,3.5,0x429e87);
      }else if(form==='narrows'){
        pool(5.5);for(const j of [-1,1])pillar(2,7*j,2,h*.54,1);
      }else{
        rock(0,0,3,.9,8,0x647743);
        for(let j=0;j<17;j++){
          const x=2*Math.cos(j*.18),z=j-8,H=h*(.33+.45*noise(j));
          limb([[x,-.3,z,.14],[x+.35,H,z,.072]],0x96863a,4);
          limb([[x+.35,H-.42,z,.23],[x+.34,H+.23,z,.24],[x+.3,H+.45,z,.1]],0xcb5829,5);
        }
      }
    }else if(form==='palms'||form==='mast'||form==='beach'){
      if(form==='palms')for(let j=0;j<4;j++)tree(Math.sin(j*3),j*3-4,h*(.69+.31*noise(j)),'palm',j);
      if(form==='mast'){
        limb([[0,-1,0,1.16],[1,h*.52,0,.6],[.24,h,0,.41]],0x834931);
        for(let j=0;j<7;j++)leaf(.25,h,0,j*.9,1,.19,.6,.36,0xeabc6a);
      }
      if(form==='beach'){rock(0,0,4,1.73,16,0xe8ad51);rock(0,0,1.1,2,4,0x854a23,1.4,.95)}
    }else if(form==='cave'||form==='window'){
      const r=form==='cave'?4:6;
      for(const z of [-1,1])pillar(0,z*(r+3),3.37,h,1,0x415766);
      rock(0,0,3.54,h*.26,r+4,0x344e52,0,h*.66);pool(r,0x12dacc);
    }else if(form==='cape'||form==='ramp'){
      for(let j=0;j<5;j++){
        const t=(j-2)*.58;
        pillar(2*Math.cos(t),9*Math.sin(t),2.9,h*(form==='ramp'?.8+.2*Math.cos(t):.59+.09*j),.81,0xe6d5a6);
      }
    }else if(form==='terrace'){
      const N=shore?5:3;
      for(let j=0;j<N;j++)rock(j*1.37,j*.7,3.6-j*.27,(j+1)*h/N,8-j*.6,shore?0x476566:dry?0xa74723:0x634935);
    }else if(form==='mesa'||form==='chimney'){
      const r=form==='mesa'?4.4:2;
      limb([[0,-3,0,r],[.4,h*.4,0,r*.67],[1.38,h*.86,0,r*.97],[1.75,h,0,r*1.24]],stone,edges,.2);
      rock(1.77,0,r*1.4,1.25,r,0xef9951,0,h-.46);
    }else if(form==='saddle'||form==='ash'||form==='bowl'){
      if(form==='ash')rock(1,0,4,h*.69,11,0xbd5c30);
      for(let j=0;j<7;j++){
        const z=j-3;
        rock(Math.cos(z*.52)*4,z*3.7,form==='ash'?1.66:3.35,h*(.27+Math.abs(z)*.19),form==='ash'?1.8:4,form==='ash'?0x4a373c:0xe9ab54,z*.65);
      }
    }else if(['organ','sulfur','glass','wall','needles'].includes(form)){
      const N={organ:7,sulfur:6,glass:9,wall:3,needles:5}[form];
      for(let j=0;j<N;j++){
        const z=(j-N*.5)*(N===3?5:2),height=(.55+.53*noise(j+2))*h;
        const x=noise(j)*1.6,spike=form==='glass'||form==='needles',r=N===3?3:1.52;
        limb([[x,-2,z,r],[x,height*.7,z,r*.8],[x+(form==='wall'?2.4:.51),height,z,spike?.15:r*.78]],
          form==='sulfur'?0xa78836:form==='needles'?0xffddae:form==='glass'?0x24394a:0x3b3344,6);
      }
    }else if(form==='tongue'||form==='steam'){
      rock(0,0,3.6,1.25,11,0xff5223);rock(0,0,3.44,2.25,10.8,0x392f42,0,.65);
      if(form==='steam')for(const z of [-8,8]){
        pillar(1,z,2,4);
        for(let i=0;i<4;i++)rock(i*.48,z,1.24+i*.17,2.78,1.7,0xb9a191,0,3.6+i*2);
      }
    }else if(form==='crater'||form==='caldera'){
      const far=form==='crater',r=far?30:15;
      for(let j=0;j<16;j++){
        const a=j*tau/16;
        pillar(r+1+r*Math.sin(a),r*Math.cos(a),far?6:3.8,h*(.69+.39*Math.sin(a)),1);
      }
      rock(r+1,0,r-2,3,r-3,0xe76426);
    }else if(form==='cleft'||form==='wind'||form==='stack'){
      for(const z of [-1,1])pillar(2,z*6,3.5,h*(.86+.14*z),z*1.34,stone);
    }
    else for(let i=0;i<3;i++)pillar(1+2*i,(i-1)*5,2.65,h*(.62+noise(i)*.45),i-1);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  geom.setIndex(indices);geom.computeVertexNormals();geom.computeBoundingSphere();
  return geom;
}
return {noise,sculpt};
}

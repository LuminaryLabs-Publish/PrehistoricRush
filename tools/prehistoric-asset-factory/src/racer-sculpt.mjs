// Indexed lofts follow each anatomical axis. Paint and scales travel with each animated part.
import * as T from 'three';
import {RACER_ROSTER_DETAILS as roster} from '../../../src/racers/racer-roster.js';
const V=(...v)=>new T.Vector3(...v),tau=2*Math.PI;
const mix=(a,b,f)=>a.clone().lerp(b,Math.max(0,Math.min(1,f)));
const color=v=>v?.isColor?v:new T.Color(v);
const patterns={
 'tyrannosaurus-rex':[0xbb6034,0x392532,0xf39a44],velociraptor:[0x48a877,0x152c48,0xffce48],
 triceratops:[0xbc6929,0x5b2e32,0xffbd36],stegosaurus:[0x5a9365,0x1f4853,0xff7132],
 spinosaurus:[0x1f959d,0x10294f,0xfa6534],ankylosaurus:[0x647770,0x24354b,0xecaf5a],
 pachycephalosaurus:[0xd86542,0x612441,0xffb747],carnotaurus:[0xde4026,0x50182c,0xff9923],
 gallimimus:[0xef992d,0x693342,0xf9ee79],therizinosaurus:[0x9354b5,0x33254f,0x72eacd],
 brachiosaurus:[0x4a9789,0x1c4761,0xffc849],pteranodon:[0x2460bc,0x171d52,0xff752c]
};
function part(parent,name,pos){
 const obj=new T.Group();obj.name=name;obj.position.set(...pos);parent.add(obj);
 const xyz=[],rgb=[],ix=[];
 function vertex(p,c){xyz.push(...p.toArray());rgb.push(...c.toArray());return xyz.length/3-1}
 function loft(rows,paint,n=12){
  const centers=rows.map(r=>V(...r.slice(0,3))),start=xyz.length/3;
  let across=Math.abs(centers.at(-1).clone().sub(centers[0]).normalize().x)>.78?V(0,1,0):V(1,0,0);
  rows.forEach((r,i)=>{
   const d=centers[Math.min(i+1,rows.length-1)].clone().sub(centers[Math.max(i-1,0)]).normalize();
   const up=V().crossVectors(d,across).normalize();across=V().crossVectors(up,d).normalize();
   for(let k=0;k<n;k++){
    const a=k*tau/n,c=Math.cos(a),s=Math.sin(a);
    const p=centers[i].clone().addScaledVector(across,c*r[3]).addScaledVector(up,s*(r[4]??r[3]));
    const shade=typeof paint==='function'?paint(i/(rows.length-1),s,c,i):paint;
    vertex(p,color(shade));
    if(i){const b=start+(i-1)*n+k,l=start+(i-1)*n+(k+1)%n;ix.push(b,l,b+n,l,l+n,b+n)}
   }
  });
  for(const i of [0,rows.length-1]){
   const j=start+i*n,mid=vertex(centers[i],new T.Color().fromArray(rgb,3*j));
   for(let k=0;k<n;k++){const a=j+k,b=j+(k+1)%n;ix.push(mid,i?a:b,i?b:a)}
  }
 }
 const ball=(x,y,z,rx,ry,rz,p,n=10)=>{
  const rings=Array.from({length:7},(_,i)=>{const a=(i/6-.5)*3.07,f=Math.cos(a);return [x,y,z+rz*Math.sin(a),rx*f,ry*f]});
  loft(rings,p,n);
 };
 function finish(mat){
  if(!xyz.length)return;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();
  const m=new T.Mesh(g,mat);m.name=name+'-surface';obj.add(m);
 }
 return {obj,loft,ball,finish};
}
export function sculpt(id,seed){
 const p=roster[id].proportions, [skin,ink,signal]=patterns[id].map(color);
 const cream=color(0xffdfa0),bone=color(0xffefbd),black=color(0x100e1d);
 const tri=id==='triceratops',sau=id==='brachiosaurus',ank=id==='ankylosaurus',steg=id==='stegosaurus',quad=tri||sau||ank||steg;
 const rex=id==='tyrannosaurus-rex',car=id==='carnotaurus',spin=id==='spinosaurus',fly=id==='pteranodon',rap=id==='velociraptor',ther=id==='therizinosaurus',gall=id==='gallimimus',pach=id==='pachycephalosaurus';
 const feather=ther||rap||gall,fang=rex||spin||car||rap;
 const root=new T.Group();root.name='racer-'+id;root.userData={schema:'prehistoric-rush.model/1',kind:'racer',id,rigged:true,clips:['idle','run','ability']};
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:0}),parts=[];
 const add=(parent,name,xyz)=>{const b=part(parent,id+'-'+name,xyz);parts.push(b);return b};
 const w=p.bodyScale*(quad?.56:fly?.35:.435),h=p.bodyScale*(ank?.32:fly?.32:.411),l=p.bodyLength*.55;
 const hip=quad?p.hipHeight+.18:p.legLength+.15;
 const spine=add(root,'spine',[0,hip,0]),tail=add(spine.obj,'tail',[0,.06,-l*.72]);
 const phase=[...String(seed)].reduce((x,c)=>(x*17+c.charCodeAt(0))%727,0)*.001;
 const paint=(t,s,c)=>{
  const bands=Math.sin(t*tau*6+3*s+.65*Math.cos(t*22)+phase);
  const a=mix(skin,ink,.7*Math.max(0,bands+.08)*Math.max(0,s+.42)+.15*(1-s));
  if(s<-.36)return mix(a,cream,(-s-.36)*2.2);
  if(s>.86)return mix(a,signal,(s-.86)*4);
  return a;
 };
 const gradient=(t,s)=>mix(ink,skin,.5+.35*s+.18*t);
 const ivory=t=>mix(ink,bone,Math.min(1,t*2.6));
 function spinelet(b,x,y,z,dx,dy,dz,r,col=ivory){
  b.loft([[x,y,z,r],[x+dx*.45,y+dy*.55,z+dz*.32,r*.66],[x+dx*.82,y+dy*.86,z+dz*.71,r*.3],[x+dx,y+dy,z+dz,.004]],col,8)
 }
 const bodyRows=[];
 for(let i=0;i<=32;i++){
  const t=i/32,z=t*2-1,bulk=Math.sqrt(Math.max(.005,1-z*z))*(1+.11*Math.cos(7*t-.8));
  bodyRows.push([0,.07+.08*z+(sau?.17*z:0),z*l,w*bulk,h*bulk*(steg?1.2:1)]);
 }
 spine.loft(bodyRows,paint,24);
 const tl=fly?.45:p.tailLength,tailCurve=t=>.02+.12*Math.sin(t*6)-t*(quad?.22:.055)+t*t*(rap?.19:.025);
 const taper=t=>(1-t)**1.44+.025;
 tail.loft(Array.from({length:28},(_,i)=>{const t=i/27;return [.11*Math.sin(t*4)*t,tailCurve(t),-t*tl,w*.74*taper(t),h*(spin?1.08:.74)*taper(t)]}),
  (t,s,c)=>paint(t,-s,c),16);
 const headY=sau?2.24:quad?tri?.2:-.015:ther?.95:gall?.87:fly?.58:.51;
 const neck=add(spine.obj,'neck',[0,.13,l*.48]);
 const reach=sau?.84:quad?.81:fly?.59:ther?.64:.74;
 neck.loft([[0,0,-.17,w*.81,h*.83],[0,.06,.04,w*.77,h*.88],[0,headY*.38,.23,w*.557,h*.64],
  [0,headY*.7,reach*.52,w*.49,h*.54],[0,headY*.91,reach*.79,w*.48,h*.49],[0,headY,reach,w*.46,h*.44]],gradient,16);
 const skull=add(neck.obj,'head',[0,headY,reach-.04]);
 const scale=rex?1.29:car?1.06:tri?1.09:ank?.95:spin?.91:fly?.78:rap?.73:steg?.64:.77;
 skull.obj.scale.setScalar(scale);
 const snout=spin?1.58:fly?1.69:tri?.95:rex?1.03:car?.8:gall?.89:.86;
 const jaw=spin?.18:fly?.125:fang?.282:.22;
 const taperN=fly?.022:fang?.89:.66;
 const muzzle=fly||gall?signal:skin;
 skull.loft([[0,0,-.32,.075,.08],[0,.04,-.22,.26,.246],[0,.04,0,.338,.31],[0,.035,.19,.33,.26],
  [0,.011,.32,jaw,.185],[0,-.004,snout*.71,jaw*(fly?.62:.95),.145],[0,-.008,snout*.93,jaw*taperN,.146*taperN],[0,-.02,snout,jaw*taperN*.74,.103*taperN]],(t,s)=>mix(t>.55?muzzle:skin,ink,s<-.52?.68:.05),18);
 skull.loft([[0,-.1,-.08,.22,.114],[0,-.19,.17,.303,.127],[0,-.215,snout*.62,jaw*.92,.076],[0,-.17,snout*.88,jaw*taperN*.83,.05],[0,-.133,snout*.96,jaw*taperN*.58,.026]],(t,s)=>mix(cream,ink,s>.42?.94:.19),14);
 for(const side of [-1,1]){
  skull.ball(side*.294,.096,.147,.098,.113,.138,ink,12);
  skull.ball(side*.347,.102,.166,.065,.083,.09,0xffb125,12);
  skull.ball(side*.392,.104,.177,.027,.059,.041,black,10);
  skull.ball(side*.411,.144,.192,.015,.019,.016,0xffffff,8);
  skull.loft([[side*.26,.23,-.082,.084],[side*.31,.215,.08,.098],[side*.29,.178,.297,.067],[side*.231,.13,.419,.037]],(t,s)=>mix(ink,signal,.53+s*.39),10);
  if(!fly)skull.ball(side*jaw*taperN*.9,.04,snout*.86,.025,.045,.059,black,8);
  if(fang)for(let j=0;j<7;j++){
   const t=j/7,z=.34+t*(snout-.35);
   spinelet(skull,side*jaw*(.945-.19*t),-.097,z,-side*.008,-(j===1?.131:.083),-.02,.032,bone);
  }
  if(car||tri)spinelet(skull,side*.255,.23,.014,side*(tri?.13:.39),tri?.59:.48,tri?1.03:-.26,.147);
 }
 if(tri){
  skull.ball(0,.254,-.246,.79,.746,.166,(t,s,c)=>mix(ink,signal,.65+.28*Math.cos(c*12)),22);
  for(let i=-6;i<=6;i++){
   const a=i*.285,x=Math.sin(a),y=Math.cos(a);
   spinelet(skull,x*.704,.247+y*.656,-.244,x*.134,y*.173,-.093,.085);
   skull.ball(x*.553,.25+y*.53,-.354,.086,.089,.038,cream,8);
  }
  spinelet(skull,0,.06,.698,0,.382,.519,.136);
 }
 if(pach)skull.ball(0,.292,-.07,.411,.4,.45,(t,s)=>mix(signal,bone,s*.8),20);
 if(fly)spinelet(skull,0,.19,-.074,0,.51,-1.18,.186,t=>mix(signal,ink,t));
 // Offset paired osteoderms, armor and swept feathers follow the rib cage rather than floating above it.
 if(!fly)for(let i=0;i<11;i++){
  const row=bodyRows[4+i*2],z=row[2],y=row[1]+row[4]*.91;
  if(steg||spin){
   const height=(spin?1.01:.62)*(.44+.56*Math.sin(i*.3)),x=spin?0:(i%2?1:-1)*.127;
   spine.loft([[x,y-.14,z,.084,.223],[x*1.35,y+height*.35,z-.045,.078,.208],[x*1.6,y+height*.79,z-.113,.045,.136],[x*1.7,y+height,z-.141,.015,.027]],t=>mix(ink,signal,t*1.44),10);
  }else if(!ank)spinelet(spine,0,y-.045,z,0,feather?.19:.124,-.128,.062,t=>mix(ink,signal,t));
  for(const side of [-1,1]){
   if(ank){
    for(const f of [.24,.62,.89])spine.ball(row[3]*side*f,row[1]+row[4]*Math.sqrt(1-f*f),z,.145,.116,.13,(t,s)=>mix(ink,skin,s+.3),8);
    if(i%2===0)spinelet(spine,side*row[3]*.81,y-.22,z,side*.35,.23,-.24,.113);
   }else if(!spin&&!steg)spine.ball(row[3]*side*.637,row[1]+row[4]*.74,z,.052,.045,.067,i%3===0?cream:signal,7);
  }
 }
 if(ank)tail.ball(0,tailCurve(1),-tl,.455,.251,.41,(t,s)=>mix(ink,signal,Math.max(0,s)*.59),18);
 for(const side of [-1,1]){
  if(steg)for(const t of [.66,.83])spinelet(tail,0,tailCurve(t),-tl*t,side*.48,.25,-.44,.095);
  if(!fly&&!quad)for(let j=1;j<10;j++){
   const t=j/12;spinelet(tail,side*.075*taper(t),tailCurve(t)+h*.58*taper(t),-tl*t,side*.023,.115*(1-t),-.135,.053*(1-t)+.009,t=>mix(ink,signal,t));
  }
 }
 const tracks=[],times=Array.from({length:17},(_,i)=>i/16);
 function wave(b,axis,fn){
  const qs=times.flatMap(t=>new T.Quaternion().setFromAxisAngle(axis,fn(t*tau*2)).toArray());
  tracks.push(new T.QuaternionKeyframeTrack(b.obj.name+'.quaternion',times,qs));
 }
 const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
 wave(spine,Z,a=>.039*Math.sin(a));wave(tail,Y,a=>.108*Math.sin(a-.89));wave(neck,X,a=>.044*Math.cos(2*a));
 for(const side of [-1,1]){
  const sideName=side<0?'left':'right';
  for(const front of quad?[false,true]:[false]){
   const legName=(front?'front-':'')+sideName;
   const leg=add(spine.obj,legName+'-leg',[side*w*.711,0,(front?.551:-.37)*l]);
   const thick=quad?.227*p.bodyScale:fly?.087:.212*p.bodyScale;
   const len=hip-.105;
   const dir=front?-1:1,knee=dir*(quad?.071:.179);
   leg.loft([[0,.21,0,thick*.43],[0,.073,0,thick],[side*.036,-len*.19,knee*.42,thick*1.08],[side*.057,-len*.417,knee,thick*.747],[side*.044,-len*.51,knee,thick*.648]],gradient,14);
   const shin=add(leg.obj,legName+'-shin',[side*.047,-len*.477,knee]);
   shin.loft([[0,.071,0,thick*.59],[0,-.051,0,thick*.68],[0,-len*.268,-knee*1.53,thick*.423],[0,-len*.351,-knee*1.69,thick*.393],[0,-len*.533,-knee,thick*.388]],(t,s)=>mix(skin,ink,t*.83),12);
   const foot=add(shin.obj,legName+'-foot',[0,-len*.518,-knee]);
   foot.ball(0,.012,.062,thick*.87,.103,quad?.218:.172,ink,10);
   for(let j=-1;j<=1;j++){
    const x=j*thick*.55,z=(quad?.197:.304)-.047*Math.abs(j);
    foot.loft([[x*.7,.018,.051,.054],[x,0,z*.68,.062],[x*1.22,-.012,z,.046],[x*1.39,-.039,z+.084,.007]],t=>mix(ink,bone,(t-.38)*1.54),8);
   }
   const step=a=>Math.sin(a)*side*(front?-1:1);
   wave(leg,X,a=>fly?1.14+.08*step(a):(quad?.37:.56)*step(a));
   wave(shin,X,a=>fly?.5:.63*Math.max(0,step(a-1.571)));
   wave(foot,X,a=>fly?.26:-.37*step(a)-.39*Math.max(0,step(a-1.571)));
  }
  if(!quad&&!fly){
   const arm=add(spine.obj,sideName+'-arm',[side*w*.71,.076,l*.48]),k=p.armLength;
   arm.loft([[0,.06,0,.108],[side*.11,-k*.28,-k*.26,.091],[side*.14,-k*.65,-k*.09,.073],[side*.195,-k*.6,k*.44,.072]],gradient,10);
   for(let i=-1;i<=1;i++)spinelet(arm,side*.19+i*.048,-k*.6,k*.42,i*.073,-.116,ther?.83:.168,.036,ivory);
   if(feather)for(let i=0;i<6;i++)spinelet(arm,side*.087,-k*.43+i*.042,0,side*(.36-i*.043),-.21,-.48,.075,t=>mix(ink,signal,t*t));
   wave(arm,X,a=>side*.22*Math.sin(a));
  }
  if(fly){
   const wing=add(spine.obj,'wing-'+sideName,[side*.124,.137,0]);
   wing.loft([[0,0,0,.066,.34],[side*.41,.063,-.089,.063,.524],[side*.83,.16,-.039,.074,.439],[side*1.21,.128,.126,.055,.325],[side*1.8,-.025,.035,.038,.26],[side*2.31,.01,-.214,.025,.132],[side*2.72,.2,-.571,.008,.012]],
     (t,s,c)=>mix(mix(ink,skin,Math.abs(c)*.88),signal,(t>.59&&t<.82)||s*side>.76?.97:0),18);
   wave(wing,Z,a=>side*.27*Math.sin(a*.5));
  }
 }
 for(const item of parts)item.finish(mat);
 const idle=new T.AnimationClip('idle',3,[new T.QuaternionKeyframeTrack(skull.obj.name+'.quaternion',[0,1.5,3],[-.12,.12,-.12].flatMap(a=>new T.Quaternion().setFromAxisAngle(Y,a).toArray()))]);
 const ability=new T.AnimationClip('ability',.8,[new T.QuaternionKeyframeTrack(spine.obj.name+'.quaternion',[0,.28,.8],[0,-.28,0].flatMap(a=>new T.Quaternion().setFromAxisAngle(fly?Z:X,a).toArray()))]);
 root.updateMatrixWorld(true);root.position.y-=new T.Box3().setFromObject(root).min.y;root.updateMatrixWorld(true);
 return {id,kind:'racer',object:root,animations:[idle,new T.AnimationClip('run',1,tracks),ability]};
}

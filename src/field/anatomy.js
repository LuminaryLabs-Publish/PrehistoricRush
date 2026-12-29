// Alter painted surfaces in joint space once. Joint pivots, unit transforms and collision volumes stay fixed.
export function shapeAnimal(root,id,a){
  const joint=name=>root.getObjectByName(id+'-'+name);
  const head=joint('head-surface'),body=joint('spine-surface');
  if(!head||!body)throw Error('Missing surfaces on '+id);
  head.scale.setScalar(a.head);
  head.userData.headRatio=a.head;
  body.scale.x*=a.chest;
  function shape(name,fn){
    const part=joint(name+'-surface');
    if(!part)throw Error('Missing '+name+' on '+id);
    const g=part.geometry,p=g.attributes.position;
    g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const v=(y-min.y)/(max.y-min.y),u=(z-min.z)/(max.z-min.z);
      p.setXYZ(i,...fn(x,y,z,v,u));
    }
    p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  }
  // Extend the distinguishing structure, keeping changes continuous across each surface.
  switch(a.feature){
    case 'fin': case 'plate': case 'ridge':
      shape('spine',(x,y,z,v)=>[x,y+Math.max(0,v-.63)**2*(a.feature==='fin'?1.24:.63),z]);break;
    case 'talon':
      for(const side of ['left','right'])shape(side+'-arm',(x,y,z,v,u)=>[x,y-.08*u**4,z+.18*u**4]);break;
    case 'quill':
      shape('tail',(x,y,z,v,u)=>[x*(.8+.2*u),y+.15*(1-u)**3,z*1.09]);break;
    case 'club':
      shape('tail',(x,y,z,v,u)=>[x*(1+.19*(1-u)**3),y*(1+.17*(1-u)**3),z]);break;
    case 'boss': case 'horn':
      shape('head',(x,y,z,v,u)=>[x*(1+.17*v*v),y+.09*v**4,z+.16*v**3*u]);break;
    case 'dome': case 'crest':
      shape('head',(x,y,z,v,u)=>[x,y+.13*v**4,z-(a.feature==='crest'?.19:.04)*v**3*(1-u)]);break;
    default:throw Error('Unknown anatomy '+a.feature);
  }
  root.userData.species=id;
}

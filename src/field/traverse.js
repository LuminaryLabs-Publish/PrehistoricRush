// Kit and game share this sampler. Coordinates are local metres, +Z at the grid.
// Uniform distance steps keep lane offsets, gate stations and progress independent of yaw.
export function trace(trail) {
  const {knots,goal,spacing,runout}=trail;
  if(![goal,spacing,runout].every(Number.isFinite)||goal<500||spacing<1||spacing>5||runout<384||
      !Array.isArray(knots)||knots.length<5||!knots.every(p=>p.length===2&&p.every(Number.isFinite))||
      knots[0].some(Boolean)||knots[1][0]||knots[1][1]<=0)throw Error('Invalid course knots or scale');
  const extend=(a,b)=>a.map((v,i)=>2*v-b[i]);
  const points=[extend(knots[0],knots[1]),...knots,extend(knots.at(-1),knots.at(-2))];
  const chain=[[0,0,0]];
  let length=0;
  for(let i=1;i<points.length-2;i++){
    const [a,b,c,d]=points.slice(i-1,i+3);
    if(Math.hypot(b[0]-c[0],b[1]-c[1])<10)throw Error('Duplicate course knots');
    for(let j=1;j<=128;j++){
      const t=j/128;
      const [x,z]=b.map((v,k)=>v+t*.5*((c[k]-a[k])+t*((2*a[k]-5*v+4*c[k]-d[k])+t*(3*v-a[k]-3*c[k]+d[k]))));
      length+=Math.hypot(x-chain.at(-1)[0],z-chain.at(-1)[1]);
      chain.push([x,z,length]);
    }
  }
  const samples=[],n=Math.ceil(goal/spacing),span=goal/n,scale=goal/length;
  let k=1;
  for(let i=-Math.ceil(36/span);i<=n;i++){
    if(i<=0){samples.push({x:0,z:i*span});continue}
    const s=i*length/n;
    while(k<chain.length-1&&chain[k][2]<s)k++;
    const [a,b,m]=chain[k-1],[c,d,end]=chain[k],f=(s-m)/(end-m);
    samples.push({x:(a+(c-a)*f)*scale,z:(b+(d-b)*f)*scale});
  }
  const end=samples.length-1,{x,z}=samples[end],p=samples[end-1],theta=Math.atan2(x-p.x,z-p.z);
  const xs=samples.map(v=>v.x),zs=samples.map(v=>v.z);
  const bounds=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
  for(let j=1;j<=Math.ceil(runout/span);j++)samples.push({x:x+j*span*Math.sin(theta),z:z+j*span*Math.cos(theta)});
  return {samples,end,first:end-n,bounds};
}

// This is a build identity. Changing the path also invalidates baked heights and room compatibility.
export function surveyPlan(trail,centre) {
  const {samples,bounds:[l,b,r,t]}=trace(trail);
  let hash=2166136261;
  for(const {x,z} of samples)for(const q of [x,z])hash=Math.imul(hash^Math.round(q*1000),16777619);
  const span=Math.max(r-l,t-b);
  if(!Number.isFinite(span)||!centre?.every(Number.isFinite)||centre.length!==2||span>1830)
    throw Error('Route exceeds regional bounds');
  return {frame:[centre[0]+(l+r)/2,centre[1]+(b+t)/2,180],span:Math.ceil(span),surveyId:(hash>>>0).toString(16)};
}

export function traverse(trail,{seed,pathHalfWidth,vergeWidth}){
  const {samples,first,end}=trace(trail);
  for(const p of samples)p.width=pathHalfWidth;
  // A curve can double back. Reject whole blocks by their bounds, never by Z alone.
  const blocks=[];
  for(let i=0;i<samples.length;i+=32){
    const group=samples.slice(i,i+32),xs=group.map(p=>p.x),zs=group.map(p=>p.z);
    blocks.push([Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]);
  }
  let calls=0,visits=0;
  function nearest(x,z,hint=0,radius=samples.length){
    const lo=Math.max(0,hint-radius),hi=Math.min(samples.length-1,hint+radius),full=lo===0&&hi===samples.length-1;
    let index=lo,best=Infinity;
    if(full){
      calls++;
      // Seed the upper bound near the query, including at the end of a loop.
      let cost=Infinity;
      for(let i=0;i<blocks.length;i++){
        const [a,b,c,d]=blocks[i],distance=(x-(a+c)/2)**2+(z-(b+d)/2)**2;
        if(distance<cost){cost=distance;index=Math.min(hi,i*32+16)}
      }
      best=(samples[index].x-x)**2+(samples[index].z-z)**2;
    }
    for(let i=lo;i<=hi;){
      if(i%32===0&&hi-i>=31){
        const [a,b,c,d]=blocks[i/32];
        if(Math.max(0,a-x,x-c)**2+Math.max(0,b-z,z-d)**2>best){i+=32;continue}
      }
      const q=samples[i],error=(q.x-x)**2+(q.z-z)**2;
      if(error<best||(error===best&&i<index)){index=i;best=error}
      if(full)visits++;
      i++;
    }
    const p=samples[index],a=samples[Math.max(0,index-1)],b=samples[Math.min(samples.length-1,index+1)];
    const length=Math.hypot(b.x-a.x,b.z-a.z);
    return {...p,index,distance:Math.sqrt(best),tangentX:(b.x-a.x)/length,tangentZ:(b.z-a.z)/length,progress:Math.max(0,Math.min(1,(index-first)/(end-first)))};
  }
  const id='regional-trail';
  return Object.freeze({id,samples,first,end,pathHalfWidth,vergeWidth,nearest,
    classify:(d,w=pathHalfWidth)=>d<=w?'path':d<=w+1.8?'edge':d<=w+vergeWidth?'verge':'forest',
    snapshot:()=>({id,seed,controlPointCount:trail.knots.length,sampleCount:samples.length,pathHalfWidth,vergeWidth,
      search:{blocks:blocks.length,fullSearchCalls:calls,fullSearchVisits:visits}})});
}

// Linear-light pass with scene depth, motion reprojection and two ping-pong targets.
export function makeScreen(T,r){
 const target=(w=2,h=2)=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h)});
 let a=target(),b=target(),first=true,last=new T.Matrix4(),phase=0;
 const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 depthTest:false,depthWrite:false,uniforms:{},
 // Exposure samples are identical across the screen. Evaluate on the four quad vertices.
 vertexShader:`varying vec2 v;varying float exposure;uniform sampler2D img;
 void main(){
 float l=0.;
 for(int i=1;i<6;i++)l+=dot(texture2D(img,vec2(float(i)/6.,.53)).rgb,vec3(.2126,.7152,.0722));
 exposure=clamp(.42/(.08+.2*l),.88,1.18);
 v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 varying vec2 v; varying float exposure; uniform sampler2D img,dep,history,prior;uniform vec2 px,lightPos;
 uniform mat4 inv,old,proj;uniform vec3 eye,hero;uniform float zNear,zFar,F[126],time,speed,pulse,valid,lean;
 float rand(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 float lin(float d){return zNear*zFar/(zFar-d*(zFar-zNear));}
 vec3 col(vec2 u){return texture2D(img,clamp(u,.0,1.)).rgb;}
 vec3 world(vec2 u,float d){vec4 p=inv*vec4(u*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
 void main(){
 vec2 u=v,rad=v-.5;float radius=length(rad);
 if(F[62]>.5)u+=normalize(rad+1e-6)*.012*pulse*sin(53.*radius-10.*time)*exp(-18.*abs(radius-.19));
 float d=texture2D(dep,u).r,z=lin(d);
 vec3 p=world(u,d),source=col(u),c=source;
 vec3 n=normalize(cross(dFdx(p),dFdy(p))+1e-9);
 vec3 x=col(u+vec2(px.x,0)),y=col(u-vec2(px.x,0)),j=col(u+vec2(0,px.y)),k=col(u-vec2(0,px.y)),avg=(x+y+j+k)*.25;
 vec4 previous=old*vec4(p,1.);vec2 huv=.5+.5*previous.xy/max(.001,previous.w);
 vec2 vel=clamp(u-huv,vec2(-.032),vec2(.032));
 if(F[1]>.5&&z>28.&&lean<.5){
  vec3 ray=normalize(p-eye);float haze=0.;
  for(int i=0;i<5;i++){
   float t=(float(i)+.5)/5.;
   vec2 tap=mix(u,vec2(.74,1.12),t*.66);
   float trans=smoothstep(11.,48.,lin(texture2D(dep,tap).r));
   float density=1.-smoothstep(1.,20.,ray.y*t*min(72.,z));
   haze+=trans*density*(1.-t);
  }
  c+=vec3(1.,.69,.34)*.016*haze*smoothstep(28.,74.,z);
 }
 if(F[13]>.5){
  vec3 glow=vec3(0.);
  for(int i=0;i<6;i++){float a=float(i)*2.4;
   vec3 sampleC=col(u+px*vec2(cos(a),sin(a))*(2.+float(i)*2.14));
   glow+=max(sampleC-.85,vec3(0.));
  }
  c+=.046*glow;
 }
 if(F[23]>.5)c*=1.-.39*smoothstep(.32,.73,radius);
 if(F[2]>.5&&z<32.&&lean<.5){ // single diffuse bounce, gathered from nearby surfaces
 vec3 bounce=vec3(0.);for(int i=0;i<4;i++){float a=float(i)*2.4;vec2 q=u+vec2(cos(a),sin(a))*.044;
 vec3 delta=world(q,texture2D(dep,q).r)-p; bounce+=col(q)*max(0.,dot(n,normalize(delta)))/(1.+dot(delta,delta));}
 c+=.32*bounce*c;}
 if(F[3]>.5&&z<38.){float occ=0.;for(int i=0;i<5;i++){float a=float(i)*2.4;vec2 q=u+vec2(cos(a),sin(a))*px*(3.+float(i)*2.);
 vec3 delta=world(q,texture2D(dep,q).r)-p;occ+=max(0.,dot(normalize(delta+.00001),n)-.12)*(1.-smoothstep(.1,2.6,length(delta)));}
 c*=1.-min(.44,occ*.208);}
 if(F[6]>.5&&z<190.)c=mix(c,vec3(.54,.64,.81),.082*smoothstep(39.,105.,z));
 if(F[7]>.5)c=mix(c,vec3(.68,.77,.65),.045*(1.-smoothstep(-1.,4.,p.y-hero.y))*smoothstep(32.,88.,z));
 if(F[8]>.5){vec3 ray=normalize(p-eye);vec3 mid=hero+normalize(vec3(hero.x-eye.x,0.,hero.z-eye.z))*52.;mid.xz+=vec2(11.,-9.);float t=clamp(dot(mid-eye,ray),0.,z);
 c=mix(c,vec3(.77,.84,.71),.065*exp(-.032*dot(eye+ray*t-mid,eye+ray*t-mid)));}
 if(F[12]>.5&&lean<.5&&c.b>c.r*1.4&&n.y>.6&&z<50.&&abs(u.x-.5)>.19){vec3 ray=reflect(normalize(p-eye),n);
 for(int i=1;i<=14;i++){vec4 q=proj*vec4(p+ray*float(i)*.69,1.);
 vec2 uv=.5+.5*q.xy/q.w;if(q.w<.1||any(greaterThan(abs(uv-.5),vec2(.495))))break;
 float gap=q.w-lin(texture2D(dep,uv).r);
 if(gap>0.&&gap<1.7){c=mix(c,col(uv),.27*smoothstep(.0,.10,min(uv.x,1.-uv.x)));break;}}}
 // Preserve the road and player. Only distant side scenery goes out of focus.
 if(F[17]>.5&&z>53.&&z<176.)c=mix(c,avg,.42*smoothstep(53.,94.,z)*smoothstep(.21,.44,abs(rad.x)));
 if(F[18]>.5&&valid>.5&&lean<.5&&abs(rad.x)>.31){
  vec2 streak=clamp(vel+rad*speed*.009,-.009,.009);
  c=mix(c,(col(u-streak*.5)+col(u-streak))*.5,.235*smoothstep(.31,.49,abs(rad.x))*speed);
 }
 if(F[19]>.5&&lean<.5&&valid>.5&&all(lessThan(abs(huv-.5),vec2(.5)))&&abs(lin(texture2D(prior,huv).r)-previous.w)<.6){
 vec3 low=min(min(x,y),min(j,k)),high=max(max(x,y),max(j,k));
 c=mix(c,clamp(texture2D(history,huv).rgb,min(c,low),max(c,high)),.32);}
 if(F[21]>.5)c+=clamp((source-avg)*.34,vec3(-.04),vec3(.04))/(1.+6.*length(x-y));
 if(F[22]>.5&&all(lessThan(abs(lightPos-.5),vec2(.5)))&&texture2D(dep,lightPos).r>.991){
 float glow=exp(-14.*length(u-lightPos));float ghost=1.-smoothstep(.025,.069,length(u-(.5+.54*(.5-lightPos))));
 c+=vec3(1.,.62,.31)*(.18*glow+.024*ghost);}
 if(F[24]>.5){vec2 split=rad*radius*radius*.002;c.r+=col(u+split).r-source.r;c.b+=col(u-split).b-source.b;}
 if(F[16]>.5)c*=exposure;
 if(F[14]>.5)c=1.09*c/(1.+.36*max(c,vec3(0.)));
 if(F[15]>.5)c=c*vec3(1.048,1.018,.967)+vec3(-.006,.003,.017)*(1.-clamp(lum(c),.0,1.));
 if(F[20]>.5)c+=.085*(c-.23)*(1.-smoothstep(.35,1.,c));
 if(F[25]>.5)c+=(rand(gl_FragCoord.xy+floor(time*24.))-.5)*.012*smoothstep(.01,.17,lum(c))*smoothstep(.22,.55,radius);
 if(F[26]>.5)c+=(rand(gl_FragCoord.xy)-.5)*.0064;
 if(F[87]>.5)c*=1.-.18*smoothstep(.20,.6,length((u-vec2(.5,.40))*vec2(1.,.64)));
 if(F[119]>.5)c=mix(c,vec3(lum(c)),.19*smoothstep(53.,118.,z));
 if(F[124]>.5)c=mix(c,avg,.32*smoothstep(.08,.48,length(j-k)+length(x-y))*smoothstep(12.,55.,z));
 gl_FragColor=vec4(max(c,vec3(0)),1.);
 #include <colorspace_fragment>
 }`}));
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const size=new T.Vector2(),px=new T.Vector2(),sun=new T.Vector3(),hero=new T.Vector3();
 const proj=new T.Matrix4(),inv=new T.Matrix4();
 function paint(scene,cam,s,F,reset=false){
 r.getDrawingBufferSize(size);
 if(a.width!==size.x||a.height!==size.y){
  // Replace both depth attachments with their color targets. The old history
  // must never be sampled at a different size, even on the first frame.
  a.dispose();b.dispose();a=target(size.x,size.y);b=target(size.x,size.y);
  r.setRenderTarget(b);r.clear();r.setRenderTarget(null);first=true;phase=0;
 }
 const lean=r.userData?.performanceMode===true;
 const jitter=F[19]&&!lean?(phase++%2?1:-1)*.38:0;
 cam.projectionMatrix.elements[8]+=jitter/size.x;
 cam.updateMatrixWorld();
 proj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
 sun.set(28,56,-23).normalize().multiplyScalar(128).add(cam.position).project(cam);
 sun.x=sun.x*.5+.5;sun.y=sun.y*.5+.5;
 r.setRenderTarget(a);r.render(scene,cam);r.setRenderTarget(null);
 const data={lean:+lean,img:a.texture,dep:a.depthTexture,history:b.texture,prior:b.depthTexture,inv:inv.copy(proj).invert(),old:last,proj,eye:cam.position,hero:hero.set(s.x,s.y,s.z),px:px.set(1/size.x,1/size.y),lightPos:sun,zNear:cam.near,zFar:cam.far,F,time:s.time,speed:s.speed01,pulse:s.pulse,valid:+(!first&&!reset)};
 for(const [k,value] of Object.entries(data)){(plane.material.uniforms[k]??={}).value=value}
 r.render(plane,ortho);cam.projectionMatrix.elements[8]-=jitter/size.x;
 last.copy(proj);first=false;[a,b]=[b,a];
 }
 return {paint,reset(){phase=0;first=true},dispose(){a.dispose();b.dispose();plane.geometry.dispose();plane.material.dispose()}};
}

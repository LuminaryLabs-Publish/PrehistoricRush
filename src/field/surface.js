// Fade individual scales before they undersample on the distant racers.
export function paintedHide(material,look){
  material.roughness=look.roughness;
  material.metalness=0;
  material.customProgramCacheKey=()=> 'reserve-hide-1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.scaleRelief={value:look.scaleStrength};
    shader.vertexShader='varying vec3 hidePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhidePoint=position;');
    shader.fragmentShader='uniform float scaleRelief; varying vec3 hidePoint;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 skinUV=vec2(hidePoint.x*.78+hidePoint.z,hidePoint.y+hidePoint.z*.19)*61.;
        float resolved=1.-smoothstep(.45,2.8,max(fwidth(skinUV.x),fwidth(skinUV.y)));
        float marks=sin(skinUV.x+.7*sin(skinUV.y))*sin(skinUV.y)*resolved;
        roughnessFactor=clamp(roughnessFactor+marks*.07,.32,1.);
        diffuseColor.rgb*=1.+scaleRelief*marks;
      `)
      .replace('#include <opaque_fragment>',`
        float edge=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.65);
        outgoingLight+=vec3(.94,.67,.32)*(.055+.32*max(0.,normal.y))*edge;
        #include <opaque_fragment>`);
  };
}

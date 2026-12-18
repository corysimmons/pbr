import {createReference} from './reference.js'
import {asset} from './request.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

export function createStage(canvas) {
 const render=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 const small=matchMedia('(max-width:810px), (pointer:coarse)').matches
 render.setPixelRatio(Math.min(small?1.45:2,window.devicePixelRatio || 1))
 render.toneMapping=T.ACESFilmicToneMapping
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.04,60)
 const controls=new OrbitControls(camera,canvas)
 controls.enableDamping=true; controls.dampingFactor=.115
 controls.minDistance=1.19;controls.maxDistance=24;controls.autoRotateSpeed=1.5
 controls.mouseButtons.RIGHT=T.MOUSE.PAN
 controls.touches.TWO=T.TOUCH.DOLLY_PAN
 const reference=createReference(canvas,camera,controls)
 let comparing=false
 const env=new RoomEnvironment(), gen=new T.PMREMGenerator(render)
 scene.environment=gen.fromScene(env,.035).texture
 gen.dispose();env.dispose()
 const studio=scene.environment
 let currentHDR='',renderTarget,sourceHDR,abortHDR
 const hdrStatus=document.getElementById('hdprogress')
 let backdrop=false
 async function environment(id){
  currentHDR=id
  abortHDR?.abort()
  abortHDR=new AbortController()
  scene.environment=studio;scene.background=null
  renderTarget?.dispose();sourceHDR?.dispose()
  renderTarget=null;sourceHDR=null
  hdrStatus.textContent=''
  if(!id){draw();return}
  const signal=abortHDR.signal
  try{
   hdrStatus.textContent='Loading HDRI…'
   const r=await asset('/lighting/'+id+'.hdr',signal)
   if(!r.ok)throw Error('HDRI missing')
   const buffer=await r.arrayBuffer()
   if(signal.aborted)return
   const data=new HDRLoader().parse(buffer)
   const texture=new T.DataTexture(data.data,data.width,data.height,T.RGBAFormat,T.HalfFloatType)
   texture.colorSpace=T.LinearSRGBColorSpace
   texture.mapping=T.EquirectangularReflectionMapping
   texture.magFilter=texture.minFilter=T.LinearFilter
   texture.flipY=true;texture.needsUpdate=true
   const pm=new T.PMREMGenerator(render)
   renderTarget=pm.fromEquirectangular(texture);pm.dispose()
   sourceHDR=texture
   scene.environment=renderTarget.texture
   scene.background=backdrop?sourceHDR:null
   hdrStatus.textContent=''
   draw()
  }catch(err){
   if(!signal.aborted){hdrStatus.textContent='Could not load HDRI. Using studio light.';console.error(err)}
  }
 }

 const key=new T.DirectionalLight(),rim=new T.DirectionalLight(),amb=new T.HemisphereLight(0xcee6ff,0xc0a68e,.38)
 rim.position.set(-3,2,-4);scene.add(key,rim,amb)
 const u=Object.fromEntries(Object.entries({rough:0,metal:0,bump:1,relief:1,base:.5,view:0,heights:null,details:null,packed:null,turn:0}).map(([k,value])=>[k,{value}]))
 u.surfaceSpan={value:new T.Vector2()}
 u.seam={value:new T.Vector2(1e-8,1e-8)}
 const mat=new T.MeshStandardMaterial({metalness:1,roughness:1,side:T.DoubleSide})
 const mesh=new T.Mesh(new T.BufferGeometry(),mat)
 mesh.visible=false;scene.add(mesh)
 const shade=new T.Mesh(new T.PlaneGeometry(3.95,.59),new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){float a=length(v-.5);gl_FragColor=vec4(.008,.01,.013,.48*pow(max(0.,1.-4.*a*a),4.));}'}))
 scene.add(shade)
 mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,u)
    shader.vertexShader='attribute float reliefFade; uniform float relief,base; uniform vec2 seam, surfaceSpan; varying vec2 vReliefSlope;\n'+shader.vertexShader.replace('#include <displacementmap_vertex>',`
      // Filter the height field at mesh spacing. The normal map retains the fine detail.
      float resolution=${small?'108.':'174.'};
      vec2 texel=vec2(displacementMapTransform[0][0],displacementMapTransform[1][1])/resolution;
      float lod=max(0.,log2(float(textureSize(displacementMap,0).x)*texel.y));
      vec2 p=vDisplacementMapUv;
      float dist=clamp((textureLod(displacementMap,p,lod).r-base)*relief,-.5,.5);
      // Non-integer repeats can sample different heights at a closed UV seam.
      vec2 border=min(uv,1.-uv);
      float fade=min(reliefFade,min(smoothstep(0.,seam.x,border.x+1e-7),smoothstep(0.,seam.y,border.y+1e-7)));
      transformed+=normalize(objectNormal)*dist*displacementScale*fade;
      // Light the broad slopes of the same displaced surface on all preview shapes.
      const float radius=2.1;
      float lightingLod=lod+log2(radius);
      texel*=radius;
      vec4 nearHeights=vec4(
        textureLod(displacementMap,p-vec2(texel.x,0.),lightingLod).r,
        textureLod(displacementMap,p+vec2(texel.x,0.),lightingLod).r,
        textureLod(displacementMap,p-vec2(0.,texel.y),lightingLod).r,
        textureLod(displacementMap,p+vec2(0.,texel.y),lightingLod).r);
      vec4 heights=clamp((nearHeights-base)*relief,-.5,.5);
      vec2 slope=(heights.xz-heights.yw)*(resolution*displacementScale*fade)/(2.*radius*surfaceSpan);
      vReliefSlope=slope*inversesqrt(1.+.45*dot(slope,slope));`)
    shader.fragmentShader='varying vec2 vReliefSlope; uniform float rough,metal,base,bump,relief,view,turn; uniform sampler2D heights,details,packed;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
        normal=normalize(normal+tbn*vec3(vReliefSlope*.65,0.));
      #endif`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+rough,.0,1.);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=clamp(metalnessFactor+metal,.0,1.);')
      .replace('#include <opaque_fragment>',`#include <opaque_fragment>
      if(view>0.){
        vec3 a=texture2D(packed,vMapUv).rgb;
        vec3 n=texture2D(details,vMapUv).xyz*2.-1.;
        vec3 z = vec3(0.);
        if(view==1.)z=diffuseColor.rgb;
        if(view==2.)z=normalize(vec3(n.xy*bump,n.z))*.5+.5;
        if(view==3.)z=vec3(roughnessFactor);
        if(view==4.)z=vec3(metalnessFactor);
        if(view==5.)z=vec3(mix(1.,a.r,aoMapIntensity));
        if(view==6.)z=vec3(clamp(.5+(texture2D(heights,vMapUv).r-base)*relief,0.,1.));
        gl_FragColor.rgb=z;
      }`)
      .replace('#include <tonemapping_fragment>','if(view==0.){\n#include <tonemapping_fragment>\n}')
      .replace('#include <colorspace_fragment>','if(view<=1.){\n#include <colorspace_fragment>\n}')
 }
 let textures=[],selected='',frame=0,dead=0
 function draw(){dead=0;if(!frame)frame=requestAnimationFrame(paint)}
 let painting=false
 function paint(){painting=true;
    frame=0
    const active=controls.update()
    if(active)dead=0
    shade.quaternion.copy(camera.quaternion)
    shade.position.set(0,-1.105,0).applyQuaternion(camera.quaternion)
    const view=reference.frame(restDistance())
    render.render(scene,view);painting=false
    if(controls.autoRotate||++dead<3)frame=requestAnimationFrame(paint)
 }
 controls.addEventListener('change',()=>{dead=0;if(!frame&&!painting)draw()})
 function restDistance(){
    return 3.36/Math.tan(35*Math.PI/360)/2.22/Math.min(1,camera.aspect)*(selected==='Cube'?1.1:1)
 }
 function center(keepAngle=false){
    // Flush any pending pan or orbit before resetting the camera and target.
    controls.enableDamping=false;controls.update();controls.enableDamping=true
    if(keepAngle)camera.position.sub(controls.target)
    else{
       let ang=selected==='Cube'?.58:0
       camera.position.set(Math.sin(ang),selected==='Cube'?.46:selected==='Cylinder'?.32:0,Math.cos(ang))
    }
    camera.position.setLength(restDistance())
    controls.target.set(0,0,0);controls.update();draw()
 }
 function resize(){
    let w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    let last=camera.aspect
    camera.aspect=w/h;camera.updateProjectionMatrix()
    render.setSize(w,h,false)
    if(Math.abs(camera.aspect-last)>.14)center(comparing)
    draw()
 }
 new ResizeObserver(resize).observe(canvas);resize()
 let dense=false
 function shape(name,paint){
    const detail=paint&&name==='Cube'
    if(name===selected&&detail===dense)return
    const changed=name!==selected
    selected=name;dense=detail
    // Separate normals per face, with the boundary pinned so displacement can't split a corner.
    const n=dense?(small?112:224):(small?48:88)
    const g= name==='Cube'?new T.BoxGeometry(1.53,1.53,1.53,n,n,n):
     name==='Cylinder'?new T.CylinderGeometry(.84,.84,1.58,small?166:302,small?106:190,false):
     name==='Torus'?new T.TorusGeometry(.735,.335,small?88:155,small?192:360):
     name==='Plane'?new T.PlaneGeometry(2,2,small?164:310,small?164:310):new T.SphereGeometry(1,small?200:384,small?126:224)
    const uv=g.attributes.uv, fade=new Float32Array(uv.count)
    for(let i=0;i<uv.count;i++){
       let x=uv.getX(i),y=uv.getY(i)
       let d=name==='Cube'?Math.min(x,y,1-x,1-y)*n/2:
       name==='Cylinder'?(Math.abs(g.attributes.normal.getY(i))>.9?0:Math.min(y,1-y)*15):
       name==='Sphere'?Math.min(y,1-y)*14:1
       fade[i]=T.MathUtils.smoothstep(d,0,1)
    }
    g.setAttribute('reliefFade',new T.BufferAttribute(fade,1))
    mesh.geometry.dispose();mesh.geometry=g;shade.visible=name!=='Plane'
    if(changed)center()
 }
 function install(bitmaps) {
    const maxFilter=Math.min(8,render.capabilities.getMaxAnisotropy())
    for(let t of textures){t.dispose();t.image.close?.()}
    textures=bitmaps.map((im,i)=>{
      let t=new T.Texture(im)
      if(i===0)t.colorSpace=T.SRGBColorSpace
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=maxFilter
      t.flipY=false;t.needsUpdate=true;return t
    })
    const [color,normal,arm,height]=textures
    mat.map=color;mat.normalMap=normal;mat.roughnessMap=mat.metalnessMap=mat.aoMap=arm;mat.displacementMap=height
    u.heights.value=height;u.packed.value=arm;u.details.value=normal;mat.needsUpdate=true;mesh.visible=true
 }
 function update(s,size,compare,id){
    shape(s.shape,true)
    reference.set(compare,s.shape,size)
    if(compare!==comparing){comparing=compare;center(true)}
    const repeat=s.tiles/s.scale
    const across=repeat*(s.shape==='Sphere'||s.shape==='Cylinder'?2:1)
    for(let t of textures){
      t.repeat.set(across,repeat)
      // Zoom around the center of a tile. At 1× this keeps existing presets aligned.
      t.offset.set((s.tiles*(s.shape==='Sphere'||s.shape==='Cylinder'?2:1)-across)*.5,(s.tiles-repeat)*.5)
    }
    const closedU=['Sphere','Cylinder','Torus'].includes(s.shape)
    u.seam.value.set(closedU&&Math.abs(across-Math.round(across))>1e-5?.018:1e-8,
      s.shape==='Torus'&&Math.abs(repeat-Math.round(repeat))>1e-5?.024:1e-8)
    mat.color.set(s.tint);mat.aoMapIntensity=s.ao;mat.normalScale.set(s.bump,s.bump)
    for(let k of ['base','rough','metal','bump','relief'])u[k].value=s[k]
    u.view.value=['render','albedo','normal','rough','metal','ao','height'].indexOf(s.channel)
    u.surfaceSpan.value.set(size.uvWidth,size.uvHeight)
    mat.displacementScale=s.depthScale
    let angle=s.azimuth*Math.PI/180,up=s.elevation*Math.PI/180
    let [hue,edge,e,fill]=[[0xfff2df,0xcaddff,1,1],[0xfff4e8,0xffffff,1.4,.9],[0xff9145,0x88caff,.54,1.4],[0xd8eaff,0xffbe8d,.23,.3]][s.rig]
    backdrop=s.sky
    if(s.hdri!==currentHDR)environment(s.hdri)
    scene.background=backdrop&&sourceHDR?sourceHDR:null
    scene.backgroundRotation.y=angle
    scene.backgroundBlurriness=.18
    scene.backgroundIntensity=.54
    scene.environmentIntensity=s.env*e
    scene.environmentRotation.y=angle
    key.position.set(Math.sin(angle)*Math.cos(up),Math.sin(up),Math.cos(angle)*Math.cos(up))
    key.color.set(hue);key.intensity=s.power
    rim.position.set(-Math.sin(angle),.32,-Math.cos(angle))
    rim.color.set(edge);rim.intensity=fill*s.power*.75;amb.intensity=.28*s.env
    render.toneMappingExposure=2**s.ev
    controls.autoRotate=s.spin;draw()
 }
 return {install,update,center,controls}
}

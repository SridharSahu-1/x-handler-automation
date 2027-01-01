import * as T from 'three'

// Softboxes reflected by the anodized metal, clear glass and ceramic.
export function studio(renderer){
 const canvas=document.createElement('canvas')
 canvas.width=1024
 canvas.height=512
 const c=canvas.getContext('2d')
 c.fillStyle='#151a25'
 c.fillRect(0,0,1024,512)
 for(const [x,y,w,h,color] of [
  [32,124,85,122,'#efb685'],[122,124,24,122,'#f5d5ac'],
  [210,70,395,36,'#bbd6ff'],[506,133,54,120,'#ffffff'],
  [714,192,220,11,'#b9ddff'],[778,112,77,65,'#7289ac'],
  [0,280,1024,160,'#392823']
 ]){
  c.fillStyle=color
  c.fillRect(x,y,w,h)
 }
 const env=new T.CanvasTexture(canvas)
 env.mapping=T.EquirectangularReflectionMapping
 env.colorSpace=T.SRGBColorSpace
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 return env
}

// Resolve a variable circle of confusion from view-space distance.
// Keep lettering on the focal plane sharp even at grazing angles.
export function lens(renderer,camera,w,h){
 const target=new T.WebGLRenderTarget(w,h,{
  samples:4,depthTexture:new T.DepthTexture(w,h),colorSpace:T.SRGBColorSpace
 })
 const uniforms={
  colorMap:{value:target.texture},depthMap:{value:target.depthTexture},
  focus:{value:10},aperture:{value:1},clipRange:{value:new T.Vector2(camera.near,camera.far)},
  pixel:{value:new T.Vector2(1/w,1/h)}
 }
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms,
  vertexShader:`varying vec2 v;
  void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  varying vec2 v;
  uniform sampler2D colorMap, depthMap;
  uniform float focus, aperture;
  uniform vec2 pixel, clipRange;
  void main(){
   float z=texture2D(depthMap,v).r;
   float distanceToEye=clipRange.x*clipRange.y/mix(clipRange.y,clipRange.x,z);
   float radius=clamp((abs(1.-focus/distanceToEye)-.095)*aperture,0.,7.);
   vec3 col=texture2D(colorMap,v).rgb;
   if(radius>.4){
    vec2 dir=vec2(0.,1.);
    for(int i=0;i<18;i++){
     dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
     col+=texture2D(colorMap,v+pixel*dir*radius*sqrt((float(i)+.5)/18.)).rgb;
    }
    col/=19.;
   }
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`
 } ))
 quad.frustumCulled=false
 const flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
 return (scene,point,aperture)=>{
  uniforms.focus.value=-point.clone().applyMatrix4(camera.matrixWorldInverse).z
  uniforms.aperture.value=aperture
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  renderer.setRenderTarget(null)
  renderer.render(quad,flat)
 }
}

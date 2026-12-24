'use strict';
// A single open hemisphere. One continuous IGP field covers both faces.
// Positions from the headset and the radius use metres.
const makeHemisphere = (() => {
const vertex = `#version 300 es
uniform mat3 basis;
uniform vec4 lens;
out vec3 ray;
void main(){
  vec2 uv=vec2(gl_VertexID==1?3.0:-1.0,gl_VertexID==2?3.0:-1.0);
  gl_Position=vec4(uv,0.,1.);
  ray=basis*vec3(uv*lens.xy+lens.zw,-1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 ray;
out vec4 pixel;
uniform vec3 eye;
uniform float density;
uniform sampler2D mosaic;
uniform bool outside;
uniform bool wide;
uniform mat3 basis;
uniform mat3 orient;
const float radius=4.8;

// Stereographic coordinates taken from the opposite pole. The upper half
// maps continuously onto a disc, including its centre, with no longitude cut.
vec3 pattern(vec3 p) {
  vec2 uv = 0.5 + 0.78*density*p.xz/(1.+max(0.,p.y));
  return texture(mosaic,uv).rgb;
}
float sat(float n){return clamp(n,0.,1.);}
vec3 backdrop(float up){
  return mix(vec3(.026,.054,.105),vec3(.106,.17,.24),.54+up*.43);
}
vec3 surface(vec3 n,vec3 incident,bool inner){
  vec3 base=pattern(n);
  vec3 L=normalize(vec3(-.61,.76,.32));
  if (inner) {
    float highlight=pow(sat(dot(n,L)),6.);
    return base*((outside ? .72+.27*n.y : .51+.47*n.y)+.19*highlight)+vec3(1.,.9,.69)*(.043*highlight);
  }
  float key=dot(L,n);
  float soft=max(0.,(key+.37)/1.37);
  float edge=pow(1.-sat(dot(n,incident)),3.);
  float sheen=pow(sat(dot(n,normalize(incident+L))),37.);
  vec3 fill=mix(vec3(.34,.48,.66),vec3(1.28,1.22,1.13),soft);
  return base*fill+vec3(.94,.98,1.)*(.16*sheen+.115*edge);
}

void main(){
  if(outside){
    // Orthographic view of the same open shell, from either side of the equator.
    float r2=dot(ray.xy,ray.xy);
    if (r2>1.) {pixel=vec4(backdrop(ray.y),1.);return;}
    float z=sqrt(max(0.,1.-r2));
    vec3 front=orient*vec3(ray.xy,z);
    vec3 back=orient*vec3(ray.xy,-z);
    bool inner=front.y<0.;
    vec3 n=inner ? back : front;
    if(n.y<0.) {pixel=vec4(backdrop(ray.y),1.);return;}
    vec3 color=surface(n,orient[2],inner);
    if(inner) {
      color*=.45+.41*sat(-front.y*2.7)+.14*sat(1.-n.y);
    }
    // A hairline at the circular cut separates the front and back faces.
    color=mix(color,vec3(.96,.89,.75)*(.76+.24*n.y),1.-smoothstep(.002,.006,n.y));
    pixel=vec4(color,1.);
    return;
  }
  vec3 dir=normalize(ray);
  if(wide){
    // A wide-angle desktop preview. A headset uses its own per-eye
    // projection directly, without this correction.
    vec3 local=transpose(basis)*ray;
    float r=length(local.xy);
    float angle=2.*atan(.5*r);
    dir=basis*vec3(local.xy*(sin(angle)/max(r,.00001)),-cos(angle));
  }
  float k=dot(eye,dir);
  float disc=k*k+radius*radius-dot(eye,eye);
  float chord=sqrt(max(0.,disc));
  float t=-k+chord;
  vec3 n=(eye+t*dir)/radius;
  vec3 c=surface(n,-dir,true);
  if (disc<0. || t<=0. || n.y<0.) c=backdrop(dir.y);
  pixel=vec4(c,1.);
}`;
return async function(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:false});
  if (!gl) throw Error('WebGL 2 is unavailable.');
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = key=>gl.getUniformLocation(program,key);
  const tile=new Image();
  tile.src='assets/tile.webp';
  await tile.decode();
  const tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tile);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(loc('mosaic'),0);
  const wide=loc('wide'),outside=loc('outside'),orient=loc('orient');
  const lens=loc('lens'),eye=loc('eye'),basis=loc('basis'),density=loc('density');
  function draw(n,rotation,fov,position,preview=false){
    gl.uniform1i(wide,preview ? 1 : 0);
    gl.uniform1i(outside,0);
    gl.uniform1f(density,n);
    gl.uniformMatrix3fv(basis,false,rotation);
    gl.uniform4fv(lens,fov);
    gl.uniform3f(eye,position[0],1.55+position[1],position[2]);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function render(n,yaw,pitch,fovy){
    const w=canvas.width,h=canvas.height;
    const c=Math.cos(yaw),s=Math.sin(yaw),e=Math.cos(pitch),f=Math.sin(pitch);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,w,h);
    draw(n,[c,0,s,-s*f,e,c*f,-s*e,-f,c*e],[fovy*w/h,fovy,0,0],[0,0,0],true);
  }
  function overview(n,yaw,pitch,zoom=1){
    const w=canvas.width,h=canvas.height;
    const c=Math.cos(yaw),s=Math.sin(yaw),b=Math.cos(pitch),a=Math.sin(pitch);
    const scale=Math.max((1+Math.abs(a))*.5,h/w)/(.886*zoom);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,w,h);
    gl.uniform1i(outside,1);
    gl.uniform1f(density,n);
    gl.uniformMatrix3fv(basis,false,[1,0,0,0,1,0,0,0,1]);
    gl.uniformMatrix3fv(orient,false,[c,0,-s, -a*s,b,-a*c, b*s,a,b*c]);
    gl.uniform4f(lens,scale*w/h,scale,0.,(1.-Math.abs(a))*.5);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return {gl,draw,render,overview};
};
})();

// The gallery has a static view at every density. Open a separate, navigable
// view only on devices with WebGL, and draw only when the view changes.
function setupViewer(trigger, density) {
  const viewer = document.querySelector('#viewer');
  const sky = document.querySelector('#sky');
  const enter = document.querySelector('#headset');
  const status = document.querySelector('#loading');
  const closer = document.querySelector('#leave');
  const plus = document.querySelector('#in');
  const minus = document.querySelector('#out');
  const reset = document.querySelector('#centre');
  if (!viewer.showModal || location.protocol === 'file:' ||
      !sky.getContext('webgl2',{alpha:false,antialias:false,depth:false})) return false;

  enter.disabled=true;
  const degrees = Math.PI/180;
  const clamp = (x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  let pitch, yaw, zoom, drag, frame = 0;
  let exterior = false;
  const switchView = document.querySelector('#perspective');
  let scene, building, session, isReady = false;
  function draw() {
    frame=0;
    if (!viewer.open || !scene || session) return;
    const w=sky.clientWidth,h=sky.clientHeight;
    if (!w || !h) return;
    const res=Math.min(devicePixelRatio || 1,2,Math.sqrt(2800000/(w*h)));
    const width=Math.round(w*res), height=Math.round(h*res);
    if(sky.width!==width || sky.height!==height) {
      sky.width=width;
      sky.height=height;
    }
    // Keep the diagonal field of view stable across portrait and landscape.
    const scale = 2.11 / Math.hypot(w/h,1);
    if (exterior) scene.overview(+density.value,yaw,pitch,zoom);
    else scene.render(+density.value,yaw,pitch,scale/zoom);
  }
  function update() {
    zoom = clamp(zoom,.78,3.5);
    pitch = clamp(pitch,exterior ? -90*degrees : 4*degrees,90*degrees);
    plus.disabled=zoom>=3.5;
    minus.disabled=zoom<=.78;
    if (!frame) frame=requestAnimationFrame(draw);
  }
  function centre() {
    yaw=(exterior ? 12 : 0)*degrees;
    pitch=(exterior ? -21 : 67)*degrees;
    zoom=1;
    update();
  }
  new ResizeObserver(()=>{if (viewer.open) update()}).observe(sky);
  function chooseView(outside) {
    exterior=outside;
    switchView.textContent=exterior ? 'Inside' : 'Outside';
    sky.setAttribute('aria-label',exterior ? 'Whole patterned hemisphere' : 'Looking up inside the patterned hemisphere');
    centre();
  }
  switchView.onclick=()=>chooseView(!exterior);
  reset.onclick = centre;
  plus.onclick = ()=>{zoom*=1.26;update()};
  minus.onclick = ()=>{zoom/=1.26;update()};
  sky.addEventListener('pointerdown',e=>{
    if (e.button!==0 || !e.isPrimary) return;
    sky.setPointerCapture(e.pointerId);
    sky.focus({preventScroll:true});
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
  });
  sky.addEventListener('pointermove',e=>{
    if (e.pointerId!==drag?.id) return;
    const factor=2.7/Math.min(sky.clientWidth,sky.clientHeight)/zoom;
    yaw=drag.yaw-(e.clientX-drag.x)*factor;
    pitch=drag.pitch+(e.clientY-drag.y)*factor;
    update();
  });
  sky.addEventListener('lostpointercapture',()=>{drag=null});
  sky.addEventListener('wheel',e=>{
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    zoom*=Math.exp(-.002*clamp(e.deltaY,-100,100));
    update();
  },{passive:false});
  viewer.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const turn=degrees*(e.shiftKey?15:6)/zoom;
    switch (e.key) {
      case 'ArrowLeft': yaw-=turn;break;
      case 'ArrowRight': yaw+=turn;break;
      case 'ArrowUp': pitch+=turn;break;
      case 'ArrowDown': pitch-=turn;break;
      case '+': case '=': zoom*=1.2;break;
      case '-': zoom/=1.2;break;
      case 'Home': centre();break;
      default: return;
    }
    e.preventDefault();
    update();
  });

  async function prepare() {
    if (scene) {status.textContent='';update();return}
    status.textContent='Loading the hemisphere…';
    try {
      building ??= makeHemisphere(sky);
      scene = await building;
      status.textContent='';
      isReady=true;
      enter.disabled=!!session;
      update();
    } catch {
      building=null;
      status.textContent='Could not load the hemisphere. Close this view and try again.';
    }
  }
  sky.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    scene=building=null;
    isReady=false;
    enter.disabled=true;
    status.textContent='Restoring the hemisphere…';
  });
  sky.addEventListener('webglcontextrestored',()=>{if(viewer.open) prepare()});
  trigger.onclick=()=>{
    viewer.showModal();
    sky.focus({preventScroll:true});
    chooseView(false);
    prepare();
    if (navigator.xr?.isSessionSupported && window.XRWebGLLayer) {
      navigator.xr.isSessionSupported('immersive-vr').then(ok=>{enter.hidden=!ok}).catch(()=>{enter.hidden=true});
    }
  };
  closer.onclick=()=>viewer.close();
  viewer.addEventListener('close',()=>{
    drag=null;
    if (session) session.end().catch(()=>{});
  });

  // Only request immersive mode on an explicit headset button press. Desktop
  // drag and zoom never change the tracked pose or field of view in a headset.
  enter.onclick=async()=>{
    if (!isReady || session) return;
    enter.disabled=true;
    let xr;
    try {
      xr=await navigator.xr.requestSession('immersive-vr');
      if(!viewer.open) {await xr.end();return}
      session=xr;
      const {gl}=scene;
      xr.addEventListener('end',()=>{
        session=null;
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        enter.disabled=false;
        status.textContent='';
        update();
      },{once:true});
      await gl.makeXRCompatible();
      if(!scene) await prepare();
      if(!scene) throw Error('No compatible renderer');
      const layer=new XRWebGLLayer(xr,gl,{alpha:false,depth:false,antialias:false});
      xr.updateRenderState({baseLayer:layer});
      const reference=await xr.requestReferenceSpace('local');
      let origin;
      function renderXR(time,frame) {
        if(session!==xr) return;
        xr.requestAnimationFrame(renderXR);
        const pose=frame.getViewerPose(reference);
        if (!pose || !scene) return;
        origin ??= pose.transform.position;
        gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
        for (const view of pose.views) {
          const v=layer.getViewport(view);
          const mat=view.transform.matrix, p=view.projectionMatrix, pos=view.transform.position;
          gl.viewport(v.x,v.y,v.width,v.height);
          scene.draw(+density.value,
            [mat[0],mat[1],mat[2],mat[4],mat[5],mat[6],mat[8],mat[9],mat[10]],
            [1/p[0],1/p[5],p[8]/p[0],p[9]/p[5]],
            [pos.x-origin.x,Math.max(-1.55,pos.y-origin.y),pos.z-origin.z]);
        }
      }
      xr.requestAnimationFrame(renderXR);
    } catch {
      if(xr) await xr.end().catch(()=>{});
      session=null;
      status.textContent='VR did not start. You can still drag to look around.';
      update();
    } finally {
      if(!session) enter.disabled=false;
    }
  };
  return true;
}

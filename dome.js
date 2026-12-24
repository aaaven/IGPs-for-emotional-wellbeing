'use strict';
// Render the interior analytically. A ray from each eye hits the hemisphere,
// cylindrical drum or floor. All distances and headset translations use metres.
const makeDome = (() => {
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
uniform float rings;
uniform sampler2D mosaic;
uniform sampler2D crown;
const float pi=3.14159265359;
const float tau=6.28318530718;
const float R=7.;
const float H=5.65;
const float ground=-1.58;
const vec3 brass=vec3(.95,.70,.34);
const vec3 navy=vec3(.052,.096,.20);
const vec3 light=vec3(1.,.91,.73);
const vec3 stone=vec3(.85,.76,.61);
float sq(float a){return a*a;}
float sat(float v){return clamp(v,0.,1.);}
float ridge(float d,float w){return 1.-smoothstep(w*.65,w,abs(d));}
float random(vec2 p){
  vec3 t=fract(p.xyx*vec3(.1031,.103,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float grain(vec2 p){
  vec2 u=fract(p);p=floor(p);
  u=u*u*(3.-2.*u);
  return mix(mix(random(p),random(p+vec2(1,0)),u.x),
             mix(random(p+vec2(0,1)),random(p+1.),u.x),u.y);
}
float azimuth(vec2 p){return atan(p.x,-p.y)/tau;}
float shimmer(float a){return .7+.20*sin(5.*a)+.25*cos(3.*a+.5)+.12*cos(12.*a);}
vec3 cornice(float t,float a){
  float x=clamp(t,0.,1.);
  float ring=(.62+.26*cos(8.*pi*x)+.13*sin(24.*pi*x));
  vec3 c=mix(stone,brass,ridge(x-.55,.16));
  c=mix(c,navy,ridge(x-.52,.067));
  c=mix(c,brass,ridge(x-.2,.018));
  c+=.32*ridge(x-.86,.022);
  return c*ring*(.97+.23*shimmer(a*tau));
}
vec3 vault(vec3 n){
  float a=azimuth(n.xz), theta=acos(clamp(n.y,0.,1.));
  float stepAngle=pi*.5/rings;
  float course=min(theta/stepAngle,rings-.00001);
  float latitude=floor(course);
  // Each band contains a whole number of repeats. The horizontal tile pitch
  // follows the circumference, keeping the octagrams close to square.
  float count=4.*floor(.5+rings*sin(stepAngle*(latitude+.5)));
  vec2 uv=vec2(count*a+.5,fract(course));
  vec2 across=vec2(-n.z,n.x)*(count/tau)/max(.001,dot(n.xz,n.xz));
  vec2 dx=vec2(dot(across,dFdx(n.xz)),dFdx(course));
  vec2 dy=vec2(dot(across,dFdy(n.xz)),dFdy(course));
  vec3 tile=textureGrad(mosaic,uv,dx,dy).rgb;
  float dist=abs(fract(course+.5)-.5);
  if(course<1.){
    tile=texture(crown,.5+.5*n.xz/sin(stepAngle)).rgb;
    dist=1.-course;
  }
  float ang=tau*a;
  float ribs=(.5+.5*cos(16.*ang))*smoothstep(.12,.95,theta);
  vec3 sun=vec3(-.76,.50,-.417);
  float haze=pow(max(dot(n,sun),0.),7.);
  float beam=pow(max(dot(n,sun),0.),32.);
  float glow=exp(-5.5*n.y)*(.36+.64*sq(cos(12.*ang)));
  float textureLight=.04*grain(n.xz*72.+n.y*32.)+.035*grain(uv*48.);
  float shade=.71+.23*n.y+.23*shimmer(ang)*sin(theta)+.062*ribs+textureLight;
  shade*=1.-.43*exp(-16.*n.y);
  shade*=.93+.17*ribs-.13*sin(8.*ang)*sin(theta);
  shade*=1.-.26*exp(-57.*dist*stepAngle);
  shade+=.21*(1.-smoothstep(.025,.29,theta));
  shade*=.95+.16*pow(sat(dot(n,normalize(vec3(-.72,.62,.28)))),3.);
  // Narrow gilt raised fillets between courses catch light from the clerestory.
  float b=dist*stepAngle;
  vec3 gold=brass*(.54+.38*shimmer(ang)+.46*ridge(b-.011,.008));
  if(b<.027){
    tile=mix(tile,navy,ridge(b,.027));
    tile=mix(tile,gold,ridge(b,.017));
    tile=mix(tile,vec3(.09,.25,.30),ridge(b,.006));
  }
  float radial=abs(fract(8.*a+.5)-.5)*sin(theta);
  if (course>1. && radial<.014){
    tile*=1.-.50*ridge(radial,.014);
    tile=mix(tile,gold,ridge(radial,.0058));
  }
  vec3 base=tile*shade;
  base*=mix(vec3(.84,.95,1.07),vec3(1.26,1.13,1.04),haze);
  base+=light*(.079*beam+.14*glow);
  base+=vec3(.14,.10,.08)*pow(sat(dot(n,normalize(vec3(.55,.42,.60)))),47.);
  if(n.y<.043) base=cornice(n.y/.043,a)*.88;
  return base;
}
vec3 wall(vec3 p){
  float a=azimuth(p.xz);
  float angle=tau*a;
  float y=p.y;
  float w=abs(fract(a*24.+.5)-.5)*R*tau/24.;
  float arched=length(vec2(w+.24,max(0.,y-4.11)))-.675;
  float d=max(arched,3.04-y);
  float day=.95+.16*sin(angle-.7)+.08*cos(3.*angle);
  float stoneNoise=.05*(grain(vec2(w,y)*90.)-.5)+.06*(grain(vec2(w,y)*7.)-.5);
  vec3 chalk=stone*(day+.04+stoneNoise);
  vec3 c=chalk*(.7+.19*smoothstep(.4,1.35,y)+.08*cos(w*4.));
  c*=1.-.28*exp(-9.*abs(y-5.30));
  if(y>5.27) return cornice((y-5.27)/.38,a);
  if(y>2.7){
    c*=1.-.2*exp(-10.*abs(y-2.7));
    c*=1.-.58*exp(-5.*abs(y-5.28));
    c*=.81+.19*sin(w*5.)+.04*shimmer(angle);
    c=mix(c,brass*day,ridge(d-.16,.032));
    c*=1.-.42*ridge(d-.10,.046);
    c*=1.-.34*exp(-10.*abs(d-.18));
    c+=ridge(d-.206,.025)*light*.18;
    c=mix(c,navy*day,ridge(d-.052,.036));
    c=mix(c,brass*day,ridge(d-.026,.021));
    if(d<.018){
      float f=1.-smoothstep(-.095,.018,d);
      vec2 lattice=vec2(w*6.,y*6.);
      float fret=min(abs(fract(lattice.x+lattice.y)-.5),abs(fract(lattice.x-lattice.y)-.5));
      vec3 sky=mix(vec3(1.14,1.04,.82),vec3(.81,.91,1.08),sat((y-3.15)/1.5));
      c=mix(chalk*.54,sky*(1.+.19*day-.47*ridge(fret,.086)),f);
      c=mix(c,stone*.84,ridge(w,.024)+ridge(y-3.92,.037));
    }
    c+=light*.16*exp(-3.*abs(d));
    c+=light*.13*exp(-4.*abs(w-.91));
    c*=1.-.26*ridge(w-.837,.048);
  }else if(y>2.25) c=cornice((y-2.25)/.45,a)*.92;
  else{
    float across=abs(fract(a*12.+.5)-.5)*R*tau/12.;
    float niche=max(length(vec2(across+.51,max(0.,y-.18)))-1.67,-1.26-y);
    c*=.94-.36*ridge(niche-.08,.08);
    c=mix(c,brass*day,ridge(niche-.13,.024));
    if(niche<0.) {
      vec3 enamel=texture(mosaic,vec2(a*36.+.5,(y+.13)*.82)).rgb;
      c=enamel*day*(.48+.38*sat(-niche*3.));
    }
    if(y< -1.28) c=cornice((y+1.58)/.3,a)*.69;
  }
  return c;
}
vec3 surface(vec3 p){
  float r=length(p.xz);
  float col=.09*grain(p.xz*1.5)+.04*grain(p.xz*5.);
  vec3 c=stone*(.53+col+.14*sat(1.-r/R));
  c+=light*.22*pow(abs(cos(azimuth(p.xz)*tau*12.)),12.)*smoothstep(.25,6.,r);
  c=mix(c,brass*.66,ridge(r-5.8,.04));
  c=mix(c,navy,ridge(r-5.94,.065));
  c*=1.-.29*smoothstep(6.,7.,r);
  return c;
}
void main(){
  vec3 dir=normalize(ray);
  float v=dot(eye.xz,dir.xz);
  float q=max(.000001,dot(dir.xz,dir.xz));
  float side=(-v+sqrt(max(0.,v*v+q*(R*R-dot(eye.xz,eye.xz)))))/q;
  vec3 p=eye+dir*side;
  vec3 c;
  if(p.y>H) {
    vec3 e=eye-vec3(0,H,0);
    float k=dot(e,dir);
    float len=-k+sqrt(max(0.,k*k+R*R-dot(e,e)));
    c=vault(normalize(e+dir*len));
  }else if(p.y<ground) c=surface(eye+dir*((ground-eye.y)/min(-.000001,dir.y)));
  else c=wall(p);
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
  const textures=await Promise.all(['tile','crown'].map(async name=>{
    const img=new Image();img.src='assets/'+name+'.webp';await img.decode();return img;
  }));
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  textures.forEach((img,i)=>{
    const tex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(loc(i?'crown':'mosaic'),i);
  });
  const lens=loc('lens'),eye=loc('eye'),basis=loc('basis'),rings=loc('rings');
  function draw(n,rotation,fov,position){
    gl.uniform1f(rings,n);
    gl.uniformMatrix3fv(basis,false,rotation);
    gl.uniform4fv(lens,fov);
    gl.uniform3fv(eye,position);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function render(n,yaw,pitch,fovy){
    const w=canvas.width,h=canvas.height;
    const c=Math.cos(yaw),s=Math.sin(yaw),e=Math.cos(pitch),f=Math.sin(pitch);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,w,h);
    draw(n,[c,0,s,-s*f,e,c*f,-s*e,-f,c*e],[fovy*w/h,fovy,0,0],[0,0,0]);
  }
  return {gl,draw,render};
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
    const scale = clamp(1.6/(w/h),.7,1.48);
    scene.render(+density.value,yaw,pitch,.99*scale/zoom);
  }
  function update() {
    zoom = clamp(zoom,.78,3.5);
    pitch = clamp(pitch,-90*degrees,90*degrees);
    plus.disabled=zoom>=3.5;
    minus.disabled=zoom<=.78;
    if (!frame) frame=requestAnimationFrame(draw);
  }
  function centre() {
    yaw=0;
    pitch=73*degrees;
    zoom=1;
    update();
  }
  new ResizeObserver(()=>{if (viewer.open) update()}).observe(sky);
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
    status.textContent='Loading the dome…';
    try {
      building ??= makeDome(sky);
      scene = await building;
      status.textContent='';
      isReady=true;
      enter.disabled=!!session;
      update();
    } catch {
      building=null;
      status.textContent='Could not load the dome. Close this view and try again.';
    }
  }
  sky.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    scene=building=null;
    isReady=false;
    enter.disabled=true;
    status.textContent='Restoring the dome…';
  });
  sky.addEventListener('webglcontextrestored',()=>{if(viewer.open) prepare()});
  trigger.onclick=()=>{
    viewer.showModal();
    sky.focus({preventScroll:true});
    centre();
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

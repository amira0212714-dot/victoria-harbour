"""Isolated WebGL2 draw with the deployed engine. Not a game run or FPS test."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',env={**os.environ,'LIBGL_ALWAYS_SOFTWARE':'1','EGL_PLATFORM':'surfaceless','LP_NUM_THREADS':'2'},args=['--use-gl=angle','--use-angle=gl-egl','--ignore-gpu-blocklist','--enable-webgl','--disable-dev-shm-usage'])
 t=b.new_page()
 errors=[]
 t.on('console',lambda m:errors.append(m.text[:700]) if m.type=='error' else None)
 url='http://127.0.0.1:'+os.environ.get('VH_PORT','8765')+'/test74'
 t.route(url,lambda r:r.fulfill(content_type='text/html',body='<script src="/assets/engine.js"></script>'))
 t.goto(url)
 result=t.evaluate("""async()=>{
 const {THREE:T}=HKLIB;
 const {cascades74}=await import('/light/render74.js');
 const {createSky74,weatherSurface74,dome74}=await import('/light/atmosphere.js');
 cascades74(T);
 const r=new T.WebGLRenderer({preserveDrawingBuffer:true});
 r.setSize(160,96);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;
 r.toneMapping=T.ACESFilmicToneMapping;
 const gl=r.getContext(),world=new T.Scene(),cam=new T.PerspectiveCamera(61,160/96,.1,120);
 cam.position.set(3,1.8,4);cam.lookAt(0,.65,0);
 const g=Object.fromEntries(['uDaylight','uSunsetGlow','uCloudCover','uLightning'].map(k=>[k,{value:0}]));
 g.uSkyBounce={value:new T.Vector3()};
 const noise=new T.DataTexture(new Uint8Array(await(await fetch('/light/cloud74.rg')).arrayBuffer()),256,256,T.RGFormat);
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true;
 const sky=createSky74(T,r,g,noise,false);
 const m=new T.MeshStandardMaterial({roughness:.21});
 m.onBeforeCompile=sh=>weatherSurface74(sh,'1.');
 const floor=new T.Mesh(new T.BoxGeometry(14,.2,14),m);
 const ball=new T.Mesh(new T.SphereGeometry(.9,32,16),m);
 ball.position.y=1;floor.receiveShadow=ball.receiveShadow=ball.castShadow=true;
 const dome=new T.Mesh(new T.SphereGeometry(75,32,24),new T.ShaderMaterial({side:T.BackSide,
 uniforms:{...g,...sky.shared},fragmentShader:dome74,
 vertexShader:'varying vec3 vWorldPos; void main(){vWorldPos=cameraPosition+position;gl_Position=projectionMatrix*viewMatrix*vec4(vWorldPos,1.);}'}));
 world.add(floor,ball,dome,new T.HemisphereLight(0xfeffff,0x3f4545,.52));
 const lamps=[10,2,5].map((a,i)=>{
  const l=new T.DirectionalLight(0xffffff,i===2?0:1);l.castShadow=true;
  Object.assign(l.shadow.camera,{left:-a,right:a,bottom:-a,top:a,near:.2,far:55});l.shadow.camera.updateProjectionMatrix();
  l.shadow.mapSize.set(128,128);world.add(l,l.target);return l;
 });
 const raw=new Uint8Array(160*96*4),stats=[];
 for(const n of [2,3])for(const quality of ['low','medium','high','ultra'])for(const time of [600,1065,1335]){
  lamps[2].visible=n===3;
  const c=sky.climate(time,.03,'clear');
  for(const l of lamps)l.position.copy(c.key).multiplyScalar(14);
  sky.render(cam.position,quality);r.render(world,cam);
  gl.readPixels(0,0,160,96,gl.RGBA,gl.UNSIGNED_BYTE,raw);
  let sum=0;for(let i=0;i<raw.length;i+=4)sum+=raw[i]+raw[i+1]+raw[i+2];
  stats.push([n,quality,time,gl.getError(),sum]);
 }
 return [gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),stats]
 }""")
 print('Isolated three r162 WebGL 2 draw. Texture units, [shadow maps, quality, minutes, GL error, RGB sum]',result)
 print('errors',errors)
 assert not errors and all(a[3]==0 and a[4]>0 for a in result[1])
 assert len(set(a[4] for a in result[1]))>=6
 b.close()

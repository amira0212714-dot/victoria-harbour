"""Exercise game PMREM generation after a WebGL context loss in a small, separate page."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
game=(Path(__file__).resolve().parents[1]/'game/light/game.js').read_text()
part=game[game.index('    function enableSharpMipmaps'):game.index('    const state = {')]
part+=game[game.index('    const hkProbes=await'):game.index('// 28mm')]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',env={**os.environ,'LIBGL_ALWAYS_SOFTWARE':'1','EGL_PLATFORM':'surfaceless','LP_NUM_THREADS':'2'},args=['--use-gl=angle','--use-angle=gl-egl','--enable-webgl','--disable-dev-shm-usage','--ignore-gpu-blocklist'])
 t=b.new_page()
 errors=[]
 t.on('console',lambda m:errors.append(m.text[:390]) if m.type=='error' else None)
 url='http://127.0.0.1:'+os.environ.get('VH_PORT','8765')+'/recover74'
 t.route(url,lambda r:r.fulfill(content_type='text/html',body='<script src="/assets/engine.js"></script>'))
 t.goto(url)
 result=t.evaluate("""async()=>{
 const {THREE}=HKLIB;
 const {skyRead74,vault74}=await import('/light/atmosphere.js');
 const {skylight}=await import('/v6/quarter.js');
 const renderer=new THREE.WebGLRenderer({preserveDrawingBuffer:true});
 renderer.setSize(96,96);
 const scene=new THREE.Scene(),ibl6=skylight();
 const globalUniforms={uCloudCover:{value:.22}},hkFrameMeter={stage(){}};
 """+part+"""
 const gl=renderer.getContext(),elem=renderer.domElement;
 const mat74=new THREE.ShaderMaterial({
   uniforms:{tex:{value:null}},vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:'varying vec2 p; uniform sampler2D tex;void main(){gl_FragColor=vec4(texture2D(tex,p).rgb,1.);}'});
 const show=new THREE.Scene(),lens=new THREE.OrthographicCamera(-1,1,1,-1,.01,10);
 lens.position.z=1;show.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat74));
 const read=()=>{
   const stats=[];
   for(const [a,b] of [[1,0],[.5,1],[0,0]]){
    hkIBL(a,b);mat74.uniforms.tex.value=scene.environment;renderer.render(show,lens);
    const data=new Uint8Array(96*96*4);
    gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,data);
    let sum=0;for(let i=0;i<data.length;i+=4)sum+=data[i]+data[i+1]+data[i+2];
    stats.push(sum);
   }
   return stats
 };
 const before=read(),ext=gl.getExtension('WEBGL_lose_context');
 await new Promise((res,rej)=>{
   let timer=setTimeout(()=>rej(Error('restore timeout')),30000);
   elem.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>ext.restoreContext(),500)},{once:true});
   elem.addEventListener('webglcontextrestored',()=>{clearTimeout(timer);res()},{once:true});ext.loseContext()
 });
 return [before,read(),gl.isContextLost()]
 }""")
 print('Day, dusk, night channel sums before/after WebGL loss, context lost',result,'errors',errors)
 assert not errors and result[0]==result[1] and not result[2] and min(result[0])>0 and len(set(result[0]))==3
 b.close()

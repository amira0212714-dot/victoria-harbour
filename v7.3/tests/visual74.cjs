// Node 22+, Playwright. Serve only an isolated local copy, never player data.
// node tests/visual74.cjs <v7.3 directory> <result dir> [optional v7.3 overlay]
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const [src,dest,patch]=process.argv.slice(2);
const roots=[patch,src].filter(Boolean).map(s=>path.resolve(s,'game'));
const readTest=file=>fs.readFileSync([path.join(__dirname,file),path.resolve(src,'tests',file)].find(p=>fs.existsSync(p)),'utf8');
fs.mkdirSync(dest,{recursive:true});
const save=(name,o)=>fs.writeFileSync(path.join(dest,name+'.json'),JSON.stringify(o,null,1));
const plain=!!process.env.VH_PLAIN;
function instrument(text){
  // Reuse V7.4-13's own camera and weather fixture. No changes to preload.
  const fixture=readTest('capture74.py').split("'''window.lab=")[1].split('function tick(now) {')[0];
  return text.replace('function tick(now) {','window.lab='+fixture+
    'Object.assign(lab,{districts6,THREE,graphicsConfig});'+
    'function tick(now) { if(window.__hkReady && lab.hold && !lab.steps){requestAnimationFrame(tick);return;}')
   .replace('if (!bootCleared) {', "if(lab.hold && lab.steps>0 && --lab.steps===0)lab.data=renderer.domElement.toDataURL('image/jpeg',.95);\n if (!bootCleared) {");
}
const server=http.createServer((req,res)=>{
 const url=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
 const file=url==='/'?'index.html':url.slice(1);
 const p=roots.map(r=>path.resolve(r,file)).find((f,i)=>f.startsWith(roots[i]+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile());
 if(!p){res.writeHead(404);res.end();return}
 const mime=({html:'text/html',js:'text/javascript',json:'application/json',wasm:'application/wasm',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',woff:'font/woff'})[p.split('.').pop()]||'application/octet-stream';
 res.setHeader('Content-Type',mime);
 if(!plain&&file==='light/game.js')res.end(instrument(fs.readFileSync(p,'utf8')));
 else fs.createReadStream(p).pipe(res);
});
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.VH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
 headless:true,args:['--enable-webgl','--disable-background-timer-throttling','--js-flags=--max-old-space-size=5632']});
 const issues=[];
 try{
 const t=await browser.newPage({viewport:{width:960,height:576},deviceScaleFactor:1});
 const note=m=>{issues.push(m);console.log(m.slice(0,480))};
 t.on('console',m=>{if(m.type()==='error'||/fallback|District|preload|lost|GL_INVALID/i.test(m.text()))note(m.type()+' '+m.text().slice(0,2600))});
 t.on('response',r=>{if(r.status()>=400)note('HTTP '+r.status()+' '+r.url())});
 t.on('pageerror',e=>note(String(e.stack).slice(0,1400)));
 t.on('crash',()=>note('browser crash'));
 await t.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await t.addInitScript(()=>{
  localStorage.setItem('hk.harbour.p3.graphics.quality.v1','medium');
  localStorage.setItem('hk.harbour.p3.resolution.v1','1');
  performance.setResourceTimingBufferSize(5000);
  const stats=window.run74={tasks:[],marks:[],lost:0,raf:[]};
  function sample(t){
    if(stats.ready && t>stats.ready+5000)return;
    if(stats.ready && t>=stats.ready)stats.raf.push(t);
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  new PerformanceObserver(batch=>{for(const a of batch.getEntries())stats.tasks.push([a.startTime,a.duration])}).observe({type:'longtask',buffered:true});
  document.addEventListener('webglcontextlost',()=>stats.lost++,true);
  const obs=new MutationObserver(()=>{
    if(!stats.ready && window.__hkReady){stats.ready=performance.now();obs.disconnect()}
  });
  obs.observe(document,{attributes:true,childList:true,subtree:true});
 });
 const target=origin+'/?view=vh7tst';
 console.log(target,browser.version(),plain?'plain':'camera');
 await t.goto(target,{waitUntil:'domcontentloaded',timeout:260000});
 for(let i=0;i<150;i++){
   const s=await t.evaluate(()=>[!!window.__hkReady,performance.now(),document.querySelector('#bootScreen')?.innerText?.slice(-66),window.__district6?.error,window.__harbour7?.loaded,window.run74.lost]);
   if(i%4===0||s[0])console.log(s);
   if(s[0])break;
   if(i===149)throw Error('ready timeout');
   await t.waitForTimeout(2000);
 }
 await t.waitForTimeout(5000);
 const summary=await t.evaluate(plain=>{
   if(!plain)lab.hold=true;
   const g=(plain?document.querySelector('canvas[data-engine]'):lab.renderer.domElement)?.getContext('webgl2');
   return {ready:run74.ready,firstEnd:performance.now(),gpu:g?.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),quality:window.__hkQuality.current,preloaded:window.__hkRuntimeStats?.preloadTextures,status:window.__hkRuntimeStats?.preload74,stage:window.__district6?.preflight74,harbour:window.__harbour7,anchors:[window.__vh06,window.__boc06],street:window.__street6,errors:window.__district6?.extensionError}
 },plain);
 summary.browser=browser.version();console.log('entry',JSON.stringify(summary).slice(0,1100));save('entry',summary);
 async function report(){
  save('timing',await t.evaluate(()=>({...run74,end:performance.now(),resources:performance.getEntriesByType('resource').map(e=>[e.name.replace(location.origin,''),e.startTime,e.responseEnd,e.decodedBodySize])})));
 }
 await report();
 if(plain){await t.screenshot({path:path.join(dest,'entry.jpg')});return}
 for(const [key,file] of [['routes','route74.js'],['checks','live74.js'],['save','save74.js']]){
   try{save(key,await t.evaluate('(\n'+readTest(file)+'\n)()'))}
   catch(e){note('check failed '+key+' '+String(e))}
 }
 const frames=[];
 async function snap(name,time=600,w='clear'){
   const id=name+'-'+time+'-'+w;
   await t.evaluate(async args=>{
     run74.marks.push([args.join('-'),performance.now()]);
     lab.frames.brick=[60.23,2.44,1008.72,63.23,.78,1007.97,59];
     lab.frames.seam=[40,2.44,317,44,.72,320,59];
     lab.frames.core=[42,2.44,51,45,.78,50.25,59];
     await lab.aim(...args);
     lab.data=null;lab.steps=4;
   },[name,time,w]);
   await t.waitForFunction(()=>!!lab.data,null,{timeout:100000});
   const data=await t.evaluate(()=>({pic:lab.data,at:performance.now(),name:lab.last,frame:lab.frames[lab.last],pos:lab.camera.position.toArray(),day:lab.globals.uDaylight.value,cloud:lab.globals.uCloudCover.value,rain:lab.globals.uRainIntensity.value,minute:lab.hkGTA.clockMin,weather:lab.hkGTA.weather,canvas:[lab.renderer.domElement.width,lab.renderer.domElement.height],preset:lab.graphicsConfig.preset,lost:lab.renderer.getContext().isContextLost(),loaded:__harbour7.loaded,errors:__harbour7.errors,draw:lab.renderer.info.render.calls,triangles:lab.renderer.info.render.triangles}));
   const bytes=Buffer.from(data.pic.split(',')[1],'base64');delete data.pic;
   console.log(id,bytes.length,data.draw,data.lost);
   if(data.lost||bytes.length<6000||Object.keys(data.errors).length)throw Error('invalid '+id);
   fs.writeFileSync(path.join(dest,id+'.jpg'),bytes);frames.push({id,...data});save('frames',frames);
 }
 for(const k of ['vh7tst','core','seam','brick','streetjordan','closejordan','kcrWindows','streetwan','closesheung','bocGate'])await snap(k);
 for(const [time,w] of [[600,'cloudy'],[600,'rain'],[1065,'clear'],[1320,'clear']])await snap('bocGate',time,w);
 await snap('streetcauseway');await snap('vh7tst');
 await report();
 const ground=await t.evaluate(()=>{
   const slabs=window.__harbourGroundSlabs.filter(o=>o.userData.k3base).map(o=>{
     const g=o.geometry,a=g.attributes.position,v=new lab.THREE.Vector3(),m=o.material,points=[];
     o.updateWorldMatrix(true,false);
     for(let i=0;i<(g.index?.count??a.count);i++)points.push(v.fromBufferAttribute(a,g.index?g.index.getX(i):i).applyMatrix4(o.matrixWorld).toArray());
     return {name:o.name,material:m.name,finish:m.userData.pbrSpec?.id,rule:m.userData.bank74,wet:window.__aaaRoadShaderMats.includes(m),shadow:o.receiveShadow,offset:m.polygonOffsetFactor,visible:o.visible,points};
   });
   const points=Object.fromEntries(Object.entries(lab.frames).filter(([k])=>/^vh7|^street|^walk|^close/.test(k)).map(([k,[x,,z]])=>[k,[x,z,window.__hkRoadY(x,z)]]));
   const raised=[],leaves={},cabinets={};
   lab.scene.traverse(o=>{
     const m=o.material,g=o.geometry;if(!m||!g)return;
     if(m.userData?.bank74&&!o.userData.k3base){
       const a=g.attributes.position;
       raised.push({bank:m.userData.bank74,count:a.count/3,y:a.getY(0),wet:window.__aaaRoadShaderMats.includes(m),shadow:o.receiveShadow,
         map:!!m.map,normal:!!m.normalMap,matchingBase:window.__harbourGroundSlabs.some(s=>s.material===m)});
     }
     if(g.attributes?.flex7)leaves[o.name]=[g.attributes.flex7.count,!!o.customDepthMaterial];
     if(g.attributes?.aperture7)cabinets[o.name]=g.attributes.aperture7.count;
   });
   return {slabs,points,district:window.__district6,harbour:window.__harbour7,raised,leaves,cabinets};
 });
 save('ground',ground);
 console.log('decks',ground.slabs.map(o=>[o.name,o.material,o.points.length,o.rule]));
 }finally{save('issues',issues);await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());

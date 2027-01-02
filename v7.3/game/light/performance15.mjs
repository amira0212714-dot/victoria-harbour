// Real frame timestamps from the normal gameplay render loop. No synthetic
// simulation ticks, forced quality level, alternate renderer or URL benchmark.
const stages=[
 {id:'stationary',name:'靜止觀察',ms:6000},
 {id:'yaw',name:'360° 水平轉視角',ms:12000},
 {id:'reverse',name:'橫移與反向轉視角',ms:8000}
];
const total=stages.reduce((n,s)=>n+s.ms,0),round=n=>Number.isFinite(n)?Math.round(n*100)/100:null;
const sorted=a=>[...a].sort((x,y)=>x-y);
export function summarize15(samples){
 const d=sorted(samples.map(s=>s.ms)),n=d.length;
 if(!n)return {frames:0,avgFps:null,p50Ms:null,p95Ms:null,p99Ms:null,onePctLowFps:null,meanDrawCalls:null};
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,quant=p=>d[Math.max(0,Math.ceil(n*p)-1)],worst=d.slice(-Math.max(1,Math.ceil(n*.01)));
 const numbers=k=>samples.map(s=>s[k]).filter(x=>Number.isFinite(x));
 const calls=numbers('calls'),tris=numbers('triangles'),cpu=numbers('cpuMs');
 return {frames:n,durationMs:round(d.reduce((x,y)=>x+y,0)),avgFps:round(1000/mean(d)),p50Ms:round(quant(.5)),p95Ms:round(quant(.95)),p99Ms:round(quant(.99)),onePctLowFps:round(1000/mean(worst)),meanDrawCalls:calls.length?round(mean(calls)):null,maxDrawCalls:calls.length?Math.max(...calls):null,meanTriangles:tris.length?Math.round(mean(tris)):null,cpuFrameMs:cpu.length?round(mean(cpu)):null,framesOver33ms:d.filter(x=>x>1000/30).length,framesOver16ms:d.filter(x=>x>1000/60).length};
}
export function scenario15(ms){
 let offset=0;
 for(const s of stages){
  const t=ms-offset;
  if(t<s.ms){
   const angle=s.id==='stationary'?0:s.id==='yaw'?-(t/s.ms)*Math.PI*2:(t/s.ms)*Math.PI*2;
   return {id:s.id,name:s.name,angle,elapsed:t,shift:s.id==='reverse'?1.5*Math.sin(t/s.ms*Math.PI*2):0};
  }
  offset+=s.ms;
 }
 return null;
}
export function createPerformance15({renderer,camera,meta,changed,finished,safeShift=()=>false,now=()=>performance.now()}){
 let job=null,lastReport=null,resetInfo=null,preRender=null,previous=null;
 const counts=()=>({...renderer.info.render});
 function begin(){
  if(job)return false;
  const metadata=meta();
  job={started:null,metadata,startedAt:new Date().toISOString(),initial:now(),samples:[],last:null,lastStage:null,timing:null,sizeChanges:0,shiftFrames:0,blockedShifts:0,maxShift:0,views:new Set(),sizes:new Set()};
  previous=null;changed?.({active:true,stage:'準備中',percent:0});return true;
 }
 function publish(reason){
  if(!job)return;const j=job;
  restore();
  job=null;previous=null;resetInfo=null;preRender=null;
  const groups=stages.map(({id,name})=>({id,name,...summarize15(j.samples.filter(s=>s.phase===id))}));
  const finishMeta=meta(),a=j.metadata.position,b=finishMeta.position;
  const drift=a?.length===3&&b?.length===3?Math.hypot(...a.map((p,i)=>p-b[i])):null;
  if(reason==='completed'&&drift!==null&&drift>.5)reason='player-position-changed';
  lastReport={version:'INT15',complete:reason==='completed'&&groups.every(g=>g.frames>=2),reason,startedAt:j.startedAt,device:j.metadata,finalDevice:finishMeta,playerDriftM:round(drift??NaN),wallMs:round(j.last===null?now()-j.initial:j.last-j.started),resolutionChanges:j.sizeChanges,pixelSizes:[...j.sizes],cameraShiftFrames:j.shiftFrames,obstacleLimitedFrames:j.blockedShifts,maxCameraShiftM:round(j.maxShift),uniqueViewHeadings:j.views.size,all:summarize15(j.samples),stages:groups,notes:['平均 FPS = 1000 / 平均真實更新幀間隔。1% low = 最慢 1% 幀的平均幀間隔所對應 FPS。','draw calls 包含同一個遊戲畫面的所有渲染 pass，非僅最後一個 pass。CPU ms 為正常遊戲更新與主執行緒畫面提交耗時，不是 GPU 執行耗時。','在當前戶外位置進行靜止、360° 轉鏡及 ±1.5m 橫向觀察。未自動移動主角／載具，未改存檔。場景本身會如平常運行。','未改動畫質。若自適應畫質／分辨率發生變化，報告會標示。']};
  changed?.({active:false,report:lastReport});finished?.(lastReport);return lastReport;
 }
 function restore(){
  if(preRender){
   camera.position.copy(preRender.pos);camera.quaternion.copy(preRender.q);camera.updateMatrixWorld(true);preRender=null;
  }
  if(resetInfo!==null){
   renderer.info.autoReset=resetInfo;resetInfo=null;
  }
 }
 // Call immediately before normal scene rendering (including camera-dependent
 // culling), after gameplay updates position. End in a finally after rendering.
 function before(ts,frameStart=now()){
  if(!job)return false;
  if(!Number.isFinite(ts))return false;
  if(job.started===null)job.started=ts;
  const elapsed=ts-job.started,s=scenario15(elapsed);
  if(!s){if(job.timing&&job.last!==null&&ts>job.last){job.samples.push({phase:job.lastStage,ms:ts-job.last,...job.timing});job.last=ts}publish('completed');return false;}
  const size=renderer.domElement.width+'×'+renderer.domElement.height;
  job.sizes.add(size);
  if(previous!==null&&previous!==size)job.sizeChanges++;
  previous=size;
  if(job.last!==null&&ts>job.last){
   // Associate the interval with the previous successfully rendered frame.
   const last=job.timing;
   if(last)job.samples.push({phase:job.lastStage,ms:ts-job.last,calls:last.calls,triangles:last.triangles,cpuMs:last.cpuMs});
  }
  job.last=ts;job.lastStage=s.id;job.timing=null;
  const angle=s.angle;
  job.views.add((Math.round(angle/(Math.PI/4))+8)%8);
  resetInfo=renderer.info.autoReset;
  renderer.info.autoReset=false;
  preRender={q:camera.quaternion.clone(),pos:camera.position.clone(),start:frameStart,size};
  // Premultiply with world-up yaw, preserving the actual player's pitch.
  // Three Euler-based updates next frame continue from the original camera.
  if(s.shift){
   const q=preRender.q,x=1-2*(q.y*q.y+q.z*q.z),z=2*(q.x*q.z-q.y*q.w),norm=Math.hypot(x,z)||1;
   const dx=s.shift*x/norm,dz=s.shift*z/norm;
   // Sample the actual collision map between endpoints (not just the target).
   let scale=0;const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.2));
   for(let i=1;i<=steps;i++){
    const f=i/steps;
    if(!safeShift(preRender.pos.x+dx*f,preRender.pos.y,preRender.pos.z+dz*f))break;
    scale=f;
   }
   camera.position.x+=dx*scale;camera.position.z+=dz*scale;
   if(scale>0){job.shiftFrames++;job.maxShift=Math.max(job.maxShift,Math.hypot(dx,dz)*scale);}
   if(scale<1)job.blockedShifts++;
  }
  if(angle!==0){
   const q=camera.quaternion.clone().set(0,Math.sin(angle*.5),0,Math.cos(angle*.5));
   camera.quaternion.premultiply(q);camera.updateMatrixWorld(true);
  }
  if(elapsed-(job.changedAt??-1000)>240){job.changedAt=elapsed;changed?.({active:true,stage:s.name,percent:Math.min(99,Math.floor(elapsed/total*100))});}
  return true;
 }
 function after(ok=true){
  if(!job||!preRender)return;
  if(ok){const m=counts();job.timing={calls:m.calls,triangles:m.triangles,cpuMs:now()-preRender.start}}
  restore();if(!ok)publish('render-error');
 }
 return {begin,before,after,abort:(s='cancelled')=>publish(s),get active(){return !!job},get report(){return lastReport}};
}

export function performancePanel15({benchmark,canStart,startPlay,finishPlay,note}){
 const anchor=document.querySelector('[data-perf-benchmark15]');if(!anchor)return;
 const el=(tag,t,p,style)=>{const n=document.createElement(tag);n.textContent=t;if(style)n.style.cssText=style;p.append(n);return n};
 el('strong','實機效能驗證',anchor);
 el('p','26 秒：靜止、360° 轉鏡、橫移及反向轉鏡。採集真實遊戲渲染的幀間隔、繪製次數與當前畫質；不會傳送到網路。',anchor);
 const start=el('button','開始完整幀率測試　26 秒',anchor);start.type='button';start.className='action32';
 const anchorSummary=el('p','尚未測試。先前的 F8 仍可進行詳細 GPU／渲染管線診斷。',anchor);
 let overlay=null,status=null,rows=null,actions=null,copy=null,download=null,report=null;
 function close(){overlay?.remove();overlay=status=rows=actions=copy=download=null;}
 function show(){
  close();
  overlay=el('section','',document.body,'position:fixed;z-index:2147483000;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);width:min(460px,calc(100vw - 24px));max-height:80vh;overflow:auto;padding:14px 18px;border:1px solid #73989788;border-radius:12px;background:#101d24ed;color:#ebf2ef;box-sizing:border-box;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 40px #0008');
  overlay.id='vhPerfReport15';overlay.setAttribute('aria-label','效能實機測試');
  for(const type of ['click','pointerdown','pointerup','touchstart','touchend','wheel'])overlay.addEventListener(type,e=>e.stopPropagation());
  status=el('strong','準備開始',overlay);status.setAttribute('aria-live','polite');
  rows=el('div','',overlay);
  actions=el('div','',overlay,'display:flex;gap:8px;flex-wrap:wrap;margin-top:9px');
  const cancel=el('button','取消測試',actions);cancel.type='button';
  cancel.addEventListener('click',()=>{if(benchmark.active){benchmark.abort('cancelled');}else close()});
  overlay.cancel=cancel;
  copy=el('button','複製完整 JSON',actions);copy.hidden=true;copy.type='button';
  copy.addEventListener('click',async()=>{
   if(!report)return;
   try{await navigator.clipboard.writeText(JSON.stringify(report,null,2));copy.textContent='已複製'}catch{copy.textContent='無法複製，請下載'}
  });
  download=el('button','下載完整報告',actions);download.type='button';download.hidden=true;
  download.addEventListener('click',()=>{
   if(!report)return;
   const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');
   a.href=url;a.download='Victoria-Harbour-INT15-benchmark-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
  for(const b of actions.children)b.style.cssText='padding:7px 10px;border:1px solid #8aaead66;border-radius:6px;color:#eaf4f4;background:#284040;cursor:pointer;font:inherit';
 }
 function change(update){
  if(update.active){
   if(!overlay)show();
   status.textContent=update.stage+'　'+update.percent+'%';
   rows.textContent='請保持本頁前景並勿操作。正在測量正常遊戲畫面。Esc 可中止。';
   return;
  }
  report=update.report;if(!report)return;
  if(!overlay)show();
  status.textContent=report.complete?'效能測試完成':'測試中止／樣本不足（'+report.reason+'）';
  rows.replaceChildren();
  const a=report.all;
  const value=n=>n==null?'—':n;
  anchorSummary.textContent=report.complete?'上次：'+value(a.avgFps)+' FPS · P95 '+value(a.p95Ms)+' ms':'上次未完成';
  el('p','平均 '+value(a.avgFps)+' FPS　1% low '+value(a.onePctLowFps)+' FPS　P95 '+value(a.p95Ms)+' ms　'+a.frames+' 幀',rows);
  for(const s of report.stages)el('p',s.name+'：'+value(s.avgFps)+' FPS · P99 '+value(s.p99Ms)+' ms · '+value(s.meanDrawCalls)+' draw calls/幀',rows);
  el('p','橫移 '+value(report.maxCameraShiftM)+' m；碰撞限制 '+report.obstacleLimitedFrames+' 幀。',rows);
  el('p',report.resolutionChanges?'自適應解析度曾改變 '+report.resolutionChanges+' 次，請比較報告設定。':'取樣期間解析度未變。',rows);
  copy.hidden=download.hidden=false;overlay.cancel.textContent='關閉';finishPlay?.(report);
 }
 start.addEventListener('click',()=>{
  const why=canStart?.();if(why){anchorSummary.textContent=why;note?.(why);return}
  startPlay?.();
  if(benchmark.begin())start.textContent='再次完整測試　26 秒';
 });
 // Abort on user intervention, lost visibility or a lost GL context. Consume
 // the input which interrupted automatic camera motion; never forward it to the
 // game (including accidental fire/teleport/vehicle or gameplay actions).
 const cancelInput=e=>{
  if(!benchmark.active||(overlay?.contains(e.target)&&!(e.type==='keydown'&&e.key==='Escape')))return;
  e.preventDefault();e.stopImmediatePropagation();benchmark.abort('player-input');
 };
 for(const type of ['keydown','pointerdown','touchstart','wheel'])window.addEventListener(type,cancelInput,{capture:true,passive:false});
 window.addEventListener('blur',()=>benchmark.active&&benchmark.abort('focus-lost'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&benchmark.active)benchmark.abort('hidden-tab')});
 window.addEventListener('pagehide',()=>benchmark.active&&benchmark.abort('page-closed'));
 return {change};
}

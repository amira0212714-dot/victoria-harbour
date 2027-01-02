/* Independent of WebGL: keyboard, start, local settings and the title plate
   work before the city module arrives. The renderer alone admits a player. */
(() => {
 'use strict';
 const W=window,D=document,$=s=>D.getElementById(s),root=$('bootScreen');
 if(!root)return;
 const body=D.body,start=$('launchStart11'),q=$('launchQuality11'),r=$('launchPixels11'),
       panel=$('launchPanel11'),sub=$('bootSub'),pct=$('bootPct'),ring=$('bootRing'),
       label=$('launchStage11'),status=$('launchStatus11'),fill=$('bootFill'),params=new URLSearchParams(location.search);
 const bypass=['view','test','inspect','before','check'].some(key=>params.has(key));
 const qualityKey='hk.harbour.p3.graphics.quality.v1',pixelKey='hk.harbour.p3.resolution.v1';
 const qualityValues=['low','medium','high','ultra'],pixelValues=['auto','1','1.25','1.5','1.75','native'];
 let active=true,failed=false,ready=false,rendered=false,maxProgress=0,origin=null,pendingQ=null,pendingR=null,lastProgress=Date.now();
 // Local identity: the source is ONE sharp photographic plate. Showing the
 // interface never requests a city asset or creates a canvas.
 const plate=root.querySelector('.shore13'),nav=$('launchActions11'),arrival=$('arrival13');
 const rm=()=>W.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 let preview=null,panelExit=null;
 const artReady=()=>{root.dataset.art='ready'};
 if(plate?.decode)plate.decode().then(artReady,artReady);else artReady();
 function disposeMap(){preview?.dispose();preview=null}
 // The preview has its own small city-geometry import, strictly behind Start.
 // The launch job may fetch engine/module BYTES in parallel, but evaluating
 // the heavy main game is gated on first overview paint (timeout is nonfatal).
 async function mountOverview(){
  if(!arrival)return;
  let guard;
  const paint=async()=>{
    const module=await import('/light/arrival-overview13.mjs');
    if(!active||failed||rendered)return;
    preview=module.mountArrivalOverview(arrival,{reducedMotion:rm()});
    preview.progress(maxProgress);
    const painted=await preview.firstPaint;if(painted===true)marks.first=clock();
    if(active&&!failed&&!rendered&&typeof W.requestAnimationFrame==='function')await new Promise(resolve=>W.requestAnimationFrame(()=>W.requestAnimationFrame(resolve)));
  };
  try{await Promise.race([paint(),new Promise(resolve=>{guard=setTimeout(resolve,2300)})])}catch{/* Optional overview cannot deadlock game boot. */}
  if(guard)clearTimeout(guard);
 }
 for(const [id,key] of [['launchStart11','play'],['launchGraphicsBtn11','graphics'],['launchControlsBtn11','controls']]){
  const n=$(id);for(const evt of ['pointerenter','focus'])n.addEventListener(evt,()=>{nav.dataset.selection=key});
 }
 // Lightweight, local-only report. No polling or telemetry. It is visible only
 // from Pause > Graphics after input is enabled; times are never estimated.
 const clock=()=>W.performance?.now?.()??Date.now(),marks={click:null,first:null,live:null,ready:null,entered:null};
 const lastKey='vh.harbour.int13.last-load-ms',previous=(()=>{try{const x=W.sessionStorage?.getItem(lastKey);return x==null?null:Number(x)}catch{return null}})();
 const fmt=n=>Number.isFinite(n)?(n/1000).toFixed(n<10000?2:1)+' 秒':'未量得',num=n=>Number.isFinite(n)?String(n):'—';
 const mib=n=>Number.isFinite(n)?(n/1048576).toFixed(2)+' MiB':'—',delay=(end,start)=>Number.isFinite(end)&&Number.isFinite(start)&&end>=start?end-start:null;
 function makeReport13(){
  const t=W.__hkArrivalTimings12||{},p=W.__hkArrivalSummary13?.()||{},m=W.__vhMipStats13,v=W.__vhStreetCacheStats,perf=W.performance;
  const total=delay(t.stamps?.entered??marks.entered,marks.click),start=bypass?'診斷啟動':'按下開始';
  const out=['維港風雲｜本次載入報告 INT-14',start+' → 可操作：'+fmt(total),'同一分頁上一回：'+fmt(previous),start+' → 白模首幀：'+fmt(delay(marks.first,marks.click)),
   start+' → 首次實景：'+fmt(delay(marks.live,marks.click)),'全部必要素材驗證完成：'+fmt(delay(t.stamps?.assetsVerified,marks.click)),'八方向暖機完成：'+fmt(delay(marks.ready,marks.click))];
  // Keep the entire monotonic checkpoint chain: unlike the former top-three
  // list this exposes time spent between verified assets and the first real frame.
  const stampNames={moduleAt:'遊戲模組開始執行',systemsStart:'開始遊戲系統',systemsReady:'遊戲系統就緒',assetsVerified:'素材驗證完成',rendererReady:'渲染器設定完成',initialShaderPreparationDone:'初始著色準備完成',gpuWarmStart:'開始 GPU 暖機',gpuWarmDone:'GPU 暖機完成',firstFrameJsDone:'首幀 CPU 更新完成',firstFrameReflectionDone:'首幀反射完成',firstFrameDrawDone:'首幀主畫面與後製完成',firstPlayableGpuDone:'可操作畫面 GPU 確認完成',aerialVisible:'實景首次顯示',approach:'鏡頭過渡開始',entered:'可操作'};
  const origin=marks.click;
  const stamps=Object.entries({...t.stamps,moduleAt:t.moduleAt,uiFirst:marks.first,uiLive:marks.live,uiReady:marks.ready,uiEntered:marks.entered})
    .filter(([k,v])=>delay(v,origin)!==null).sort((a,b)=>a[1]-b[1]);
  const names={...stampNames,uiFirst:'白模首幀',uiLive:'畫面首次實景',uiReady:'暖機就緒',uiEntered:'介面解除'};
  if(stamps.length){
   out.push('── 啟動時間軸（自開始起；括號＝與上一時間點間隔）──');
   let last=origin;for(const [k,v] of stamps){out.push((names[k]||k)+'：'+fmt(delay(v,origin))+'（+'+fmt(delay(v,last))+'）');last=v;}
  }
  const slow=Array.isArray(p.slowest)?p.slowest.filter(x=>Array.isArray(x)&&Number.isFinite(x[1])).slice(0,3):[];
  if(slow.length)out.push('最慢階段：'+slow.map(([k,n])=>String(k)+' '+fmt(n)).join('；'));
  const detail=[...(W.__hkBootTiming13?.segments||[]),...(t.stages||[])].filter(x=>x?.name&&Number.isFinite(x.ms));
  if(detail.length){
   out.push('── 實測各工序（並行工序可能重疊）──');
   for(const x of detail)out.push(x.name+'：'+fmt(x.ms));
  }
  if(t.gpu&&Object.keys(t.gpu).length){
   const gpu=t.gpu;out.push('GPU 工作量：'+Object.entries(gpu).filter(([,v])=>Number.isFinite(v)||typeof v==='boolean').map(([k,v])=>k+'='+v).join('；'));
   if(Array.isArray(gpu.compilePeers))gpu.compilePeers.forEach((d,i)=>out.push('編譯遍歷 '+(i+1)+'：'+num(d.scanned)+' 個物件／'+num(d.representatives)+' 個代表'));
   if(gpu.firstFrame)out.push('實景首幀（CPU 提交耗時）：'+Object.entries(gpu.firstFrame).map(([k,v])=>k+'='+ (k.endsWith('Ms')?fmt(v):num(v))).join('；'));
   if(Array.isArray(gpu.drawStats))for(const d of gpu.drawStats)out.push('暖機 '+d.label+'：提交 '+fmt(d.submitMs)+'；draw calls '+num(d.calls)+'；三角形 '+num(d.triangles)+'；程式 '+num(d.programs));
  }
  if(Number.isFinite(p.diskRecipeHits))out.push('材質配方：磁碟命中 '+num(p.diskRecipeHits)+'／本次生成 '+num(p.generatedRecipes)+'／後備 '+num(p.fallbackRecipes),'材質讀取／製作累計：'+fmt(p.materialReadMs)+'／'+fmt(p.materialBakeMs));
  if(m)out.push('貼圖層級：磁碟命中 '+num(m.hits)+'／讀取原圖 '+num(m.sourceLoads)+'；命中資料 '+mib(m.hitBytes));
  if(v&&Number.isFinite(v.cityRequests))out.push('街區資產：命中 '+num(v.cityHits)+'／新下載 '+num(v.cityDownloads)+'；命中 '+mib(v.cityHitBytes)+'／下載 '+mib(v.cityDownloadedBytes));
  const paths=['/assets/engine.js','/light/game.js','/vh-media.js'];
  const rows=(perf?.getEntriesByType?.('resource')||[]).filter(x=>{try{const u=new URL(x.name,location.href);return u.origin===new URL(location.href).origin&&paths.includes(u.pathname)}catch{return false}});
  if(rows.length&&rows.every(x=>Number.isFinite(x.transferSize)))out.push('核心程式網路傳輸：'+mib(rows.reduce((a,e)=>a+e.transferSize,0))+'（不含街景素材）');
  out.push('階段與累計耗時可能重疊，不可相加。「未量得」不等於零；命中只表示該類資產有重用。');return out.join('\n');
 }
 const reportBtn=$('vhLoadReportBtn13'),reportPanel=$('vhLoadReport13'),reportText=$('vhLoadText13'),copyReport=$('vhCopyLoad13'),copyNote=$('vhLoadCopyStatus13');
 if(reportBtn&&reportPanel&&reportText&&copyReport&&copyNote){
  reportBtn.addEventListener('click',()=>{
   const open=reportPanel.hidden;reportPanel.hidden=!open;reportBtn.setAttribute('aria-expanded',String(open));
   if(open){reportText.value=makeReport13();copyNote.textContent='';}
  });
  copyReport.addEventListener('click',async()=>{
   try{if(!W.navigator?.clipboard?.writeText)throw Error();await W.navigator.clipboard.writeText(reportText.value);copyNote.textContent='已複製';}
   catch{reportText.focus({preventScroll:true});reportText.select();reportText.setSelectionRange?.(0,reportText.value.length);copyNote.textContent='已選取，可按 Ctrl+C／⌘C，或長按複製。';}
  });
 }
 // Native inert shields every present and subsequently mounted HUD control,
 // not only visible buttons. Restore only the flags this title itself owned.
 const blocked=new Set();
 const shield=node=>{if(node?.nodeType===1&&node!==root&&!node.inert&&!['SCRIPT','STYLE','LINK','NOSCRIPT'].includes(node.tagName)){node.inert=true;blocked.add(node)}};
 for(const node of body.children)shield(node);
 const bodyWatch=new MutationObserver(records=>{if(active)for(const rec of records)for(const n of rec.addedNodes)shield(n)});
 bodyWatch.observe(body,{childList:true});
 const focus=n=>n?.focus({preventScroll:true}),nodes=()=>Array.from((root.hasAttribute('data-panel')?panel:root).querySelectorAll('button:not([disabled]),a[href],select')).filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[inert]'));
 const read=(k)=>{try{return localStorage.getItem(k)}catch{return null}},write=(k,v)=>{try{localStorage.setItem(k,v);return true}catch{return false}};
 function syncSettings(){
  const currentQ=pendingQ||W.__hkQuality?.current||read(qualityKey);
  q.value=qualityValues.includes(currentQ)?currentQ:'';
  r.value=pendingR||W.__hkResolution?.current||read(pixelKey)||'auto';
  if(!pixelValues.includes(r.value))r.value='auto';
 }
 function applyPending(){
  if(pendingQ&&W.__hkQuality){if(W.__hkQuality.current!==pendingQ)W.__hkQuality.set(pendingQ,false);pendingQ=null}
  if(pendingR&&W.__hkResolution){if(W.__hkResolution.current!==pendingR)W.__hkResolution.set(pendingR,false);pendingR=null}
  syncSettings();
 }
 function setChoice(type,choice){
  const quality=type==='quality',valid=quality?qualityValues:pixelValues;
  if(!valid.includes(choice))return;
  const k=quality?qualityKey:pixelKey;write(k,choice);
  if(quality)pendingQ=choice;else pendingR=choice;
  // During the renderer's asynchronous warm sweep don't mutate its FBO sizes.
  // Cold init reads the same keys. If init already ran, apply exactly once at ready.
  if(ready)applyPending();else syncSettings();
  $('launchSettingsNote11').textContent=ready?'已套用至遊戲。':'已選擇；場景準備完成時套用。';
 }
 q.addEventListener('change',()=>setChoice('quality',q.value));r.addEventListener('change',()=>setChoice('pixels',r.value));
 function closePanel(refocus=true){
  if(!root.hasAttribute('data-panel'))return;
  panelExit?.cancel();panelExit=null;panel.inert=true;delete root.dataset.panel;nav.inert=false;
  if(refocus&&!rm()&&typeof panel.animate==='function'){
    const end=panelExit=panel.animate([{opacity:1,translate:'0'},{opacity:0,translate:'18px 0'}],{duration:175,easing:'ease-out',fill:'both'});
    end.finished.then(()=>{if(panelExit===end){panel.hidden=true;end.cancel();panelExit=null}},()=>{});
  }else panel.hidden=true;
  if(origin)origin.setAttribute('aria-expanded','false');if(refocus)focus(origin||start);origin=null;
 }
 function openPanel(which,trigger){
  if(!active||failed||W.__vhTitleEnterRequested)return;
  panelExit?.cancel();panelExit=null;panel.inert=false;origin=trigger;root.dataset.panel=which;panel.hidden=false;trigger.setAttribute('aria-expanded','true');
  $('launchActions11').inert=true;$('launchGraphics11').hidden=which!=='graphics';$('launchControls11').hidden=which!=='controls';
  $('launchPanelCode11').textContent=which==='graphics'?'GRAPHICS':'CONTROLS';
  if(which==='graphics')syncSettings();
  focus($('launchBack11'));
 }
 $('launchGraphicsBtn11').addEventListener('click',e=>openPanel('graphics',e.currentTarget));
 $('launchControlsBtn11').addEventListener('click',e=>openPanel('controls',e.currentTarget));
 $('launchBack11').addEventListener('click',()=>closePanel());
 function arrivalLabel(){return W.__hkArrival74?.source==='star-ferry'?'尖沙咀　／　天星碼頭':'進入街景'}
 function setWaiting(){
  if(marks.click===null)marks.click=clock();closePanel(false);root.dataset.phase='waiting';$('launchActions11').inert=true;
  label.textContent=ready?arrivalLabel():'進入維港';focus(status);
 }
 W.__vhTitleEnterRequested=bypass;
 W.__vhTitleRequestEnter=()=>{
  if(!active||failed||W.__vhTitleEnterRequested)return false;
  W.__vhTitleEnterRequested=true;setWaiting();beginLoad();return true;
 };
 start.addEventListener('click',W.__vhTitleRequestEnter);
 W.__vhTitleSceneReady=()=>{
  if(!active||failed||ready||!W.__vhTitleEnterRequested)return;
  ready=true;marks.ready=clock();root.dataset.ready='yes';applyPending();
  maxProgress=100;preview?.progress(100);pct.textContent='100%';ring.setAttribute('aria-valuenow','100');fill.style.transform='scaleX(1)';label.textContent=W.__vhTitleEnterRequested?arrivalLabel():'街景就緒';sub.textContent='準備完成';
 };
 W.__vhTitleCameraVisible=()=>{if(active&&!failed&&!rendered&&W.__vhTitleEnterRequested){rendered=true;marks.live=clock();root.classList.add('live11');preview?.reveal()}};
 function entered(){
  if(!active||(!bypass&&(!W.__vhTitleEnterRequested||!ready))||failed)return;
  active=false;marks.entered=clock();try{const ms=delay(W.__hkArrivalTimings12?.stamps?.entered??marks.entered,marks.click);if(ms!==null&&!bypass)W.sessionStorage?.setItem(lastKey,String(Math.round(ms)))}catch{}disposeMap();root.classList.add('hidden');root.inert=true;root.setAttribute('aria-hidden','true');delete body.dataset.vhLaunch;observer.disconnect();bodyWatch.disconnect();for(const n of blocked)n.inert=false;blocked.clear();
  if(root.contains(D.activeElement))D.activeElement.blur();
 }
 W.__vhTitleEntered=entered;
 function fail(message,graphics){
  if(!active||failed)return;failed=true;disposeMap();label.textContent='未能進入維港';W.__hkBootFailed=true;root.classList.remove('live11');closePanel(false);
  root.dataset.phase='failed';delete root.dataset.ready;$('launchActions11').inert=true;ring.hidden=true;pct.hidden=true;
  if(message){sub.replaceChildren(D.createTextNode(message),D.createElement('br'));if(graphics){const a=D.createElement('a');a.href='/p3/source.html';a.textContent='查看街區與資料來源';sub.append(a,D.createTextNode('　'));}const b=D.createElement('button');b.type='button';b.textContent='重新載入';b.onclick=()=>location.reload();sub.append(b);}
  sub.setAttribute('role','alert');focus(sub.querySelector('button,a')||status);
 }
 W.__cinemaReady=false;W.__hkFirstFrameRendered=false;W.__hkBootStage='等待開始遊戲';
 W.__hkBootProgress=(p,msg)=>{
  if(!active||failed||ready||!W.__vhTitleEnterRequested)return;lastProgress=Date.now();
  if(Number.isFinite(+p)){maxProgress=Math.max(maxProgress,Math.min(99,Math.round(+p)));preview?.progress(maxProgress);pct.textContent=maxProgress+'%';fill.style.transform='scaleX('+maxProgress/100+')';ring.setAttribute('aria-valuenow',String(maxProgress));}
  if(msg&&sub.textContent!==msg)sub.textContent=msg;
 };
 W.__setHKBootStage=msg=>{W.__hkBootStage=msg;W.__hkBootProgress(msg.charAt(0)==='2'?25:msg.charAt(0)==='3'?45:15,msg)};
 const observer=new MutationObserver(()=>{
  if(!active)return;
  if(W.__hkBootFailed&&!failed)fail('',false); // Original failure renderer owns its reason/retry button.
  if(bypass&&root.classList.contains('hidden'))entered();
 });
 observer.observe(sub,{childList:true,subtree:true});observer.observe(root,{attributeFilter:['class']});
 W.addEventListener('error',ev=>{
  if(!active||failed||W.__hkBootFailed)return;
  if(ev.target!==W&&ev.target?.tagName!=='SCRIPT')return;
  const message=String(ev.message||'遊戲模組未能載入');
  if(/creating WebGL context|WebGL.*not supported/i.test(message)){W.__p2NoGraphics=true;fail('這個瀏覽器無法啟動 WebGL 2。請用支援 WebGL 2 的瀏覽器開啟。',true)}
  else if(ev.target?.tagName==='SCRIPT'&&['/assets/engine.js','/light/game.js','/vh-media.js'].some(path=>new URL(ev.target.src,location.href).pathname.endsWith(path)))fail('無法下載必要遊戲模組。請檢查連線後重試。',false);
  // An optional asset may fail and recover internally. Never convert a generic
  // window error or unhandled network rejection into permanent failed state.
 },true);
 function checkSlow(){
  if(!active||failed||ready)return;
  if(Date.now()-lastProgress>24000&&!sub.querySelector('button')){
   const b=D.createElement('button');b.type='button';b.textContent='重新載入';b.onclick=()=>location.reload();
   sub.append(D.createElement('br'),D.createTextNode('若長時間沒有變化，可選擇'),b);
  }
  setTimeout(checkSlow,12000);
 }
 // After consent only: install the media resolver and load classic engine
 // before evaluating the city module (which expects the engine global).
 let loading=false;
 function script(src,type){return new Promise((resolve,reject)=>{
    const el=D.createElement('script');if(type)el.type=type;el.onload=resolve;el.onerror=()=>reject(new Error(src));el.src=src;D.head.appendChild(el);
 });}
 async function beginLoad(){
   if(loading||!W.__vhTitleEnterRequested||!active||failed)return;loading=true;lastProgress=Date.now();
   sub.textContent='正在開啟遊戲引擎';W.__hkBootStage=sub.textContent;
   setTimeout(checkSlow,25000);
   try{
     const overview=mountOverview(),media=script('/vh-media.js'),engine=script('/assets/engine.js');
     // Fetch the 11 MB module while the independent overview paints, never before consent.
     // Modulepreload and the later module share URL, CORS/credentials and module map.
     const hint=D.createElement('link');hint.rel='modulepreload';
     if(hint.relList?.supports?.('modulepreload')){hint.href='/light/game.js';D.head.appendChild(hint)}
     await Promise.all([media,engine,overview]);
     if(!failed){W.__hkBootProgress(5,'正在讀取街景程式');await script('/light/game.js','module');}
   }catch(e){fail('無法下載必要遊戲模組。請檢查連線後重試。',false)}
 }
 function navKey(e){
  if(!active||e.ctrlKey||e.metaKey||e.altKey||/^F\d+$/.test(e.code))return;
  const t=D.activeElement,targetIn=root.contains(t),list=nodes();
  e.stopImmediatePropagation();
  if(e.type==='keyup')return;
  if(e.key==='Tab'){
   if(!list.length){e.preventDefault();return}
   const i=list.indexOf(t),forward=!e.shiftKey;
   if(i<0||(forward&&i===list.length-1)||(!forward&&i===0)){e.preventDefault();focus(forward?list[0]:list[list.length-1])}
   return;
  }
  if(e.key==='Escape'&&root.hasAttribute('data-panel')){e.preventDefault();closePanel();return}
  if(t?.tagName==='SELECT'&&targetIn)return;
  if(!targetIn){
   if(!e.repeat&&e.key==='Enter'&&!bypass&&!failed&&!root.hasAttribute('data-panel')){e.preventDefault();W.__vhTitleRequestEnter();return}
   if(list.length)focus(list[0]);e.preventDefault();return;
  }
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&list.length){
   e.preventDefault();const choices=nav.contains(t)?[start,$('launchGraphicsBtn11'),$('launchControlsBtn11')]:list;
   const i=choices.indexOf(t);focus(choices[(Math.max(i,0)+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1)+choices.length)%choices.length]);return;
  }
  if(e.key==='Enter'||e.key===' '){if(e.repeat)e.preventDefault();return}
  e.preventDefault();
 }
 W.addEventListener('keydown',navKey,true);W.addEventListener('keyup',navKey,true);
 // Stop title input at the overlay rather than allowing document/game listeners
 // to interpret a click on the menu as a shot, look delta, or camera zoom.
 for(const e of ['click','dblclick','pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','touchstart','touchend','touchmove','wheel','contextmenu'])root.addEventListener(e,v=>v.stopPropagation(),{passive:true});
 if(bypass){setWaiting();beginLoad()}else focus(start);
})();

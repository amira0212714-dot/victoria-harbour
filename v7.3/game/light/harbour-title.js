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
 // Native inert shields every present and subsequently mounted HUD control,
 // not only visible buttons. Restore only the flags this title itself owned.
 const blocked=new Set();
 const shield=node=>{if(node?.nodeType===1&&node!==root&&!node.inert&&!['SCRIPT','STYLE','LINK','NOSCRIPT'].includes(node.tagName)){node.inert=true;blocked.add(node)}};
 for(const node of body.children)shield(node);
 const bodyWatch=new MutationObserver(records=>{if(active)for(const rec of records)for(const n of rec.addedNodes)shield(n)});
 bodyWatch.observe(body,{childList:true});
 const focus=n=>n?.focus({preventScroll:true}),nodes=()=>Array.from(root.querySelectorAll('button:not([disabled]),a[href],select')).filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[inert]'));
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
  panel.hidden=true;delete root.dataset.panel;$('launchActions11').inert=false;
  if(origin)origin.setAttribute('aria-expanded','false');if(refocus)focus(origin||start);origin=null;
 }
 function openPanel(which,trigger){
  if(!active||failed||W.__vhTitleEnterRequested)return;
  origin=trigger;root.dataset.panel=which;panel.hidden=false;trigger.setAttribute('aria-expanded','true');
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
  closePanel(false);root.dataset.phase='waiting';$('launchActions11').inert=true;
  label.textContent=ready?arrivalLabel():'載入中';focus(status);
 }
 W.__vhTitleEnterRequested=bypass;
 W.__vhTitleRequestEnter=()=>{
  if(!active||failed||W.__vhTitleEnterRequested)return false;
  W.__vhTitleEnterRequested=true;setWaiting();beginLoad();return true;
 };
 start.addEventListener('click',W.__vhTitleRequestEnter);
 W.__vhTitleSceneReady=()=>{
  if(!active||failed||ready||!W.__vhTitleEnterRequested)return;
  ready=true;root.dataset.ready='yes';applyPending();
  maxProgress=100;pct.textContent='100%';ring.setAttribute('aria-valuenow','100');fill.style.transform='scaleX(1)';label.textContent=W.__vhTitleEnterRequested?arrivalLabel():'街景就緒';sub.textContent='準備完成';
 };
 W.__vhTitleCameraVisible=()=>{if(active&&!failed&&!rendered&&W.__vhTitleEnterRequested){rendered=true;root.classList.add('live11')}};
 function entered(){
  if(!active||(!bypass&&(!W.__vhTitleEnterRequested||!ready))||failed)return;
  active=false;root.classList.add('hidden');root.inert=true;root.setAttribute('aria-hidden','true');delete body.dataset.vhLaunch;observer.disconnect();bodyWatch.disconnect();for(const n of blocked)n.inert=false;blocked.clear();
  if(root.contains(D.activeElement))D.activeElement.blur();
 }
 W.__vhTitleEntered=entered;
 function fail(message,graphics){
  if(!active||failed)return;failed=true;W.__hkBootFailed=true;root.classList.remove('live11');closePanel(false);
  root.dataset.phase='failed';delete root.dataset.ready;$('launchActions11').inert=true;ring.hidden=true;pct.hidden=true;
  if(message){sub.replaceChildren(D.createTextNode(message),D.createElement('br'));if(graphics){const a=D.createElement('a');a.href='/p3/source.html';a.textContent='查看街區與資料來源';sub.append(a,D.createTextNode('　'));}const b=D.createElement('button');b.type='button';b.textContent='重新載入';b.onclick=()=>location.reload();sub.append(b);}
  sub.setAttribute('role','alert');focus(sub.querySelector('button,a')||status);
 }
 W.__cinemaReady=false;W.__hkFirstFrameRendered=false;W.__hkBootStage='等待開始遊戲';
 W.__hkBootProgress=(p,msg)=>{
  if(!active||failed||ready||!W.__vhTitleEnterRequested)return;lastProgress=Date.now();
  if(Number.isFinite(+p)){maxProgress=Math.max(maxProgress,Math.min(99,Math.round(+p)));pct.textContent=maxProgress+'%';fill.style.transform='scaleX('+maxProgress/100+')';ring.setAttribute('aria-valuenow',String(maxProgress));}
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
     await Promise.all([script('/vh-media.js'),script('/assets/engine.js')]);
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
  if(t?.tagName==='SELECT'&&targetIn)return;
  if(e.key==='Escape'&&root.hasAttribute('data-panel')){e.preventDefault();closePanel();return}
  if(!targetIn){
   if(!e.repeat&&e.key==='Enter'&&!bypass&&!failed){e.preventDefault();W.__vhTitleRequestEnter();return}
   if(list.length)focus(list[0]);e.preventDefault();return;
  }
  if((e.key==='ArrowUp'||e.key==='ArrowDown')&&list.length){e.preventDefault();const i=list.indexOf(t);focus(list[(Math.max(i,0)+(e.key==='ArrowDown'?1:-1)+list.length)%list.length]);return;}
  if(e.key==='Enter'||e.key===' '){if(e.repeat)e.preventDefault();return}
  e.preventDefault();
 }
 W.addEventListener('keydown',navKey,true);W.addEventListener('keyup',navKey,true);
 // Stop title input at the overlay rather than allowing document/game listeners
 // to interpret a click on the menu as a shot, look delta, or camera zoom.
 for(const e of ['click','dblclick','pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','touchstart','touchend','touchmove','wheel','contextmenu'])root.addEventListener(e,v=>v.stopPropagation(),{passive:true});
 if(bypass){setWaiting();beginLoad()}else focus(start);
})();

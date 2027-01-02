# Optional dependencies: Playwright and local Chromium.
import asyncio, threading, os, pathlib, re
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.async_api import async_playwright
game=pathlib.Path(__file__).resolve().parents[1]/'game'
shots=os.getenv('VH_TITLE_SHOTS');
if shots: pathlib.Path(shots).mkdir(parents=True,exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**k): super().__init__(*a,directory=str(game),**k)
 def log_message(self,*a): pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start(); origin=f'http://127.0.0.1:{srv.server_port}'
async def main():
 async with async_playwright() as p:
  br=await p.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'))
  for ww,hh,mode in [(1366,768,'no-preference'),(390,844,'reduce')]:
   pg=await br.new_page(viewport={'width':ww,'height':hh},reduced_motion=mode)
   reqs=[];pg.on('request',lambda req:reqs.append(req.url.replace(origin,'')))
   await pg.add_init_script("window.__WebGLCount=0;const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...xs){if(t.indexOf('webgl')!==-1)window.__WebGLCount++;return get.call(this,t,...xs)}")
   await pg.goto(origin+('/' if ww==1366 else '/light/index.html'));await pg.wait_for_timeout(600)
   await pg.locator('#launchGraphicsBtn11').click();await pg.locator('#launchQuality11').select_option('medium');await pg.locator('#launchBack11').click()
   await pg.locator('#launchControlsBtn11').click();await pg.keyboard.press('Escape');
   await pg.wait_for_timeout(1100)
   if shots: await pg.screenshot(path=str(pathlib.Path(shots)/f'int13-title-{ww}.png'))
   print(ww,'first screen requests',reqs, 'state',await pg.evaluate("({gl:__WebGLCount,progress: getComputedStyle(launchStatus11).display,animated:getComputedStyle(document.querySelector('.print13')).animationName,photo:document.querySelector('.shore13').naturalWidth,quality:localStorage.getItem('hk.harbour.p3.graphics.quality.v1')})"))
   assert set(reqs)=={"/" if ww==1366 else "/light/index.html","/light/harbour-title.css","/light/harbour-ui15.css","/light/harbour-shore13.avif","/light/harbour-title.js"}; assert len(reqs)==5;assert await pg.evaluate('!__WebGLCount && !__vhTitleEnterRequested && getComputedStyle(launchStatus11).display==="none"')
   # Keep order test deterministic; actual gameplay is tested separately.
   for s in ['assets/engine.js','vh-media.js','light/game.js']:
    await pg.route('**/'+s,lambda route: route.fulfill(content_type='text/javascript',body='window.__seen=(window.__seen||[]).concat(document.currentScript?.src||"module");'))
   await pg.locator('#launchStart11').click()
   assert await pg.evaluate("getComputedStyle(document.querySelector('.plate13')).display==='none' && getComputedStyle(launchStatus11).borderTopWidth==='0px' && getComputedStyle(launchStatus11).outlineStyle==='none'")
   await pg.wait_for_function('window.__seen?.length===3')
   assert await pg.evaluate("getComputedStyle(launchStatus11).display!=='none'&&__vhTitleEnterRequested&&__seen[2]==='module'&&!bootScreen.classList.contains('live11')")
   await pg.evaluate("__hkBootProgress(53,'階段');__vhTitleCameraVisible()");assert await pg.evaluate("document.getElementById('bootPct').textContent==='53%'&&bootScreen.classList.contains('live11')")
   await pg.evaluate("__vhTitleSceneReady();__vhTitleEntered()"); assert await pg.evaluate("bootScreen.inert && bootScreen.classList.contains('hidden')")
   print(ww,'start:',reqs[-3:]);await pg.close()
  await br.close()
asyncio.run(main());srv.shutdown()

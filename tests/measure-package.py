"""Browser smoke test of an installed HTML5 package. No injected progress or inputs beyond controls."""
import os,sys,json,threading,time,statistics,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(os.environ['GAME_ROOT']).resolve()
sys.path.insert(0,str(root))
from play import serve
out=Path(os.environ["RUSH_EVIDENCE"])
result={'status':'running','errors':[],'samples':[],'frames':{}}
def snap(name):
 data=page.screenshot(path=out/(name+'.png'));result['frames'][name]=hashlib.sha256(data).hexdigest()
def save():
 (out/'device.json').write_text(json.dumps(result,indent=2)+'\n')
with serve() as server,sync_playwright() as pw:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-gl=angle','--enable-webgl','--disable-dev-shm-usage','--enable-precise-memory-info'])
 result['browser']=b.version
 page=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 page.set_default_timeout(150000)
 page.on("pageerror",lambda ex:result['errors'].append(str(ex)[:230]))
 page.on('response',lambda r:result['errors'].append([r.status,r.url]) if r.status>=400 else None)
 try:
  page.goto(base,wait_until='commit')
  page.wait_for_function("document.body.dataset.menuStatus==='ready'")
  page.locator('[data-racer-id="gallimimus"]').tap()
  page.locator('.world-button').last.tap()
  snap("touch-grid-menu")
  page.locator('#start-run').tap()
  page.wait_for_url('**/game.html?*',wait_until='commit')
  page.wait_for_function("Number(document.body.dataset.raceDistance)>1")
  page.locator('[data-key="KeyE"]').tap()
  page.wait_for_function("PrehistoricRushEngine.n.prehistoricRush.getComponent('gameplay').field.human.used>0")
  snap("touch-race")
  page.set_viewport_size({'width':844,'height':390});page.locator('#pause').tap()
  page.wait_for_selector('dialog[open]')
  snap("paused")
  page.locator('dialog button').tap()
  page.wait_for_selector('dialog[open]',state='hidden')
  page.locator('[data-key="Space"]').tap()
  page.wait_for_function("PrehistoricRushEngine.n.prehistoricRush.getComponent('gameplay').field.human.state.jumpHeight>0")
  snap("touch-jump")
  result['audio']=page.evaluate("""()=>{const a=document.querySelector("[data-tour-sound]");return a&&{currentTime:a.currentTime,duration:a.duration,paused:a.paused,error:a.error?.message}}""")
  def sample():
   data=page.evaluate("""async()=>{
     const e=PrehistoricRushEngine.n.prehistoricRush,v=e.getComponent('rendering'),g=e.getComponent('gameplay'),gl=v.renderer.getContext();
     const spans=[];let at=performance.now();
     for(let i=0;i<25;i++){await new Promise(requestAnimationFrame);const t=performance.now();spans.push(t-at);at=t;}
     const s=e.getSnapshot();
     return {spans,world:g.field.trail.world,current:g.field.human.profile.id,models:1+v.snapshot().opponents.length,progress:g.field.human.track.metres,
       heap:performance.memory.usedJSHeapSize,lost:gl.isContextLost(),calls:v.renderer.info.render.calls,triangles:v.renderer.info.render.triangles,
       startupMs:s.performance.startupMs,presentation:s.playerPresentation,version:s.versions.nexus}
   }""")
   assert data['models']==12 and data['version']=='0.0.7' and not data['lost']
   data['p50ms']=statistics.median(data['spans']);data['p95ms']=sorted(data['spans'])[23]
   result['samples'].append(data);save()
  sample()
  page.locator('#pause').tap()
  page.locator('dialog a').tap()
  page.wait_for_url('**/menu.html',wait_until="commit")
  page.locator('#open-guide').tap()
  page.locator('[data-pref="tour"]').uncheck()
  page.locator('.dismiss').tap()
  page.locator('[data-racer-id="velociraptor"]').tap()
  page.locator('.world-button').nth(1).tap()
  page.locator('#start-run').tap()
  page.wait_for_url('**/game.html?*view=full*',wait_until='commit')
  page.wait_for_function("Number(document.body.dataset.raceDistance)>1")
  snap("cinematic")
  sample()
  assert result['samples'][0]['current']=='gallimimus' and result['samples'][1]['world']=='desert-plains'
  assert not result['errors'],result['errors']
  if result['audio']:assert result['audio']['currentTime']>0 and not result['audio'].get('error')
  result['status']='passed'
 except Exception as ex:
  result.update(status="failed",failure=repr(ex));print(str(ex)[:290],result['errors'][:2],flush=True)
  raise
 finally:
  save();b.close()

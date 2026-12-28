"""Exercise a clean installed build through the menu, actual race fields and cup results.
Only time between inspected vistas is accelerated by driving the shipping controller at 20 Hz.
"""
from pathlib import Path
import hashlib,json,os,sys,threading,time,statistics
from playwright.sync_api import sync_playwright
ROOT=Path(os.getenv("GAME_ROOT",Path(__file__).resolve().parents[1])).resolve()
sys.path.insert(0,str(ROOT))
from play import serve
out=Path(os.getenv('RUSH_EVIDENCE','.agent/evidence/release/5'))
out.mkdir(exist_ok=True,parents=True)
worlds=['jurassic-valley','desert-plains','swamp-basin','volcanic-highlands','coastal-jungle']
report={'status':'running','frames':{},'errors':[],'rounds':[],'mode':'Playwright, WebGL2, SwiftShader. Accelerated solo gameplay between camera inspections.'}
def write():
 (out/'cup.json').write_text(json.dumps(report,indent=2)+'\n')
def shot(name):
 data=p.screenshot(path=out/(name+'.png'))
 report['frames'][name]=hashlib.sha256(data).hexdigest()
def progress():
 return p.evaluate('JSON.parse(localStorage.getItem("rush.championship.1"))')
def grid():
 p.wait_for_function('window.PrehistoricRushEngine?.n?.prehistoricRush?.getComponent("rendering")?.snapshot()?.frames>1')
def advance(to):
 return p.evaluate("""to=>{
  const h=PrehistoricRushEngine.n.prehistoricRush,g=h.getComponent('gameplay'),f=g.field;
  let n=0;
  while(!f.complete && n<6500 && f.human.track.metres<to){
    const d=f.trail.gates[f.human.gate]?.m-f.human.track.metres;
    g.setInput({steer:0,boost:n%153<64,ability:n%142===110,jump:d<8&&d>5});g.tick(.05,.05);PrehistoricRushEngine.tick(.05);
    n++;
  }
  return {n,status:g.readState().status,gate:f.human.gate,complete:f.complete,clock:f.clock,
    humans:f.order.filter(e=>e.control!=='ai').length,finish:f.order.map(e=>e.finish)};
 }""",to)
def twoFrames():
 p.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))')
with serve() as server,sync_playwright() as pw:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"),args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info'])
 report['browser']=b.version
 p=b.new_page(viewport={'width':950,'height':580},has_touch=bool(os.getenv('TOUCH')))
 p.set_default_timeout(240000)
 p.on('crash',lambda _:print('crash',p.url,flush=True))
 base=f'http://127.0.0.1:{server.server_port}/'
 p.on('pageerror',lambda e:report['errors'].append(str(e.stack or e)[:300]))
 p.on('response',lambda r:report['errors'].append(str(r.status)+' '+r.url) if r.status>=400 else None)
 p.on('console',lambda e:report['errors'].append(e.text[:290]) if e.type=='error' else None)
 try:
  p.goto(base,wait_until="commit");p.wait_for_function("document.body.dataset.menuStatus==='ready'")
  assert p.locator('[data-racer-id]').count()==12 and p.locator('.world-button').count()==5
  p.locator('[data-racer-id="triceratops"]').click()
  shot("lineup")
  p.set_viewport_size({'width':390,'height':844});twoFrames();shot("portrait-menu")
  p.locator('#open-guide').click();p.locator('[data-pref="steady"]').check()
  p.locator('[data-pref="sound"]').uncheck();shot("guide")
  p.locator('.dismiss').click();p.set_viewport_size({'width':950,'height':580})
  assert progress()['settings']['steady'] and not progress()['settings']['sound']
  p.locator('#open-cup').click();p.locator('#begin').click()
  for i,world in enumerate(worlds):
   p.wait_for_url('**/game.html?*round='+str(i)+'*',wait_until="commit")
   grid()
   if i==1:
    p.goto(base,wait_until="commit")
    p.locator('#open-cup').click();assert 'Resume' in p.locator('#begin').inner_text()
    p.locator('#begin').click();p.wait_for_url('**/game.html?*round=1*',wait_until='commit');grid();report['resumed']=True
   assert world in p.url and ('round='+str(i)) in p.url
   if not i:
    assert p.locator('#music').inner_text()=='Sound'
    assert p.locator('html').get_attribute('data-prehistoric-reduced-motion')=='true'
    p.locator('#music').click();assert progress()['settings']['sound']
    if p.locator('#pause').count():
     p.keyboard.press('Escape');p.wait_for_selector('.tour-stop[open]')
     current=p.evaluate("PrehistoricRushEngine.n.prehistoricRush.getComponent('gameplay').field.clock");twoFrames()
     assert current==p.evaluate("PrehistoricRushEngine.n.prehistoricRush.getComponent('gameplay').field.clock")
     p.locator('.tour-stop button').click();report['pause']=True
    p.keyboard.press('e')
   print("Grid",i,world,flush=True);shot(world+'-grid')
   state=p.evaluate("""async()=>{
    const a=PrehistoricRushEngine.n.prehistoricRush,s=a.getSnapshot(),v=a.getComponent("rendering"),g=a.getComponent('gameplay');
    const times=[];let last=performance.now();
    for(let i=0;i<12;i++){await new Promise(requestAnimationFrame);let n=performance.now();times.push(n-last);last=n;}
    return {engine:s.versions.nexus,startup:s.performance.startupMs,stage:v.snapshot().world,
      models:1+v.snapshot().opponents.length,intervals:times,graphics:v.snapshot().backend,triangles:v.snapshot().triangles,draws:v.snapshot().draws,
      gl:!v.renderer.getContext().isContextLost(),heap:performance.memory.usedJSHeapSize,goal:g.field.goalDistance,hero:g.field.human.profile.id}
   }""")
   assert state['stage']==world and state['models']==12 and state['gl'] and state['hero']=='triceratops' and state['engine']=='0.0.8'
   advance(127);twoFrames();shot(world+'-gate')
   advance(state['goal']*.52);twoFrames();shot(world+'-mid')
   advance(state['goal']-48);twoFrames();shot(world+'-arch')
   state['result']=advance(100000);twoFrames()
   p.wait_for_function('document.querySelector(".tour-summary").textContent.includes("Cup")')
   c=progress()['cup']
   assert state['result']['complete'] and state['result']['gate']==10 and state['result']['humans']==1
   assert len(c['events'])==i+1 and c['events'][i]['world']==world and len(c['events'][i]['results'])==12
   shot(world+'-board');report['rounds'].append(state);write()
   print(i+1,world,round(state['startup']),round(statistics.median(state['intervals'])),state['result']['clock'],flush=True)
   if i==0:
    previous=progress();previousUrl=p.url
    p.goto("about:blank");p.goto(previousUrl,wait_until="commit");grid()
    # Repeat the completed event using the result stored by the actual first race.
    # Unit tests independently check replay and rejection of an outdated URL.
    rejected=p.evaluate("""async()=>{const module=await import('./src/shared/championship.js');
      const {cup}=module.load(),first=cup.events[0];
      return module.commit({world:first.world,racer:cup.racer,results:first.results,cup:cup.id,round:0});
    }""")
    assert progress()==previous and 'Already scored' in rejected['message']
    report['duplicateRejected']=True
    p.goto(base,wait_until='commit');p.locator('#open-cup').click();p.locator('#begin').click()
   else:p.locator('.vr-card button').click()
  p.wait_for_selector('#begin')
  assert progress()['cups']==1 and len(progress()['bests'])==5 and 'Final standings' in p.locator('dialog').inner_text()
  shot("podium");report['profile']=progress()
  assert not report['errors'],report['errors']
  report['status']='passed'
 except Exception as e:
  report.update(status='failed',failure=repr(e));print(report["errors"][:3],p.url,repr(e),flush=True)
  raise
 finally:write();b.close()

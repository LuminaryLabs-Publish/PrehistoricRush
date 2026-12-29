"""Exercise both consumers of a fresh independent kit export."""
import runpy,os,sys
from functools import partial
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(sys.argv[1]).resolve()
assert (root/'.agent/PrehistoricRush-Kit/index.html').is_file()
assert not (root/'src/domains').exists() and not (root/'game.html').exists()
os.chdir(Path(__file__).resolve().parents[1])
m=runpy.run_path('tests/living-browser.py')
with m['Server'](('127.0.0.1',0),partial(m['Handler'],directory=str(root))) as web, sync_playwright() as p:
    Thread(target=web.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{web.server_port}/.agent/PrehistoricRush-Kit/'
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':960,'height':640})
    page.set_default_timeout(95000)
    errors=[]
    page.on('pageerror',lambda e:(errors.append(str(e)),print('error',e)))
    page.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
    page.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
    page.goto(base,wait_until='domcontentloaded')
    wait=lambda:page.wait_for_function("document.body.dataset.ready===document.querySelector('#place').value")
    wait()
    page.locator('#sun').evaluate('el=>{el.value=1.75;el.dispatchEvent(new Event("change"))}')
    wait()
    with page.expect_download() as d: page.click('#save')
    assert json.load(open(d.value.path()))['light']==1.75
    page.click("summary")
    page.locator('#stride').evaluate('el=>{el.value=6.5;el.dispatchEvent(new Event("change"))}')
    page.wait_for_function("document.querySelector('#metres').value==='6.5 m'")
    with page.expect_download() as edit: page.click('#saveAnimal')
    assert json.load(open(edit.value.path()))['steps'][0]['bind']['recipe']['value']['tyrannosaurus-rex']['stride']==6.5
    page.click('#resetAnimal')
    page.wait_for_function("document.querySelector('#metres').value==='5.8 m'")
    page.click("summary")
    page.locator('aside').evaluate('el=>el.scrollTop=0')
    if os.getenv('RUSH_EVIDENCE'):
        dest=Path(os.environ['RUSH_EVIDENCE']);dest.mkdir(exist_ok=True,parents=True)
        page.screenshot(path=str(dest/'studio.png'))
    page.select_option('#species','pteranodon')
    page.select_option('#place','coastal-jungle')
    wait()
    page.select_option('#move','run')
    print('Preview and edited recipe ok')
    page.set_viewport_size({'width':405,'height':775})
    page.goto(base+'?field=1',wait_until='domcontentloaded')
    for i in range(5):
        page.wait_for_function("document.querySelectorAll('#answers button').length===3")
        target=page.evaluate("document.querySelector('#species').selectedOptions[0].text")
        page.get_by_role("button",name=target,exact=True).click()
    page.locator('#again').wait_for()
    print('Isolated survey complete',errors)
    assert not errors
    b.close()

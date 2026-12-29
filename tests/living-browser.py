"""Exercise the local build or a staged Pages directory.
The real game handles input, route changes, results and persistence. Fixed-size
ticks advance the test races between drawings. This test does not measure FPS.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import os
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
CAPTURE = os.environ.get("RUSH_EVIDENCE")
REVISION = json.loads((ROOT / "release.json").read_text())["revision"] if (ROOT / "release.json").exists() else None


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128


def test(page, url):
    errors = []
    page.set_default_timeout(150000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:260]) if m.type == "error" else None)
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)

    def stage(name):
        page.wait_for_function("n=>document.body.dataset.stage===n", arg=name, polling=200)

    def snap(name):
        page.evaluate("()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(1))))")
        if CAPTURE:
            dst = Path(CAPTURE)
            dst.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=str(dst / (name + ".jpg")), quality=87)

    def click(selector):
        page.locator(selector).first.click()

    def advance(goal):
        return page.evaluate("""target=>{
          const game=PrehistoricRushEngine.n.prehistoricRush.getComponent("gameplay");
          const f=game.field;
          for(let i=0;i<6400&&!f.complete&&f.human.track.metres<target;i++){
            game.setInput({boost:i%143<54,jump:i%112===9,ability:i%139===7,steer:0});
            game.tick(.05,.05);
          }
          return [f.trail.world,f.human.profile.id,f.human.eventIndex,f.trail.events.length,
            f.order.filter(x=>x.finish>0).length,f.complete];
        }""", goal)

    page.goto(url, wait_until="domcontentloaded")
    stage("title")
    if REVISION:
        assert page.get_attribute("html", "data-release") == REVISION
    page.evaluate("window.firstCanvas=document.querySelector('canvas')")
    snap("title")
    # Read the title and press Race in the same frame, even during a camera cut.
    opening = page.evaluate("""()=>{
        const name=document.querySelector('#watching').textContent;
        document.querySelector('#start-run').click();
        return name;
    }""")
    stage("pick")
    assert opening and opening == page.text_content("#who") == page.text_content("#rail [aria-pressed=true] span")
    print("Title carried into selection", opening, flush=True)
    ids = page.locator("#rail button").evaluate_all("els=>els.map(b=>b.dataset.racerId)")
    assert len(set(ids)) == 12
    assert page.locator('#rail [aria-pressed=true]').evaluate('''el=>{
        const css=getComputedStyle(el);
        const brightness=c=>{
          const rgb=c.match(/[0-9]+/g).slice(0,3).map(x=>Number(x)/255);
          const L=rgb.map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
          return .2126*L[0]+.7152*L[1]+.0722*L[2]+.05;
        };
        return brightness(css.backgroundColor)/brightness(css.color)>=4.5;
    }''')
    for racer in ids:
        click('[data-racer-id="'+racer+'"]')
        assert page.get_attribute("body", "data-selected-racer") == racer
    click('[data-racer-id="velociraptor"]')
    snap("pick")
    page.set_viewport_size({"width": 390, "height": 844})
    snap("portrait")
    click("#customize")
    click('[data-field="motif"][data-value="1"]')
    snap("studio")
    click("#apply")
    assert page.evaluate("JSON.parse(localStorage.getItem('rush.livery.1.velociraptor')).motif") == 1
    click("#confirm")
    stage("map")
    assert page.locator("#pins button:visible").count() == 5
    def square():
        page.wait_for_selector('#map-frame:not([aria-busy])')
        assert page.evaluate('''()=>{
          const r=document.querySelector('#map-frame').getBoundingClientRect();
          const b=firstCanvas.getBoundingClientRect();
          return document.querySelector('canvas')===firstCanvas && b.width===b.height &&
            Math.abs(b.width-r.width)<1.1 && Math.abs(b.left-r.left)<1 && Math.abs(b.top-r.top)<1 &&
            r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
        }''')
    square()
    snap("portrait-map")
    page.set_viewport_size({"width": 960, "height": 605})
    snap("atlas")
    square()
    assert page.locator("#pins button:visible").count() == 5
    routes = page.locator("[data-route]").evaluate_all("els=>els.map(b=>b.dataset.route)")
    briefings = {}
    names = []
    for number, course in enumerate(routes, 1):
        click('[data-pin="'+course+'"]')
        assert page.get_attribute('[data-route="'+course+'"]', "aria-pressed") == "true"
        assert page.text_content('[data-pin="'+course+'"]') == str(number)
        assert page.text_content('[data-route="'+course+'"] span') == str(number)
        assert "Velociraptor" in page.text_content("#course-stat")
        names.append(page.text_content("#course-name"))
        briefings[course] = page.text_content("#risk")
        square()
        assert page.locator("#stations button:visible").count()==10
        assert page.locator("#stations .start:visible, #stations .flag:visible").count()==2
        assert page.locator("#stations > *").evaluate_all('''nodes=>nodes.every(n=>{
          const r=n.getBoundingClientRect(), b=document.querySelector('#map-frame').getBoundingClientRect();
          return r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom;
        })''')
        tap=page.locator('#stations button').nth(3)
        tap.click()
        assert tap.get_attribute('title') in page.text_content('#risk')
        snap("relief-"+course)
        print("Square map, route and ten gates", course, flush=True)
    click('#scale-toggle')
    square()
    assert page.get_attribute('#map-frame','data-detail')=='false'
    assert page.locator('#stations button').count()==0
    click('[data-route="jurassic-valley"]')
    click("#grid")
    stage("race")
    assert page.evaluate("document.querySelector('canvas')===firstCanvas")
    assert page.evaluate("firstCanvas.clientWidth===innerWidth && firstCanvas.clientHeight===innerHeight")
    assert page.text_content("#vr-name") == "Velociraptor"
    assert page.evaluate("PrehistoricRushEngine.n.prehistoricRush.getComponent('rendering').snapshot().gait.family") == "runner"
    page.keyboard.press("Escape")
    assert "Jurassic Valley · Velociraptor" in page.text_content("dialog.tour-stop p")
    assert "cup" not in page.text_content("dialog.tour-stop p").lower()
    click("dialog.tour-stop button:nth-of-type(3)")
    click("input[data-pref=steady]")
    click(".dismiss")
    click("dialog.tour-stop button")
    assert page.get_attribute("html", "data-prehistoric-reduced-motion") == "true"
    page.wait_for_function("""()=>{
      const fx=PrehistoricRushEngine.n.prehistoricRush.getComponent('rendering').snapshot().effects;
      return fx.weather===0&&fx.alive===0;
    }""")
    click("#pause")
    click("dialog.tour-stop button:nth-of-type(3)")
    click("input[data-pref=steady]")
    click(".dismiss")
    click("dialog.tour-stop button")
    assert page.get_attribute("html", "data-prehistoric-reduced-motion") == "false"
    solo = advance(6200)
    assert solo[-2:] == [12, True], solo
    page.wait_for_selector(".vr-results:not([hidden])")
    click(".vr-card button")
    page.wait_for_selector(".vr-results[hidden]", state="attached")
    assert page.evaluate("""()=>{
      const f=PrehistoricRushEngine.n.prehistoricRush.getComponent('gameplay').field;
      return !f.complete && f.trail.world==='jurassic-valley' && f.human.profile.id==='velociraptor';
    }""")
    print("Valley solo results and replay kept the selected racer", flush=True)
    click("#pause")
    click("dialog.tour-stop a")
    stage("pick")
    print("Roster, saved look, map, pause and return passed", flush=True)
    click("#open-cup")
    assert page.locator(".tour-sheet aside").evaluate_all(
        "els=>els.slice(0,5).map(el=>el.firstChild.textContent.trim().replace(/^\\d+\\s+/,''))") == names
    click("#begin")
    seen = set()
    for i in range(5):
        stage("race")
        prepared = page.evaluate("""()=>{
          const game=PrehistoricRushEngine.n.prehistoricRush;
          const pickups=game.getComponent("gameplay").snapshot().pickups;
          const terrain=game.getComponent("world").snapshot().heights;
          return [pickups.elevationResolved,pickups.elevationPending,terrain.prepared,terrain.liveSamples];
        }""")
        assert prepared == [63, 0, True, 0], prepared
        world, racer, *_ = advance(145)
        assert world == routes[i] and world not in seen and racer == "velociraptor"
        assert page.evaluate("PrehistoricRushEngine.n.prehistoricRush.getComponent('rendering').snapshot().gait.family") == 'runner'
        gate, hint = page.evaluate("""()=>{
          const t=PrehistoricRushEngine.n.prehistoricRush.getComponent("gameplay").field.trail;
          return [t.gates[0],t.hint];
        }""")
        for cue in ["Left" if gate["side"]==1 else "Right", str(gate["m"])+" m", hint]:
            assert cue in briefings[world], (cue,briefings[world])
        seen.add(world)
        snap(world)
        result = page.evaluate("""()=>{
          const view=PrehistoricRushEngine.n.prehistoricRush.getComponent('rendering');
          const ids=new Set(),s=view.snapshot();
          view.scene.traverse(o=>{if(o.userData.racerId)ids.add(o.userData.racerId)});
          const ridges=view.scene.getObjectByName('Continental shelf').children
            .filter(o=>o.isLOD&&o.userData.route===s.world);
          return [view.renderer.domElement===firstCanvas,ids.size,s.terrainPatchCount,s.stream.peak,
            ridges.length,s.stream.distant,s.effects.weather,s.effects.cells,view.scene.fog.far];
        }""")
        assert result[:3] == [True, 12, 12] and result[3] <= 16, result
        assert result[4]==10 and result[5]>0 and result[6]>0 and result[7]==4 and result[8]>700, result
        print("Distant placements, airborne particles and fog range",world,result[5],result[6],result[8],flush=True)
        # Yield to Chromium between groups of ticks so terrain swaps and cleanup
        # also run during a long race on a shared software GPU.
        for goal in range(560, 6200, 560):
            _, _, crossed, events, finishers, done = advance(goal)
            if done:
                break
            page.evaluate("()=>new Promise(ok=>requestAnimationFrame(()=>ok(1)))")
        assert crossed == events and finishers == 12 and done
        heights = page.evaluate("PrehistoricRushEngine.n.prehistoricRush.getComponent('world').snapshot().heights")
        assert heights["liveSamples"] == 0, (world, heights)
        print(world, heights, flush=True)
        page.wait_for_selector(".vr-results:not([hidden])")
        expected = names[i+1] if i+1<len(names) else "Cup standings"
        page.wait_for_function("s=>document.querySelector('.vr-card button').textContent.includes(s)", arg=expected)
        if i==0:
            snap("next-round")
        print("Cup", i+1, world, events, "events", finishers, "finishers", flush=True)
        click(".vr-card button")
    stage("title")
    page.wait_for_selector(".tour-sheet[open]")
    snap("standings")
    page.reload(wait_until="domcontentloaded")
    stage("title")
    assert page.text_content("#watching") == "Velociraptor"
    assert page.evaluate("JSON.parse(localStorage.getItem('rush.championship.1')).cups") == 1
    assert page.evaluate("JSON.parse(localStorage.getItem('rush.livery.1.velociraptor')).motif") == 1
    if REVISION:
        assert page.get_attribute("html", "data-release") == REVISION
    assert not errors, errors
    print("All five circuits, one canvas, standings and reload passed", flush=True)


if __name__ == "__main__":
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=[
            "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
            "--disable-dev-shm-usage", "--disable-background-timer-throttling"])
        try:
            test(browser.new_page(viewport={"width": 960, "height": 605}), f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()

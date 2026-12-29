"""Twelve independent browser game instances, real PeerJS DataConnections and real Monarch ticks.
WebGL2, with capture interval selected for shared software GPU. Tests corrupt simulation state only.
No synthetic vote, incoming packet or direct finish injection. Default normal
clock. RACE_SCALE optionally accelerates elapsed performance time for the middle
only, after the live fault checks. All network messages, 50 ms simulation ticks,
checkpoints and ballots still run. Always use normal time for speed measurements.
"""
import asyncio,os,sys,time,json,threading,hashlib
from contextlib import ExitStack
from pathlib import Path
from playwright.async_api import async_playwright
SOURCE=Path(__file__).resolve().parents[1]
ROOT=Path(os.getenv('GAME_ROOT',SOURCE)).resolve()
sys.path.insert(0,str(ROOT))
from play import serve
out=Path(os.environ.get("RUSH_EVIDENCE",SOURCE/'.agent/evidence/release/9/rooms'/os.getenv('WORLD','jurassic-valley')))
drawDelay=int(os.getenv('DRAW_DELAY_MS','0'))
assert 0<=drawDelay<=9000
drawStep=int(os.getenv('DRAW_STEP','140' if drawDelay else '0'))
assert 0<=drawStep<=280
compact_heap=os.getenv('COMPACT_HEAP')=='1'
scale=float(os.getenv('RACE_SCALE','1'))
assert 1<=scale<=8
out.mkdir(parents=True,exist_ok=True)
names=json.loads((SOURCE/'tests/fixtures/roster.json').read_text())['roster']
t0=time.monotonic()
report={'status':'running','evidence':[],'errors':[],'frames':{},'mode':'12 independent Chromium contexts, local PeerServer, loopback STUN, real WebRTC, 20 Hz race, Tour WebGL2'}
def note(kind,data):
    item={'seconds':round(time.monotonic()-t0,2),'event':kind,'data':data}
    report['evidence'].append(item)
    print(item['seconds'],kind,str(data)[:190],flush=True)
    (out/'peer-tour.json').write_text(json.dumps(report,indent=2)+'\n')
read="""()=>{const game=window.PrehistoricRushEngine?.n?.prehistoricRush,room=game?.getComponent('room');
if(!room||!game.getComponent('gameplay'))return {loading:document.body.innerText.slice(0,90)};
const v=game.getComponent('rendering'),gl=v.renderer.getContext(),vs=v.snapshot();
const meshIds=[];v.scene.traverse(o=>{if(o.userData.racerId)meshIds.push(o.userData.racerId)});
const r=room.report(),g=game.getComponent('gameplay'),f=g.field;
return {...r,resultsVisible:!!document.querySelector('.vr-results:not([hidden])'),deferredDraws:window.__deferredDraws||0,scheduleLocked:Object.isFrozen(f.trail)&&Object.isFrozen(f.trail.events)&&f.trail.events.every(e=>Object.isFrozen(e)),
 eventCount:f.trail.events.length,eventIndex:f.human.eventIndex,eventWins:f.human.eventWins,
 highestWins:Math.max(...f.order.map(e=>e.eventWins)),gate:f.human.gate,
 heapLimit:performance.memory.jsHeapSizeLimit,heap:performance.memory.usedJSHeapSize,faults:window.__faults,held:window.__held,gpu:gl instanceof WebGL2RenderingContext&&!gl.isContextLost(),frames:vs.frames,triangles:vs.triangles,models:[...new Set(meshIds)].length,world:vs.world,roster:r.roster.map(m=>m.racer),player:f.human.profile.id,progress:f.human.track.metres,live:f.order.filter(a=>a.control!=='ai').length,
 time:f.clock,place:f.human.place,ability:f.human.used,complete:f.complete,signals:window.__signals||0,
 connections:[...window.__data].filter(c=>c.readyState==='open'&&c.label==='valley-4').length,
 sent:[...window.__data].filter(c=>c.readyState==='open').map(c=>c.sends||0),
 received:[...window.__data].filter(c=>c.readyState==='open').map(c=>c.receives||0),
 nativeTransports:[...window.__channels].filter(c=>c.connectionState==='connected'&&c.sctp?.state==='connected').length}}"""
# Observe WebRTC and introduce a bounded one-way delay on the last seat during one segment.
probe="""()=>{
 const Native=window.RTCPeerConnection;window.__channels=new Set();
 window.__data=new Set();
 function watch(c){
   if(!window.__data.has(c)){
     window.__data.add(c);
     c.addEventListener('message',()=>c.receives=(c.receives||0)+1);
   }
   return c
 }
 window.RTCPeerConnection=class extends Native{
   constructor(...args){super(...args);window.__channels.add(this);this.addEventListener('datachannel',e=>watch(e.channel))}
   createDataChannel(...args){return watch(super.createDataChannel(...args))}
 };
 if(location.protocol==='http:'&&sessionStorage.getItem('test-missing-link')==='yes'){
   sessionStorage.removeItem('test-missing-link');
   let offers=0;
   window.RTCPeerConnection.prototype.createOffer=function(...args){
     if(++offers===5){window.__missedOffer=true;return new Promise(()=>{})}
     return Native.prototype.createOffer.apply(this,args)
   };
 }
 const emit=RTCDataChannel.prototype.send;
 RTCDataChannel.prototype.send=function(data){
   watch(this);this.sends=(this.sends||0)+1;window.__signals=(window.__signals||0)+1;
   if(window.__delay){const link=this;setTimeout(()=>{if(link.readyState==='open')emit.call(link,data)},window.__delay)}
   else return emit.call(this,data)
 };
}"""
# Under software rendering, sample only the game's display loop. Native
# requestAnimationFrame still supplies each draw timestamp and no client skips
# simulation updates. Leave the live WebRTC and network pump timers alone.
presentationDelay="""
(()=>{
  const drawDelay=DELAY_MS, step=TICK_STEP, native=window.requestAnimationFrame.bind(window);
  let loops=0,queued=null,timer=0,wanted=0,start=false;
  // Offset samples so the software GPU does not receive 12 terrain rebuilds
  // together. This reads progress only. Every simulation tick runs as usual.
  let nextStep=760+Math.floor((Number(window.name.slice(4))||0)*step/12);
  window.__sampledSteps=[];
  const redraw=()=>{
    if(!queued)return;
    const room=window.PrehistoricRushEngine.n.prehistoricRush.getComponent('room').report();
    window.__sampledSteps.push([room.round,room.step??null]);
    const draw=queued;queued=null;
    clearTimeout(timer);
    if(wanted>0)wanted--;
    native(draw);
  };
  const sample=()=>{
    if(!step)return redraw();
    const room=window.PrehistoricRushEngine.n.prehistoricRush.getComponent('room').report();
    if(room.done||room.round!==1)return;
    if(room.step>=nextStep){
      nextStep+=step;
      redraw();
    }else timer=setTimeout(sample,340);
  };
  window.__drawProof=(play=false)=>{
    if(play)start=true;
    wanted++;redraw();
  };
  window.requestAnimationFrame=function(callback){
    // The stock game draws its initial scene, then makes this first request.
    // Hold further lobby draws until the assembled roster is ready to capture.
    if(callback.name!=='loop'||++loops===1)return native(callback);
    window.__deferredDraws=(window.__deferredDraws||0)+1;
    queued=callback;
    if(wanted)redraw();
    else if(start)timer=setTimeout(sample,drawDelay);
    return timer;
  };
})();
""".replace('DELAY_MS',str(drawDelay)).replace('TICK_STEP',str(drawStep))

async def run(server,browser):
    base=f'http://127.0.0.1:{server.server_port}/'
    pages=[]

    tiles=int(os.getenv("WALL","0"))
    assert tiles in (0,1,2,3,4,6,7)
    wall=bool(tiles)
    boards=[]
    if wall:
        # Give the coordinator its own renderer process so its WebRTC queue
        # and race controls do not share a JS thread with another replica.
        sizes=[1,1,2,2,2,2,2] if tiles==7 else [12//tiles]*tiles
        first_view=[sum(sizes[:i]) for i in range(tiles)]
        group_for=[i for i,size in enumerate(sizes) for _ in range(size)]
        per=sizes[0]
        report["mode"]=f"Twelve separate same-site origins, {tiles} tiled Chromium windows. Real PeerJS links and WebGL2 contexts."
        report["viewsPerWindow"]=sizes
    async def addBoard():
        size=sizes[len(boards)]
        cols=4 if size==12 else 3 if size in (3,6) else min(2,size)
        board=await browser.new_page(viewport={"width":540*cols,"height":368*(size//cols)},device_scale_factor=.5)
        board.set_default_timeout(160000)
        board.on('pageerror',lambda e:report['errors'].append(str(e.stack or e)[:320]))
        board.on('console',lambda e:report['errors'].append(e.text[:290]) if e.type=='error' else None)
        board.on('crash',lambda _:report['errors'].append("board crashed"))
        await board.goto(base+'runner-tuning.json')
        await board.set_content('<style>body{margin:0;display:grid;grid-template-columns:repeat(%d,540px)}iframe{border:0;width:540px;height:368px}</style><body></body>'%cols)
        if drawDelay:await board.add_init_script(presentationDelay)
        await board.add_init_script("("+probe+")()")
        await board.add_init_script("if(location.protocol==='http:'&&!localStorage.getItem('rush.championship.1'))localStorage.setItem('rush.championship.1',JSON.stringify({cup:null,bests:{},cups:0,medals:0,settings:{tour:true,sound:false,gold:true,steady:false}}))")
        boards.append(board)
    async def seat(i):
        if wall:
            group=group_for[i%12]
            if len(boards)<=group:await addBoard()
            board=boards[group]
            srv=serve()
            srv.signal_port=server.signal_port;srv.stun_port=server.stun_port
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            name=f'view{i}'
            await board.evaluate("""name=>{const el=document.createElement("iframe");el.name=name;el.id=name;
              if(name==="view12")el.style.cssText="position:absolute;left:0;top:0";document.body.append(el)}""",name)
            pg=board.frame(name=name)
            url=f'http://127.0.0.1:{srv.server_port}/game.html?world='+os.getenv("WORLD","jurassic-valley")+"&online=1&view=tour&captureInterval="+os.getenv("CAPTURE_MS","1250")+"&quality=performance&racer="+names[i%12]
            await pg.goto(url,wait_until="commit")
            return pg
        pg=await browser.new_page(viewport={'width':720,'height':450},device_scale_factor=.5)
        pg.set_default_timeout(150000)
        pg.on('pageerror',lambda e: report['errors'].append([i,str(e.stack or e)[:500]]))
        pg.on('console',lambda e:report['errors'].append([i,e.text[:360]]) if e.type=='error' else None)
        pg.on('crash',lambda p:report['errors'].append([i,'crash']))
        if drawDelay:await pg.add_init_script(presentationDelay)
        await pg.add_init_script("("+probe+")()")
        await pg.add_init_script("if(location.protocol==='http:'&&!localStorage.getItem('rush.championship.1'))localStorage.setItem('rush.championship.1',JSON.stringify({cup:null,bests:{},cups:0,medals:0,settings:{tour:true,sound:false,gold:true,steady:false}}))")
        await pg.goto(base+"game.html?world="+os.getenv("WORLD","jurassic-valley")+"&online=1&view=tour&captureInterval="+os.getenv("CAPTURE_MS","465")+"&quality=performance&racer="+names[i%12],wait_until='commit')
        return pg
    async def collect(group=None):
        return list(await asyncio.gather(*(p.evaluate(read) for p in (group or pages))))
    async def until(condition,timeout=190,group=None,interval=.8):
        deadline=time.monotonic()+timeout*1.6
        last=0
        while True:
            allr=await asyncio.wait_for(collect(group),timeout=150)
            if report['errors']:raise AssertionError(report['errors'][:3])
            if all('player' in r for r in allr) and condition(allr):return allr
            if time.monotonic()>deadline:
                note('timeout',allr);raise TimeoutError(str(allr[0])[:500])
            if time.monotonic()-last>10:
                last=time.monotonic()
                (out/'live.json').write_text(json.dumps(allr,indent=2))
                print('waiting',round(last-t0),[(r.get('connections'),r.get('mesh'),r.get('step'),r.get('confirmed'),r.get('term'),r.get('votes')) for r in allr],flush=True)
            await asyncio.sleep(interval)
    async def draw(group,play=False,count=1):
        if not drawDelay:return
        for ix in range(count):
            before=await collect(group)
            for k in range(0,len(group),2):
                if k:await asyncio.sleep(.22)
                await asyncio.gather(*(p.evaluate("flag=>window.__drawProof(flag)",play) for p in group[k:k+2]))
            await until(lambda rs:all(a['frames']>b['frames'] for a,b in zip(rs,before)),85,group,interval=.25)
    async def release_memory(page):
        if compact_heap:
            # V8's synchronous full collection is a test-only memory control.
            # It does not edit simulation time, packets, render state or votes.
            await page.evaluate("() => { window.gc(); }")
        else:await page.request_gc()
    async def collect_garbage(stage):
        # Two tiles on the same Chromium board share a JS heap. Request garbage
        # collection once per board and report each heap only once. No game
        # fields, pending messages or callbacks are touched.
        if not drawDelay:return
        views=boards if wall else pages
        async def memory():
            return await asyncio.gather(*(p.evaluate("performance.memory.usedJSHeapSize") for p in views))
        before=await memory()
        for i in range(0,len(views),2):
            await asyncio.gather(*(release_memory(p) for p in views[i:i+2]))
            await asyncio.sleep(.15)
        note('render process collection '+stage,dict(heapsBefore=before,heapsAfter=await memory()))
    async def shot(i,name):
        target=boards[group_for[i]] if wall else pages[i]
        data=await target.screenshot(path=out/(name+'.png'),timeout=150000)
        report['frames'][name]=hashlib.sha256(data).hexdigest()
    async def ready(group):
        if wall:
            await asyncio.gather(*(p.locator('.net-ready').evaluate('el=>el.click()') for p in group))
        else:await asyncio.gather(*(p.locator('.net-ready').click(timeout=80000) for p in group))
    # Establish a coordinator first. Open each subsequent board as one batch,
    # waiting for both real models and two actual 3D frames per viewport.
    for i in range(12):
        pages.append(await seat(i))
        if not drawDelay or i==0 or i%2==1:
            batch=pages[-2:] if drawDelay and i>=3 else pages[-1:]
            rows=await until(lambda group:all(row["loaded"] and row["frames"]>=2 for row in group),110,batch)
            print("seat ready",i+1,round(time.monotonic()-t0),flush=True)
    a=await until(lambda rs:all(r['mesh']==r['connections']==11 and r['loaded'] and len(r['roster'])==12 for r in rs),65)
    assert len({r['id'] for r in a})==len({r['player'] for r in a})==12
    assert len({r['leader'] for r in a})==len({r['match'] for r in a})==1
    assert all(r['host']==r['leader'] and r['session']=='ready' for r in a)
    note("twelve seats, 66 connected WebRTC pairs",a)
    assert all(r['gpu'] and r['triangles']>0 and r['models']==12 for r in a)
    assert a[0]['id']==a[0]['leader']
    assert all(r['rulesRevision']==9 and r['scheduleLocked'] and r['world']==os.getenv('WORLD','jurassic-valley') for r in a)
    assert len({(r['schedule'],r['fingerprint'],r['eventCount']) for r in a})==1
    schedule=a[0]['schedule']
    report.update(course=a[0]['world'],schedule=schedule,rulesRevision=9,events=a[0]['eventCount'])
    first=[r['frames'] for r in a]
    await draw(pages[:per] if wall else pages[:1])
    await shot(0,'online-lobby')
    if os.environ.get('LOSS_ONLY'):
        report['scope']='independent coordinator loss and return'
        await ready(pages)
        a=await until(lambda rs:all(r.get('step',0)>70 and r['live']==12 and r['required']==7 for r in rs))
        note('independent race before coordinator loss',a)
        await draw(pages[:per] if wall else pages[:1])
        await shot(0,'before-disconnect')
        await test_loss(pages,until,collect,shot,collect_garbage)
        report['status']='passed'
        return
    extra=await seat(12)
    b=await until(lambda rs:rs[0]['room']==a[0]['room']+1 and rs[0]['loaded'],110,[extra])
    note('overflow joins next room',b[0])
    if wall:await boards[0].evaluate("document.querySelector('#view12').remove()")
    else:await extra.close()
    # Schedule corruption against the local simulation step. On a loaded GPU,
    # wall timers can fire on opposite sides of a checkpoint in different tabs.
    # Corrupt race distance and a counted reward only once per fault, even on replay.
    await asyncio.gather(*(pg.evaluate("""i=>{
      const game=PrehistoricRushEngine.n.prehistoricRush, f=game.getComponent("gameplay").field, room=game.getComponent("room");
      window.__faults=[];window.__held=null;
      const tick=f.tick;
      f.tick=function(...args){
        const result=tick(...args),t=room.report().step+1;
        if(((i<5 && t===306)||(i<6 && t===506))&&!window.__faults.includes(t)&&room.report().round===1){
          const subject=f.order.find(e=>e.profile.id==="triceratops");
          subject.state.distance+=8;
          subject.eventWins+=1000;
          window.__faults.push(t);
        }
        if(t>520)f.tick=tick;
        return result;
      };
      const witness=setInterval(()=>{
        const {split,confirmed,votes,pending,required}=room.report();
        if(split){window.__held={confirmed,votes,pending,required};clearInterval(witness)}
      },30)
    }""",i) for i,pg in enumerate(pages)))
    note('distance and event reward faults armed',[[306,5],[506,6]])
    await ready(pages)
    a=await until(lambda rs:all(r.get('step',0)>64 and r['live']==12 and r['required']==7 for r in rs))
    assert len({r['match'] for r in a})==1
    note("synchronized grid departure",a)
    if wall:
        await asyncio.gather(*(pg.evaluate("""i=>{
          const key=(code,type)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
          key('KeyW','keydown');key('KeyE','keydown');key('KeyE','keyup');
          if(i===2){key('ArrowLeft','keydown');setTimeout(()=>key('ArrowLeft','keyup'),130)}
          setTimeout(()=>key('KeyW','keyup'),1100)
        }""",i) for i,pg in enumerate(pages)))
    else:
        await asyncio.gather(*(pg.keyboard.down('w') for pg in pages))
        await asyncio.gather(*(pg.keyboard.press('e') for pg in pages))
        await pages[2].keyboard.down('ArrowLeft');await asyncio.sleep(.14);await pages[2].keyboard.up('ArrowLeft')
        await asyncio.sleep(.8)
        await asyncio.gather(*(pg.keyboard.up('w') for pg in pages))
    a=await until(lambda rs:all(r['ability']>=1 for r in rs))
    assert max(r['controlSources'] for r in a)==12
    note('input from twelve controllers',a)
    a=await until(lambda rs:all(r['confirmed']>=320 for r in rs),380)
    note('post-fault observations at first checkpoint',a)
    assert all(r['stats']['corrections']>=1 and 306 in r['faults'] for r in a[:5]) and all(r['stats']['corrections']==0 for r in a[5:])
    assert all(r['required']==7 and r['highestWins']<=r['eventCount'] for r in a)
    note('7 to 5 repaired including coordinator',a)
    a=await until(lambda rs:all(r.get('held') or r['confirmed']>=540 for r in rs),340)
    note('split observations',a)
    assert all(r.get('held')=={'confirmed':500,'votes':6,'pending':520,'required':7} for r in a)
    assert all(506 in r['faults'] for r in a[:6]) and all(not r['faults'] for r in a[6:])
    note('6 to 6 held previous commit',a)
    if a[0]['split']:
        await draw(pages[:per] if wall else pages[:1])
        if await pages[0].evaluate("document.querySelector('.net-state').textContent.includes('Split vote')"):
            await shot(0,'online-split')
    a=await until(lambda rs:all(r['confirmed']>=520 and r['stats']['replays']>0 for r in rs),130)
    assert all(r['highestWins']<=r['eventCount'] and r['required']==7 for r in a)
    note('replay settled the tie',a)
    await pages[-1].evaluate('window.__delay=85')
    prev=a[0]['confirmed']
    a=await until(lambda rs:min(r['confirmed'] for r in rs)>=prev+60,150)
    await pages[-1].evaluate('window.__delay=0')
    note('85 ms outbound delay',a[-1])
    if os.environ.get('QUICK_CHECK'):
        report['status']='partial';return
    # Start timed capture in pairs to avoid synchronized terrain compilation
    # in twelve independent clients sharing a software GPU.
    if drawDelay:
        for i in range(0,len(pages),2):
            await asyncio.gather(*(p.evaluate('window.__drawProof(true)') for p in pages[i:i+2]))
            await asyncio.sleep(.75)
    a=await until(lambda rs:all(r['frames']>first[i] and r['time']>0 for i,r in enumerate(rs)))
    assert all(r['gpu'] and r['frames']>first[i] and r['models']==12 for i,r in enumerate(a))
    if wall:
        await asyncio.gather(*(shot(view,'online-pack-'+str(i+1)) for i,view in enumerate(first_view)))
    else:
        for i in range(12):await shot(i,'online-pack-%02d'%i)
    if scale>1:
        starts=await asyncio.gather(*(p.evaluate('''k=>{
          const native=performance.now.bind(performance),base=native();
          performance.now=()=>base+(native()-base)*k;
          window.__normal=()=>{
            const diff=performance.now()-native();
            performance.now=()=>native()+diff;
          };
          return PrehistoricRushEngine.n.prehistoricRush.getComponent('room').report().step;
        }''',scale) for p in pages))
        note('elapsed time scaled after delayed channel segment',{'scale':scale,'fromTick':starts[0],'allSteps':starts})
    if drawDelay:
        for pct in ((40,65,85,95) if compact_heap else (55,82)):
            await until(lambda rs:all(100*r['eventIndex']>=pct*r['eventCount'] for r in rs),2100,interval=5.0)
            await collect_garbage(f'after {pct}% of events')
    a=await until(lambda rs:all(r['done'] and r['phase']=='results' for r in rs),2100,interval=5.0)
    if scale>1:
        await asyncio.gather(*(p.evaluate('window.__normal()') for p in pages))
        note('normal elapsed time restored before rematch',{'atTick':a[0]['step']})
    note('all twelve complete before results capture',a)
    await collect_garbage('before results renders')
    if wall and drawDelay:
        # A simultaneous switch to the results scene in 12 software WebGL
        # contexts can exhaust host RAM. Show and check each final view in turn
        # while the other clients remain connected to their live room.
        for i,pg in enumerate(pages):
            await draw([pg])
            visible=await until(lambda rs:rs[0]['resultsVisible'],55,[pg])
            if i==0:await shot(0,'online-results')
            await release_memory(boards[group_for[i]])
            print('View at results',i+1,visible[0]['frames'],flush=True)
    else:await draw(pages,count=2)
    a=await collect()
    assert len({r['hash'] for r in a})==1 and all(r['complete'] and r['live']==12 for r in a)
    orders=await asyncio.gather(*(p.evaluate("""()=>PrehistoricRushEngine.n.prehistoricRush.getComponent("gameplay").field.order.map(e=>[e.profile.id,e.finish])""") for p in pages))
    assert all(row==orders[0] for row in orders) and all(t>0 for _,t in orders[0])
    assert sorted(r['place'] for r in a)==list(range(1,13))
    assert all(r['gpu'] and r['frames']>=first[i]+(10 if drawStep>180 else 13) and r['models']==12 for i,r in enumerate(a))
    if drawDelay:assert all(r['deferredDraws']>0 for r in a)
    if drawDelay:note('twelve render samples by round and step',await asyncio.gather(*(p.evaluate('window.__sampledSteps') for p in pages)))
    assert all(r['schedule']==schedule and r['scheduleLocked'] and r['gate']==10 and r['eventIndex']==r['eventCount'] for r in a)
    outcomes=await asyncio.gather(*(p.evaluate('''()=>PrehistoricRushEngine.n.prehistoricRush.getComponent("gameplay").field.order.map(e=>({
      id:e.profile.id,gate:e.gate,eventIndex:e.eventIndex,eventWins:e.eventWins,lastChoice:e.lastChoice,bestMove:e.bestMove,clears:e.clears,misses:e.misses
    }))''') for p in pages))
    assert all(row==outcomes[0] for row in outcomes)
    assert all(e['lastChoice']['i']==e['eventIndex']-1 and e['eventWins']<=e['eventIndex'] for e in outcomes[0])
    note('all twelve views agree on every racer reward, gate and event cursor',outcomes[0])
    note('verified channel state at finish',a)
    assert all(r['connections']==11 and len(r['received'])==11 and min(r['received'])>0 and min(r['sent'])>0 for r in a)
    note('identical finish order and crossing times',{'order':orders[0],'clients':a})
    # Wait for a real results draw in each client before interacting.
    a=await until(lambda rs:all(r.get("resultsVisible") for r in rs),70)
    note('visible result summary',await asyncio.gather(*(p.evaluate('document.querySelector(".tour-summary").textContent') for p in pages)))
    await collect_garbage('after results')
    if not (wall and drawDelay):await shot(0,'online-results')
    if wall:
        await until(lambda rs:all(r['done'] and r['complete'] for r in rs),35)
        await asyncio.gather(*(p.evaluate('document.querySelector(".vr-card button").click()') for p in pages))
    else:await asyncio.gather(*(p.keyboard.press('Enter') for p in pages))
    a=await until(lambda rs:all(r['round']==2 and r['step']>70 for r in rs))
    assert all(r['schedule']==schedule and r['eventIndex']<r['eventCount'] and r['required']==7 for r in a)
    note('twelve-player rematch',a)
    await draw(pages[:per] if wall else pages[:1],True)
    if compact_heap:await collect_garbage('at rematch')
    await test_loss(pages,until,collect,shot,collect_garbage)
    report['status']='passed'

async def test_loss(pages,until,collect,shot,collect_garbage):
    a=await collect()
    host=next(i for i,r in enumerate(a) if r['id']==r['leader'])
    previous=a[host]
    # Navigate the coordinator away while keeping its tab identity for a real reconnect.
    url=pages[host].url
    if os.environ.get('CHECK_REJOIN'):
        # Stall one direct negotiation past the initial open window.
        await pages[host].evaluate("sessionStorage.setItem('test-missing-link','yes')")
    await pages[host].goto("about:blank",wait_until='commit')
    survivors=[p for i,p in enumerate(pages) if i!=host]
    a=await until(lambda rs:all(r['term']==previous['term']+1 and r['leader']!=previous['leader'] and r['humanDrivers']==11 and r['confirmed']>previous['confirmed']+20 for r in rs),100,survivors)
    assert len({r['leader'] for r in a})==1 and all(r['required']==7 for r in a)
    note('election and one AI takeover',a)
    await collect_garbage('before rejoin')
    await pages[host].goto(url,wait_until='commit')
    b=await until(lambda rs:all(r['match']==previous['match'] and r['mesh']==11 and r.get('humanDrivers')==12 and not r.get('joining') for r in rs),110)
    assert b[host]['id']==previous['id'] and b[host]['player']==previous['player']
    assert all(r['schedule']==previous['schedule'] and r['scheduleLocked'] and r['required']==7 for r in b)
    if os.environ.get('CHECK_REJOIN'):
        assert await pages[host].evaluate('window.__missedOffer===true')
        b=await until(lambda rs:all(r['online']==12 and r['connections']==11 and r['mesh']==11 for r in rs),60)
        note('all 66 pairs restored after a missed negotiation',b)
    if drawDelay:
        await pages[host].evaluate('window.__drawProof(true)')
        await until(lambda rs:rs[0]['frames']>b[host]['frames'],40,[pages[host]])
    note('coordinator rejoins its own seat as a client',b)
    await shot(host,'online-rejoin')
async def main():
    with serve() as server:
        server.enable_rooms();threading.Thread(target=server.serve_forever,daemon=True).start()
        async with async_playwright() as pw:
            browser=await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=[
             *(['--js-flags=--optimize-for-size --expose-gc --max-semi-space-size=4'] if compact_heap else []),
             '--allow-loopback-in-peer-connection','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--max-active-webgl-contexts=32','--disable-gpu-watchdog',
             '--disable-dev-shm-usage','--disable-background-networking','--disable-webgl-image-chromium','--disable-breakpad','--enable-precise-memory-info','--disable-accelerated-2d-canvas','--disable-gpu-shader-disk-cache','--disable-skia-runtime-opts','--num-raster-threads=1','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=WebRtcHideLocalIpsWithMdns'])
            report.update(browser=browser.version,compactHeap=compact_heap,extraDrawDelayMs=drawDelay,sampleEveryTicks=drawStep,requestedRaceScale=scale,package=hashlib.sha256((ROOT/"src/game-runtime-semantic-v2.js").read_bytes()).hexdigest(),captureIntervalMs=int(os.getenv('CAPTURE_MS','465')))
            report['files']={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in [
                'src/network/valley-room.js','src/network/race-replica.js','src/domains/prehistoric-rush/trail.js',
                'src/domains/prehistoric-rush/race-field.js','src/render/tour-view.js','src/render/stages.generated.js', 'scenes/project.nexus', 'scenes/stages.nexus', 'scenes/race.nexus', 'scenes/room.nexus', 'scenes/roster.nexus']}
            try:await run(server,browser)
            except BaseException as e:
                report.update(status='failed',failure=repr(e));raise
            finally:
                note(report['status'],report['errors'][:3])
                await browser.close()
if __name__=='__main__':asyncio.run(main())

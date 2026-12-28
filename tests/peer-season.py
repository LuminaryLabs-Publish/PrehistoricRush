"""Twelve isolated browser profiles, real PeerJS DataConnections and real Monarch ticks.
The map view reduces software-rendering cost. Tests corrupt simulation state only.
No synthetic vote, incoming packet, timer advance or direct finish injection.
"""
import asyncio,os,sys,time,json,threading,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from play import serve
out=Path(os.environ.get("RUSH_EVIDENCE",ROOT/'.agent/evidence/monarch-pass-04'))
out.mkdir(parents=True,exist_ok=True)
names=json.loads((ROOT/'tests/fixtures/roster.json').read_text())['roster']
t0=time.monotonic()
report={'status':'running','evidence':[],'errors':[],'frames':{},'mode':'12 separate Chromium contexts, local PeerServer, loopback STUN, real WebRTC, 20 Hz race, course map'}
def note(kind,data):
    item={'seconds':round(time.monotonic()-t0,2),'event':kind,'data':data}
    report['evidence'].append(item)
    print(item['seconds'],kind,str(data)[:190],flush=True)
    (out/'peer-season.json').write_text(json.dumps(report,indent=2)+'\n')
read="""()=>{const game=window.PrehistoricRushEngine?.n?.prehistoricRush,room=game?.getComponent('room');
if(!room||!game.getComponent('gameplay'))return {loading:document.body.innerText.slice(0,90)};
const r=room.report(),g=game.getComponent('gameplay'),f=g.field;
return {...r,roster:r.roster.map(m=>m.racer),player:f.human.profile.id,progress:f.human.track.metres,live:f.order.filter(a=>a.control!=='ai').length,
 time:f.clock,place:f.human.place,ability:f.human.used,complete:f.complete,signals:window.__signals||0,
 connections:[...window.__channels].filter(c=>c.connectionState==='connected'&&c.sctp?.state==='connected').length}}"""
# Observe WebRTC and introduce a bounded one-way delay on the last seat during one segment.
probe="""()=>{
 const Native=window.RTCPeerConnection;window.__channels=new Set();
 window.RTCPeerConnection=class extends Native{constructor(...args){super(...args);window.__channels.add(this)}};
 const emit=RTCDataChannel.prototype.send;
 RTCDataChannel.prototype.send=function(data){
   window.__signals=(window.__signals||0)+1;
   if(window.__delay){const link=this;setTimeout(()=>{if(link.readyState==='open')emit.call(link,data)},window.__delay)}
   else return emit.call(this,data)
 };
}"""
async def run(server,browser):
    base=f'http://127.0.0.1:{server.server_port}/'
    pages=[]
    async def seat(i):
        pg=await browser.new_page(viewport={'width':800,'height':500})
        pg.on('pageerror',lambda e: report['errors'].append([i,str(e.stack or e)[:500]]))
        pg.on('console',lambda e:report['errors'].append([i,e.text[:360]]) if e.type=='error' else None)
        pg.on('crash',lambda p:report['errors'].append([i,'crash']))
        await pg.add_init_script("("+probe+")()")
        await pg.goto(base+"game.html?world=jurassic-valley&online=1&view=map&quality=performance&racer="+names[i%12],wait_until='commit')
        return pg
    async def collect(group=None):
        return list(await asyncio.gather(*(p.evaluate(read) for p in (group or pages))))
    async def until(condition,timeout=75,group=None,interval=.18):
        deadline=time.monotonic()+timeout
        last=0
        while True:
            allr=await collect(group)
            if report['errors']:raise AssertionError(report['errors'][:3])
            if all('player' in r for r in allr) and condition(allr):return allr
            if time.monotonic()>deadline:
                note('timeout',allr);raise TimeoutError(str(allr[0])[:500])
            if time.monotonic()-last>10:
                last=time.monotonic()
                print('waiting',round(last-t0),[(r.get('room'),r.get('mesh'),r.get('step'),r.get('confirmed'),r.get('term'),r.get('votes')) for r in allr],flush=True)
            await asyncio.sleep(interval)
    async def shot(i,name):
        data=await pages[i].screenshot(path=out/(name+'.png'),timeout=100000)
        report['frames'][name]=hashlib.sha256(data).hexdigest()
    async def ready(group):
        await asyncio.gather(*(p.locator('.net-ready').click(timeout=30000) for p in group))
    if os.environ.get('LOSS_ONLY'):
        for i in range(12):
            pages.append(await seat(i));await asyncio.sleep(.8)
        a=await until(lambda rs:all(r['mesh']==11 and r['loaded'] for r in rs),80)
        note('migration test lobby',a)
        await ready(pages)
        await until(lambda rs:all(r.get('step',0)>66 for r in rs))
        await test_loss(pages,until,collect,shot)
        report['status']='passed'
        return
    for i in range(12):
        pages.append(await seat(i))
        await asyncio.sleep(.65)
    a=await until(lambda rs:all(r['mesh']==r['connections']==11 and r['loaded'] and len(r['roster'])==12 for r in rs),65)
    assert len({r['id'] for r in a})==len({r['player'] for r in a})==12
    assert len({r['leader'] for r in a})==len({r['match'] for r in a})==1
    assert all(r['host']==r['leader'] and r['session']=='ready' for r in a)
    note("twelve seats, 66 connected WebRTC pairs",a)
    await shot(0,'online-lobby')
    extra=await seat(12)
    b=await until(lambda rs:rs[0]['room']==a[0]['room']+1 and rs[0]['loaded'],30,[extra])
    note('overflow joins next room',b[0]);await extra.close()
    await ready(pages)
    a=await until(lambda rs:all(r.get('step',0)>64 and r['live']==12 and r['required']==7 for r in rs))
    assert len({r['match'] for r in a})==1
    note("synchronized grid departure",a)
    await asyncio.gather(*(pg.keyboard.down('w') for pg in pages))
    await asyncio.gather(*(pg.keyboard.press('e') for pg in pages))
    await pages[2].keyboard.down('ArrowLeft');await asyncio.sleep(.14);await pages[2].keyboard.up('ArrowLeft')
    await asyncio.sleep(.8)
    await asyncio.gather(*(pg.keyboard.up('w') for pg in pages))
    a=await until(lambda rs:all(r['ability']>=1 for r in rs))
    assert max(r['controlSources'] for r in a)==12
    note('input from twelve controllers',a)
    await shot(3,'online-pack')
    # Real, conflicting distance values in the live Triceratops controller.
    async def disagree(count):
        a=await collect()
        target=(max(r['step'] for r in a)//20+3)*20
        await asyncio.gather(*(pg.evaluate("""tick=>{
          const g=PrehistoricRushEngine.n.prehistoricRush,f=g.getComponent('gameplay').field;
          const handle=setInterval(()=>{const s=g.getComponent('room').report().step;
            if(s>=tick-16){clearInterval(handle);f.order.find(e=>e.profile.id==='triceratops').state.distance+=8;window.__fault=s}
          },5)
        }""",target) for pg in pages[:count]))
        note('distance drift injected',{'clients':count,'checkpoint':target})
        return target
    target=await disagree(5)
    a=await until(lambda rs:all(r['confirmed']>=target for r in rs),30)
    assert all(r['stats']['corrections']>=1 for r in a[:5]) and all(r['stats']['corrections']==0 for r in a[5:])
    assert all(r['required']==7 for r in a)
    note('7 to 5 repaired including coordinator',a)
    target=await disagree(6)
    a=await until(lambda rs:all(r['split'] and r['pending']==target and r['votes']==6 and r['confirmed']==target-20 for r in rs),30)
    note('6 to 6 held previous commit',a)
    await shot(0,'online-split')
    a=await until(lambda rs:all(r['confirmed']>=target and r['stats']['replays']>0 for r in rs),25)
    note('replay settled the tie',a)
    await pages[-1].evaluate('window.__delay=85')
    prev=a[0]['confirmed']
    a=await until(lambda rs:min(r['confirmed'] for r in rs)>=prev+60,25)
    await pages[-1].evaluate('window.__delay=0')
    note('85 ms outbound delay',a[-1])
    if os.environ.get('QUICK_CHECK'):return
    a=await until(lambda rs:all(r['done'] and r['phase']=='results' for r in rs),720,interval=2.0)
    assert len({r['hash'] for r in a})==1 and all(r['complete'] and r['live']==12 for r in a)
    orders=await asyncio.gather(*(p.evaluate("""()=>PrehistoricRushEngine.n.prehistoricRush.getComponent("gameplay").field.order.map(e=>[e.profile.id,e.finish])""") for p in pages))
    assert all(row==orders[0] for row in orders) and all(t>0 for _,t in orders[0])
    assert sorted(r['place'] for r in a)==list(range(1,13))
    note('identical finish order and crossing times',{'order':orders[0],'clients':a})
    await shot(0,'online-results')
    await asyncio.gather(*(p.keyboard.press('Enter') for p in pages))
    a=await until(lambda rs:all(r['round']==2 and r['step']>70 for r in rs))
    note('twelve-player rematch',a)
    await test_loss(pages,until,collect,shot)
    report['status']='passed'

async def test_loss(pages,until,collect,shot):
    a=await collect()
    host=next(i for i,r in enumerate(a) if r['id']==r['leader'])
    previous=a[host]
    # Navigate the coordinator away while keeping its tab identity for a real reconnect.
    url=pages[host].url
    await pages[host].goto("about:blank")
    survivors=[p for i,p in enumerate(pages) if i!=host]
    a=await until(lambda rs:all(r['term']==previous['term']+1 and r['leader']!=previous['leader'] and r['humanDrivers']==11 and r['confirmed']>previous['confirmed']+20 for r in rs),50,survivors)
    assert len({r['leader'] for r in a})==1 and all(r['required']==7 for r in a)
    note('election and one AI takeover',a)
    await pages[host].goto(url,wait_until='commit')
    b=await until(lambda rs:all(r['match']==previous['match'] and r['mesh']==11 and r.get('humanDrivers')==12 and not r.get('joining') for r in rs),55)
    assert b[host]['id']==previous['id'] and b[host]['player']==previous['player']
    note('coordinator rejoins its own seat as a client',b)
    await shot(host,'online-rejoin')
async def main():
    with serve() as server:
        server.enable_rooms();threading.Thread(target=server.serve_forever,daemon=True).start()
        async with async_playwright() as pw:
            browser=await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=[
             '--allow-loopback-in-peer-connection','--disable-gpu','--disable-accelerated-2d-canvas',
             '--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=WebRtcHideLocalIpsWithMdns'])
            report['browser']=browser.version
            try:await run(server,browser)
            except BaseException as e:
                report.update(status='failed',failure=repr(e));raise
            finally:
                note(report['status'],report['errors'][:3])
                await browser.close()
if __name__=='__main__':asyncio.run(main())

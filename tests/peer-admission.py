"""Drop the first direct dial following discovery. Both clients use real PeerJS."""
from pathlib import Path
import os
import sys
from threading import Thread
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from play import serve

ENTER = """async ([pick, interrupt])=>{
  const {joinValley}=await import('/src/network/valley-room.js');
  const {project}=await import('/src/shared/project.js');
  await import('/vendor/peerjs-1.5.5/peerjs.min.js');
  const dial=Peer.prototype.connect;
  window.attempts=[];
  if(interrupt){
    Peer.prototype.connect=function(id,options){
      if(id.startsWith('pr4-')){
        attempts.push(id);
        if(attempts.length===1)return null;
      }
      return dial.call(this,id,options);
    };
  }
  try{
    window.room=await joinValley(pick,()=>{},project['jurassic-valley'].recipe);
    return [room.report(),attempts];
  }finally{Peer.prototype.connect=dial}
}"""

with serve() as server, sync_playwright() as playwright:
    server.enable_rooms()
    Thread(target=server.serve_forever, daemon=True).start()
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=[
        '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
        '--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    try:
        leader,guest=browser.new_page(),browser.new_page()
        for page in (leader,guest):
            page.goto(f'http://127.0.0.1:{server.server_port}/runner-tuning.json')
        initial,_=leader.evaluate(ENTER,['triceratops',False])
        joined,attempts=guest.evaluate(ENTER,['velociraptor',True])
        assert len(attempts)>=2 and set(attempts)=={initial['id']},attempts
        assert initial['room']==joined['room'] and initial['match']==joined['match']
        assert [m['racer'] for m in joined['roster']]==['triceratops','velociraptor']
        assert leader.evaluate('room.report().mesh')==joined['mesh']==1
        print('Initial dial dropped. Both racers joined the same room on one data channel.')
        for page in (guest,leader):
            page.evaluate('room.disconnect()')
    finally:
        browser.close()

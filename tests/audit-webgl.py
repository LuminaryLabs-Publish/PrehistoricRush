"""Check the 12-view race independently from any additional rematch/recovery attempt."""
from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parents[1]
e=root/'.agent/evidence/release/8'
manifest=json.loads((e/'package.json').read_text())
trials={}
for run in ['full-heap-cap','full','.']:
 folder=e/run
 path=folder/'peer-tour.json'
 if not path.exists():continue
 r=json.loads(path.read_text())
 if r['status']=='running':continue
 assert r['package']==manifest['files']['src/game-runtime-semantic-v2.js']
 steps={v['event']:v['data'] for v in r['evidence']}
 for k,h in r['frames'].items():assert hashlib.sha256((folder/(k+'.png')).read_bytes()).hexdigest()==h
 info={'mode':r['mode'],'overall':r['status'],'race':'incomplete','rematch':'unverified','rejoin':'unverified'}
 trials['shared' if run=='.' else run]=info
 if 'identical finish order and crossing times' not in steps:continue
 start=steps['twelve seats, 66 connected WebRTC pairs']
 assert len(start)==len({p['id'] for p in start})==len({p['player'] for p in start})==12
 assert len({p['match'] for p in start})==len({p['fingerprint'] for p in start})==1
 assert all(p['mesh']==p['connections']==11 and p['models']==12 and p['gpu'] and p['loaded'] and p['triangles']>0 for p in start)
 assert steps['overflow joins next room']['room']==start[0]['room']+1
 assert all(p['live']==12 and p['ability'] for p in steps['input from twelve controllers'])
 fix=steps['7 to 5 repaired including coordinator']
 assert fix[0]['id']==fix[0]['leader']
 assert all(p['required']==7 and p['confirmed']>=320 for p in fix)
 assert all(306 in p['faults'] and p['stats']['corrections']>0 for p in fix[:5])
 assert all(p['stats']['corrections']==0 for p in fix[5:])
 split=steps['6 to 6 held previous commit']
 assert len(split)==12 and all(p['held']==dict(confirmed=500,votes=6,pending=520,required=7) for p in split)
 assert all(p['stats']['replays']>=1 and p['confirmed']>=520 for p in steps['replay settled the tie'])
 assert '85 ms outbound delay' in steps
 finish=steps['identical finish order and crossing times']
 clients=finish['clients']
 assert len({p['hash'] for p in clients})==1 and len(clients)==12
 assert {p['id'] for p in clients}=={p['id'] for p in start}
 assert len(finish['order'])==12 and {r[0] for r in finish['order']}=={p['player'] for p in start}
 times=[row[1] for row in finish['order']]
 assert min(times)>0 and sorted(times)==times
 for i,c in enumerate(clients):
  assert c['gpu'] and c['models']==12 and c['triangles']>0 and c['frames']-start[i]['frames']>12
  assert c['done'] and c['complete'] and c['phase']=='results' and c['required']==7 and c['live']==12
  assert c['connections']==c['mesh']==len(c['received'])==len(c['sent'])==11 and min(c['received'])>0 and min(c['sent'])>0
  assert finish['order'][c['place']-1][0]==c['player']
 info.update(race='passed',world=start[0]['course'],clients=len(clients),pairs=sum(c['connections'] for c in clients)//2,
             hash=clients[0]['hash'],intervalMs=r['captureIntervalMs'],gameFrames=[c['frames']-start[i]['frames'] for i,c in enumerate(clients)],
             winningTime=times[0],lastTime=times[-1])
 if 'twelve-player rematch' in steps:
  again=steps['twelve-player rematch']
  assert len(again)==12 and all(p['round']==2 and p['step']>70 for p in again)
  info['rematch']='passed'
 if 'coordinator rejoins its own seat as a client' in steps:
  loss=steps['election and one AI takeover'];back=steps['coordinator rejoins its own seat as a client']
  assert len(loss)==11 and all(c['term']==2 and c['humanDrivers']==11 and c['required']==7 for c in loss)
  assert len(back)==12 and all(c['humanDrivers']==12 and not c['joining'] for c in back)
  assert {c['id']:c['player'] for c in back}=={c['id']:c['player'] for c in start}
  info['rejoin']='passed'
assert trials['shared']['overall']=='passed' and trials['full-heap-cap']['race']=='passed'
(e/'browser-audit.json').write_text(json.dumps(trials,indent=2)+'\n')
for k,v in trials.items():print(k,v['race'],v['rematch'],v['rejoin'],v.get('hash'))

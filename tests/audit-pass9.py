"""Verify one delivered Pass 9 build with its actual WebGL and local PeerJS evidence."""
from pathlib import Path
from hashlib import sha256
import json,sys
root=Path(__file__).resolve().parents[1]
d=root/'.agent/evidence/release/9'
load=lambda f:json.loads((d/f).read_text())
sha=lambda f:sha256(f.read_bytes()).hexdigest()
package=load('package.json')
for f,h in package['files'].items():assert sha(root/f)==h,f
def verify(path,*,expected='passed'):
 t=load(path)
 assert t['status']==expected and not t['errors'],path
 for f,h in t['frames'].items():assert sha((d/path).parent/(f+'.png'))==h,f
 for f,h in t.get('files',{}).items():assert package['files'][f]==h,f
 return t
initial=load('router/initial-package.json')
assert sorted(k for k in set(initial['files'])|set(package['files']) if package['files'].get(k)!=initial['files'].get(k))==['src/network/race-replica.js','src/network/valley-room.js']
assert sha(d/'router/original.js')==initial['files']['src/network/race-replica.js']
resume=load('router/pre-resume-package.json')
assert sha(d/'router/original-valley-room.js')==resume['files']['src/network/valley-room.js']
assert [k for k,h in resume['files'].items() if h!=package['files'][k]]==['src/network/valley-room.js']
matrix=load('rooms/matrix.json')['reports']
assert len(matrix)==60 and len(set((r['world'],r['drivers']) for r in matrix))==60
for r in matrix:
 assert r['drivers']+r['ai']==12 and r['votes']==r['drivers']//2+1 and r['replay']==[100,260]
stages=[m for m in matrix if m['drivers']==12]
result={'package':package['sha256'],'rooms':{},'controls':'Synthetic input, 20 Hz physics on 12 loopback WebRTC clients. Rendering sampled. No claim about WAN, 12 devices or human play.'}
for m in stages:
 w=m['world'];path=Path('rooms')/w
 if '--partial' in sys.argv and not (d/path/'verified.json').is_file():continue
 v=load(path/'verified.json')
 separate=v['status']=='passed-in-two-sessions'
 if separate:
  assert w=='volcanic-highlands'
  room=verify(path/'peer-tour.json',expected='failed')
  assert room.get('failure')=='TimeoutError()' and room['evidence'][-2]['event']=='twelve-player rematch'
  assert v['recoveryReport']=='volcanic-recovery/peer-tour.json'
  other=verify(Path('rooms')/v['recoveryReport'])
  assert other['course']==w and other['schedule']==m['schedule'] and other['requestedRaceScale']==1
  assert v['recoveryFrames']==other['frames'] and other['files']==room['files']
 else:
  assert v['status']=='passed'
  room=verify(path/'peer-tour.json')
 assert v['package']==package['sha256'] and v['expected']==m
 assert v['splitWitnesses']==v['webglViews']==v['voters']==12
 proof={r['event']:r['data'] for r in room['evidence']}
 assert all(k in proof for k in ['overflow joins next room','input from twelve controllers','85 ms outbound delay','visible result summary'])
 assert v['pairs']==66 and v['matches']==1 and v['corrections']>=5 and v['replays']>=12
 assert v['frames']==room['frames']
 assert 'src/network/race-replica.js' in room['files']
 lobby=proof['twelve seats, 66 connected WebRTC pairs']
 assert len({r['id'] for r in lobby})==12
 assert all(r['gpu'] and r['models']==12 and r['connections']==11 and r['schedule']==m['schedule'] for r in lobby)
 corrected=proof['7 to 5 repaired including coordinator']
 assert sum(r['stats']['corrections']>0 for r in corrected)==5
 held=proof['6 to 6 held previous commit']
 assert all(r['held']==dict(confirmed=500,votes=6,pending=520,required=7) for r in held)
 assert all(r['stats']['replays']>=1 for r in proof['replay settled the tie'])
 final=proof['identical finish order and crossing times']
 assert len(final['order'])==12 and all(r['done'] and r['complete'] and r['gpu'] and r['models']==12 and r['eventIndex']==m['events'] and r['gate']==10 and r['hash']==v['hash'] for r in final['clients'])
 assert len(proof['twelve-player rematch'])==12
 assert all(t['round']==2 and t['step']>70 and t['required']==7 for t in proof['twelve-player rematch'])
 if separate:
  migration={r['event']:r['data'] for r in other['evidence']}
  assert 'election and one AI takeover' not in proof
  seat= migration['twelve seats, 66 connected WebRTC pairs']
  assert len(seat)==12 and all(r['connections']==11 and r['gpu'] and r['models']==12 for r in seat)
  assert seat[0]['match']!=lobby[0]['match']
  assert 'independent race before coordinator loss' in migration
 else: migration,seat=proof,lobby
 change=migration['election and one AI takeover']
 restored=migration['coordinator rejoins its own seat as a client']
 assert len(change)==11 and len(restored)==12
 assert len({r['leader'] for r in change})==1
 assert all(r['required']==7 and r['humanDrivers']==11 and r['leader']!=seat[0]['id'] for r in change)
 assert all(r['mesh']==11 and r['humanDrivers']==12 and r['required']==7 for r in restored)
 assert any(r['id']==seat[0]['id'] and r['player']==seat[0]['player'] for r in restored)
 result['rooms'][w]={k:v[k] for k in ['clock','pairs','voters','webglViews','hash','seconds','splitWitnesses','corrections','replays','extraDrawDelayMs']}
 result['rooms'][w]['raceReportStatus']=room['status']
 result['rooms'][w]['recoverySession']='separate after rematch timeout' if separate else 'same room'
if '--partial' in sys.argv:
 print(result);sys.exit()
assert len(result['rooms'])==5
cup=verify('cup.json')
assert cup['pause'] and cup['resumed'] and cup['duplicateRejected'] and len(cup['rounds'])==5
assert cup['profile']['cups']==1 and len(cup['profile']['bests'])==5
device=verify('device.json')
assert len(device['samples'])==2 and all(not x['lost'] for x in device['samples'])
views=load('views/samples.json')
assert all(package['files'][k]==h for k,h in views['files'].items())
assert len(views['samples'])>=15 and not views['errors'] and views['status']=='passed'
assert all(sha(d/'views'/r['image'])==r['sha256'] for r in views['samples'])
assert len(views['jumps'])==5 and all(t['jump'] for t in views['jumps'])
review=load('review.json')
assert review['invalid']==0 and review['races']==7200 and review['views']['status']=='passed'
assert all(k['rooms']['status']==result['rooms'][w]['raceReportStatus'] for w,k in review['worlds'].items())
result['choicePairs']=load('alternative-outcomes.json')['corrected']['totals']['pairs']
result['gameplay']=load('metrics.json')
result['geometryChecks']=review['courseSamples']
result['receipts']=review['factories']
result['renderedCues']=len(views['samples'])
result['cup']=len(cup['rounds'])
result['crossings']=review['crossings']
result['scoring']=load('scoring.json')
result['rollback']=[r['package'] for r in load('rollback.json')]
assert result['rollback']==[8,9,8,9]
assert result['scoring']['rejectedRepeats']==7200
assert result['crossings']==sum(t['events'] for t in stages)*1440*12
assert result['receipts']==35 and result['choicePairs']==2340
assert all(x['atTarget'] for x in load('pacing.json')['worlds'].values())
for name,record in load('races.json')['files'].items():
 assert sha(root/name)==record
 if name.startswith('src/'):assert package['files'][name]==record
assert result['gameplay']['finishers']==86400 and result['gameplay']['stalls']==0
for t in load('rollback.json'):
 assert t['sha256']==(package if t['package']==9 else load('../8/package.json'))['sha256']
result['timing']=load('timed-boundaries.json')['results']
assert sum(t['ticks'] for t in result['timing'])==10800
assert sum(t['boundaries'] for t in result['timing'])==720
assert sum(t['tickChecks'] for t in load('views/geometry.json')['evidence'])==9680
for w,r in result['rooms'].items():
 assert r['clock']==1 and r['pairs']==66 and r['corrections']>=5 and r['replays']>=12
result['display']=load('display-comparison.json')['runs']
assert result['display']['9']['package']==result['package']
assert result['display']['8']['package']==load('../8/package.json')['sha256']
result['separateRecovery']=[w for w,t in result['rooms'].items() if t['raceReportStatus']=='failed']
result['status']='race and majority passed, separate recovery test' if result['separateRecovery'] else 'passed'
(d/'audit-pass9.json').write_text(json.dumps(result,indent=2)+'\n')
print('Pass 9 audit verified',result['package'],result['crossings'],'crossings,',len(result['rooms']),'WebGL races')

"""Replay the saved traces by driver, starting row and event type. Descriptive only."""
from pathlib import Path
import collections as c,json
root=Path(__file__).resolve().parents[1]
ev=root/'.agent/evidence'
d=ev/'release/9'
roster=json.loads((root/'tests/fixtures/roster.json').read_text())['roster']
stages=json.loads((root/'src/render/stages.generated.js').read_text().split('=',1)[1].strip().rstrip(';'))
output={'method':'Use the observed outcomes at each crossing. Front = slots 9 to 11. Each row averages over its own racers. Potential surge seconds sum rule durations before overlap, expiry and contacts. These descriptive comparisons do not establish cause or player skill.','byWorld':{}}
aggregate=c.defaultdict(c.Counter)
def summarize(s):
 def scaled(k):return round(s[k]/s['starts'],4)
 return dict(starts=s['starts'],wins=s['wins'],winPct=round(100*scaled('wins'),2),
  averagePlace=scaled('place'),averageFirstMarkerPlace=scaled('first'),gateClears=scaled('gate'),shortcuts=scaled('cut'),freePasses=scaled('pass'),blocked=scaled('blocked'),staminaPickups=scaled('rest'),misses=scaled('miss'),potentialSurgeSeconds=scaled('boost'),potentialDragSeconds=scaled('drag'))
for w,asset in stages.items():
 ms=asset['stage']['events']
 raw=c.defaultdict(c.Counter)
 for rotation in range(12):
  run=json.loads((d/(w+'-%02d.json'%rotation)).read_text())
  for race in run['races']:
   for pos,r in enumerate(race['choices'],1):
    slot=(roster.index(r['id'])+rotation)%12
    if pos==1:assert race['winnerSlot']==slot
    if r['id']==race['player']:assert slot==race['playerSlot']
    group=('fixture' if r['id']==race['player'] else 'AI')+(' front' if slot>=9 else ' other')
    vals=raw[group]
    vals.update(starts=1,wins=int(pos==1),place=pos,first=r['log'][0][2])
    for i,t,place,outcome,*rest in r['log']:
     kind=ms[i]['type']
     if outcome=='clear':
      vals[kind]+=1
      vals['boost']+={'pass':.68,'cut':1.15,'gate':2.5,'rest':0}[kind]
     elif outcome=='miss':
      vals['drag']+=1.1 if kind=='gate' else .55
     vals[outcome]+=1
 for group,vals in raw.items():aggregate[group].update(vals)
 output['byWorld'][w]={k:summarize(v) for k,v in raw.items()}
 print(w,[(k,r['wins'],r['gateClears'],r['potentialSurgeSeconds'],r['blocked']) for k,r in output['byWorld'][w].items()],flush=True)
output['all']={k:summarize(v) for k,v in aggregate.items()}
assert sum(g['starts'] for g in output['all'].values())==86400
assert sum(g['wins'] for g in output['all'].values())==7200
(d/'grid-events.json').write_text(json.dumps(output,indent=2)+'\n')

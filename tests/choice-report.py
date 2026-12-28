"""Summarize alternative paths and the timing of scripted commitments under traffic."""
from pathlib import Path
import json, collections, statistics
out=Path(__file__).resolve().parents[1]/'.agent/evidence/release/9'
result={'definition':'At 48 m from each marker, try the free route and the correctly timed risky route from the same controller checkpoint. Distinct means the free attempt avoided the obstacle and the other attempt yielded speed or stamina. Failed or blocked attempts remain in the denominator. Intervals are separated by driver and use simulation ticks. These scripted drivers do not establish human perception.'}
def timing(seq):
 return {'intervals':len(seq),'median':statistics.median(seq)/20 if seq else None,'pct3to5':round(100*sum(60<=v<=100 for v in seq)/len(seq),3) if seq else None}
for key,path in [('first','candidate-a/branches.json'),('corrected','branches.json')]:
 data=json.loads((out/path).read_text())
 totals=collections.Counter()
 worlds={}
 for world,runs in data['worlds'].items():
  assert len(set(x['id'] for x in runs))==12
  c=collections.Counter();allgaps=[];reachable=[];byPhase=collections.defaultdict(list)
  for run in runs:
   prev=last=None
   log=run['log'];assert all(n==item['i'] for n,item in enumerate(log))
   clears=sum(e['kind']=='gate' and e['risk']['outcome']=='clear' for e in log)
   c['gateClears']+=clears;c['speciesClearing']+=int(clears>0)
   for e in log:
    c['pairs']+=1
    c['safe']+=int(e['safe']['outcome']=='safe')
    c['distinct']+=int(e['distinct'])
    if not e['distinct']:
     c['uncertain or same effect']+=1
     c['not distinct / '+e['kind']+' / '+e['risk']['outcome']]+=1
    t=round(e['commit']*20)
    if prev is not None:
     delta=t-prev;allgaps.append(delta)
     byPhase['launch' if t<300 else 'finish' if run['finish']-e['commit']<=20 else 'middle'].append(delta)
    prev=t
    if e['distinct']:
     if last is not None:reachable.append(t-last)
     last=t
  assert key!='corrected' or c['speciesClearing']==12
  totals.update(c)
  worlds[world]={'measured':c,'scriptedIntervals':timing(allgaps),'scriptedByPhase':{k:timing(v) for k,v in byPhase.items()},'betweenDistinctOutcomes':timing(reachable)}
 result[key]={'totals':totals,'worlds':worlds}
for w,r in result['corrected']['worlds'].items():
 print(w,r['scriptedIntervals']['pct3to5'],r['betweenDistinctOutcomes']['pct3to5'],[v['pct3to5'] for v in r['scriptedByPhase'].values()])
(out/'alternative-outcomes.json').write_text(json.dumps(result,indent=2))

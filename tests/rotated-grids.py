"""Replay the same 120 input scripts on each of 12 spawns and verify all 17,280 finishes."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import median
from collections import Counter
import json,os,subprocess
root=Path(__file__).resolve().parents[1]
out=Path(os.environ.get('RUSH_EVIDENCE',root/'.agent/evidence/monarch-pass-04'))
out.mkdir(exist_ok=True,parents=True)
base=json.loads((root/'tests/fixtures/fixed-grid.json').read_text())
def run(i):
 path=out/f'grid-{i:02}.json'
 subprocess.run(['node','tests/balance-season.mjs','.',path,str(i)],cwd=root,check=True,stdout=subprocess.DEVNULL)
 data=json.loads(path.read_text())
 for k in ['world','seed','plans','inputDigests','dt','goalDistance']:assert data[k]==base[k]
 assert data['rotation']==i
 assert {(r['player'],r['scenario']) for r in data['races']}=={(r['player'],r['scenario']) for r in base['races']}
 print('Grid',i,'finished',data['summary']['finishes'],flush=True)
 return data['races']
with ThreadPoolExecutor(max_workers=4) as pool:
 rows=sum(pool.map(run,range(12)),[])
assert len(rows)==1440 and len(set((r['player'],r['scenario'],r['playerSlot']) for r in rows))==1440
assert all(len(set(r['order']))==12 and r['finish']==sorted(r['finish']) and len(r['finish'])==12 and r['minSpeed']>0 and r['finish'][0]>0 and r['order'][r['place']-1]==r['player'] for r in rows)
def summary(records):
 return dict(races=len(records),finishes=sum(len(r['finish']) for r in records),stalls=sum(r['minSpeed']<=0 for r in records),
   medianGap=round(median(r['gap'] for r in records),3),maxGap=max(r['gap'] for r in records),medianContacts=median(r['contacts'] for r in records),
   maxContacts=max(r['contacts'] for r in records),longestRecovery=max(r['maxRecovery'] for r in records),
   aiWins=Counter(r['order'][0] for r in records if r['place']!=1),playerWins=Counter(r['player'] for r in records if r['place']==1))
report={'pass3FixedGrid':summary(base['races']),'rotated':summary(rows),'winsBySlot':Counter(r['winnerSlot'] for r in rows),
 'playerWinsBySlot':Counter(r['playerSlot'] for r in rows if r['place']==1),'method':base['mode'],'step':base['dt'],'seed':base['seed'],'inputDigests':base['inputDigests']}
assert report['rotated']['finishes']==17280
(out/'rotations.json').write_text(json.dumps(report,indent=2)+'\n')
print(report['rotated'])

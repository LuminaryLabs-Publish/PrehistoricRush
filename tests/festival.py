"""Run all five courses against identical input schedules and every spawn on the live controller."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import subprocess,json,sys,time,os,hashlib,statistics
from collections import Counter
root=Path(__file__).resolve().parents[1]
worlds=['jurassic-valley','desert-plains','swamp-basin','volcanic-highlands','coastal-jungle']
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def simulation():
 paths=sorted((root/'src/racers').rglob('*.js'))+[root/'src/domains/prehistoric-rush'/p for p in ['race-field.js','valley-rules.js','racer-implementation.js','player-implementation.js','gameplay-implementation.js','course-implementation.js','trail.js','world-recipes.js','regional-course.js']]+[root/'src/field/traverse.js',root/'scenes/world.nexus',root/'tests/balance-season.mjs']
 return {str(p.relative_to(root)):sha(p) for p in paths}
def run(n):
 start=time.monotonic()
 d=root/'.agent/evidence/release'/str(n)
 d.mkdir(exist_ok=True,parents=True)
 base=json.loads((root/'tests/fixtures/fixed-grid.json').read_text())
 spec=simulation()
 def grid(t):
  w,i=t
  f=d/(w+'-%02d.json'%i)
  subprocess.run(['node','tests/balance-season.mjs','.',f,str(i),w],stdout=subprocess.DEVNULL,cwd=root,check=True)
  r=json.loads(f.read_text())
  assert r['world']==w and r['rotation']==i and r['inputDigests']==base['inputDigests'] and r['dt']==base['dt'] and r['summary']['finishes']==1440
  for row in r['races']:
   assert row['gates']==[10]*12 and row['minSpeed']>0 and len(set(row['order']))==len(row['finish'])==12 and row['finish']==sorted(row['finish']) and row['finish'][0]>0
   if 'choices' in row:
    assert len(row['choices'])==12 and all(len(c['log'])>10 for c in row['choices'])
    del row['choices'] # keep the full trace on disk, aggregate the original compact fields
  print(round(time.monotonic()-start),w,i,r['summary']['contacts']['max'],sum(row['winnerSlot']>=9 for row in r['races']),flush=True)
  return r
 with ThreadPoolExecutor(max_workers=int(os.environ.get("RUSH_JOBS","6"))) as pool:
  grids=list(pool.map(grid,[(w,i) for w in worlds for i in range(12)]))
 assert simulation()==spec
 report={'pass':int(n),'races':7200,'finishes':86400,'stalls':0,'seconds':round(time.monotonic()-start,2),'files':spec,'worlds':{}}
 for w in worlds:
  gs=[r for r in grids if r['world']==w]
  a=[s for r in gs for s in r['races']]
  assert len(set((r['scenario'],r['player'],r['playerSlot']) for r in a))==len(a)==1440
  info={'races':len(a),'finishes':len(a)*12,'front':sum(r['winnerSlot']>=9 for r in a),'medianContacts':statistics.median(r['contacts'] for r in a),'maxContacts':max(r['contacts'] for r in a),'medianSpread':round(statistics.median(r['gap'] for r in a),3),'maxRecovery':max(r['maxRecovery'] for r in a),'successes':sum(sum(r['clears']) for r in a),'misses':sum(sum(r['misses']) for r in a),'winnerBySpecies':Counter(r['order'][0] for r in a),'winsBySlot':Counter(r['winnerSlot'] for r in a)}
  report['worlds'][w]=info
  print(w,info)
 report['digests']={p.name:sha(p) for p in sorted(d.glob('*-??.json')) if p.stem.rsplit('-',1)[0] in worlds}
 assert len(report['digests'])==60
 (d/'races.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':run(sys.argv[1])

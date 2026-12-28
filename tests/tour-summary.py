"""Verify the test receipts, then derive comparable figures from individual finishes."""
from pathlib import Path
import json,hashlib,sys,statistics,collections
root=Path(__file__).resolve().parents[1]
e=root/'.agent/evidence/release'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
read=lambda f:json.loads(f.read_text())
def summarize(n):
 d=e/str(n)
 r=read(d/'races.json')
 pack=read(d/'package.json')
 for key,h in r['files'].items():
  if key.startswith('src/'):assert pack['files'][key]==h,(key,h)
  else: assert sha(e/'8/baseline-tests'/Path(key).name if n<9 else root/key)==h
 full=[]
 sig={}
 for file,h in r['digests'].items():
  assert sha(d/file)==h
  a=read(d/file)
  assert a['dt']==.05
  for item in a['races']:item.pop('choices',None)
  full+=a['races']
  for row in a['races']:
   assert row['gates']==[10]*12 and len(row['order'])==len(set(row['order']))==12
   assert row['order'][row['place']-1]==row['player']
   assert row['finish'][row['place']-1]==row['playerTime']
   sig[(a['world'],row['player'],row['playerSlot'],row['scenario'])]=a['inputDigests']
 assert len(sig)==len(full)==7200
 contacts=sorted(row['contacts'] for row in full)
 wins=collections.Counter(row['order'][0] for row in full)
 players=collections.Counter(row['player'] for row in full if row['place']==1)
 ai={r:w-players[r] for r,w in wins.items()}
 attempts=sum(sum(row['clears'])+sum(row['misses']) for row in full)
 info={'races':len(full),'finishers':sum(len(row['finish']) for row in full),'stalls':sum(row['minSpeed']<=0 for row in full),
  'frontRow':sum(row['winnerSlot']>=9 for row in full),'medianContacts':statistics.median(contacts),'peakContacts':max(contacts),'p95Contacts':contacts[int(len(full)*.95)-1],
  'medianSpread':round(statistics.median(row['gap'] for row in full),3),'maxRecovery':max(row['maxRecovery'] for row in full),
  'shortcutAttempts':attempts,'shortcutsCleared':sum(sum(row['clears']) for row in full),'wins':wins,'byHuman':players,'byAI':ai,
  'bySlot':collections.Counter(row['winnerSlot'] for row in full),'winRange':[min(wins.values()),max(wins.values())],
  'valleyFront':r['worlds']['jurassic-valley']['front'],'valleyPeak':r['worlds']['jurassic-valley']['maxContacts'],
  'sha256':pack['sha256']}
 assert info['finishers']==86400 and not info['stalls'] and len(wins)==12
 if n>=9: (d/'metrics.json').write_text(json.dumps(info,indent=2)+'\n')
 return info,sig
summary={}
for n in range(5,int(sys.argv[1])+1):
 a,sign=summarize(n);summary[n]=a
 if n>5:assert last==sign
 last=sign
 print(n,a['races'],a['finishers'],a['valleyFront'],a['valleyPeak'],a['frontRow'],a['medianContacts'],a['winRange'],flush=True)
(e/str(sys.argv[1])/'comparison.json').write_text(json.dumps(summary,indent=2)+'\n')

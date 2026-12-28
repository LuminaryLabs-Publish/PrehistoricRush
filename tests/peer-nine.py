"""Run the packaged Pass 9 room, preserving all prior attempts. Standard clock by default."""
import hashlib, json, os, subprocess, sys, time
from pathlib import Path
from datetime import datetime,timezone

root=Path(__file__).resolve().parents[1]
proof=root/'.agent/evidence/release/9'
rooms=proof/'rooms'
manifest=json.loads((proof/'package.json').read_text())
game=Path(os.getenv('GAME_ROOT',root.parent/'tour-builds'/manifest['build'])).resolve()
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
def check():
    for f,digest in manifest['files'].items():
        assert sha(game/f)==digest,f
    assert sha(game.with_suffix(game.suffix+'.zip'))==manifest['sha256']
check()
matrix=json.loads((rooms/'matrix.json').read_text())['reports']
by_course={t['world']:t for t in matrix if t['drivers']==12}
assert len(matrix)==60 and len(by_course)==5
for world in (sys.argv[1:] or by_course):
    expected=by_course[world]
    out=rooms/world
    if out.exists():
        old=out.parent/'previous'/world
        old.mkdir(parents=True,exist_ok=True)
        out.rename(old/datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ'))
    out.mkdir()
    env={**os.environ, 'GAME_ROOT':str(game),'RUSH_EVIDENCE':str(out),'WORLD':world,'WALL':os.getenv('WALL','7'),'CAPTURE_MS':'96' if int(os.getenv('DRAW_DELAY_MS',0)) else '1450'}
    for key in ('QUICK_CHECK','LOSS_ONLY'):env.pop(key,None)
    run={'package':manifest['sha256'],'world':world,'expected':expected,
         'extraDrawDelayMs':int(env.get('DRAW_DELAY_MS',0)),'clock':float(env.get('RACE_SCALE','1')),'renderIntervalMs':int(env['CAPTURE_MS']),'views':12,'tiles':int(env['WALL']),
         'harness':sha(root/'tests/peer-tour.py'),'started':datetime.now(timezone.utc).isoformat()}
    saved=rooms/'harness'/(run['harness']+'.py')
    saved.parent.mkdir(exist_ok=True)
    if not saved.exists():saved.write_bytes((root/'tests/peer-tour.py').read_bytes())
    assert sha(saved)==run['harness']
    (out/'run.json').write_text(json.dumps(run,indent=2)+'\n')
    print('Start',world,run['started'],flush=True)
    with (out/'log.txt').open('w') as log:
        ret=subprocess.run([sys.executable,'-u',str(root/'tests/peer-tour.py')],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT)
    assert ret.returncode==0,out/'log.txt'
    check()
    r=json.loads((out/'peer-tour.json').read_text())
    assert r['status']=='passed' and not r['errors']
    assert r['course']==world and r['schedule']==expected['schedule'] and r['events']==expected['events']
    for f,digest in r['files'].items():assert manifest['files'][f]==digest
    for f,digest in r['frames'].items():assert sha(out/(f+'.png'))==digest
    events={e['event']:e['data'] for e in r['evidence']}
    final=events['identical finish order and crossing times']['clients']
    assert len(final)==12 and all(p['fingerprint']==expected['fingerprint'] for p in final)
    summary={**run,'status':'passed','seconds':r['evidence'][-1]['seconds'],'hash':final[0]['hash'],
        'matches':len(set(p['match'] for p in final)),'pairs':sum(p['connections'] for p in final)//2,
        'webglViews':sum(p['gpu'] for p in final),'triangles':[p['triangles'] for p in final],
        'sampleEveryTicks':r['sampleEveryTicks'],'renderCounts':[p['frames'] for p in final],
        'clockStartSteps':events.get('elapsed time scaled after delayed channel segment',{}).get('allSteps'),
        'clockEndStep':events.get('normal elapsed time restored before rematch',{}).get('atTick'),
        'finishOrder':events['identical finish order and crossing times']['order'],
        'corrections':sum(p['stats']['corrections'] for p in final),
        'voters':sum(p['required']==7 for p in final),
        'splitWitnesses':sum(p['held']==dict(confirmed=500,votes=6,pending=520,required=7) for p in final),
        'replays':sum(p['stats']['replays'] for p in final),'events':list(events),
        'frames':r['frames'],'browser':r['browser']}
    assert summary['pairs']==66 and summary['matches']==1 and summary['webglViews']==summary['voters']==summary['splitWitnesses']==12
    (out/'verified.json').write_text(json.dumps(summary,indent=2)+'\n')
    print('Passed',world,summary['seconds'],summary['hash'],flush=True)

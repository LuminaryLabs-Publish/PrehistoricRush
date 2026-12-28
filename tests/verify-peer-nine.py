"""Recheck the recorded 12-way browser trials without launching a new match.

Run without arguments after tests/peer-nine.py to write the five-world summary.
Passing course IDs verifies only those completed trials and writes no summary.
Use --separate-recovery to verify an independent loss trial after a timed-out
post-rematch read. Neither original report may be replaced or marked passed.
"""
from pathlib import Path
import hashlib
import json
import sys

root=Path(__file__).resolve().parents[1]
rooms=root/'.agent/evidence/release/9/rooms'
load=lambda p:json.loads(p.read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
matrix=load(rooms/'matrix.json')['reports']
courses={item['world']:item for item in matrix if item['drivers']==12}
manifest=load(rooms.parent/'package.json')


def separate_receipt(course, recovery):
    """Describe both independent sessions. The first session never passed rejoin."""
    source=rooms/course
    run=load(source/'run.json')
    race=load(source/'peer-tour.json')
    second=load(rooms/recovery/'peer-tour.json')
    evidence={x['event']:x for x in race['evidence']}
    finish=evidence['identical finish order and crossing times']['data']
    views=finish['clients']
    assert len(views)==12
    followup={x['event']:x['data'] for x in second['evidence']}
    digest=(rooms/recovery/'receipt.sha256').read_text().splitlines()[1].split()[0]
    return dict(**run,status='passed-in-two-sessions',raceAttemptStatus=race['status'],
        raceAttemptFailure=race['failure'],raceAttemptSeconds=race['evidence'][-1]['seconds'],
        seconds=evidence['twelve-player rematch']['seconds'],hash=views[0]['hash'],
        matches=len(set(p['match'] for p in views)),pairs=sum(p['connections'] for p in views)//2,
        webglViews=sum(p['gpu'] for p in views),triangles=[p['triangles'] for p in views],
        sampleEveryTicks=race['sampleEveryTicks'],renderCounts=[p['frames'] for p in views],
        clockStartSteps=None,clockEndStep=None,finishOrder=finish['order'],
        corrections=sum(p['stats']['corrections'] for p in views),voters=sum(p['required']==7 for p in views),
        splitWitnesses=sum(p['held']==dict(confirmed=500,votes=6,pending=520,required=7) for p in views),
        replays=sum(p['stats']['replays'] for p in views),events=list(evidence),frames=race['frames'],
        browser=race['browser'],raceEvidence=sha(source/'peer-tour.json'),
        recoveryReport=recovery+'/peer-tour.json',recoveryStatus=second['status'],
        recoveryMatch=followup['independent race before coordinator loss'][0]['match'],
        recoveryFrames=second['frames'],recoverySeconds=second['evidence'][-1]['seconds'],
        recoveryHarness=digest,recoveryEvidence=sha(rooms/recovery/'peer-tour.json'))


def check_files(path,report):
    assert report['package']==manifest['files']['src/game-runtime-semantic-v2.js']
    for name,digest in report['files'].items():assert manifest['files'][name]==digest
    for name,digest in report['frames'].items():assert sha(path/(name+'.png'))==digest


def verify(course,summary=None):
    path=rooms/course
    summary=summary or load(path/'verified.json')
    report=load(path/'peer-tour.json')
    expected=courses[course]
    check_files(path,report)
    assert summary['package']==manifest['sha256'] and summary['expected']==expected
    assert summary['frames']==report['frames'] and not report['errors']
    separate=summary['status']=='passed-in-two-sessions'
    if separate:
        assert summary['raceAttemptStatus']==report['status']=='failed'
        assert summary['raceAttemptFailure']==report['failure']=='TimeoutError()'
        assert summary['raceEvidence']==sha(path/'peer-tour.json')
        assert [x['event'] for x in report['evidence'][-2:]]==['twelve-player rematch','failed']
        assert 'await test_loss(' in (path/'log.txt').read_text()
    else:
        assert report['status']==summary['status']=='passed'
    digest=summary['harness']
    assert digest==sha(rooms/'harness'/(digest+'.py'))
    assert report['course']==course and report['schedule']==expected['schedule']
    assert report['events']==expected['events'] and report['rulesRevision']==9
    assert summary['clock']==report['requestedRaceScale']
    assert summary['extraDrawDelayMs']==report['extraDrawDelayMs']
    assert len(report['viewsPerWindow'])==summary['tiles'] and sum(report['viewsPerWindow'])==12
    required={'online-lobby','online-results'}
    if not separate:required.add('online-rejoin')
    required.update('online-pack-'+str(i+1) for i in range(summary['tiles']))
    assert required.issubset(report['frames'])

    events={e['event']:e['data'] for e in report['evidence']}
    assert list(events)==summary['events']
    lobby=events['twelve seats, 66 connected WebRTC pairs']
    assert len(set(p['player'] for p in lobby))==12
    host=lobby[0]
    assert all(p['match']==host['match'] and p['leader']==host['id'] for p in lobby)
    assert events['overflow joins next room']['room']==host['room']+1
    controls=events['input from twelve controllers']
    assert len(controls)==12 and controls[0]['controlSources']==12
    assert all(p['ability']>=1 and p['live']==12 for p in controls)
    repaired=events['7 to 5 repaired including coordinator']
    split=events['6 to 6 held previous commit']
    replay=events['replay settled the tie']
    assert len(repaired)==len(split)==len(replay)==12
    for i,(a,b,c) in enumerate(zip(repaired,split,replay)):
        assert (306 in a['faults'])==(i<5)==(a['stats']['corrections']>=1)
        assert a['confirmed']>=320 and a['highestWins']<=expected['events']
        assert (506 in b['faults'])==(i<6)
        assert b['held']==dict(confirmed=500,votes=6,pending=520,required=7)
        assert c['confirmed']>=520 and c['stats']['replays']>=1 and c['highestWins']<=expected['events']
        assert a['required']==b['required']==c['required']==7
    assert events['85 ms outbound delay']['confirmed']>=replay[0]['confirmed']+60
    if summary['clock']>1:
        assert events['elapsed time scaled after delayed channel segment']['scale']==summary['clock']
        assert 'normal elapsed time restored before rematch' in events
    else:
        assert 'elapsed time scaled after delayed channel segment' not in events
    finish=events['identical finish order and crossing times']
    final=finish['clients']
    assert sorted(p['place'] for p in final)==list(range(1,13))
    assert finish['order']==summary['finishOrder'] and all(t>0 for _,t in finish['order'])
    outcomes=events['all twelve views agree on every racer reward, gate and event cursor']
    assert len(outcomes)==12 and all(p['gate']==10 and p['eventWins']<=p['eventIndex']==expected['events'] for p in outcomes)
    assert len(events['visible result summary'])==12
    if report.get('sampleEveryTicks'):
        captures=events['twelve render samples by round and step']
        assert len(captures)==12 and all(len({s for n,s in rows if s and n==1})>=10 for rows in captures)
    for start,end in zip(lobby,final):
        assert end['complete'] and end['done'] and end['hash']==summary['hash']
        assert end['match']==host['match'] and end['id']==start['id'] and end['live']==12
        assert end['term']==host['term'] and end['stats']['takeovers']==0
        assert end['confirmed']==end['step'] and end['stats']['commits']==end['step']//20+1
        assert end['player']==start['player'] and end['roster']==start['roster']
        assert end['frames']-start['frames']>=(10 if report.get('sampleEveryTicks',0)>180 else 13)
        assert end['triangles']>0 and end['models']==12
        assert end['nativeTransports']>=11 and len(end['sent'])==len(end['received'])==11
        assert min(end['received'])>0 and min(end['sent'])>0
        for p in (start,end):
            assert p['transport']=='PeerJS' and p['connections']==p['mesh']==11 and p['gpu']
            assert p['scheduleLocked'] and p['fingerprint']==expected['fingerprint']
    rematch=events['twelve-player rematch']
    assert len(rematch)==12 and all(p['step']>70 and p['live']==12 for p in rematch)
    assert all(p['round']==2 and p['required']==7 and p['match']==rematch[0]['match']
               for p in rematch)
    assert all(p['id']==q['id'] and p['player']==q['player'] for p,q in zip(lobby,rematch))
    migration_evidence=events
    prior=rematch
    if separate:
        followup=rooms/summary['recoveryReport']
        second=load(followup)
        check_files(followup.parent,second)
        receipt=(followup.parent/'receipt.sha256').read_text().splitlines()
        assert receipt[0].split()[0]==summary['package']
        digest=receipt[1].split()[0]
        assert digest==summary['recoveryHarness']==sha(rooms/'harness'/(digest+'.py'))
        assert sha(followup)==summary['recoveryEvidence']
        assert second['status']==summary['recoveryStatus']=='passed' and not second['errors']
        assert second['scope']=='independent coordinator loss and return'
        assert second['course']==course and second['schedule']==report['schedule']
        assert second['requestedRaceScale']==report['requestedRaceScale']==1
        assert second['frames']==summary['recoveryFrames'] and 'online-rejoin' in second['frames']
        migration_evidence={e['event']:e['data'] for e in second['evidence']}
        prior=migration_evidence['independent race before coordinator loss']
        assert len(prior)==12 and len({p['id'] for p in prior})==len({p['player'] for p in prior})==12
        assert prior[0]['match']==summary['recoveryMatch'] and prior[0]['match'] not in (host['match'],rematch[0]['match'])
        assert all(p['step']>70 and p['live']==12 and p['required']==7 and p['round']==1 for p in prior)
        assert all(p['gpu'] and p['models']==12 and p['transport']=='PeerJS' and
                   p['connections']==p['mesh']==11 and p['scheduleLocked'] for p in prior)
    migration=migration_evidence['election and one AI takeover']
    rejoin=migration_evidence['coordinator rejoins its own seat as a client']
    assert len(migration)==11 and len(rejoin)==12
    host=prior[0]
    assert all(p['round']==host['round'] and p['required']==7 and p['match']==host['match']
               for p in prior+migration+rejoin)
    assert all(p['leader']==migration[0]['leader']!=host['id'] and p['term']==host['term']+1
               and p['humanDrivers']==11 for p in migration)
    assert all(p['humanDrivers']==12 and p['mesh']==11 and not p['joining'] for p in rejoin)
    assert all(a['id']==b['id'] and a['player']==b['player'] for a,b in zip(prior,rejoin))
    draws=[p['frames'] for p in final]
    return dict(world=course,package=summary['package'],seconds=summary['seconds'],status=summary['status'],
                separateRecovery=summary.get('recoveryReport'),recoverySeconds=summary.get('recoverySeconds'),
                clients=len(final),pairs=sum(p['connections'] for p in final)//2,
                raceTicks=final[0]['step'],commitsPerSeat=final[0]['stats']['commits'],
                raceTakeovers=max(p['stats']['takeovers'] for p in final),
                eventCount=expected['events'],schedule=expected['schedule'],hash=summary['hash'],
                webgl2=sum(p['gpu'] for p in final),renderedFramesAtFinish=[min(draws),max(draws)],
                repairedAt320=sum(p['stats']['corrections']>0 for p in repaired),
                splitWitnesses=len(split),replayWitnesses=len(replay),newTerm=migration[0]['term'],
                rejoined=len(rejoin),elapsedClockAfterFaults=summary['clock'],
                sparseDrawDelayMs=summary['extraDrawDelayMs'],evidence=sha(path/'peer-tour.json'))


assert len(courses)==5
if sys.argv[1:2]==['--separate-recovery']:
    course,recovery=sys.argv[2:]
    summary=separate_receipt(course,recovery)
    print(json.dumps(verify(course,summary),indent=2))
    (rooms/course/'verified.json').write_text(json.dumps(summary,indent=2)+'\n')
    sys.exit()
verified=[verify(c) for c in (sys.argv[1:] or courses)]
print(json.dumps(verified,indent=2))
if not sys.argv[1:]:
    (rooms/'verified.json').write_text(json.dumps(verified,indent=2)+'\n')

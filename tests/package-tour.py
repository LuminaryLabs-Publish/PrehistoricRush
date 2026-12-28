from pathlib import Path
import sys,hashlib,zipfile,json,os,shutil
root=Path(__file__).resolve().parents[1]
n=sys.argv[1]
out=root/'.agent/evidence/release'/n
out.mkdir(exist_ok=True,parents=True)
name='PrehistoricRush-Monarch-0.0.8-Pass'+n
target=Path(os.environ.get('DIST',root.parent/'tour-builds'))
target.mkdir(exist_ok=True,parents=True)
z=target/(name+'.zip')
dest=target/name
paths=[root/f for f in ['index.html','game.html','menu.html','charactercreator.html','play.py','PLAY.txt','runner-tuning.json','game-scenes.json','kit-composition.json','flock-generation.json','tools/rooms/peer-server.cjs','tools/rooms/NOTICES.txt']]
for folder in ('src','assets','vendor','kits','scenes'):
 paths+=[f for f in (root/folder).rglob('*') if f.is_file() and not f.is_symlink() and f.name!='.DS_Store']
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
manifest={str(f.relative_to(root)):sha(f) for f in sorted(paths)}
with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as writer:
 for key in manifest:
  entry=zipfile.ZipInfo(key,(2026,12,27,12,0,0))
  writer.writestr(entry,(root/key).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=5)
if dest.exists():
 assert dest.parent==target and dest.name==name and (dest/'PLAY.txt').exists()
 shutil.rmtree(dest)
with zipfile.ZipFile(z) as f:
 assert f.testzip()==None and 'index.html' in f.namelist()
 f.extractall(dest)
for key,d in manifest.items():assert sha(dest/key)==d
record={'build':name,'bytes':z.stat().st_size,'sha256':sha(z),'files':manifest}
(out/'package.json').write_text(json.dumps(record,indent=2)+'\n')
print(name,record['bytes'],record['sha256'],len(paths),flush=True)

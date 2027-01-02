"""Regenerate verified same-origin immutable resource entries after an asset edit.
Run from anywhere. No HTML, JS, navigation, saves, queries or remote URLs."""
from pathlib import Path
import base64,hashlib,json,re,sys,collections
game=Path(__file__).resolve().parents[1]/'game';p=game/'vh-media.js'
s=p.read_text();split=json.loads(re.search(r'const files=(\{[^\n]+?\}),base=',s)[1])
def allowed(f):
 rel=f.relative_to(game)
 return f.suffix in {'.ktx2','.bin','.glb','.webp','.json'} and 'lib' not in rel.parts and f.stat().st_size<=16*1024**2
files=[f for sub in ('p1','p2','p3','v6','v7') for f in (game/sub).rglob('*') if f.is_file() and allowed(f)]
files += [game/'light'/n for n in ('central.glsl','finish.glsl')]
rows={'/'+str(f.relative_to(game)):hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(files) if '/'+str(f.relative_to(game)) not in split}
groups=collections.defaultdict(list)
for path in sorted(rows):
 folder,name=path.rsplit('/',1); assert '|' not in name; groups[folder].append(name)
grouped=[[folder,'|'.join(names)] for folder,names in groups.items()]
raw=b''.join(bytes.fromhex(rows[folder+'/'+name]) for folder,names in groups.items() for name in names)
line=' const city13Spec='+json.dumps(grouped,separators=(',',':'))+',city13Packed="'+base64.b64encode(raw).decode()+'";'
if '--check' in sys.argv:
 assert line in s,'verified city manifest needs renewal'
else:
 if ' const city13Spec=' in s:s=re.sub(r'^ const city13Spec=.*;$',lambda _:line,s,flags=re.M)
 elif ' const city13=' in s:s=re.sub(r'^ const city13=.*;$',lambda _:line,s,flags=re.M)
 else:s=s.replace(' const pending=',line+'\n const pending=')
 p.write_text(s)
print(len(rows),'canonical content IDs')

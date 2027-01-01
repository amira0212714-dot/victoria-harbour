"""Compare every shipped original source accessor/view and image to the exact user GLB.
Usage: python gt3-int06-original-byte-audit.py Porsche_GT3RS_MOD.glb
"""
import hashlib,json,struct,sys
from pathlib import Path
from collections import Counter
sha=lambda b:hashlib.sha256(b).hexdigest()
p=Path(sys.argv[1]);a=p.read_bytes()
assert sha(a)=='23d560d74bff20261709d19dfd7293c0398e57c8a34901dcc0b7ede5a1bc4603'
n=struct.unpack_from('<I',a,12)[0];src=json.loads(a[20:20+n]);binary=a[28+n:]
dest=Path(__file__).resolve().parent.parent/'game/source/vehicle-integration/assets/porsche-911-gt3-rs'
out=json.loads((dest/'model.gltf').read_text());split=json.loads((dest/'split-images.json').read_text());buf=[(dest/b['uri']).read_bytes() for b in out['buffers']]
def view(j,i,b):
 v=j['bufferViews'][i];s=v.get('byteOffset',0);return b[v['buffer']][s:s+v['byteLength']]
assert src['materials']==out['materials'] and src['meshes']==out['meshes'] and src['textures']==out['textures'] and src['samplers']==out['samplers']
for s,o in zip(src['nodes'],out['nodes']):
 assert all(s[k]==o[k] for k in s)
for s,o in zip(src['accessors'],out['accessors']):
 assert all(s[k]==o[k] for k in s if k!='bufferView')
 assert view(src,s['bufferView'],[binary])==view(out,o['bufferView'],buf)
for s,o in zip(src['images'],out['images']):
 v=view(src,s['bufferView'],[binary]);u=o['uri'];h=split.get(u)
 x=b''.join((dest/p).read_bytes() for p in h['parts']) if h else (dest/u).read_bytes()
 assert v==x and all(s[k]==o[k] for k in s if k!='bufferView')
 if h:assert len(x)==h['size'] and sha(x)==h['sha256']
assert len(src['accessors'])==len(out['accessors'])==668 and len(src['images'])==len(out['images'])==44
assert max(p.stat().st_size for p in dest.rglob('*') if p.is_file())<8_000_000
print(json.dumps({'sourceSha256':sha(a),'sourceNodesMatched':len(src['nodes']),'sourceMaterialsMatched':len(src['materials']),'sourceAccessorsMatched':len(src['accessors']),'sourceImagesMatched':len(src['images']),'allOriginalMeshAndTextureDefinitionsExact':True,'test':'PASS'},indent=2))

#!/usr/bin/env python3
"""Offline, repeatable packaging of the supplied Black Series GLB.
python amg-source-prepare.py original.glb path/to/asset-directory   (numpy, scipy)
Geometry, accessor numbers, attributes, original images and materials are untouched.
vhParts lists ranges of SOURCE TRIANGLES only; the loader creates a draw partition.
"""
import json, struct, hashlib, itertools, argparse
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ap=argparse.ArgumentParser(); ap.add_argument('original',type=Path); ap.add_argument('output',type=Path); args=ap.parse_args()
raw=args.original.read_bytes()
assert hashlib.sha256(raw).hexdigest()=='70fe5e33064b83a69692b1b9de03036d37598ba7fbcb08dbc794056e7c789c0e'
n=struct.unpack_from('<I',raw,12)[0]; d=json.loads(raw[20:20+n]); blob=raw[28+n:]; W={}
def walk(i,P):
 node=d['nodes'][i]; m=np.eye(4)
 if 'matrix' in node:m=np.array(node['matrix']).reshape((4,4),order='F')
 else:
  m[:3,:3]=Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix()@np.diag(node.get('scale',[1,1,1]));m[:3,3]=node.get('translation',[0,0,0])
 W[i]=P@m
 for j in node.get('children',[]):walk(j,W[i])
walk(0,np.eye(4))
def access(i):
 a=d['accessors'][i];v=d['bufferViews'][a['bufferView']];w={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];dt=np.dtype({5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']])
 return np.ndarray((a['count'],w),dtype=dt,buffer=blob,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',w*dt.itemsize),dt.itemsize))
def components(F,count):
 a=np.r_[F[:,0],F[:,1],F[:,2]];b=np.r_[F[:,1],F[:,2],F[:,0]];_,q=connected_components(coo_matrix((np.ones(len(a),dtype=np.uint8),(a,b)),shape=(count,count)),directed=False);return q[F[:,0]]
amount={}
for i,node in enumerate(d['nodes']):
 ex=node.setdefault('extras',{});ex['vhSourceNode']=i
 if 'mesh' not in node: continue
 p=d['meshes'][node['mesh']]['primitives'][0];assert len(d['meshes'][node['mesh']]['primitives'])==1
 pos=access(p['attributes']['POSITION']);X=((pos@W[i][:3,:3].T)+W[i][:3,3])*100*[-1,1,-1];F=access(p['indices']).reshape(-1,3)
 tags=np.full(len(F),'fixed',dtype=object);src_ids=components(F,len(X))
 # Wheels use islands of the original UV-indexed mesh. Distinguish BOTH entire
 # sidewalls, tread strips and the inner bead from the machined wheel and rotor.
 if i in (41,44,47,50):
  c=W[i-2][:3,3]*100*[-1,1,-1]
  for k in np.unique(src_ids):
   mask=src_ids==k;v=X[F[mask].ravel()];r=np.linalg.norm(v[:,1:]-c[1:],axis=1)
   if r.max()>.29:tags[mask]='rubber'
 if i in (54,58,60,74,75,78,82,86,89,90):
  # Welding only for connected *exterior* shells. For cabin trim keep source UV
  # islands distinct: welding adjacent door seals would mistakenly join the whole cabin.
  if i in (74,75):z=src_ids
  else:
   labels=np.unique(np.round(X,5),axis=0,return_inverse=True)[1];z=components(labels[F],max(labels)+1)
  for k in np.unique(z):
   mask=z==k;v=X[F[mask].ravel()];lo=v.min(0);hi=v.max(0);cen=(lo+hi)*.5
   side='L' if cen[0]<0 else 'R';close=min(abs(lo[0]),abs(hi[0])) if lo[0]*hi[0]>0 else 0
   yn=lo[1];yx=hi[1];zn=lo[2];zx=hi[2]
   # Authored two frameless side windows, as distinct from fixed rear quarters.
   door=i in (86,90) and close>.60 and zx<.85
   # Entire closed shell, handles and hinge bodies, not the surrounding fixed sill.
   if i==82:door=close>.75 and -.402<zn and zx<.86 and yx>.42
   if i==54:door=close>.76 and -.11<zn and zx<.77 and yn>.87
   if i in (58,60,78,89):door=close>.805 and -.14<zn and zx<.13 and yn>.865
   if i==74:
    door=(close>.703 and zn>-.396 and zx<.82 and yn>.30 and yx<.917) or (close>.578 and zn>-.29 and zx<.85 and yn>.32 and yx>1.14 and zx-zn>.85)
    if 924<=k<=1020:
     # Complete wheel rim, flat-bottom grip, controls, paddles and central airbag.
     assert -.62<lo[0] and hi[0]<-.23 and -.04<lo[2] and hi[2]<.16
     tags[mask]='steering';continue
   if i==75:door=close>.703 and zn>-.16 and zx<.53 and yn>.48 and yx<.81
   if door: tags[mask]='door'+side
   # Keep turn emitters behind the mirror's ORIGINAL clear cover and mounted on its door.
   if i==78:
    if door:tags[mask]='turn'+side
    elif zx < -1.5: tags[mask]='head'
    elif zn>1.65:tags[mask]='rear'
   if i==90 and not door:
    if close==0 and zn<0:tags[mask]='windshield'
    elif close==0 and zn>1.:tags[mask]='backglass'
    else:tags[mask]='quarter'
 # Source has 70 exact doubled same-material faces (positions verified at .1 micron).
 # Prefer the first authored triangle, keep all original bytes available in model.gltf.
 vi=np.unique(np.round(X,7),axis=0,return_inverse=True)[1];faces=np.sort(vi[F],axis=1);_,first=np.unique(faces,axis=0,return_index=True)
 duplicate=np.ones(len(F),bool);duplicate[first]=False;tags[duplicate]='double'
 if np.any(tags!='fixed'):
  ranges={}
  for tag in set(tags)-{'fixed'}:
   ix=np.where(tags==tag)[0];runs=np.split(ix,np.where(np.diff(ix)!=1)[0]+1)
   ranges[tag]=[int(v) for run in runs for v in (run[0],len(run))];amount[tag]=amount.get(tag,0)+len(ix)
  ex['vhParts']=dict(sorted(ranges.items()))
# Exact buffer-view bytes; the original geometry is not decoded/re-encoded for packaging.
out=args.output; out.mkdir(parents=True,exist_ok=True);(out/'buffers').mkdir(exist_ok=True);(out/'textures').mkdir(exist_ok=True)
assert set(a['bufferView'] for a in d['accessors'])==set(range(5))
assert set(img['bufferView'] for img in d['images'])==set(range(5,34))
views=d['bufferViews'];d['buffers']=[]
def bytes_of(v):return blob[v.get('byteOffset',0):][:v['byteLength']]
for j,img in enumerate(d['images']):
 v=views[img.pop('bufferView')];assert img['mimeType']=='image/png';u='textures/image-%02d.png'%j;(out/u).write_bytes(bytes_of(v));img['uri']=u
for j,v in enumerate(views[:5]):
 b=bytes_of(v);u='buffers/view-%d.bin'%j;(out/u).write_bytes(b);d['buffers'].append({'byteLength':len(b),'uri':u});v['buffer']=j;v['byteOffset']=0
d['bufferViews']=views[:5]
(out/'model.gltf').write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n')
assert amount['double']==70
print(json.dumps(dict(sorted(amount.items()))))

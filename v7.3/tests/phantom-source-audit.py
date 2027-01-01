#!/usr/bin/env python3
"""Independent authored GLB vs repacked glTF geometric equality check.
All non-glazing triangles compare full attribute bit patterns exactly; only source
continuous side panes are linearly subdivided, compared by their surface integral."""
import sys,json,struct,hashlib
from pathlib import Path
from collections import defaultdict
import numpy as np
src=Path(sys.argv[1]);target=Path(sys.argv[2]);raw=src.read_bytes();n=struct.unpack_from('<I',raw,12)[0]
a=json.loads(raw[20:20+n]);b=json.loads((target/'model.gltf').read_bytes());assetsA=[memoryview(raw)[28+n:]];assetsB=[(target/r['uri']).read_bytes() for r in b['buffers']]
assert a['materials']==b['materials'];assert a['asset']['extras']==b['asset']['extras']
def accessor(j,buffers,i):
 x=j['accessors'][i];v=j['bufferViews'][x['bufferView']];k={'SCALAR':1,'VEC2':2,'VEC3':3}[x['type']];dt=np.dtype({5123:'<u2',5125:'<u4',5126:'<f4'}[x['componentType']]);return np.ndarray((x['count'],k),dt,buffers[v['buffer']],v.get('byteOffset',0)+x.get('byteOffset',0),strides=(v.get('byteStride',k*dt.itemsize),dt.itemsize))
def groups(j,buffers):
 g=defaultdict(list)
 for m in j['meshes']:
  for p in m['primitives']:
   ix=accessor(j,buffers,p['indices']).reshape(-1,3);fields=p['attributes'];attrs=np.concatenate([accessor(j,buffers,fields[k]) for k in ['POSITION','NORMAL']+(['TEXCOORD_0'] if 'TEXCOORD_0'in fields else [])],axis=1)
   g[(p['material'],'TEXCOORD_0'in fields)].append(attrs[ix])
 return {k:np.concatenate(v) for k,v in g.items()}
A=groups(a,assetsA);B=groups(b,assetsB);assert A.keys()==B.keys()
def integral(x):
 t=x[:,:,:3].astype('f8');d=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);area=np.linalg.norm(d,axis=1)*.5
 return area.sum(),np.einsum('i,ij->j',area,t.mean(1)),np.einsum('i,ij->j',area,x[:,:,3:6].astype('f8').mean(1)),d.sum(0)
exact=0
for key in A:
 x,y=A[key],B[key]
 if key[0]!=9:
  def sorted_records(t):
   return np.sort(np.ascontiguousarray(t).reshape(len(t),-1).view('V'+str(t.shape[1]*t.shape[2]*4)).reshape(-1))
  assert np.array_equal(sorted_records(x),sorted_records(y)),key
  exact+=len(x)
 else:
  p,q=integral(x),integral(y)
  print('Glass triangle count',len(x),len(y),'surface area mm²',p[0],q[0])
  for l,r in zip(p,q):assert np.allclose(l,r,rtol=1e-6,atol=.4),(l,r)
im=a['images'][0];iv=a['bufferViews'][im['bufferView']];imageA=bytes(assetsA[iv['buffer']][iv.get('byteOffset',0):iv.get('byteOffset',0)+iv['byteLength']]);assert imageA==(target/b['images'][0]['uri']).read_bytes()
print('PASS',exact,'non-glazing triangles all full corner attribute bytes identical; original materials/extras/PNG identical; glass surface + area-weighted position/normal/orientation integrals conserved.')

#!/usr/bin/env python3
"""Lossless indexed batching of user's exact Sketchfab Phantom; only side-glass triangle
subdivision is needed at the original door seams. Original attributes/material JSON preserved."""
import sys,json,struct,hashlib,copy
from collections import defaultdict,Counter
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

src=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
data=src.read_bytes();ln=struct.unpack_from('<I',data,12)[0];orig=json.loads(data[20:20+ln]);bb=memoryview(data)[28+ln:]
assert orig['asset']['extras']['title']=='2022 Rolls-Royce Phantom Extended Series II'
def read(i):
 a=orig['accessors'][i];v=orig['bufferViews'][a['bufferView']];c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];dt=np.dtype({5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]);off=v.get('byteOffset',0)+a.get('byteOffset',0)
 return np.ndarray((a['count'],c),dt,bb,off,strides=(v.get('byteStride',dt.itemsize*c),dt.itemsize))
V=[];N=[];U=[];F=[];C=[];UV=[];off=0
for m in orig['meshes']:
 p=m['primitives'][0];attrs=p['attributes'];v=read(attrs['POSITION']);n=read(attrs['NORMAL']);u=read(attrs['TEXCOORD_0']) if 'TEXCOORD_0'in attrs else np.zeros((len(v),2),dtype='f4')
 ix=read(p['indices']).reshape(-1,3).astype('i8')
 V.append(v);N.append(n);U.append(u);F.append(ix+off);C.extend([p['material']]*len(ix));UV.extend(['TEXCOORD_0'in attrs]*len(ix));off+=len(v)
V=np.concatenate(V);N=np.concatenate(N);U=np.concatenate(U);F=np.concatenate(F);C=np.asarray(C);UV=np.asarray(UV)
assert len(F)==773765 and len(V)==2317137
attrs=np.concatenate([V,N,U],axis=1)
_,inv=np.unique(np.rint(V*20).astype('i4'),axis=0,return_inverse=True);W=inv[F]
# Position identity is used only for motion-ownership classification, never for output welding.
# Deduplicate only exact complete attribute tuples at export.
LM=np.empty(len(F),dtype='i8');off=0
for c in range(11):
 inds=np.where(C==c)[0];ww=W[inds];edges=np.concatenate([ww[:,[0,1]],ww[:,[1,2]],ww[:,[2,0]]]); uv,ir=np.unique(edges,return_inverse=True);ir=ir.reshape(-1,2)
 k,l=connected_components(coo_matrix((np.ones(len(ir),dtype=np.int8),(ir[:,0],ir[:,1])),shape=(len(uv),len(uv))).tocsr(),directed=False)
 labels=l[np.searchsorted(uv,ww[:,0])];LM[inds]=labels+off;off+=k
assert off==1709
T=np.sort(W,axis=1);assert len(np.unique(T,axis=0))==len(F), 'Unexpected identical-position faces'

# Original full front/rear door skins, actual trim/handles and interior liners.
# Source positive lateral is left-hand-drive, rear coach door hinge lies at rear edge.
FRONT_LEFT={58,62,65,67,69,71,122,125,127,1376,1692}
FRONT_RIGHT={57,61,64,66,68,70,121,124,126,1375,1691}
REAR_LEFT={73,75,77,79,81,83,85,87,129,1401}
REAR_RIGHT={72,74,76,78,80,82,84,86,128,1400}
STEERING={1379,1380,1381,1382}
COACH={*FRONT_LEFT,*FRONT_RIGHT,*REAR_LEFT,*REAR_RIGHT}
# The two side glass components are continuous in the source. Cut their existing triangles
# exactly on seam planes; no change to surface or optical shape in the closed pose.
def clipping(poly,plane,below):
 p=[]
 for a,b in zip(poly,poly[1:]+poly[:1]):
  ia=a[0]<=plane if below else a[0]>=plane;ib=b[0]<=plane if below else b[0]>=plane
  if ia:p.append(a)
  if ia!=ib:
   t=(plane-a[0])/(b[0]-a[0]);v=(a+t*(b-a)).astype('f4');v[0]=plane;p.append(v)
 return p
def tris(poly):
 if len(poly)<3:return []
 return [np.array([poly[0],poly[i],poly[i+1]],dtype='f4') for i in range(1,len(poly)-1)]
def area(t):
 q=t[:,:,:3].astype('f8');return np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1).sum()

batches=defaultdict(list);role_counts=Counter();component_table=[];old_area=new_area=0.0;source_n=0
def add(role,finish,mat,indices=None,tri=None):
 if tri is None:
  if not len(indices):return
  for hasuv in [False,True]:
   ix=indices[UV[indices]==hasuv]
   if not len(ix):continue
   parts=attrs[F[ix],:8 if hasuv else 6];batches[(role,finish,mat,hasuv)].append(parts);role_counts[role]+=len(parts)
 else:
  if len(tri):batches[(role,finish,mat,False)].append(tri[:,:,:6]);role_counts[role]+=len(tri)

sort=np.argsort(LM,kind='stable');cuts=np.flatnonzero(np.diff(LM[sort],prepend=-1))
for inds in np.split(sort,cuts[1:]):
 label,mat=int(LM[inds[0]]),int(C[inds[0]]);vv=V[F[inds]];lo=vv.min((0,1));hi=vv.max((0,1));mid=(lo+hi)/2
 role='body';finish='original'
 # Everything confined to the actual wheel envelopes is assigned to the yaw/spin groups.
 # The RR badge on each hub is authored separately and self-rights rather than spinning.
 for ax,xc in enumerate((1169.65,4937.75)):
  if lo[0]>=xc-405 and hi[0]<=xc+405 and lo[1]>=0 and hi[1]<=815 and (lo[2]>675 or hi[2]<-675):
   i=ax*2+(0 if mid[2]>0 else 1);role=('hubcap' if mat==8 else 'wheel')+str(i)
   finish='tyre' if mat==5 else 'rim'
 if role=='body':
  for a,role1 in [(FRONT_LEFT,'FL'),(FRONT_RIGHT,'FR'),(REAR_LEFT,'RL'),(REAR_RIGHT,'RR'),(STEERING,'steering')]:
   if label in a:role=role1
  if mat==2:finish='paint'
  elif mat==10:finish='bonnet'
  elif mat==5:
   # Authored dark interior seating, dashboard, door liners and cabin headliner.
   if (lo[0]>1850 and hi[0]<5500 and lo[1]>300 and (lo[2]>-970 and hi[2]<975)) or label in COACH or role=='steering':finish='cabin'
   else:finish='rubber'
  elif mat==1:finish='chrome'
  elif mat in (6,8):finish='badge'
  elif mat==4:finish='head'
  elif mat==3:finish='reverse' if label in (134,135) else 'brake'
  elif mat==7:
   if label in (1685,1686,1687,1688):finish='head'
   elif label in (1689,1690):finish='left' if mid[2]>0 else 'right'
   else:finish='mirror'
  if label in (101,102):finish='left' if mid[2]>0 else 'right' # actual inner tail optical ring
  if mat==9:
   if label in (1702,1703):
    # X<4750 encompasses the side panes; the rear windscreen is physically separate
    # (gap in X). Use exact planar subdivision, preserving interpolated attributes.
    side=vv.mean(1)[:,0]<4750
    if side.any():
     side_inds=inds[side]; tt=attrs[F[side_inds],:6]; side_left=vv[side].mean(1)[:,2]>0
     before=area(tt);after=0;source_n+=len(tt);old_area+=before
     for isleft in (True,False):
      th=tt[side_left==isleft]
      for mode,lim1,lim2 in [('front',-np.inf,3340),('rear',3340,4445),('quarter',4445,np.inf)]:
       target=('FL' if isleft else 'FR') if mode=='front' else ('RL' if isleft else 'RR') if mode=='rear' else 'body'
       fx=th[:,:,0];full=(fx.min(1)>=lim1)&(fx.max(1)<=lim2);cross=(fx.max(1)>lim1)&(fx.min(1)<lim2)&~full
       output=[*th[full]]
       for t in th[cross]:
        poly=list(t)
        if np.isfinite(lim1):poly=clipping(poly,lim1,False)
        if np.isfinite(lim2):poly=clipping(poly,lim2,True)
        output.extend(tris(poly))
       t=np.asarray(output,dtype='f4').reshape(-1,3,6);after+=area(t)
       add(target,'glassSide',mat,tri=t)
     new_area+=after
    inds=inds[~side]
    if not len(inds):continue
    finish='glassRear'
   elif label==1701:finish='glassFront'
   elif label in (1697,1698):finish='lens'
   elif label in (1699,1700):finish='leftLens' if mid[2]>0 else 'rightLens'
   elif label in (1706,1707):finish='brakeLens'
   elif label in (1704,1705):finish='reflector'
 add(role,finish,mat,indices=inds)
 component_table.append((label,len(inds),role,finish,mat))
assert abs(old_area-new_area)/old_area<1e-6
assert all(role_counts[k]>1000 for k in ('FL','FR','RL','RR','steering','wheel0','wheel1','wheel2','wheel3'))

j={'asset':copy.deepcopy(orig['asset']),'extensionsUsed':orig['extensionsUsed'],'scene':0,'scenes':[{'nodes':[]}],
   'nodes':[],'meshes':[],'materials':copy.deepcopy(orig['materials']),'accessors':[],'bufferViews':[],'buffers':[],
   'samplers':orig['samplers'],'textures':orig['textures'],'images':[]}
j['asset']['generator']='Victoria Harbour lossless exact-attribute indexed rig preparation'
im=orig['images'][0];iv=orig['bufferViews'][im['bufferView']];ib=bytes(bb[iv['byteOffset']:iv['byteOffset']+iv['byteLength']])
(out/'badges.png').write_bytes(ib);j['images']=[{'uri':'badges.png','mimeType':'image/png'}]
MAX=7_000_000;buf=bytearray()
def flush():
 global buf
 if not buf:return
 name=f'geometry-{len(j["buffers"]):02}.bin';(out/name).write_bytes(buf);j['buffers'].append({'uri':name,'byteLength':len(buf)});buf=bytearray()
def accessor(arr,target):
 global buf
 arr=np.ascontiguousarray(arr)
 payload=arr.tobytes()
 if len(payload)>MAX:raise RuntimeError(f'one accessor too large {len(payload)}')
 if len(buf)+len(payload)+3>MAX:flush()
 while len(buf)%4:buf.append(0)
 vi=len(j['bufferViews']);j['bufferViews'].append({'buffer':len(j['buffers']),'byteOffset':len(buf),'byteLength':len(payload),'target':target});buf.extend(payload)
 dt={np.dtype('<f4'):5126,np.dtype('<u2'):5123,np.dtype('<u4'):5125}[arr.dtype]
 c=arr.shape[1] if arr.ndim>1 else 1
 ac={'bufferView':vi,'componentType':dt,'count':len(arr),'type':{1:'SCALAR',2:'VEC2',3:'VEC3'}[c]}
 if dt==5126 and c==3 and target==34962:ac.update(min=arr.min(0).astype(float).tolist(),max=arr.max(0).astype(float).tolist())
 ai=len(j['accessors']);j['accessors'].append(ac);return ai

sumtris=0;totalverts=0;area_out=0
for (role,finish,mat,hasuv),pieces in sorted(batches.items()):
 tr=np.concatenate(pieces)
 area_out+=area(tr)
 # A whole compatible batch is indexed whenever practical; only files are chunked,
 # not draw count. Exact corner-attribute bits define a vertex, including UV seams.
 # Keep per-accessor data under the binary transport limit.
 for part,t in enumerate(np.array_split(tr,max(1,(len(tr)+134999)//135000))):
  flat=np.ascontiguousarray(t.reshape(-1,t.shape[-1]),dtype='<f4')
  # view each record as bytes: preserves even distinct sign-of-zero bit patterns.
  unique,ix=np.unique(flat.view('V'+str(flat.shape[-1]*4)).reshape(-1),return_index=False,return_inverse=True)
  v=unique.view('<f4').reshape(-1,flat.shape[-1]);ii=ix.astype('<u2' if len(v)<=65535 else '<u4')
  assert np.array_equal(v[ii].view('u4'),flat.view('u4'))
  a={'POSITION':accessor(v[:,:3],34962),'NORMAL':accessor(v[:,3:6],34962)}
  if hasuv:a['TEXCOORD_0']=accessor(v[:,6:8],34962)
  name=f'Phantom {role} {finish} material {mat} part {part}'
  pi={'attributes':a,'indices':accessor(ii,34963),'material':mat}
  mi=len(j['meshes']);j['meshes'].append({'name':name,'primitives':[pi]})
  ni=len(j['nodes']);j['nodes'].append({'name':name,'mesh':mi,'extras':{'hkPhantomRole':role,'hkPhantomFinish':finish,'sourceMaterial':mat}});j['scenes'][0]['nodes'].append(ni)
  sumtris+=len(t);totalverts+=len(v)
flush()
(out/'model.gltf').write_text(json.dumps(j,separators=(',',':')),encoding='utf8')
source_area=area(attrs[F,:3])
stats={'sourceSHA256':hashlib.sha256(data).hexdigest(),'sourceTriangles':len(F),'sourceVertices':len(V),'originalMeshes':49,'exactPositionDuplicateFaces':0,
       'sideGlassSourceTriangleCount':source_n,'sideGlassSourceAreaMm2':old_area,'sideGlassRepartitionedAreaMm2':new_area,
       'sourceSurfaceAreaMm2':source_area,'repackedSurfaceAreaMm2':area_out,'repackedTriangles':sumtris,'repackedVertices':totalverts,'repackedMeshes':len(j['meshes']),
       'roles':dict(role_counts),'imageSHA256':hashlib.sha256(ib).hexdigest(),'assetBytes':sum(f.stat().st_size for f in out.iterdir() if f.name.endswith(('.bin','.png','.gltf')))}
assert abs(source_area-area_out)/source_area<1e-6
(out/'RIG-VALIDATION.json').write_text(json.dumps(stats,indent=2)+'\n',encoding='utf8')
print(json.dumps(stats,indent=2))

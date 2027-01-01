# Offline reproducible converter. Requires NumPy/SciPy and user-supplied original GLB.
import argparse,json,struct,numpy as np
from pathlib import Path
parser=argparse.ArgumentParser(description='Reproduce lossless Mission X GLB integration assets and rigid triangle roles')
parser.add_argument('original',type=Path);parser.add_argument('destination',type=Path);args=parser.parse_args()
p=args.original
with open(p,'rb') as f:
 f.read(12);n,t=struct.unpack('<II',f.read(8));j=json.loads(f.read(n));f.read(8);b=f.read()
def arr(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
 ty={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]
 n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
 return np.frombuffer(b,ty,a['count']*n,(v.get('byteOffset',0)+a.get('byteOffset',0))).reshape(-1,n)
world={}
def visit(i,m,path):
 n=j['nodes'][i];m=m@np.array(n.get('matrix',np.eye(4).flatten())).reshape(4,4).T
 if 'mesh' in n:world[i]=(m,path)
 for k in n.get('children',[]):visit(k,m,path+[n['name']])
for r in j['scenes'][j.get('scene',0)]['nodes']:visit(r,np.eye(4),[])
def pts(i):
 n=j['nodes'][i]; prim=j['meshes'][n['mesh']]['primitives'][0];P=arr(prim['attributes']['POSITION'])
 return P@world[i][0][:3,:3].T+world[i][0][:3,3]
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import collections
# canonical transformed model scaled 100
def components(i):
 P=pts(i)*100
 prim=j['meshes'][j['nodes'][i]['mesh']]['primitives'][0]
 I=arr(prim['indices']).reshape(-1,3)
 Q=np.round(P/1e-5).astype('int64')
 _,weld=np.unique(Q,axis=0,return_inverse=True)
 J=weld[I]
 A=np.concatenate([J[:,0],J[:,1],J[:,2]]);B=np.concatenate([J[:,1],J[:,2],J[:,0]])
 mat=coo_matrix((np.ones(len(A),np.uint8),(A,B)),shape=(weld.max()+1,weld.max()+1)).tocsr()
 _,labels=connected_components(mat,directed=False)
 t=labels[J[:,0]]
 d=collections.defaultdict(list)
 for k,x in enumerate(t):d[x].append(k)
 groups=sorted(d.values(),key=len,reverse=True)
 return P,I,groups
from pathlib import Path
import hashlib, copy,itertools
out=args.destination;(out/'textures').mkdir(parents=True,exist_ok=True)
J=copy.deepcopy(j)
S=lambda b:hashlib.sha256(b).hexdigest()
original=Path(p).read_bytes()
# Exact buffer extraction at complete accessor boundaries. Views already group scalar/vec2/vec3/vec4 arrays.
views=[];buffers=[];buffer_sha={};image_sha={}
for vid,old in enumerate(j['bufferViews'][:4]):
    acc=sorted((a.get('byteOffset',0),idx,a) for idx,a in enumerate(j['accessors']) if a.get('bufferView')==vid)
    stops=[x[0] for x in acc]+[old['byteLength']]
    cuts=[0];at=0
    for off,idx,a in acc:
        end=off+a['count']*({'SCALAR':4,'VEC2':8,'VEC3':12,'VEC4':16}[a['type']])
        if end-cuts[-1]>7_500_000:
            assert off>cuts[-1];cuts.append(off)
    cuts.append(old['byteLength'])
    for k,(first,last) in enumerate(zip(cuts,cuts[1:])):
        data=b[old.get('byteOffset',0)+first:old.get('byteOffset',0)+last]
        assert len(data)<=7_500_000
        name=f'geometry-{vid}-{k}.bin';(out/name).write_bytes(data);buffer_sha[name]=S(data)
        v=copy.deepcopy(old);v.update(buffer=len(buffers),byteLength=len(data),byteOffset=0)
        for off,idx,a in acc:
            if first<=off<last:
                end=off+a['count']*({'SCALAR':4,'VEC2':8,'VEC3':12,'VEC4':16}[a['type']]);assert end<=last
                J['accessors'][idx]['bufferView']=len(views);J['accessors'][idx]['byteOffset']=off-first
        views.append(v);buffers.append({'uri':name,'byteLength':len(data)})
for idx,img in enumerate(j['images']):
    v=j['bufferViews'][img['bufferView']];data=b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
    name=f'textures/{idx:02d}.png';(out/name).write_bytes(data);image_sha[name]=S(data)
    del J['images'][idx]['bufferView'];J['images'][idx]['uri']=name
J['bufferViews']=views;J['buffers']=buffers
# Source component classifications. Indices refer to sorted welded connected components, actual 
# separated factory panels and trim. Component assignment retains complete triangle ranges.
door_components={
 12:[2,3],70:[0,1],104:[0,1,2,3],110:[0,1,4,5],
 128:[1,2,3,4],160:[1,2,3,4],180:[1,2],216:[1,2],220:[0,1],
 232:[24,25],238:[0,1,3,4,5,6,7,8,9,10,11,12,13,14],
 246:[3,4],252:[0,1,2,3],445:[2,3,5,6]
}
# Exact coincident source duplicates: remove completely invisible interior glass (not the genuine panes);
# same-material coincident triangles preserve only first, different materials preserve and offset targeted overlay.
seen={};deleted=collections.Counter();cross=collections.Counter();roles=collections.Counter()
for i,(m,path) in world.items():
    P,I,G=components(i)
    nm=j['nodes'][i]['name'];mat=j['meshes'][j['nodes'][i]['mesh']]['primitives'][0]['material']
    l=['body']*len(I)
    if path[-2].startswith('WHEEL_'): l=[{'WHEEL_LF':'wheel0','WHEEL_RF':'wheel1','WHEEL_LR':'wheel2','WHEEL_RR':'wheel3'}[path[-2]]]*len(I)
    if path[-2].startswith('SUSP_'): l=[{'SUSP_LF':'caliper0','SUSP_RF':'caliper1','SUSP_LR':'caliper2','SUSP_RR':'caliper3'}[path[-2]]]*len(I)
    if path[-2]=='STEER_HR':l=['steering']*len(I)
    for gi in door_components.get(i,[]):
        g=G[gi];q=P[I[g].ravel()];r='doorL' if q[:,0].mean()>0 else 'doorR'
        for k in g:l[k]=r
    # Source trim side glass, separate roof pane not moved. Turn signals approximate LED sub-segments
    # in concept model; independent emissive ranges rather than new geometry.
    if i in [38,46]:l=['body/head']*len(I)
    if i in [26,28,30,32,34,126]:l=['body/brake']*len(I)
    if i in [28,32]:
        for gi in [0]:
            for k in G[gi]:l[k]='body/left' if i==32 else 'body/right'
    if i in [38,46]:
        # One small original lower band as white daytime / amber indicator.
        for k in G[1]:l[k]='body/left' if i==46 else 'body/right'
    if i==393: l=['skip']*len(I)
    if i==238:
        for k in G[2]:l[k]='body/reverse'
    Q=np.round(P/1e-6).astype('int32')
    for k,tri in enumerate(Q[I]):
        if l[k]=='skip':deleted['innerGlazing']+=1;continue
        key=tuple(sorted(map(tuple,tri)));prev=seen.get(key)
        if prev and prev[2]==mat:
            l[k]='skip';deleted['sameMaterialCoincident']+=1
        else:
            if prev:cross[(prev[2],mat)]+=1
            if not prev:seen[key]=(i,k,mat)
    rr=[]
    for name,group in itertools.groupby(l):
        n=sum(1 for _ in group);rr.extend([name,n]);roles[name]+=n
    J['nodes'][i].setdefault('extras',{}).update(vhSourceNode=i,mxTriangleRuns=rr)
# Verify actual byte ranges independently.
for idx,a in enumerate(J['accessors']):
    old=j['accessors'][idx];v0=j['bufferViews'][old['bufferView']];v1=J['bufferViews'][a['bufferView']]
    size=a['count']*({'SCALAR':4,'VEC2':8,'VEC3':12,'VEC4':16}[a['type']])
    start=v0.get('byteOffset',0)+old.get('byteOffset',0);start1=a.get('byteOffset',0)
    p1=(out/J['buffers'][v1['buffer']]['uri']).read_bytes()
    assert p1[start1:start1+size]==b[start:start+size],idx
raw=json.dumps(J,separators=(',',':'),ensure_ascii=False).encode();(out/'model.gltf').write_bytes(raw)
integrity={'sourceGLBSHA256':S(original),'splitGLTFSHA256':S(raw),'geometrySHA256':S(b[:40721432]),'bufferSHA256':buffer_sha,'imageSHA256':image_sha,'triangleRoles':dict(roles),'droppedRuntimeTriangles':dict(deleted),'crossMaterialCoincident':{str(k):v for k,v in cross.items()}}
(out/'integrity.json').write_text(json.dumps(integrity,indent=2))
(out/'CREDITS.md').write_text('''# 2023 Porsche Mission X Concept
Source: https://sketchfab.com/3d-models/2023-porsche-mission-x-concept-cbd902adcef444a7b0584b21a69427a6
Author: [Ddiaz Design](https://sketchfab.com/ddiaz-design)
License: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), as declared in the original GLB.
User-supplied original; non-commercial adaptation only. Exact texture/vertex/index bytes retained. Changes: lossless glTF payload extraction, meter/orientation calibration, independently articulated source wheels/doors/steering, PBR optics, source LED control, duplicate surface suppression and compatible runtime batching. Adapted model is also CC BY-NC-SA 4.0.
''')
print('geometry',[(x['uri'],x['byteLength']) for x in buffers]);print('roles',roles,'deleted',deleted,'cross',cross)
print('model',len(raw),'total transfer',len(raw)+sum((out/f).stat().st_size for f in buffer_sha|image_sha))

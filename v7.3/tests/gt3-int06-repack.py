import hashlib,json,struct,sys
from pathlib import Path
from itertools import groupby
from collections import Counter
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

# Exact source component recipes. Component numbers are deterministic welded
# vertex graph IDs after 10-micrometre rounding, not a spatial clipping plane.
DOORS={9:[0,21],18:[0,1],21:[0,4],22:[0,1],29:[0,1,2,3],31:[1,3],62:[0,19],
65:[0,9],69:[0,1,2,17,18,19],70:[0,1,2,33,34],71:[0,1],
93:list(range(7))+list(range(53,66)),100:[0,1,15,16],102:[0,1,2,3,35,36,37,38],
106:[0,11],107:[0,1],110:[0,1],111:[0,1],114:[0,1,2],
115:[0,1,2,3,4,8,9,123,124,125,126,127,128],116:[0,1],
119:list(range(12))+list(range(118,136)),123:[0,1,4,5],124:[0,1,2,3,28,29,30,31],
150:[0,1,2,3,20,25,29,36,119,158,170,175,205,206,208,209]}
# Source root node IDs, front left/right then rear left/right.
WHEEL_ROOTS=[160,189,169,180]; DISC_ROOTS=[197,193,195,191]; CAL_ROOTS=[173,171,182,162]
LAMPS={11:'head',14:'head',17:'head',19:'head',25:'head',147:'left',40:'left',30:'right',36:'right',2:'brake',34:'brake',55:'brake',151:'reverse'}
def repack(src,dest):
    dest=Path(dest); (dest/'textures').mkdir(parents=True,exist_ok=True)
    data=Path(src).read_bytes();sha=lambda b:hashlib.sha256(b).hexdigest()
    assert sha(data)=='23d560d74bff20261709d19dfd7293c0398e57c8a34901dcc0b7ede5a1bc4603'
    n=struct.unpack_from('<I',data,12)[0];j=json.loads(data[20:20+n]);binary=data[28+n:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1',5122:'<i2',5120:'i1'}[a['componentType']]);n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.ndarray((a['count'],n),dtype=dt,buffer=binary,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dt.itemsize*n),dt.itemsize))
    totals=Counter();meshes=0; anchors={}
    def walk(i,P,A):
        nonlocal meshes
        nd=j['nodes'][i];M=np.eye(4);M[:3,:3]=Rotation.from_quat(nd.get('rotation',[0,0,0,1])).as_matrix()@np.diag(nd.get('scale',[1,1,1]));M[:3,3]=nd.get('translation',[0,0,0]);W=P@M
        if i in WHEEL_ROOTS+[143]:anchors[str(i)]=W[:3,3].tolist()
        extra=nd.setdefault('extras',{});extra['hkGT3SourceNode']=i
        if 'mesh'in nd:
            pp=j['meshes'][nd['mesh']]['primitives']; roles=[]
            for k,p in enumerate(pp):
                meshes+=1
                Q=acc(p['attributes']['POSITION'])@W[:3,:3].T+W[:3,3];I=acc(p['indices']).reshape(-1,3)
                role='body'; mat=p['material'];name=j['materials'][mat]['name'];n=len(I)
                labels=np.full(n,'body',object)
                for nodes,kind in [(WHEEL_ROOTS,'wheel'),(DISC_ROOTS,'wheel'),(CAL_ROOTS,'caliper')]:
                    for w,ancestor in enumerate(nodes):
                        if ancestor in A: labels[:]=('tyre' if mat==68 else kind)+str(w)
                if 143 in A:labels[:]='steering'
                if i in LAMPS:labels[:]='body/'+LAMPS[i]
                if i==125:labels[:]='skip'
                if i in DOORS:
                    _,inv=np.unique(np.round(Q,5),axis=0,return_inverse=True);a=inv[I.reshape(-1)];b=inv[I[:,[1,2,0]].reshape(-1)]
                    _,lab=connected_components(coo_matrix((np.ones(len(a)),(a,b)),shape=(inv.max()+1,inv.max()+1)),directed=False);keys=lab[inv[I[:,0]]]
                    assert set(DOORS[i]).issubset(set(keys)),(i,DOORS[i],set(keys))
                    for key in np.unique(keys):
                        if key not in DOORS[i]:continue
                        mask=keys==key; q=Q[I[mask].reshape(-1)]; owner='doorL' if q[:,0].mean()>0 else 'doorR'
                        labels[mask]=owner+('/glass' if i==21 else '')
                    if i==21:
                        labels[keys==1]='body/screen';labels[np.isin(keys,[2,3,5])]='body/glass'
                # Only byte-identifiable repeated same-material surfaces and an
                # exactly overlaying second window shell are suppressed in runtime.
                if i in (150,192,196):
                    _,index=np.unique(np.round(Q,5),axis=0,return_inverse=True); sig=np.sort(index[I],axis=1)
                    _,first=np.unique(sig,axis=0,return_index=True);drop=np.ones(n,bool);drop[first]=False; labels[drop]='skip'
                # Preserve all source accessor data; runtime reads ordered runs.
                for x,c in groupby(labels):
                    cnt=sum(1 for _ in c);totals[x]+=cnt
                    # append once per contiguous source triangle run
                run=[]
                for x,c in groupby(labels):run.extend([x,sum(1 for _ in c)])
                roles.append(run)
            extra['hkGT3PrimitiveRuns']=roles
        for c in nd.get('children',[]):walk(c,W,A+[i])
    for i in j['scenes'][j['scene']]['nodes']:walk(i,np.eye(4),[])
    assert meshes==171 and sum(totals.values())==824904
    # Pack exact original bufferView payloads into bounded files, preserving
    # individual accessor offset, stride, count, normalized flag, and alignment.
    views=j['bufferViews']; image_views={v['bufferView'] for v in j['images']}
    buffers=[]; payload=bytearray()
    def write():
        if not payload:return
        uri='geometry-%02d.bin'%len(buffers);(dest/uri).write_bytes(payload)
        assert len(payload)<8_000_000;buffers.append({'byteLength':len(payload),'uri':uri});payload.clear()
    for i,v in enumerate(views):
        if i in image_views:continue
        start=v.get('byteOffset',0);n=v['byteLength'];block=binary[start:start+n]
        assert n<7_500_000
        if len(payload)+n+4>7_500_000:write()
        payload.extend(b'\0'*(-len(payload)%4));off=len(payload);payload.extend(block)
        v['buffer']=len(buffers);v['byteOffset']=off
        assert payload[off:off+n]==block
    write();j['buffers']=buffers
    split={};imgs={}
    for i,im in enumerate(j['images']):
        v=views[im.pop('bufferView')];start=v.get('byteOffset',0);length=v['byteLength'];block=binary[start:start+length]
        uri='textures/%02d.png'%i;im['uri']=uri;imgs[uri]=sha(block)
        if length>=8_000_000:
            ps=[]
            for k,a in enumerate(range(0,length,7_500_000)):
                part=f'{uri}.part{k:03d}.bin';(dest/part).write_bytes(block[a:a+7_500_000]);ps.append(part)
            assert b''.join((dest/p).read_bytes() for p in ps)==block
            split[uri]={'parts':ps,'size':length,'sha256':sha(block)}
        else:(dest/uri).write_bytes(block)
    # Remove now-unreferenced original image views and renumber every accessor.
    keep=[i for i in range(len(views)) if i not in image_views]; remap={v:k for k,v in enumerate(keep)}
    j['bufferViews']=[views[i] for i in keep]
    for ac in j['accessors']:ac['bufferView']=remap[ac['bufferView']]
    j['asset']['extras']={'author':'VTDAT23','authorUrl':'https://sketchfab.com/VTDAT23','source':'https://sketchfab.com/3d-models/porsche-911-gt3-rs-weissach-549c25c48c474274be5373f1f2fe20a8','license':'CC-BY-4.0 https://creativecommons.org/licenses/by/4.0/','originalGLBSHA256':sha(data),'adaptations':'Lossless transport split, runtime authored wheel/door rig and materials, duplicate transparent shell suppressed.'}
    (dest/'split-images.json').write_text(json.dumps(split,indent=2)+'\n')
    (dest/'model.gltf').write_text(json.dumps(j,separators=(',',':')))
    (dest/'source-images.sha256.json').write_text(json.dumps(imgs,indent=2)+'\n')
    print('triangles',totals,'anchors',anchors,'geometries',buffers,'image bytes',sum(v['size'] for v in split.values()))
if __name__=='__main__':repack(*sys.argv[1:])

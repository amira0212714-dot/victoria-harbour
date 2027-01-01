"""Reproduce the exact source split and add non-destructive motion ownership metadata.
Usage: python cayenne-repack.py source.glb output-directory (numpy, scipy).
Preserves every source accessor, triangle, material, texture and native node transform.
Rig recipes refer only to whole connected source components, never guessed cutting planes.
"""
import hashlib, json, struct, sys
from pathlib import Path
from itertools import groupby
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

def repack(src, dest):
    src=Path(src); dest=Path(dest);(dest/'textures').mkdir(parents=True,exist_ok=True)
    data=src.read_bytes(); sha=lambda b:hashlib.sha256(b).hexdigest()
    assert sha(data)=='0c6183c827d4ca656245eed9a4831eed51dc6b2320a62699db83e91be4881ef6','not the verified 2022 model'
    size=struct.unpack_from('<I',data,12)[0]; j=json.loads(data[20:20+size]); binary=data[28+size:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]; dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1',5122:'<i2',5120:'i1'}[a['componentType']]); n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.ndarray((a['count'],n),dtype=dt,buffer=binary,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dt.itemsize*n),dt.itemsize))
    def classify(ni,key,m,Q):
        lo,hi=Q.min(0),Q.max(0); dx,dy,dz=hi-lo
        a,b,c=lo; x,y,z=hi; side='L' if (a+x)>0 else 'R'
        inside=min(abs(a),abs(x)) if a*x>0 else 0
        front='F'+side; rear='R'+side
        # The outside and inside skins really have opposite winding. Keep their original topology,
        # assign both front-face-only dielectrics; split exterior lamp covers from windscreen glass.
        if ni in (43,45):
            if inside>.92 and c>.40 and z<.70: return front+'/lens'  # side-mirror repeater
            if y<1.11: return 'body/lens'   # front/rear lamp and small reflector covers
            if inside>.64 and z<.82 and c>-.38: return front+'/glass'
            if inside>.64 and c>-1.18 and z<-.32: return rear+'/glass'
            return 'body/'+('screen' if c>.25 and dx>1 else 'glass')
        if m==14:
            if inside>.94 and c>.40 and z<.69:return front+'/'+('left' if side=='L' else 'right')
            if c>1.7:
                if y<.74:return 'body/'+('left' if side=='L' else 'right')
                return 'body/head'
            # White reversing units in the lower bumper, above the diffuser. Do not
            # light the complete red light bar white when reverse is selected.
            if y<.80 and inside>.27 and z<-2.20:return 'body/reverse'
            if z<-1.80 and y>.92:return 'body/brake'
            return 'body'
        if m==21:
            if key==284 or (a>.21 and x<.578 and b>.935 and y<1.205 and c>.26 and z<.398):
                return 'steering'
        # Doors are supplied as disconnected complete panels inside combined material meshes.
        # The source also models the four interior liners, handles, trims, mirror pods and
        # front/back window seals. Whole components are assigned to their owning door.
        if m in (1,2,18,19,21) and ni!=39 and inside>.625 and c>-1.36 and z<.975:
            if c>-.391 and z<.975:
                if ni==52 and dz<.1 and inside<.80:return 'body'
                return front
            if c>-1.36 and z<-.20:
                if ni==52 and dz<.1 and inside<.80:return 'body'
                return rear
        return 'body'
    wh={'wheel': [np.full(3,np.inf) for _ in range(4)], 'max': [np.full(3,-np.inf) for _ in range(4)]}
    parts=[]; alltris=0
    def walk(i,P):
        n=j['nodes'][i];M=np.eye(4)
        if 'matrix'in n:M=np.array(n['matrix']).reshape(4,4).T
        else:
            M[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()@np.diag(n.get('scale',[1,1,1]))
            M[:3,3]=n.get('translation',[0,0,0])
        W=P@M
        if 'mesh'in n:
            p,=j['meshes'][n['mesh']]['primitives'];Q=100*(acc(p['attributes']['POSITION'])@W[:3,:3].T+W[:3,3]);I=acc(p['indices']).reshape(-1,3)
            mat=p['material'];wi=(0 if Q[:,2].mean()>0 else 2)+(0 if Q[:,0].mean()>0 else 1)
            if mat==22:
                wh['wheel'][wi]=np.minimum(wh['wheel'][wi],Q.min(0));wh['max'][wi]=np.maximum(wh['max'][wi],Q.max(0))
            parts.append((i,p,Q,I,mat,wi))
        for c in n.get('children',[]):walk(c,W)
    for i in j['scenes'][j['scene']]['nodes']:walk(i,np.eye(4))
    for i,p,Q,I,m,wi in parts:
        n=j['nodes'][i]; extra=n.setdefault('extras',{}); alltris+=len(I)
        if m>=22:
            center=(wh['wheel'][wi]+wh['max'][wi])*.5;r=np.hypot(Q[:,1]-center[1],Q[:,2]-center[2])
            role='caliper' if m==23 else 'tyre' if r.max()>.323 and r.min()>.265 else 'wheel'
            extra['hkRigidRole']=role+str(wi);continue
        _,inv=np.unique(np.round(Q,5),axis=0,return_inverse=True)
        nverts=len(np.unique(inv)); a=inv[I.reshape(-1)];b=inv[I[:,[1,2,0]].reshape(-1)]
        _,lab=connected_components(coo_matrix((np.ones(len(a)),(a,b)),shape=(nverts,nverts)),directed=False)
        keys=lab[inv[I[:,0]]]
        labels=np.empty(len(I),object)
        for key in np.unique(keys):
            mask=keys==key
            labels[mask]=classify(i,int(key),m,Q[I[mask].reshape(-1)])
        if len(set(labels))==1:extra['hkRigidRole']=labels[0]
        else:
            # Ordered triangle runs: no duplication, no omission and no re-indexing of shipped source.
            out=[]
            for role,k in groupby(labels): out.extend([role,sum(1 for _ in k)])
            extra['hkTriangleRuns']=out

    views=j['bufferViews']; geom_end=views[4]['byteOffset']
    assert [k for k,v in enumerate(views) if not v.get('target')]==list(range(4,40))
    assert max(a['bufferView'] for a in j['accessors'])<=3
    geom=binary[:geom_end]; imgs={}; chunks={}; buffers=[]
    # Preserve contiguous original bufferView payloads. The repository connector cannot
    # submit the old 14.4 MB buffer in one request. Pair index+UV and position+vec4
    # would create >8 MB for the latter, so use three <5.7 MB chunks.
    # No accessor offset, count, stride, raw vertex/index or triangle recipe changes.
    for k, (lo,hi) in enumerate(((0,2),(2,3),(3,4))):
        start=views[lo].get('byteOffset',0);end=views[hi-1].get('byteOffset',0)+views[hi-1]['byteLength']
        uri='geometry-%02d.bin'%k;payload=geom[start:end]
        assert len(payload)<=8_000_000 and start%4==0 and len(payload)%4==0
        (dest/uri).write_bytes(payload);chunks[uri]=sha(payload)
        buffers.append({'byteLength':len(payload),'uri':uri})
        for a in range(lo,hi):
            v=views[a]; v['buffer']=k; off=v.get('byteOffset',0)-start
            assert payload[off:off+v['byteLength']]==geom[start+off:start+off+v['byteLength']]
            if off:v['byteOffset']=off
            else:v.pop('byteOffset',None)
    assert b''.join((dest/b['uri']).read_bytes() for b in buffers)==geom
    (dest/'geometry.bin').unlink(missing_ok=True)
    for idx,row in enumerate(j['images']):
        v=views[row.pop('bufferView')];start=v['byteOffset'];b=binary[start:start+v['byteLength']]
        uri='textures/%02d.png'%idx;(dest/uri).write_bytes(b);row['uri']=uri;imgs[uri]=sha(b)
    j['bufferViews']=views[:4];j['buffers']=buffers
    (dest/'model.gltf').write_text(json.dumps(j,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
    manifest={'originalGLBSHA256':sha(data),'sourceTriangleCount':alltris,'sourceMeshCount':len(parts),'sourceMaterialCount':len(j['materials']),'geometrySHA256':sha(geom),'bufferSHA256':chunks,'imageSHA256':imgs,'splitGLTFSHA256':sha((dest/'model.gltf').read_bytes())}
    (dest/'integrity.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print('retained',len(parts),'meshes,',alltris,'triangles,',len(imgs),'source images;',len(chunks),'buffers exact')
if __name__=='__main__':repack(sys.argv[1],sys.argv[2])

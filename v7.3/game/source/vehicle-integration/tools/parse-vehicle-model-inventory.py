#!/usr/bin/env python3
"""Read-only glTF/GLB inventory. No files are modified."""
from __future__ import annotations
import argparse,csv,hashlib,json,math,struct,sys,zipfile
from pathlib import Path
from typing import Any

COMP={5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
NCOMP={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT2':4,'MAT3':9,'MAT4':16}

def load_glb(p:Path):
 b=p.read_bytes();
 if b[:4]!=b'glTF': raise ValueError('not GLB')
 j=None; blob=b''; o=12
 while o<len(b):
  ln,typ=struct.unpack_from('<II',b,o); data=b[o+8:o+8+ln]; o+=8+ln
  if typ==0x4E4F534A:j=json.loads(data.decode('utf-8'))
  elif typ==0x4E4942:blob=data
 if j is None: raise ValueError('missing JSON')
 return j,blob

def accessor(j,blob,idx):
 a=j['accessors'][idx]; bv=j['bufferViews'][a['bufferView']]; fmt,size=COMP[a['componentType']]; n=NCOMP[a['type']]
 stride=bv.get('byteStride',n*size); start=bv.get('byteOffset',0)+a.get('byteOffset',0)
 return [struct.unpack_from('<'+fmt*n,blob,start+i*stride) for i in range(a['count'])]

def matmul(a,b):
 # column-major 4x4 lists
 return [sum(a[k*4+r]*b[c*4+k] for k in range(4)) for c in range(4) for r in range(4)]
def local_matrix(n):
 if 'matrix' in n:return n['matrix']
 t=n.get('translation',[0,0,0]);s=n.get('scale',[1,1,1]);q=n.get('rotation',[0,0,0,1])
 x,y,z,w=q
 # glTF TRS matrix, column-major
 return [
  (1-2*y*y-2*z*z)*s[0], (2*x*y+2*w*z)*s[0], (2*x*z-2*w*y)*s[0],0,
  (2*x*y-2*w*z)*s[1], (1-2*x*x-2*z*z)*s[1], (2*y*z+2*w*x)*s[1],0,
  (2*x*z+2*w*y)*s[2], (2*y*z-2*w*x)*s[2], (1-2*x*x-2*y*y)*s[2],0,
  t[0],t[1],t[2],1]
def transform(m,p):
 return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]]
def bbox_union(a,b):
 if a is None:return [b[0][:],b[1][:]]
 return [[min(a[0][i],b[0][i]) for i in range(3)],[max(a[1][i],b[1][i]) for i in range(3)]]
def transform_bbox(m,b):
 pts=[]
 for x in (b[0][0],b[1][0]):
  for y in (b[0][1],b[1][1]):
   for z in (b[0][2],b[1][2]):pts.append(transform(m,(x,y,z)))
 return [[min(p[i] for p in pts) for i in range(3)],[max(p[i] for p in pts) for i in range(3)]]
def fmt(v):return '' if v is None else ('%.9g'%v)

def inspect_model(path:Path, rel=''):
 j,blob=load_glb(path); mats=j.get('materials',[])
 mesh_info=[]; mesh_bbox=[]
 total_tri=0; total_verts=0; total_prims=0
 for mi,m in enumerate(j.get('meshes',[])):
  mb=None; tris=0; verts=0; matnames=[]; texs=[]
  for prim in m.get('primitives',[]):
   total_prims+=1; attrs=prim.get('attributes',{}); pacc=attrs.get('POSITION')
   if pacc is not None:
    ps=accessor(j,blob,pacc); verts+=len(ps); total_verts+=len(ps)
    b=[[min(p[d] for p in ps) for d in range(3)],[max(p[d] for p in ps) for d in range(3)]]; mb=b if mb is None else bbox_union(mb,b)
   if prim.get('indices') is not None: tris+=len(accessor(j,blob,prim['indices']))//3
   elif pacc is not None:tris+=len(ps)//3
   total_tri+=tris
   mat=prim.get('material')
   if mat is not None:
    matnames.append(mats[mat].get('name',''))
    pbr=mats[mat].get('pbrMetallicRoughness',{})
    for k in ['baseColorTexture','metallicRoughnessTexture']:
     if k in pbr and pbr[k].get('index') is not None:texs.append(str(pbr[k]['index']))
    for k in ['normalTexture','occlusionTexture','emissiveTexture']:
     if k in mats[mat] and mats[mat][k].get('index') is not None:texs.append(str(mats[mat][k]['index']))
  mesh_bbox.append(mb)
  mesh_info.append({'mesh_index':mi,'name':m.get('name',''),'triangles':tris,'vertices':verts,'materials':sorted(set(matnames)),'texture_indices':sorted(set(texs))})
 # global transforms
 nodes=j.get('nodes',[]); parents={};
 for i,n in enumerate(nodes):
  for c in n.get('children',[]): parents[c]=i
 world=[None]*len(nodes)
 def getw(i):
  if world[i] is not None:return world[i]
  world[i]=matmul(getw(parents[i]),local_matrix(nodes[i])) if i in parents else local_matrix(nodes[i])
  return world[i]
 node_rows=[]; global_bb=None
 for i,n in enumerate(nodes):
  w=getw(i); mi=n.get('mesh'); bb=None
  if mi is not None and mesh_bbox[mi] is not None:
   bb=transform_bbox(w,mesh_bbox[mi]); global_bb=bbox_union(global_bb,bb)
  node_rows.append((i,n,bb,w))
 # Aggregate descendant mesh bounds so named parent nodes such as wheel and
 # steeringwheel are represented even when their geometry is on child nodes.
 children={i:n.get('children',[]) for i,n in enumerate(nodes)}
 def descendants(i):
  out=[i]
  for c in children.get(i,[]): out.extend(descendants(c))
  return out
 for i,n,bb,w in list(node_rows):
  if bb is not None: continue
  agg=None
  for di in descendants(i):
   direct=node_rows[di][2]
   if direct is not None: agg=bbox_union(agg,direct)
  if agg is not None: node_rows[i]=(i,n,agg,w)
 # images/materials
 img_paths=[]
 for ii,im in enumerate(j.get('images',[])):
  img_paths.append(im.get('uri') or f'embedded:{ii}:{im.get("mimeType","unknown")}')
 # semantic evidence
 sem=[]
 for i,n,bb,w in node_rows:
  if bb is None:continue
  name=n.get('name',''); low=name.lower()
  category='mesh'
  for key,cat in [('steeringwheel','steering_wheel'),('headlight','headlight'),('taillight','taillight'),('brakelight','brake_light'),('reversinglight','reverse_light'),('indicator','indicator'),('wheel','wheel'),('glass','glass'),('window','window'),('windscreen','windscreen'),('bodyshell','body'),('chassis','chassis')]:
   if key in low:category=cat;break
  sem.append({'node_index':i,'node_name':name,'category':category,'bbox_min':bb[0],'bbox_max':bb[1],'center':[(bb[0][d]+bb[1][d])/2 for d in range(3)],'size':[bb[1][d]-bb[0][d] for d in range(3)]})
 return {'path':rel or path.name,'format':'GLB','bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'asset':j.get('asset',{}),'extensions_used':j.get('extensionsUsed',[]),'scene_count':len(j.get('scenes',[])),'node_count':len(nodes),'mesh_count':len(j.get('meshes',[])),'material_count':len(mats),'texture_count':len(j.get('textures',[])),'image_count':len(j.get('images',[])),'primitive_count':total_prims,'vertex_count':total_verts,'triangle_count':sum(x['triangles'] for x in mesh_info),'bbox_min':global_bb[0] if global_bb else None,'bbox_max':global_bb[1] if global_bb else None,'dimensions':[global_bb[1][d]-global_bb[0][d] for d in range(3)] if global_bb else None,'images':img_paths,'materials':[m.get('name','') for m in mats],'mesh_details':mesh_info,'semantic_nodes':sem}

def inventory(root:Path):
 rows=[]; details=[]
 for p in sorted(root.rglob('*')):
  if not p.is_file():continue
  ext=p.suffix.lower()
  if ext in ['.glb','.gltf','.fbx','.obj','.zip','.png','.jpg','.jpeg','.webp','.bmp','.tga']:
   fmt={'glb':'GLB','gltf':'GLTF','fbx':'FBX','obj':'OBJ','zip':'ZIP','png':'PNG','jpg':'JPEG','jpeg':'JPEG','webp':'WEBP','bmp':'BMP','tga':'TGA'}[ext[1:]]
   row={'relative_path':p.relative_to(root).as_posix(),'format':fmt,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'triangle_count':'unknown','material_count':'unknown','texture_count':'unknown','interior':'unknown','lights':'unknown','source':'unknown','author':'unknown','license':'unknown'}
   if ext=='.glb':
    try:
     d=inspect_model(p,row['relative_path']); details.append(d)
     row.update({'triangle_count':d['triangle_count'],'material_count':d['material_count'],'texture_count':d['texture_count'],'source':d['asset'].get('extras',{}).get('source','unknown'),'author':d['asset'].get('extras',{}).get('author','unknown'),'license':d['asset'].get('extras',{}).get('license','unknown')})
     names=' '.join(x['node_name'].lower() for x in d['semantic_nodes']); row['interior']='yes (steeringwheel/window/windscreen nodes)' if 'steeringwheel' in names else 'unknown'; row['lights']='yes (headlight/taillight/brakelight/reversinglight/indicator nodes)' if any(k in names for k in ['headlight','taillight','brakelight','reversinglight','indicator']) else 'unknown'
    except Exception as e:row['parse_error']=str(e)
   elif ext in ['.png','.jpg','.jpeg','.webp','.bmp']:
    try:
     from PIL import Image
     with Image.open(p) as im:
      row['image_width'],row['image_height']=im.size
    except Exception as e: row['parse_error']=str(e)
   rows.append(row)
 return rows,details

def main():
 ap=argparse.ArgumentParser();ap.add_argument('root');ap.add_argument('--csv',default='vehicle-model-inventory.csv');ap.add_argument('--json',default='vehicle-model-inventory.json');args=ap.parse_args();root=Path(args.root)
 rows,details=inventory(root); fields=['relative_path','format','bytes','sha256','triangle_count','material_count','texture_count','interior','lights','source','author','license','image_width','image_height']
 with open(args.csv,'w',newline='',encoding='utf-8') as f:
  w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
 out={'schema_version':1,'root':str(root),'read_only':True,'files':rows,'parsed_models':details,'unknown_policy':'Fields are unknown unless verified from file metadata or GLB content.'}
 Path(args.json).write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps({'files':len(rows),'parsed_glb':len(details),'csv':args.csv,'json':args.json},ensure_ascii=False))
if __name__=='__main__':main()

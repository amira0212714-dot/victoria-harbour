"""GLES3 regression using actual map polygons, deck data and camera poses from fixture. Run from v7.3/game."""
import ctypes as C,os,sys,json,subprocess
from pathlib import Path
import numpy as np
f=json.loads(subprocess.check_output(["node",str(Path(__file__).with_name("map-floor09-fixture.mjs")),"--json"]))
W,H=f["W"],f["H"]
os.environ.setdefault('EGL_PLATFORM','surfaceless')
os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2')
I=C.c_int;P=C.c_void_p;F=C.c_float;U=C.c_uint
E.eglGetDisplay.restype=P;E.eglGetDisplay.argtypes=[P]
E.eglInitialize.argtypes=[P,P,P];d=E.eglGetDisplay(None);assert E.eglInitialize(d,None,None)
def args(*a):return (I*(len(a)+1))(*a,0x3038)
E.eglChooseConfig.argtypes=[P,P,P,I,P];cfg=P();num=I()
assert E.eglChooseConfig(d,args(0x3040,64,0x3033,1,0x3025,24,0x3024,8,0x3023,8,0x3022,8),C.byref(cfg),1,C.byref(num)) and num.value
E.eglCreateContext.restype=P;E.eglCreateContext.argtypes=[P,P,P,P]
E.eglCreatePbufferSurface.restype=P;E.eglCreatePbufferSurface.argtypes=[P,P,P]
E.eglMakeCurrent.argtypes=[P,P,P,P]
ctx=E.eglCreateContext(d,cfg,None,args(0x3098,3));surf=E.eglCreatePbufferSurface(d,cfg,args(0x3057,W,0x3056,H));assert E.eglMakeCurrent(d,surf,surf,ctx)
G.glCreateShader.restype=U;G.glCreateProgram.restype=U
def shader(ty,src):
 s=G.glCreateShader(ty);b=src.encode();G.glShaderSource(s,1,C.byref(C.c_char_p(b)),None);G.glCompileShader(s);ok=I();G.glGetShaderiv(s,0x8b81,C.byref(ok));assert ok.value
 return s

p=G.glCreateProgram()
G.glAttachShader(p,shader(0x8b31,"#version 300 es\nlayout(location=0) in vec3 p;uniform mat4 vp;void main(){gl_Position=vp*vec4(p,1.);}"))
G.glAttachShader(p,shader(0x8b30,"#version 300 es\nprecision highp float;uniform vec3 col;out vec4 c;void main(){c=vec4(col,1.);}"))
G.glLinkProgram(p);ok=I();G.glGetProgramiv(p,0x8b82,C.byref(ok));assert ok.value;G.glUseProgram(p)
G.glGetUniformLocation.restype=I;G.glGetUniformLocation.argtypes=[U,C.c_char_p]
vloc=G.glGetUniformLocation(p,b'vp');cloc=G.glGetUniformLocation(p,b'col')
G.glUniformMatrix4fv.argtypes=[I,I,C.c_ubyte,P];G.glUniform3f.argtypes=[I,F,F,F]
G.glClearColor.argtypes=[F,F,F,F];G.glClearDepthf.argtypes=[F];G.glPolygonOffset.argtypes=[F,F]
G.glBufferData.argtypes=[U,C.c_ssize_t,P,U];G.glVertexAttribPointer.argtypes=[U,I,U,C.c_ubyte,I,P]
G.glDepthMask.argtypes=[C.c_ubyte];G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glDepthFunc(0x0203)
bits=I();G.glGetIntegerv(0x0D56,C.byref(bits));assert bits.value>=24;print('GLES3 depth bits',bits.value)
meshes={}
for name in ('terrain','fullSea','actualSea','underwater'):
 arr=np.array(f[name],dtype=np.float32).reshape(-1);buf=U();G.glGenBuffers(1,C.byref(buf));G.glBindBuffer(0x8892,buf);G.glBufferData(0x8892,arr.nbytes,C.c_void_p(arr.ctypes.data),0x88E4)
 meshes[name]=(buf,len(arr)//3)
def draw(name,color,bias=None):
 G.glUniform3f(cloc,*color)
 if bias:
  G.glEnable(0x8037);G.glPolygonOffset(*bias)
 else:G.glDisable(0x8037)
 buf,n=meshes[name];G.glBindBuffer(0x8892,buf);G.glVertexAttribPointer(0,3,0x1406,0,0,None);G.glEnableVertexAttribArray(0);G.glDrawArrays(4,0,n)
land=(.85,.69,.46);sea=(.04,.25,.40);black=(.05,.05,.05)
def render(case,new):
 G.glDepthMask(1);G.glClearColor(0,0,0,1);G.glClearDepthf(1);G.glClear(0x4100)
 vp=np.array(case['fixed' if new else 'vp'],dtype=np.float32);G.glUniformMatrix4fv(vloc,1,0,C.c_void_p(vp.ctypes.data))
 if new:draw('actualSea',sea,(0,-1));draw('terrain',land,(2,2));draw('underwater',black)
 else:draw('terrain',land,(2,2));draw('underwater',black);draw('fullSea',sea)
 pix=np.empty((H,W,4),dtype=np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,C.c_void_p(pix.ctypes.data))
 return pix
def inspect(case,pix):
 from collections import Counter
 counts=Counter()
 for x,y,want in case['probes']:
  p=pix[y,x,:3];got='land' if p[0]>128 else 'sea' if p[2]>80 else 'black';counts[(want,got)]+=1
 return counts
all_old=all_new=0
for j,case in enumerate(f['cases']):
 old,new=render(case,False),render(case,True)
 a,b=inspect(case,old),inspect(case,new)
 print(round(case['distance'],1),case['near'],dict(a),dict(b));all_old+=sum(v for (w,g),v in a.items() if w!=g);all_new+=sum(v for(w,g),v in b.items() if w!=g)
 if '--images' in sys.argv:
  from PIL import Image
  for k,img in [('old',old),('new',new)]:Image.fromarray(img[::-1]).save(str(Path(__file__).parent/f'floor09-{j}-{k}.png'))
assert all_old>0 and all_new==0,(all_old,all_new)
print('PASS actual polygon geometry / camera matrices / 24-bit rasterization, old wrong pixels',all_old,'new wrong pixels',all_new)

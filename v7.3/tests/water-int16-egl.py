"""Isolated GLES3 test of the production planar sampler's two actual textures,
view matrices, row coverage and temporal mip footprint. Not a full-city test."""
from pathlib import Path
import ctypes as C,os,json,subprocess
import numpy as np
fixture=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('water-int16.mjs')),'--shader']).splitlines()[-1])
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2')
I=C.c_int;P=C.c_void_p;F=C.c_float;U=C.c_uint
os.environ.setdefault('EGL_PLATFORM','surfaceless')
def setup(fn,args,rest=None):
 fn.argtypes=args
 if rest:fn.restype=rest
 return fn
def ar(*v):return (I*(len(v)+1))(*v,0x3038)
setup(E.eglGetDisplay,[P],P);d=E.eglGetDisplay(None);assert setup(E.eglInitialize,[P,P,P])(d,None,None)
cfg=P();n=I();assert setup(E.eglChooseConfig,[P,P,P,I,P])(d,ar(0x3040,64,0x3033,1,0x3024,8,0x3023,8,0x3022,8,0x3021,8),C.byref(cfg),1,C.byref(n)) and n.value
ctx=setup(E.eglCreateContext,[P,P,P,P],P)(d,cfg,None,ar(0x3098,3))
surface=setup(E.eglCreatePbufferSurface,[P,P,P],P)(d,cfg,ar(0x3057,64,0x3056,64))
assert setup(E.eglMakeCurrent,[P,P,P,P])(d,surface,surface,ctx)
setup(G.glGetString,[U],C.c_char_p);print('Renderer:',G.glGetString(0x1F01))
header='#version 300 es\nprecision highp float;precision highp int;\n#define texture2D texture\n'
vert=header+'out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}'
def shader(ty,src):
 s=G.glCreateShader(ty);b=src.encode();G.glShaderSource(s,1,C.byref(C.c_char_p(b)),None);G.glCompileShader(s);ok=I();G.glGetShaderiv(s,0x8b81,C.byref(ok))
 if not ok.value:
  log=C.create_string_buffer(4096);G.glGetShaderInfoLog(s,4096,None,log);raise RuntimeError(log.value.decode())
 return s
def program(body):
 p=G.glCreateProgram();G.glAttachShader(p,shader(0x8b31,vert));G.glAttachShader(p,shader(0x8b30,header+'in vec2 uv;out vec4 frag;\n'+body));G.glLinkProgram(p)
 ok=I();G.glGetProgramiv(p,0x8b82,C.byref(ok));assert ok.value;return p
setup(G.glGetUniformLocation,[U,C.c_char_p],I)
setup(G.glTexImage2D,[U,I,I,I,I,I,U,U,P]);setup(G.glUniform1f,[I,F]);setup(G.glUniform3f,[I,F,F,F]);setup(G.glUniformMatrix4fv,[I,I,C.c_ubyte,P]);setup(G.glReadPixels,[I,I,I,I,U,U,P])
def loc(p,name):return G.glGetUniformLocation(p,name.encode())
def un(p,name,value):G.glUniform1f(loc(p,name),value)
def matrix(p,name,offset):
 mat=np.eye(4,dtype=np.float32).T.copy();mat[3,0:2]=offset;G.glUniformMatrix4fv(loc(p,name),1,0,P(mat.ctypes.data))
def texture(unit,rgb):
 t=U();G.glGenTextures(1,C.byref(t));G.glActiveTexture(0x84C0+unit);G.glBindTexture(0x0DE1,t)
 a=np.tile([*rgb,255],(64,64,1)).astype('uint8')
 G.glTexImage2D(0x0DE1,0,0x8058,64,64,0,0x1908,0x1401,P(a.ctypes.data))
 for k,v in [(0x2800,0x2601),(0x2801,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:G.glTexParameteri(0x0DE1,k,v)
 return t
now=texture(0,[35,120,210]);old=texture(1,[190,110,45])
p=program('''uniform sampler2D uReflectionMap,oldMap33;uniform mat4 uMirrorVP,oldVP33;
uniform float bottom33,top33,oldBottom33,oldTop33,history33;''' +fixture['sample']+'''
void main(){float far32=.5;vec3 surface=vec3(uv*2.-1.,0.);vec3 shift=vec3(0.);
'''+fixture['base']+fixture['blend']+'frag=vec4(planar,cover);}')
G.glUseProgram(p);G.glViewport(0,0,64,64)
G.glUniform1i(loc(p,'uReflectionMap'),0);G.glUniform1i(loc(p,'oldMap33'),1)
def capture(hist,cur=(0,0),prev=(0,0),rows=(0,1),oldRows=(0,1)):
 matrix(p,'uMirrorVP',cur);matrix(p,'oldVP33',prev)
 for k,v in zip(['bottom33','top33','oldBottom33','oldTop33','history33'],[*rows,*oldRows,hist]):un(p,k,v)
 G.glDrawArrays(4,0,3)
 a=np.zeros((64,64,4),dtype=np.uint8);G.glReadPixels(0,0,64,64,0x1908,0x1401,P(a.ctypes.data));assert not G.glGetError()
 return a[32,32].astype(int)
n=0
for current,prev,rows,oldRows,kind in [
 ((0,0),(0,0),(0,1),(0,1),'both'),
 ((1.8,0),(0,0),(0,1),(0,1),'old only'),
 ((0,0),(1.8,0),(0,1),(0,1),'new only'),
 ((1.8,0),(1.8,0),(0,1),(0,1),'none'),
 ((0,0),(0,0),(0,.25),(0,1),'old only'),
 ((0,0),(0,0),(0,1),(0,.25),'new only')]:
 weights=[0,.15,.3,.45,.6,.75,.9]
 pixels=[capture(h,current,prev,rows,oldRows) for h in weights]
 if kind=='both':
  assert all(px[3]>=254 for px in pixels),pixels
  assert all(pixels[i][0]<=pixels[i+1][0] and pixels[i][2]>=pixels[i+1][2] for i in range(6)),pixels
  assert pixels[-1][0]>125 and pixels[0][0]==35,pixels
 elif kind=='old only':
  assert np.max(pixels[0])==0
  for h,px in zip(weights[1:],pixels[1:]):
   assert np.max(np.abs(px[:3]-[190,110,45]))<=1 and abs(px[3]-h*255)<=1, (h,px)
 elif kind=='new only': assert all(np.max(np.abs(px-[35,120,210,255]))<=1 for px in pixels),pixels
 else:assert all(np.max(px)==0 for px in pixels),pixels
 n+=len(weights)
# Production temporal footprint arithmetic (no mocked shader implementation).
q=program('uniform vec3 seaMotion16;void main(){float camDist=12.,footprint33=.035;vec3 V=vec3(.9,.3,.0);'+fixture['filter']+'frag=vec4(filter33/10.,temporalRough16,temporalFoot16/2.4,1.);}')
G.glUseProgram(q)
def motion(*mv):
 G.glUniform3f(loc(q,'seaMotion16'),*mv);G.glDrawArrays(4,0,3)
 a=np.zeros((1,1,4),dtype=np.uint8);G.glReadPixels(32,32,1,1,0x1908,0x1401,P(a.ctypes.data));return a[0,0].astype(int)
still=motion(0,0,0);walk=motion(.06,.001,.016);drive=motion(.25,.008,.033);slow=motion(1.0,.033,.066)
assert still[1]==0 and still[0]<=walk[0]<drive[0]<slow[0] and still[1]<=walk[1]<drive[1]<slow[1],(still,walk,drive,slow)
print('coverage/row probes:',n,'passed; ripple mip/roughness still,walk,drive,slow:',still,walk,drive,slow)

'''GLES3 24-bit depth validation. Run from v7.3/game. Actual shoreline + arrival camera.'''
import ctypes as C,os,sys,json,subprocess,tempfile
from pathlib import Path
import numpy as np
os.environ.setdefault('EGL_PLATFORM','surfaceless')
with tempfile.TemporaryDirectory() as tmp:
 path=Path(tmp)/'shore.rg'
 f=json.loads(subprocess.check_output(["node",str(Path(__file__).with_name("shore14-fixture.mjs")),"--json",str(path)]))
 data=path.read_bytes()
W,H=f['w'],f['h']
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


vertex='#version 300 es\nlayout(location=0) in vec3 p;uniform mat4 vp;out vec2 xz;void main(){xz=p.xz;gl_Position=vp*vec4(p,1.);}'
fragment='#version 300 es\nprecision highp float;uniform vec3 col;uniform sampler2D edge;uniform int maskSea;in vec2 xz;out vec4 c;\n'+f['shader']+'''void main(){
 if(maskSea==1){
  vec2 coastUV14=(xz+vec2(2100.,2200.))/vec2(4200.,3752.);
  vec2 coast14=textureLod(edge,coastUV14,0.).rg;
  if(any(lessThan(coastUV14,vec2(0.)))||any(greaterThan(coastUV14,vec2(1.))))coast14.g=.5;
  if(coast14.g>=.999 || (coast14.g>.001 && hkDryBank14(xz)))discard;
 }
 c=vec4(col,1.);
}'''
p=G.glCreateProgram();G.glAttachShader(p,shader(0x8b31,vertex));G.glAttachShader(p,shader(0x8b30,fragment));G.glLinkProgram(p);ok=I();G.glGetProgramiv(p,0x8b82,C.byref(ok));assert ok.value;G.glUseProgram(p)
G.glGetUniformLocation.restype=I;G.glGetUniformLocation.argtypes=[U,C.c_char_p]
vloc=G.glGetUniformLocation(p,b'vp');cloc=G.glGetUniformLocation(p,b'col');mloc=G.glGetUniformLocation(p,b'maskSea')
G.glUniformMatrix4fv.argtypes=[I,I,C.c_ubyte,P];G.glUniform3f.argtypes=[I,F,F,F]
G.glClearColor.argtypes=[F,F,F,F];G.glClearDepthf.argtypes=[F];G.glPolygonOffset.argtypes=[F,F]
G.glBufferData.argtypes=[U,C.c_ssize_t,P,U];G.glVertexAttribPointer.argtypes=[U,I,U,C.c_ubyte,I,P]
G.glDepthMask.argtypes=[C.c_ubyte];G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glDepthFunc(0x0203)
bits=I();G.glGetIntegerv(0x0D56,C.byref(bits));assert bits.value>=24;print('GLES3 depth bits',bits.value)
tex=U();G.glGenTextures(1,C.byref(tex));G.glBindTexture(0x0DE1,tex)
for k,v in [(0x2800,0x2601),(0x2801,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:G.glTexParameteri(0x0DE1,k,v)
G.glTexImage2D.argtypes=[U,I,I,I,I,I,U,U,P]
raw=(C.c_ubyte*len(data)).from_buffer_copy(data);G.glPixelStorei(0x0CF5,1);G.glTexImage2D(0x0DE1,0,0x822B,*f['texture'],0,0x8227,0x1401,C.cast(raw,P))
assert G.glGetError()==0
meshes={}
for name in ('terrain','ocean','actualSea','decks'):
 arr=np.array(f[name],dtype=np.float32).reshape(-1);buf=U();G.glGenBuffers(1,C.byref(buf));G.glBindBuffer(0x8892,buf);G.glBufferData(0x8892,arr.nbytes,C.c_void_p(arr.ctypes.data),0x88E4)
 meshes[name]=(buf,len(arr)//3)
def draw(name,color,bias=None,mask=0):
 G.glUniform3f(cloc,*color);G.glUniform1i(mloc,mask)
 if bias:G.glEnable(0x8037);G.glPolygonOffset(*bias)
 else:G.glDisable(0x8037)
 buf,n=meshes[name];G.glBindBuffer(0x8892,buf);G.glVertexAttribPointer(0,3,0x1406,0,0,None);G.glEnableVertexAttribArray(0);G.glDrawArrays(4,0,n)
land=(.85,.69,.46);sea=(.04,.25,.40)
def render(spec,mode):
 G.glDepthMask(1);G.glClearColor(0,0,0,1);G.glClearDepthf(1);G.glClear(0x4100)
 vp=np.array(spec['vp'],dtype=np.float32);G.glUniformMatrix4fv(vloc,1,0,C.c_void_p(vp.ctypes.data))
 if spec['kind']=='map':
  draw('actualSea',sea,(0,-1));draw('terrain',land);draw('decks',land)
 else:
  draw('terrain',land,(2,2) if mode=='old' else None);draw('ocean',sea,mask=0 if mode=='old' else 1)
 pix=np.empty((H,W,4),dtype=np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,C.c_void_p(pix.ctypes.data));assert G.glGetError()==0
 return pix
def inspect(spec,pix):
 from collections import Counter
 counts=Counter()
 for x,y,want in spec['points']:
  p=pix[y,x,:3];got='land' if p[0]>128 else 'sea' if p[2]>80 else 'black';counts[(want,got)]+=1
 return counts
start_errors=end_errors=0
for j,spec in enumerate(f['cases']):
 a,b=inspect(spec,render(spec,'old')),inspect(spec,render(spec,'fixed'))
 print(j,spec['kind'],spec['near'],dict(a),dict(b));start_errors+=sum(n for(w,g),n in a.items() if w!=g);end_errors+=sum(n for(w,g),n in b.items() if w!=g)
assert start_errors>0 and end_errors==0,(start_errors,end_errors)
print('shore analytic shader, real GL depth buffer: incorrect probes old',start_errors,'fixed',end_errors)

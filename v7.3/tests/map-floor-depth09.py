"""Actual GLES3 isolated proof of the failure of positively biased terrain rendered before a late full water plane.
Baseline properties copied from game: both slab y=.715, polygonOffset(2,2); map water y=0, order=9000; perspective near=1, far=14000.
Not full-city visual validation. Test two full-coverage planes and actual hardware/software depth config.
"""
import ctypes as C,os,math,sys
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
ctx=E.eglCreateContext(d,cfg,None,args(0x3098,3));surf=E.eglCreatePbufferSurface(d,cfg,args(0x3057,32,0x3056,32));assert E.eglMakeCurrent(d,surf,surf,ctx)
G.glCreateShader.restype=U;G.glCreateProgram.restype=U
def shader(ty,src):
 s=G.glCreateShader(ty);b=src.encode();G.glShaderSource(s,1,C.byref(C.c_char_p(b)),None);G.glCompileShader(s);ok=I();G.glGetShaderiv(s,0x8b81,C.byref(ok));assert ok.value
 return s
p=G.glCreateProgram();G.glAttachShader(p,shader(0x8b31,"#version 300 es\nuniform float clipZ;void main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,clipZ,1.);}"));G.glAttachShader(p,shader(0x8b30,"#version 300 es\nprecision highp float;uniform vec3 col;out vec4 c;void main(){c=vec4(col,1.);}"));G.glLinkProgram(p);ok=I();G.glGetProgramiv(p,0x8b82,C.byref(ok));assert ok.value;G.glUseProgram(p)
G.glGetUniformLocation.restype=I;G.glGetUniformLocation.argtypes=[U,C.c_char_p];zloc=G.glGetUniformLocation(p,b'clipZ');cloc=G.glGetUniformLocation(p,b'col')
G.glUniform1f.argtypes=[I,F];G.glUniform3f.argtypes=[I,F,F,F]
G.glClearColor.argtypes=[F,F,F,F];G.glClearDepthf.argtypes=[F];G.glPolygonOffset.argtypes=[F,F]
G.glDepthMask.argtypes=[C.c_ubyte];G.glViewport(0,0,32,32);G.glEnable(0x0B71);G.glDepthFunc(0x0203)
bits=I();G.glGetIntegerv(0x0D56,C.byref(bits));print('actual GLES depth bits',bits.value)
def draw(distance,near,far,ground,color=None):
 depth=(far+near)/(far-near)-2*far*near/((far-near)*distance)
 G.glUniform1f(zloc,depth);G.glUniform3f(cloc,*(color or ((.85,.69,.46) if ground else (.04,.25,.40))))
 if ground:G.glEnable(0x8037);G.glPolygonOffset(2.,2.)
 else:G.glDisable(0x8037)
 G.glDrawArrays(0x0004,0,3)
def sample(d,near=1.,new=False):
 G.glDepthMask(1);G.glClearColor(0.,0.,0.,1.);G.glClearDepthf(1.);G.glClear(0x4000|0x0100)
 if new:
  draw(d,near,14000.,False);draw(d-.715,near,14000.,True)
 else:
  draw(d-.715,near,14000.,True);draw(d,near,14000.,False)
 pix=(C.c_ubyte*4)();G.glReadPixels(16,16,1,1,0x1908,0x1401,pix)
 return 'land' if pix[0]>128 else 'sea'
before=[];after=[]
for d in (200,500,800,1200,1500,1800,2000,2200,2500,2800,3000,3500,4000,5000):
 a=sample(d);b=sample(d,max(1.,d/100),True);before.append(a);after.append(b);print(d,a,b)
assert 'sea' in before and all(x=='land' for x in after)
print('PASS reproduced late-water depth overwrite and validated water-first with depth writes preserved and adaptive near plane at all 14 distances')

for d in (200,800,1800,2500,3500,5000):
 G.glDepthMask(1);G.glClear(0x4000|0x0100);near=max(1.,d/100);draw(d,near,14000.,False);draw(d+.2,near,14000.,False,(.9,.1,.1));pix=(C.c_ubyte*4)();G.glReadPixels(16,16,1,1,0x1908,0x1401,pix);assert pix[0]<128,(d,list(pix))
print('PASS depth-writing water conceals underwater test object, six distances')

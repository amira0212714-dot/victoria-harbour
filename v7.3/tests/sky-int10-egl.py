"""Isolated GPU regression. Run from v7.3/game. Optional --module path --save directory.
Real vault/engine cloud tile/ACES and shared skyRead74. Not street gameplay or device FPS."""
from pathlib import Path
import ctypes as C,os,json,subprocess,sys
import numpy as np
def opt(k):return sys.argv[sys.argv.index(k)+1] if k in sys.argv else None
f=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('sky-int10-fixture.mjs')),opt('--module') or 'light/atmosphere.js']))
W,H=512,256
os.environ.setdefault('EGL_PLATFORM','surfaceless');os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
E=C.CDLL('libEGL.so.1'); G=C.CDLL('libGLESv2.so.2')
I=C.c_int;P=C.c_void_p;F=C.c_float;U=C.c_uint
def setup(fn,args,rest=None):
 fn.argtypes=args
 if rest:fn.restype=rest
 return fn
def ar(*v):return (I*(len(v)+1))(*v,0x3038)
setup(E.eglGetDisplay,[P],P);d=E.eglGetDisplay(None);assert setup(E.eglInitialize,[P,P,P])(d,None,None)
cfg=P();n=I();assert setup(E.eglChooseConfig,[P,P,P,I,P])(d,ar(0x3040,64,0x3033,1,0x3024,8,0x3023,8,0x3022,8),C.byref(cfg),1,C.byref(n)) and n.value
ctx=setup(E.eglCreateContext,[P,P,P,P],P)(d,cfg,None,ar(0x3098,3));surface=setup(E.eglCreatePbufferSurface,[P,P,P],P)(d,cfg,ar(0x3057,W,0x3056,H))
assert setup(E.eglMakeCurrent,[P,P,P,P])(d,surface,surface,ctx)
setup(G.glGetString,[U],C.c_char_p);print('renderer:',G.glGetString(0x1F01))
head='#version 300 es\nprecision highp float;precision highp int;\n'
vert='out vec2 coord74;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);coord74=p;gl_Position=vec4(p*2.-1.,0.,1.);}'
def shader(ty,src):
 s=G.glCreateShader(ty);b=src.encode();G.glShaderSource(s,1,C.byref(C.c_char_p(b)),None);G.glCompileShader(s);ok=I();G.glGetShaderiv(s,0x8b81,C.byref(ok))
 if not ok.value:
  log=C.create_string_buffer(4096);G.glGetShaderInfoLog(s,4096,None,log);raise RuntimeError(log.value.decode())
 return s
def program(body):
 p=G.glCreateProgram();G.glAttachShader(p,shader(0x8b31,head+vert));G.glAttachShader(p,shader(0x8b30,head+'#define texture2D texture\n#define varying in\n#define gl_FragColor frag\nout vec4 frag;\n'+body))
 G.glLinkProgram(p);ok=I();G.glGetProgramiv(p,0x8b82,C.byref(ok));assert ok.value;return p
sky=program(f['source'])
# Separate probe projects through precisely the same skyRead74 that glass,
# seawater and the car PBR hooks reference; no city or scene-grade simulation.
display=program('uniform float toneMappingExposure,mirrorProbe,yaw;\nin vec2 coord74;\n#define saturate(v) clamp(v,0.,1.)\n'+f['aces']+f['skyRead74']+f['water']+f['street']+'''
void main(){float az=(coord74.x-.5)*1.98+yaw;
float el=mix(.005,.68,coord74.y);
vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
if(mirrorProbe>.5){vec3 eye=vec3(d.x,-d.y,d.z);d=reflect(eye,vec3(0.,1.,0.));}
vec3 c=ACESFilmicToneMapping(mirrorProbe>1.5?hkStreetLight(d,0.,1.,4.6):mirrorProbe>.5?harbourSky(d,0.):sky74(d));vec3 s=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,lessThanEqual(c,vec3(.0031308)));
frag=vec4(s,1.);}
''')
setup(G.glGetUniformLocation,[U,C.c_char_p],I);setup(G.glTexImage2D,[U,I,I,I,I,I,U,U,P]);setup(G.glUniform1f,[I,F]);setup(G.glUniform2f,[I,F,F]);setup(G.glUniform3f,[I,F,F,F]);setup(G.glReadPixels,[I,I,I,I,U,U,P]);
def un(p,name,v):
 loc=G.glGetUniformLocation(p,name.encode())
 if loc<0:return
 if name in ['samples74','vault74','history74','weatherNoise74']:G.glUniform1i(loc,int(v))
 elif isinstance(v,list):getattr(G,'glUniform%df'%len(v))(loc,*v)
 else:G.glUniform1f(loc,v)
def texture(unit,fmt,w,h,external,ty,data=None):
 t=U();G.glGenTextures(1,C.byref(t));G.glActiveTexture(0x84c0+unit);G.glBindTexture(0x0de1,t);G.glTexImage2D(0x0de1,0,fmt,w,h,0,external,ty,None if data is None else P(data.ctypes.data))
 for k in [0x2800,0x2801]:G.glTexParameteri(0x0de1,k,0x2601)
 G.glTexParameteri(0x0de1,0x2802,0x2901);G.glTexParameteri(0x0de1,0x2803,0x2901);return t
tile=texture(0,0x822B,256,256,0x8227,0x1401,np.fromfile('light/cloud74.rg',dtype='uint8'))
black=texture(1,0x8058,1,1,0x1908,0x1401,np.zeros(4,dtype='uint8'))
vaults={q:(w,h,texture(2,0x881A,w,h,0x1908,0x140B)) for q,w,h in [('low',512,256),('high',768,384)]}
fb=U();G.glGenFramebuffers(1,C.byref(fb));G.glBindFramebuffer(0x8D40,fb)
G.glViewport(0,0,W,H);results={};writes=opt('--save');out=Path(writes) if writes else None
if out:out.mkdir(exist_ok=True,parents=True)
for row in f['cases']:
 key='%d-%.2f-%s'%(row['minutes'],row['uCloudCover'],row['quality']);G.glUseProgram(sky);G.glBindFramebuffer(0x8D40,fb)
 vw,vh,vault=vaults[row['quality']];G.glActiveTexture(0x84c2);G.glBindTexture(0x0DE1,vault);G.glFramebufferTexture2D(0x8D40,0x8CE0,0x0DE1,vault,0);assert G.glCheckFramebufferStatus(0x8D40)==0x8CD5;G.glViewport(0,0,vw,vh)
 for name,v in row.items():
  if isinstance(v,(int,float,list)):un(sky,name,v)
 un(sky,'weatherNoise74',0);un(sky,'history74',1);G.glDrawArrays(4,0,3)
 G.glBindFramebuffer(0x8D40,0);G.glViewport(0,0,W,H);G.glUseProgram(display);un(display,'vault74',2);un(display,'toneMappingExposure',row['exposure'])
 x,_,z=row['solar74'];un(display,'yaw',float(np.arctan2(z,x))+.52)
 frames=[]
 for mirror in [0,1,2]:
  un(display,'mirrorProbe',mirror);G.glDrawArrays(4,0,3);a=np.zeros((H,W,4),dtype='uint8');G.glReadPixels(0,0,W,H,0x1908,0x1401,P(a.ctypes.data));frames.append(a[::-1,:,:3])
 assert np.array_equal(frames[0],frames[1]),'harbour lookup differs from visible vault';assert np.max(np.abs(frames[0][:58].astype(int)-frames[2][:58]))<=1,'sky-facing smooth car probe differs from visible vault';assert G.glGetError()==0
 a=frames[0].copy();assert a.max()>25 and a.max()>a.min()+15;results[key]=a
 if out:
  from PIL import Image
  Image.fromarray(a).save(out/(key+'.png'))
 rgb=np.median(a,axis=(0,1)).round(1);print(key,'median sRGB',rgb,'Y10..90',np.round(np.percentile(a@[.2126,.7152,.0722],[10,90]),1))
if '--base' not in sys.argv:
 def lin(a):
  c=a/255.;return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
 def luma(a):return lin(a)@[.2126,.7152,.0722]
 for quality in ['low','high']:
  k=lambda t,c='.22':results[str(t)+'-0'+c+'-'+quality]
  a,b,blue=k(1065),k(1097),k(1113)
  # Angles point towards the solar side; exclude the tiny disc. Warm belt is
  # brighter than upper vault; the next twilight is darker, and then bluer.
  hi=np.median(a[8:65,170:270],axis=(0,1));belt=np.median(a[195:222,85:170],axis=(0,1))
  print(quality,'upper',hi,'lower belt',belt)
  assert np.max(np.abs(hi-np.array([161,138,147])))<24 and np.max(np.abs(belt-np.array([235,204,184])))<21
  assert belt[0]>hi[0]+15 and belt[0]>belt[2]+14,(belt,hi)
  assert np.median(luma(a))>np.median(luma(b))*1.12
  assert np.median(blue[:,:,2].astype(float)-blue[:,:,0])>np.median(b[:,:,2].astype(float)-b[:,:,0])+12
  q10,q90=np.percentile(luma(k(1097,'.62')),[10,90]);print(quality,'partly cloudy twilight luminance spread',q10,q90)
  assert .05<q10<.13 and .19<q90<.34 and q10<q90*.60
print('Compiled, linked and drew actual vault and shared lookup; 18 atmosphere states x dome lookup, harbour-sky and smooth sky-facing street/car probe. Not a city play-test.')

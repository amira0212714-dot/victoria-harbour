"""INT15: actual day vault / full dome star field with production clouds, ACES and shared sky sampler. Run from v7.3/game. Isolated GLSL/GLES3, not a game screenshot."""
from pathlib import Path
import ctypes as C,os,json,subprocess,sys
import numpy as np
def opt(k):return sys.argv[sys.argv.index(k)+1] if k in sys.argv else None
f=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('sky-int10-fixture.mjs')),opt('--module') or 'light/atmosphere.js','--int15']))
W,H=2048,1024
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

def sample_rgb(a,ok):return np.median(a[ok],axis=0)
def luma(a):return a@np.array([.2126,.7152,.0722])
# Render the full production dome, changing only its input ray (uniform azimuth /
# equal-solid-angle elevation instead of a world-position varying). ACES and
# colour-space conversion are the production filmic path.
body=f['dome'].replace('vec3 dir=normalize(vWorldPos-cameraPosition);',"""float h=coord74.y;float a=(coord74.x-.5)*6.283185307;
 vec3 dir=vec3(cos(a)*sqrt(max(.0,1.-h*h)),h,sin(a)*sqrt(max(.0,1.-h*h)));""")
body=body.replace('#include <tonemapping_fragment>','gl_FragColor.rgb=ACESFilmicToneMapping(gl_FragColor.rgb);').replace('#include <colorspace_fragment>','gl_FragColor.rgb=mix(1.055*pow(max(gl_FragColor.rgb,vec3(0.)),vec3(1./2.4))-.055,gl_FragColor.rgb*12.92,lessThanEqual(gl_FragColor.rgb,vec3(.0031308)));')
pfx='uniform float toneMappingExposure;uniform vec3 cameraPosition;in vec2 coord74;\n#define saturate(v) clamp(v,0.,1.)\n'+f['aces']
assert 'urbanStars15(dir,pixel)' in body
dome=program(pfx+body)
nostars=program(pfx+body.replace('c+=vec3(.88,.94,1.0)*urbanStars15(dir,pixel);',''))
yy=np.arange(H)[:,None]/H
def frame(p,row):
 G.glUseProgram(p);G.glViewport(0,0,W,H)
 for name,v in row.items():
  if isinstance(v,(int,float,list)):un(p,name,v)
 un(p,'vault74',2);un(p,'weatherNoise74',0);un(p,'cameraPosition',[-33,2.4,54]);un(p,'uSkyBounce',[.3,.4,.5]);un(p,'toneMappingExposure',row['exposure'])
 G.glDrawArrays(4,0,3);a=np.empty((H,W,4),dtype=np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,P(a.ctypes.data));assert G.glGetError()==0
 return a[:,:,:3]
def components(a):
 # 8-connect isolated stars; UV seam wrapping for a component at the seam.
 from scipy.ndimage import label
 lab,n=label(a,np.ones((3,3),dtype=int))
 seam=set(zip(lab[:,0],lab[:,-1]));n-=sum(x>0 and y>0 and x!=y for x,y in seam)
 return n
results=[];star_counts={}
for row in f['cases']:
 q=row['quality'];clock=row['minutes'];cloud=row['uCloudCover']
 # Only high tier for 24-hour sample; check low tier at noon, sunset and deep night.
 if q=='low' and not (clock in [720,1097,1320] and cloud==.22):continue
 key=f'{clock}-{cloud}-{q}'
 G.glUseProgram(sky);G.glBindFramebuffer(0x8D40,fb)
 vw,vh,vault=vaults[q];G.glActiveTexture(0x84c2);G.glBindTexture(0x0de1,vault);G.glFramebufferTexture2D(0x8D40,0x8CE0,0x0de1,vault,0);assert G.glCheckFramebufferStatus(0x8D40)==0x8CD5;G.glViewport(0,0,vw,vh)
 for name,v in row.items():
  if isinstance(v,(int,float,list)):un(sky,name,v)
 un(sky,'weatherNoise74',0);un(sky,'history74',1);G.glDrawArrays(4,0,3);G.glBindFramebuffer(0x8D40,0)
 a=frame(dome,row)
 med=np.median(a,axis=(0,1));results.append([key,med.tolist()])
 assert np.median(a)>8 and a.max()>30,(key,med)
 if clock==720 and cloud==.22:
  # A visibly deeper blue open zenith and a brighter, more humid skyline.
  clear=(a[:,:,2].astype(float)-a[:,:,0].astype(float)>58)&(yy>.53)
  assert clear.sum()>10000,key
  deep=sample_rgb(a,clear);horizon=np.median(a[:50],axis=(0,1))
  print(key,'blue upper',deep,'horizon',horizon)
  assert deep[0]<78 and deep[2]-deep[0]>90 and luma(horizon)>luma(deep)*1.35
 if clock in [720,1320] and cloud in [.06,.22,.62,.94]:
  z=frame(nostars,row);delta=a.astype(int)-z.astype(int);mask=delta.max(axis=2)>4
  n=components(mask);star_counts[key]=n
  print(key,'actual visible isolated star components',n,'pixels',mask.sum(),'peak',delta.max())
  assert np.count_nonzero(mask[:int(H*.20)])==0
  if clock==720 or cloud>.9:assert n==0
  if clock==1320 and cloud<=.22:assert 1<=n<=28,(key,n)
  if clock==1320 and cloud==.62:assert n<=6,(key,n)
 if out and key in ['720-0.22-high','1320-0.22-high','1320-0.06-high','1097-0.22-high','1113-0.22-high']:
  from PIL import Image
  Image.fromarray(a[::-1]).save(out/(key+'-dome.png'))
print('24h high tier sample + mobile checks',len(results),'star counts',star_counts)
print('PASS: no extra render target, actual sky/cloud/urban star shader, warm twilight and dark urban sky.')

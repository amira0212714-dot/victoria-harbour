import ctypes as c,os,re
from pathlib import Path
os.environ['EGL_PLATFORM']='surfaceless'
os.environ['MESA_SHADER_CACHE_DISABLE']='true'
e=c.CDLL('libEGL.so.1');g=c.CDLL('libGL.so.1')
P=c.c_void_p;I=c.c_int
e.eglGetDisplay.restype=P
d=P(e.eglGetDisplay(None));assert e.eglInitialize(d,None,None)
cfg=P();n=I()
def args(*a):return (I*(len(a)+1))(*a,0x3038)
assert e.eglChooseConfig(d,args(0x3040,64,0x3033,1),c.byref(cfg),1,c.byref(n))
e.eglCreateContext.restype=P
ctx=P(e.eglCreateContext(d,cfg,None,args(0x3098,3)))
assert e.eglMakeCurrent(d,None,None,ctx)
def check(label,code):
 s=g.glCreateShader(0x8B30);g.glShaderSource(s,1,c.byref(c.c_char_p(code.encode())),None);g.glCompileShader(s)
 good=I();g.glGetShaderiv(s,0x8B81,c.byref(good))
 log=c.create_string_buffer(2048);g.glGetShaderInfoLog(s,2048,None,log)
 print(label,good.value,log.value)
 assert good.value
prefix="""#version 300 es
precision highp float;
precision highp int;
#define varying in
#define texture2D texture
uniform vec3 cameraPosition;
uniform mat4 viewMatrix;
out vec4 frag;
"""
room=Path('light/interiors.js').read_text().split('`')[1]
for name in ['central','finish','packed']:
 glsl=Path('light/'+('finish' if name=='packed' else name)+'.glsl').read_text()
 check(name,prefix+ ('#define PACKED_FAR\n' if name=='packed' else room)+glsl+"""
 void main(){vec3 a,b;float r,m;surfaceP1(a,r,m,b,vec3(0.,0.,1.),vec3(1.),vec3(0.,0.,1.));frag=vec4(a+b,1.);}
 """)
for key in ['0.','1.','2.']:
 call=Path('light/interiors.js').read_text().split('`')[3].replace('${mode}',key).replace('${mask}','true').replace('#include <opaque_fragment>','')
 check('window '+key,prefix+room+"""in vec3 vViewPosition,vNormal;uniform float roomSun74,roomLate74;
 vec3 inverseTransformDirection(vec3 a,mat4 b){return normalize(a*mat3(b));}
 struct FixtureLight {vec3 directSpecular;vec3 indirectSpecular;};
 void main(){FixtureLight reflectedLight=FixtureLight(vec3(.17),vec3(.11));vec3 outgoingLight=vec3(1.),totalEmissiveRadiance=vec3(0.);"""+call+"frag=vec4(outgoingLight,1.);}")

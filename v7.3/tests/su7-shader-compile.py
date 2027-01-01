"""Compile+link the actual expanded r162 SU7 materials with Mesa EGL ES3 (no external assets).
Run SU7_GLSL=/tmp/optics04.json node su7-render-audit.cjs first, then this with that path.
This is shader coverage, not a claim about a particular GPU or a screenshot of the game.
"""
import ctypes as c,os,json,re,sys
os.environ.setdefault('EGL_PLATFORM','surfaceless')
os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
e=c.CDLL('libEGL.so.1');g=c.CDLL('libGLESv2.so.2')
I=c.c_int;P=c.c_void_p
e.eglGetDisplay.restype=P;d=P(e.eglGetDisplay(None));assert e.eglInitialize(d,None,None)
def args(*a):return (I*(len(a)+1))(*a,0x3038)
cfg=P();n=I()
assert e.eglChooseConfig(d,args(0x3040,64,0x3033,1),c.byref(cfg),1,c.byref(n)) and n.value
e.eglCreateContext.restype=P;ctx=P(e.eglCreateContext(d,cfg,None,args(0x3098,3)))
assert e.eglMakeCurrent(d,None,None,ctx)
def compile_shader(ty,body):
 s=g.glCreateShader(ty);g.glShaderSource(s,1,c.byref(c.c_char_p(body.encode())),None);g.glCompileShader(s)
 good=I();g.glGetShaderiv(s,0x8b81,c.byref(good));log=c.create_string_buffer(4096);g.glGetShaderInfoLog(s,len(log),None,log)
 if not good.value:
  open('/tmp/su7-failed.glsl','w').write(body);raise RuntimeError(log.value.decode())
 return s
def expand(src,chunks):
 return re.sub(r'#include <([^>]+)>',lambda m:expand(chunks[m[1]],chunks),src)
HEAD='''#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
#define texture2D texture
#define textureCube texture
#define texture2DLodEXT textureLod
#define textureCubeLodEXT textureLod
#define texture2DGradEXT textureGrad
#define textureCubeGradEXT textureGrad
#define HIGH_PRECISION
#define PHYSICAL
#define ENVMAP_MODE_REFLECTION
#define CUBEUV_TEXEL_WIDTH (1./768.)
#define CUBEUV_TEXEL_HEIGHT (1./1024.)
#define CUBEUV_MAX_MIP 8.0
uniform vec3 cameraPosition;
uniform bool isOrthographic;
uniform mat4 viewMatrix;
'''
gen={
 'vertex':'''#define attribute in
#define varying out
uniform mat4 modelMatrix,modelViewMatrix,projectionMatrix;
uniform mat3 normalMatrix;
in vec3 normal,position;
in vec2 uv;
''','fragment':'''#define varying in
out vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
'''}
def variant(row,kind,stage,env,tonemapped):
 ch=row['chunk'];extra=''
 if kind=='paint':
  extra+='#define USE_CLEARCOAT\n#define OPAQUE\n#define USE_MAP\n#define MAP_UV uv\n#define USE_ALPHAMAP\n#define ALPHAMAP_UV uv\n#define USE_ALPHATEST\n'
 if kind=='glass':extra+='#define DOUBLE_SIDED\n'
 if env:extra+='#define USE_ENVMAP\n#define ENVMAP_TYPE_CUBE_UV\n'
 if tonemapped:extra+='#define TONE_MAPPING\n'
 src=gen[stage];lib=''
 if stage=='fragment':
  lib+=ch['colorspace_pars_fragment']+'\nvec4 linearToOutputTexel(vec4 x){return LinearTransferOETF(x);}\n'
  if tonemapped:lib+=ch['tonemapping_pars_fragment']+'\nvec3 toneMapping(vec3 x){return ACESFilmicToneMapping(x);}\n'
 src=HEAD+extra+src+lib+expand(row[stage],ch)
 def rep(m):
  name=m[0];return '1' if name in ['NUM_DIR_LIGHTS','NUM_HEMI_LIGHTS'] else '0'
 src=re.sub(r'\b(NUM_\w+|UNION_CLIPPING_PLANES)\b',rep,src)
 # Do the same bounded loop unrolling as Three.js WebGLProgram.
 def unroll(m):
  return ''.join(re.sub(r'\[\s*i\s*\]',f'[{i}]',m[3]).replace('UNROLLED_LOOP_INDEX',str(i)) for i in range(int(m[1]),int(m[2])))
 return re.sub(r'#pragma unroll_loop_start\s+for\s*\(\s*int i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*\{([\s\S]+?)\}\s*#pragma unroll_loop_end',unroll,src)
def link(prog):
 g.glLinkProgram(prog);good=I();g.glGetProgramiv(prog,0x8b82,c.byref(good));log=c.create_string_buffer(4096);g.glGetProgramInfoLog(prog,len(log),None,log)
 assert good.value,log.value
if __name__=='__main__':
 versions=json.load(open(sys.argv[1]))
 for row,kind in zip(versions,['paint','glass']):
  for env in [True,False]:
   for tone in [False,True]:
    prog=g.glCreateProgram()
    for s,ty in [('vertex',0x8b31),('fragment',0x8b30)]:g.glAttachShader(prog,compile_shader(ty,variant(row,kind,s,env,tone)))
    link(prog);print(kind,'PMREM',env,'display tone mapping',tone,'linked');g.glDeleteProgram(prog)

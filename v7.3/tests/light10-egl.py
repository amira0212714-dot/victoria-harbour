"""Actual r162 physical BRDF, production PMREM falloff, ACES/sRGB and LUT.
Controlled material/lighting fixture; not city screenshots or hardware performance.
Run from v7.3/game: python ../tests/light10-egl.py [--images output.png]."""
import ctypes as C, os,sys,json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
f=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('light10.mjs')),'--gpu']))
W,H=336,256
# Reuse context construction from the existing INT09 test (no map fixture executed).
ctx=Path(__file__).with_name('map-floor09-egl.py').read_text()
exec(ctx[ctx.index("os.environ.setdefault"):ctx.index('def shader(')])
G.glGetUniformLocation.restype=I;G.glGetUniformLocation.argtypes=[U,C.c_char_p]
G.glUniform1f.argtypes=[I,F];G.glUniform3f.argtypes=[I,F,F,F]
G.glUniformMatrix4fv.argtypes=[I,I,C.c_ubyte,P];G.glUniformMatrix3fv.argtypes=[I,I,C.c_ubyte,P]
G.glTexImage2D.argtypes=[U,I,I,I,I,I,U,U,P];G.glReadPixels.argtypes=[I,I,I,I,U,U,P]
def shader(t,src):
 s=G.glCreateShader(t);b=C.c_char_p(src.encode());G.glShaderSource(s,1,C.byref(b),None);G.glCompileShader(s);ok=I();G.glGetShaderiv(s,0x8b81,C.byref(ok))
 if not ok.value:
  msg=C.create_string_buffer(8192);G.glGetShaderInfoLog(s,len(msg),None,msg);raise ValueError(msg.value.decode())
 return s
def program(vs,fs):
 p=G.glCreateProgram();G.glAttachShader(p,shader(0x8b31,vs));G.glAttachShader(p,shader(0x8b30,fs));G.glLinkProgram(p);ok=I();G.glGetProgramiv(p,0x8b82,C.byref(ok));assert ok.value;return p
head='#version 300 es\nprecision highp float;\n'
tri='vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);'
vs=head+'void main(){'+tri+'}'
p0=program(vs,head+f['probe']+'\nout vec4 c;void main(){c=vec4(vec3(.31,.25,.255)*probeScale10(gl_FragCoord.xy),1.);}')
p1=program(head+'uniform vec3 fixtureNormal,fixtureView;out vec3 vNormal,vViewPosition;void main(){'+tri+'vNormal=fixtureNormal;vViewPosition=fixtureView;}',f['fs'].replace('#include','BLOCKED_INCLUDE'))
p2=program(vs,head+'#define texture2D texture\n'+f['output']+'\nuniform sampler2D hdr;out vec4 c;void main(){vec3 v=texelFetch(hdr,ivec2(gl_FragCoord.xy),0).rgb;c=vec4(grade74(sRGBTransferOETF(vec4(ACESFilmicToneMapping(v),1.)).rgb),1.);}')
def tex(w,h,fp,raw=None):
 b=U();G.glGenTextures(1,C.byref(b));G.glBindTexture(0x0de1,b)
 for param in [0x2801,0x2800]:G.glTexParameteri(0xde1,param,0x2601)
 for param in [0x2802,0x2803]:G.glTexParameteri(0xde1,param,0x812f)
 G.glTexImage2D(0xde1,0,0x881a if fp else 0x8058,w,h,0,0x1908,0x140b if fp else 0x1401,None if raw is None else P(raw.ctypes.data));return b
def fb(tex):
 b=U();G.glGenFramebuffers(1,C.byref(b));G.glBindFramebuffer(0x8d40,b);G.glFramebufferTexture2D(0x8d40,0x8ce0,0xde1,tex,0);assert G.glCheckFramebufferStatus(0x8d40)==0x8cd5;return b
def draw():G.glDrawArrays(4,0,3);assert G.glGetError()==0
def read(w,h,fp):
 a=np.empty((h,w,4),dtype=np.float32 if fp else np.uint8);G.glReadPixels(0,0,w,h,0x1908,0x1406 if fp else 0x1401,P(a.ctypes.data));assert G.glGetError()==0;return a
def loc(k):return G.glGetUniformLocation(p,k.encode())
def u(k,val):
 l=loc(k)
 if isinstance(val,(list,tuple)):G.glUniform3f(l,*val)
 else:G.glUniform1f(l,val)
def bind(k,slot,tex):
 G.glActiveTexture(0x84c0+slot);G.glBindTexture(0xde1,tex);G.glUniform1i(loc(k),slot)
size=16
atlas=tex(W,H,True); af=fb(atlas);hdr=tex(size,size,True); hf=fb(hdr);out=tex(size,size,False); of=fb(out);lut=tex(256,4,False,np.array(f['grade'],dtype=np.uint8))
sheets=[];metrics=[];sharp=None
# sky and emissive effects are not baked into these sample albedos.
cards=[('asphalt',(.062,.061,.065),.89,0,(0,1,0),False,0),('asphaltShade',(.062,.061,.065),.89,0,(0,1,0),True,0),('foliage',(.024,.038,.018),.94,0,(0,.8,.60),True,0),('pavement',(.27,.25,.22),.76,0,(0,1,0),False,0),('facade',(.26,.24,.21),.63,0,(-1,0,0),False,0),('graphite',(.07,.065,.066),.18,.87,(0,.65,.76),False,0),('taillight',(.16,.007,.004),.22,.12,(0,0,1),True,1),('dark aggregate',(.035,.034,.038),.89,0,(0,1,0),True,0)]
for idx,state in enumerate(f['samples']):
 p=p0;G.glUseProgram(p);G.glBindFramebuffer(0x8d40,af);G.glViewport(0,0,W,H);u('broad10',state['broad10']);u('atlasHeight10',H);draw()
 pix=read(W,H,True)
 if idx%2==0:sharp=pix.copy()
 else:
  # Every pixel that any r162 lookup at roughness <= .305 can sample must remain bit-identical.
  # mip>=5; true mip4/filter tile 0; and virtual mip3/filter tile 1.
  assert np.array_equal(sharp[:H-64],pix[:H-64]);assert np.array_equal(sharp[H-64:H-32,:96],pix[H-64:H-32,:96])
  ratio=pix[H-52,300,0]/sharp[H-52,300,0];assert abs(ratio-(1-state['broad10']))<.001
 row=[]
 for name,albedo,rough,metal,normal,shade,tail in cards:
  p=p1;G.glUseProgram(p);G.glBindFramebuffer(0x8d40,hf);G.glViewport(0,0,size,size);bind('envMap',0,atlas)
  for k,v in {'envMapIntensity':1.,'opacity':1.,'ior':1.5,'specularIntensity':1.,'clearcoat':.92 if metal>.8 else 0.,'clearcoatRoughness':.10,'specularColor':(1.,1.,1.),'diffuse':albedo,'emissive':(.90,.009,.006) if tail else (0,0,0),'roughness':rough,'metalness':metal,'fixtureNormal':normal,'fixtureView':(.0,.48,.878),'directionalLights[0].color':(0,0,0) if shade else state['key'],'directionalLights[0].direction':state['dir'],'directionalLights[1].color':tuple(x*state['bounce'] for x in (.262,.48,.807)),'directionalLights[1].direction':(.51,.31,.804),'hemisphereLights[0].skyColor':state['sky'],'hemisphereLights[0].groundColor':state['ground'],'hemisphereLights[0].direction':(0,1,0)}.items():u(k,v)
  for k,n in [('viewMatrix',4),('envMapRotation',3)]:
   m=np.eye(n,dtype=np.float32);getattr(G,'glUniformMatrix%dfv'%n)(loc(k),1,0,P(m.ctypes.data))
  draw()
  p=p2;G.glUseProgram(p);G.glBindFramebuffer(0x8d40,of);bind('hdr',0,hdr);bind('lut74',1,lut);u('gradeDay74',state['day']);u('gradeDusk74',state['dusk']);u('gradeClear10',state['clear']);u('toneMappingExposure',state['exp']);draw()
  rgb=read(size,size,False)[size//2,size//2,:3].tolist();row.append(rgb)
 sheets.append(row)
 metrics.append({'t':state['t'],'rig':'INT10' if idx%2 else 'INT09','exposure':round(state['exp'],4),'cards':dict(zip([c[0] for c in cards],row))})
a=np.array(sheets)
for i in [1,3,5,7,9,11]:
 b,n=a[i-1],a[i]
 if i in [3,11]:assert np.array_equal(b,n)
 else:
  assert n[0].sum()<b[0].sum() and n[1].sum()<b[1].sum()
  assert n[1].sum()>26*3 and n[2].sum()<n[0].sum()
  assert n[1].mean()-n[7].mean()>6, 'shadow texture separation'
  assert n[6,0]>180 and n[6,0]>n[6,1]+80
print(json.dumps(metrics,indent=1))
if '--images' in sys.argv:
 w=960;h=58*(len(sheets)+1)+46;im=Image.new('RGB',(w,h),'#1e2229');d=ImageDraw.Draw(im);d.text((14,8),'VICTORIA HARBOUR | GPU MATERIAL CONTROLS (not gameplay)',fill='white')
 for j,(name,*_) in enumerate(cards):d.text((119+j*104,43),name,fill='white')
 for i,row in enumerate(sheets):
  y=64+i*58;m=metrics[i];d.text((9,y+10),'%02d:%02d  %s'%(m['t']//60,m['t']%60,m['rig']),fill='#cbd6e3')
  for j,rgb in enumerate(row):d.rectangle((117+j*104,y,215+j*104,y+45),fill=tuple(rgb))
 im.save(sys.argv[sys.argv.index('--images')+1])

"""Local release checks. Python 3.9+, Node 22+, Mesa for the three EGL probes."""
from pathlib import Path
import csv,json,re,subprocess,sys
game=Path(__file__).resolve().parents[1]/'game'
def run(*args):
 print('+',*args,flush=True)
 subprocess.run(args,cwd=game,check=True)
for f in ['light/game.js','light/facade.js','light/interiors.js','light/atmosphere.js','light/render74.js','light/shelter74.js','v6/centralTower.js','v6/night.js','v7/harbour.js','p3/relief.js','../tests/live74.js','../tests/save74.js','../tests/route74.js','../tests/weather74.js']:
 run('node','--check',f)
for test,args in [('preload74',[]),('cloud74',[]),('cover74',[]),('shore',['light/game.js']),('landmarks',[]),('landmarks/studies',[]),('plots/build',['.','v7/extra74','--check']),('plots/test',['.','v7/extra74'])]:
 run('node','../tests/'+test+'.mjs',*args)
if '--no-egl' not in sys.argv:
 for test in ['sky74','interiors','render74']:run(sys.executable,'-B','../tests/'+test+'.py')
else:
 print('EGL skipped')
 run('node','../tests/sky74.mjs')
s=(game/'source/index.html').read_text(encoding='utf-8')
code=(game/'light/game.js').read_text(encoding='utf-8')+(game/'v6/district/views.js').read_text(encoding='utf-8')
for link in re.findall('href="([^"]+)"',s):
 if link.startswith('/?view='):assert link[7:] in code,link
 elif link!='/' and not link.startswith('https'):assert (game/'source'/link).is_file(),link
rows=re.findall(r'<tr><td>.*?</tr>',s)
counts=list(map(sum,zip(*(map(int,re.findall(r'<td>(\d+)</td>',r))for r in rows))))
assert len(rows)==16 and counts==[1236,74,121,359],counts
assert (game/'index.html').read_bytes()==(game/'light/index.html').read_bytes()
print('source links and totals',len(rows),counts)
print('Offline checks passed. Browser and device validation separate.')

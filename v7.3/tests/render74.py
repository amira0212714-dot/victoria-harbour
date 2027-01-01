# Run from game. Compiles fragment source only, without WebGL draw or linking.
from pathlib import Path
import json,subprocess
exec(Path('../tests/interiors.py').read_text().split('room=Path')[0])
for name,src in json.loads(subprocess.check_output(['node','../tests/render74.mjs'])).items():
 try:check(name,prefix+src)
 except AssertionError:
  Path('/tmp/'+name+'.glsl').write_text(prefix+src)
  raise

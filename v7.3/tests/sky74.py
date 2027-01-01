# Run from v7.3/game. This is an isolated compiler check, not the game.
from pathlib import Path
import subprocess,json
exec(Path('../tests/interiors.py').read_text().split('room=Path')[0])
sources=json.loads(subprocess.check_output(['node','../tests/sky74.mjs','--glsl']))
for label,body in sources.items():
 check(label,prefix+'#define gl_FragColor frag\n'+re.sub(r'#include <[^>]+>','',body))

"""Run in game/. Test a model ID proxy, not an assertion of its CRS."""
import json
from pathlib import Path
import numpy as np

plots = sum([json.loads(Path(d,'manifest.json').read_text())['plots'] for d in ['p2','p3']], [])
for sign in [-1,1]:
    named = [p for p in plots if p.get('label') and p['z']*sign > 0]
    X = np.array([[int(p['model'][1:6]),int(p['model'][6:11]),1] for p in named])
    Y = np.array([[p['x'],p['z']] for p in named])
    errors = []
    for i,p in enumerate(named):
        fit = np.linalg.lstsq(np.delete(X,i,0),np.delete(Y,i,0),rcond=None)[0]
        errors.append(np.linalg.norm(X[i]@fit-Y[i]))
        print(p['label'],p['model'],round(float(errors[-1]),2))
    print('Median error in game metres',round(float(np.median(errors)),2))

import fs from 'node:fs'
export const {THREE:T,GLTFLoader}=Function(fs.readFileSync('assets/engine.js','utf8')+';return HKLIB')()

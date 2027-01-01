// Bake the two periodic channels from the original seeded generator for lite.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const s=fs.readFileSync('light/game.js','utf8');
const start=s.indexOf('function hkCloudNoise()'),end=s.indexOf('return d;',start)+9;
assert(start>0&&end>start);
const rgba=Function(s.slice(start,end)+'}return hkCloudNoise()')();
const file='light/cloud74.rg',rg=rgba.filter((_,i)=>i%4<2);
assert.equal(rg.length,131072);
if(process.argv.includes('--bake'))fs.writeFileSync(file,rg);
else assert.deepEqual(fs.readFileSync(file),Buffer.from(rg));
console.log('Baked sky field',file,'matches 256x256 RG');

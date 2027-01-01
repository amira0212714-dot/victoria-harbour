// Read only map data embedded in the actual entry. Intersections in square metres.
// node tests/paving74.cjs <before game.js> <after game.js> <output.json>
const fs=require('node:fs'),assert=require('node:assert/strict');
const [before,after,out]=process.argv.slice(2);
const banks=p=>[...fs.readFileSync(p,'utf8').matchAll(/const d=(\{"poly":.*\}), segs=\[\],ring=/g)].map(m=>JSON.parse(m[1]));
const maps=banks(before);assert.equal(maps.length,2);
assert.deepEqual(maps,banks(after),'Embedded shoreline, road and placement data changed');
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
function intersect(a,b){
 let p=a;
 for(let k=0;k<3;k++){
  const u=b[k],v=b[(k+1)%3],sign=Math.sign(cross(...b)),result=[];
  for(let i=0;i<p.length;i++){
   const x=p[i],y=p[(i+1)%p.length],l=cross(u,v,x)*sign,r=cross(u,v,y)*sign;
   if(l>=0)result.push(x);
   if((l>=0)!==(r>=0))result.push(x.map((n,h)=>n+(y[h]-n)*l/(l-r)));
  }
  p=result;
 }
 return Math.abs(p.slice(2).reduce((n,c,i)=>n+cross(p[0],p[i+1],c)*.5,0));
}
function analyse(d,idx){
 const points=d.paint[4],tris=[],fails=[];
 const coord=(k)=>[Math.fround(points[k]),Math.fround(Math.fround(points[k+1]+idx*420)-idx*420)];
 for(let j=0;j<points.length;j+=12){
  const p=[coord(j),coord(j+4),coord(j+8)],x=p.map(v=>v[0]),z=p.map(v=>v[1]);
  tris.push({id:j/12,p,min:Math.min(...x),max:Math.max(...x),lo:Math.min(...z),hi:Math.max(...z)});
 }
 tris.sort((a,b)=>a.min-b.min);
 let max=0;
 for(let i=0;i<tris.length;i++){
  const a=tris[i];
  for(let j=i+1;j<tris.length&&tris[j].min<a.max;j++){
   const b=tris[j];if(a.lo>=b.hi||a.hi<=b.lo)continue;
   const area=intersect(a.p,b.p);max=Math.max(max,area);
   if(area>.001)fails.push([a.id,b.id,area]);
  }
 }
 return {bank:idx?'HK':'Kowloon',triangles:tris.length,overlaps:fails.length,examples:fails.slice(0,10),maxM2:max};
}
const result=maps.map(analyse);
console.log(result);
fs.writeFileSync(out,JSON.stringify(result,null,1));
assert.ok(result.every(b=>b.overlaps===0));

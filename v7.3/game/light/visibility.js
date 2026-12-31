// All volumes use world coordinates. Keep separate draw lists for the main view,
// the reflected eye, each shadow camera and the overhead map.
export function cityViews(T){
 const hulls=new WeakMap(), strips=new WeakMap(), faces=new WeakMap(), views=new WeakMap();
 const tmp=new T.Box3(), eye=new T.Matrix4(), quad=new Float64Array(12), q=new Float64Array(20);
 const stats={views:0,possible:0,submitted:0,culled:0,behind:0,uploads:0,bytes:0,panels:0};
 function bound(b){
  const l=b.min,r=b.max;
  return [(l.x+r.x)*.5,(l.y+r.y)*.5,(l.z+r.z)*.5,(r.x-l.x)*.5+.14,(r.y-l.y)*.5+.14,(r.z-l.z)*.5+.14]
 }
 function staticMesh(o){
  const g=o.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  hulls.set(o,bound(tmp.copy(g.boundingBox).applyMatrix4(o.matrixWorld)));
 }
 function piece(b,shell,ix,buf,ground){
  let x=Infinity,y=x,z=x,X=-x,Y=-x,Z=-x;
  for(let j=0;j<ix.length;j++){
   const p=ix[j]*16;
   x=Math.min(x,buf[p]);X=Math.max(X,buf[p]);y=Math.min(y,buf[p+1]);Y=Math.max(Y,buf[p+1]);z=Math.min(z,buf[p+2]);Z=Math.max(Z,buf[p+2])
  }
  const a=[(x+X)*.5,(y+Y)*.5+ground,(z+Z)*.5,(X-x)*.5+.13,(Y-y)*.5+.13,(Z-z)*.5+.13];
  return {b,mode:!shell?1:b.extended?2:0,ix,a}
 }
 function pack(o,parts){
  strips.set(o,{parts,perEye:new WeakMap(),g:o.geometry})
 }
 function inside(t,a){
  for(let j=0;j<42;j+=7){
   if(t[j]*a[0]+t[j+1]*a[1]+t[j+2]*a[2]+t[j+3]+t[j+4]*a[3]+t[j+5]*a[4]+t[j+6]*a[5]<0)return false
  }
  return true
 }
 function hidden(p,a){
  for(let j=0;j<p.length;j+=4){
    const x=p[j],y=p[j+1],z=p[j+2];
    if(x*a[0]+y*a[1]+z*a[2]+p[j+3]<=Math.abs(x)*a[3]+Math.abs(y)*a[4]+Math.abs(z)*a[5])return false
  }
  return true
 }
 // Extract only pairs sharing an actual reverse index edge. A pair is allowed
 // as a blocker only if both triangles are front-facing and its projection is
 // convex in this frame. A window opening can never be filled by a hull.
 function panels(g){
  if(faces.has(g))return faces.get(g);
  const p=g.attributes.position,idx=g.index.array,N=p.count,edges=new Map(),out=[];
  const A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
  for(let j=0;j<idx.length;j+=3){
   A.fromBufferAttribute(p,idx[j]);B.fromBufferAttribute(p,idx[j+1]);C.fromBufferAttribute(p,idx[j+2]);
   const area=B.sub(A).cross(C.sub(A)).lengthSq();
   if(area<49)continue;
   for(let k=0;k<3;k++){
    const a=idx[j+k],b=idx[j+(k+1)%3],c=idx[j+(k+2)%3];
    const other=edges.get(b*N+a);
    if(other!==undefined)out.push([area,a,other,b,c]);
    edges.set(a*N+b,c);
   }
  }
  out.sort((a,b)=>b[0]-a[0]);
  const list=new Float32Array(Math.min(18,out.length)*12);
  for(let i=0;i<list.length/12;i++)for(let j=0;j<4;j++)A.fromBufferAttribute(p,out[i][j+1]).toArray(list,i*12+j*3);
  faces.set(g,list);return list
 }
 function catalog(geom){
  for(const k in geom)if((k.startsWith('b')&&!k.endsWith('f'))||k.endsWith('s'))panels(geom[k])
 }
 function cover(cam,volume,candidates,root){
  if(!cam.isPerspectiveCamera||!root.visible||!root.parent?.visible||root.parent.overrideMaterial)return null;
  const vp=volume.vp.elements;
  let state=views.get(cam);
  if(!state){state={p:new Float64Array(20)};views.set(cam,state)}
  const winning=state.p;
  let best=7;
  for(let i=0;i<candidates.length;i++){
   const o=candidates[i],m=o.material,b=hulls.get(o);
   if(!o.visible||o.parent!==root||!o.layers.test(cam.layers)||!m.visible||m.transparent||m.alphaTest||m.alphaHash||m.wireframe||m.transmission||
      m.side!==T.FrontSide||!m.depthWrite||!m.depthTest||m.depthFunc!==T.LessEqualDepth||m.polygonOffset||m.stencilWrite||
      m.clippingPlanes||m.displacementMap||!b||!inside(volume.packed7,b))continue;
   const geom=o.geometry,f=faces.get(geom);if(!f)continue;
   const v=eye.multiplyMatrices(volume.vp,o.matrixWorld).elements;
   next:for(let k=0;k<f.length;k+=12){
    let far=0,left=1,right=-1,top=-1,bottom=1;
    for(let l=0;l<12;l+=3){
     let a=f[k+l],b=f[k+l+1],c=f[k+l+2];
     const z=a*v[3]+b*v[7]+c*v[11]+v[15];
     if(z<cam.near+.16||z>Math.min(cam.far-2,245))continue next;
     const x=(a*v[0]+b*v[4]+c*v[8]+v[12])/z,y=(a*v[1]+b*v[5]+c*v[9]+v[13])/z;
     if(!Number.isFinite(x+y)||Math.abs(x)>20||Math.abs(y)>20)continue next;
     quad[l]=x;quad[l+1]=y;far=Math.max(far,z);left=Math.min(left,x);right=Math.max(right,x);top=Math.max(top,y);bottom=Math.min(bottom,y)
    }
    if((right-left)*(top-bottom)<.18||left>=1||right<=-1||bottom>=1||top<=-1)continue;
    for(let j=0;j<4;j++){
     const a=j*3,b=(a+3)%12,d=(a+6)%12;
     const u=quad[a+1]-quad[b+1],v=quad[b]-quad[a],s=-u*quad[a]-v*quad[a+1];
     if(u*quad[d]+v*quad[d+1]+s<.0003)continue next;
     q[4+j*4]=u;q[5+j*4]=v;q[6+j*4]=s-.012*Math.hypot(u,v);
    }
    let score=0;
    for(let sy=-4;sy<=4;sy++)for(let sx=-6;sx<=6;sx++){
     const x=sx/6.5,y=sy/4.5;
     if(x<left||x>right||y<bottom||y>top)continue;
     if(q[4]*x+q[5]*y+q[6]>0&&q[8]*x+q[9]*y+q[10]>0&&q[12]*x+q[13]*y+q[14]>0&&q[16]*x+q[17]*y+q[18]>0)score++;
    }
    if(score<=best)continue;
    best=score;winning[0]=vp[3];winning[1]=vp[7];winning[2]=vp[11];winning[3]=vp[15]-far-2.2;
    for(let j=4;j<20;j+=4)for(let l=0;l<4;l++)winning[j+l]=q[j]*vp[l*4]+q[j+1]*vp[l*4+1]+q[j+2]*vp[l*4+3];
   }
  }
  if(best<=7)return null;
  stats.panels++;return winning
 }
 function plan(o,cam,v,cover,dirty){
  const batch=strips.get(o);
  if(!batch){
   const a=hulls.get(o);
   if(a&&(!inside(v.packed7,a)||(cover&&hidden(cover,a))))return false;
   return null
  }
  const {parts,perEye,g}=batch;
  let slot=perEye.get(cam);
  if(!slot){
   const index=new T.BufferAttribute(new g.index.array.constructor(g.index.count),1).setUsage(T.DynamicDrawUsage);
   slot={index,count:0,offset:new Int32Array(parts.length).fill(-1)};perEye.set(cam,slot)
  }
  const dst=slot.index.array,offs=slot.offset;
  let count=0,from=Infinity,to=0;
  for(let j=0;j<parts.length;j++){
   const part=parts[j],b=part.b;
   if(b.replaced6||(part.mode===1&&b.near)||(part.mode===2&&b.close)){offs[j]=-1;continue}
   const n=part.ix.length;
   stats.possible+=n;
   if(!inside(v.packed7,part.a)){offs[j]=-1;stats.culled+=n;continue}
   if(cover&&hidden(cover,part.a)){offs[j]=-1;stats.behind+=n;continue}
   if(offs[j]!==count){
    offs[j]=count;dst.set(part.ix,count);from=Math.min(from,count);to=count+n
   }
   count+=n;
  }
  slot.count=count;stats.submitted+=count;stats.views++;
  if(to>from){
   dirty(slot.index,from,to,count);
   stats.bytes+=(to-from)*dst.BYTES_PER_ELEMENT;stats.uploads++
  }
  if(count===0)return false;
  return slot
 }
 return {staticMesh,pack,piece,cover,catalog,plan,stats};
}

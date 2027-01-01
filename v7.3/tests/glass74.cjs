// Supplemental WebGL2 test. No network, no saved user profile.
const fs=require('node:fs'),{chromium}=require('playwright'),assert=require('node:assert/strict');
const load=p=>fs.readFileSync(p,'utf8').split('export const rooms74 = /* glsl */ '+String.fromCharCode(96))[1].split(String.fromCharCode(96))[0];
const [before,after,out]=process.argv.slice(2);
(async()=>{
 const b=await chromium.launch({executablePath:process.env.VH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const t=await b.newPage();
  const report=await t.evaluate(([prev,next])=>{
   const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;
   const gl=canvas.getContext('webgl2',{antialias:false});
   function compile(type,source){
    const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    return sh
   }
   function run(shader,mask){
    const p=gl.createProgram();
    gl.attachShader(p,compile(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(a,0.,1.);}'));
    const call=mask?shader.replace('  float seed=noise74','  return vec3(scheme74/5.);\n  float seed=noise74'):shader;
    gl.attachShader(p,compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;\nuniform vec3 cameraPosition;uniform float day,mode;out vec4 pix;\n'+call+
    '\nvoid main(){float u=floor(gl_FragCoord.x),v=floor(gl_FragCoord.y);vec3 pos=vec3(u*.123,1.1+v*.173,v*3.71);vec3 c=space74(pos,normalize(cameraPosition),vec3(0,0,1),mod(pos.y,3.42),3.42,mode,day);pix=vec4(c,1.);}'));
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const rows=[];
    for(const mode of [0,1,2])for(const [day,x,z]of [[1,0,7],[1,35,7],[1,0,130],[0,0,7]]){
     gl.uniform3f(gl.getUniformLocation(p,'cameraPosition'),x,0,z);
     gl.uniform1f(gl.getUniformLocation(p,'day'),day);gl.uniform1f(gl.getUniformLocation(p,'mode'),mode);
     gl.drawArrays(gl.TRIANGLES,0,3);
     const pixels=new Uint8Array(128*64*4);gl.readPixels(0,0,128,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     let sum=0;const codes=new Set();
     for(let i=0;i<pixels.length;i+=4){sum+=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];codes.add(pixels[i])}
     rows.push({mode,day,x,z,mean:sum/8192,levels:codes.size});
    }
    return rows;
   }
   return {before:run(prev,false),after:run(next,false),schemes:run(next,true),error:gl.getError()};
  },[load(before),load(after)]);
  fs.writeFileSync(out,JSON.stringify(report,null,1));
  assert.equal(report.error,0);
  assert.ok(report.schemes.every(row=>row.levels===6));
  report.after.forEach((r,i)=>{assert.ok(r.mean>0);if(r.day)assert.ok(r.mean<report.before[i].mean)});
  console.log('WebGL2 passed, 6 schemes, 3 modes, daylight and night samples.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

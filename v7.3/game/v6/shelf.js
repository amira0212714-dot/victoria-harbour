import {catalogue} from './catalogue.js'
const $=id=>document.getElementById(id),note=$('note'),pick=$('item'),canvas=document.querySelector('canvas')
async function main(){
 const {THREE:T,GLTFLoader}=HKLIB
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
 const shelf=await catalogue(T,GLTFLoader,renderer)
 const objects=document.createElement('optgroup'),films=document.createElement('optgroup')
 const ids=shelf.list
 objects.label='物件庫　'+ids.filter(k=>shelf.meta[k]).length+' 件';films.label='材質庫　'+Object.keys(shelf.presets).length+' 款';pick.append(objects,films)
 for(const id of ids){
   const m=shelf.meta[id]
   const name=m?m.zh+'　'+String.fromCharCode(65+m.variant):shelf.presets[id][0]
   ;(m?objects:films).append(new Option(name,id))
 }
 let index=0,ticket=0,object,turn,pitch,zoom=1,key=1,drag
 function draw(){
   if(!object)return
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(w&&h)shelf.draw(object,turn,pitch,zoom,w/h,key)
 }
 const resize=()=>{renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);draw()}
 new ResizeObserver(resize).observe(canvas.parentElement);resize()
 async function select(i){
   index=(i+ids.length)%ids.length
   const rev=++ticket,id=ids[index],row=shelf.meta[id]
   $('save').disabled=true;pick.value=id;note.textContent='正在載入 '+pick.selectedOptions[0].text
   try{
    const model=await shelf.load(id)
    if(rev!==ticket)return
    object=model;turn=.38;pitch=/^(lid|drain|kerb|guide[01])/.test(id)?1.04:.28;zoom=1
    note.textContent=(index+1)+' / '+ids.length+'　'+pick.selectedOptions[0].text+'　'+(row?row.triangles.toLocaleString()+' 個三角面':shelf.presets[id][1])
    draw();$('save').disabled=false
   }catch(e){if(rev===ticket)note.textContent='未能載入 '+id+'。請確認遊戲已完整解壓。';console.error(e)}
 }
 pick.onchange=()=>select(ids.indexOf(pick.value));$('prev').onclick=()=>select(index-1);$('next').onclick=()=>select(index+1)
 $('side').onclick=()=>{key=1-key;$('side').setAttribute('aria-pressed',String(!key));draw()}
 $('plus').onclick=()=>{zoom=Math.min(5.3,zoom*1.25);draw()};$('minus').onclick=()=>{zoom=Math.max(.75,zoom/1.25);draw()}
 canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(drag?.pointerId!==e.pointerId)return
  turn-=(e.clientX-drag.clientX)*.012;pitch=Math.min(1.55,Math.max(-1.55,pitch+(e.clientY-drag.clientY)*.009));drag=e;draw()
 }
 canvas.onlostpointercapture=()=>drag=null
 $('save').onclick=()=>{if(!object)return;draw();const a=document.createElement('a');a.download='V6-'+ids[index]+'.png';a.href=canvas.toDataURL();a.click()}
 await select(Math.max(0,ids.indexOf(new URLSearchParams(location.search).get('item')||'vitrine2')))
}
main().catch(e=>{note.textContent='無法開啟檢視。請使用支援 WebGL 2 的瀏覽器。';console.error(e)})

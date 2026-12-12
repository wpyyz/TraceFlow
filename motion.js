// Each thread keeps its own moving rectangle. Interrupted moves continue from
// the last painted pose, including during reverse stepping and scrolling.
const lights=new Map()
let motionFrame=0,previousThread=null
const mix=(a,b,t)=>a+(b-a)*t
const ease=t=>t*t*t*(t*(t*6-15)+10)
const rgb=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16))
function pose(line,lh,color,opacity=1){
 return {y:14+(line-1)*lh,x:0,w:1,h:1,color:rgb(color),opacity}
}
function tween(a,b,t){
 const p={color:a.color.map((v,i)=>mix(v,b.color[i],t))}
 for(const k of ['x','w','h','opacity','y'])p[k]=mix(a[k],b[k],t)
 return p
}
function paintBox(light,p){
 light.pose=p
 const style=light.node.style
 style.transform='translate3d('+p.x*100+'%,'+p.y+'px,0) scale('+p.w+','+p.h+')'
 style.color='rgb('+p.color.map(Math.round).join(',')+')'
 style.opacity=p.opacity
}
function createLight(id,p){
 const node=document.createElement('div')
 node.dataset.thread=id
 $('lights').append(node)
 const light={node}
 lights.set(id,light);paintBox(light,p)
 return light
}
function resetLights(){
 cancelAnimationFrame(motionFrame);lights.clear();$('lights').replaceChildren()
 previousThread=null
 $('threads').replaceChildren()
}
function primeLight(){
 resetLights()
 const id=frames[0]?.thread||'main'
 createLight(id,pose(1,parseFloat(getComputedStyle(code).lineHeight),colors[0]))
 previousThread=id
}
function moveLights(f,lh,arrive){
 if(!f){resetLights();arrive();return}
 cancelAnimationFrame(motionFrame)
 const who=f.thread||'main',last=new Map(),future=new Set()
 for(let i=index+1;i<frames.length;i++)future.add(frames[i].thread||'main')
 for(let i=0;i<=index;i++){
  const key=frames[i].thread||'main'
  if(key===who||future.has(key))last.set(key,frames[i].line)
 }
 const target=new Map(),byLine=new Map()
 $('threads').replaceChildren()
 for(const [key,line] of last){
  const color=key===who&&f.error?red:colors[Math.max(0,threads.indexOf(key))%colors.length]
  const p=pose(line,lh,color,key===who?1:.78)
  target.set(key,p)
  if(!byLine.has(line))byLine.set(line,[])
  byLine.get(line).push(p)
  if(last.size>1){
   const tag=elem('span','thread',key)
   tag.style.color=color;tag.title='第 '+line+' 行'
   $('threads').append(tag)
  }
 }
 // Preserve both colors if two threads stop on exactly the same line.
 for(const list of byLine.values())if(list.length>1)list.forEach((p,i)=>{
  p.w=1/list.length-.004;p.x=(i+.5)/list.length-.5
 })
 const parent=lights.has(previousThread)&&target.has(previousThread)?previousThread:
  [...lights.keys()].find(k=>target.has(k))
 const fork=parent&&[...target.keys()].find(k=>!lights.has(k))
 const root=lights.get(parent)?.pose||pose(1,lh,colors[0])
 const moves=[]
 for(const [key,end] of target){
  const start=key===fork?{...root,x:root.x+root.w/2,w:0,opacity:0}:root
  const light=lights.get(key)||createLight(key,start)
  const from=light.pose
  let split
  if(fork&&(key===fork||key===parent)){
   const sign=key===fork?1:-1
   split={...root,x:root.x+sign*root.w*.254,w:root.w*.485,h:.96,opacity:1,
    color:tween(root,end,.32).color}
  }
  moves.push({light,from,end,split})
 }
 for(const [key,light] of lights)if(!target.has(key)){
  const to=target.get(who)
  moves.push({light,from:light.pose,end:{...to,w:.74,opacity:0},remove:key})
 }
 const lineY=target.get(who).y,scroll=code.scrollTop
 const outside=lineY<scroll||lineY+lh>scroll+code.clientHeight-2
 const scrollEnd=outside?clamp(lineY-code.clientHeight*.4,0,Math.max(0,code.scrollHeight-code.clientHeight)):scroll
 const delay=timer?1000*(Number($('delay').value)||.4):490
 const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:
  Math.min(fork?500:310,delay*(fork ? .68 : .40))
 const start=performance.now()
 function draw(now){
  const t=duration?clamp((now-start)/duration,0,1):1
  if(scrollEnd!==scroll){code.scrollTop=mix(scroll,scrollEnd,ease(t));sync()}
  for(const {light,from,end,split,remove} of moves){
   let p
   if(split&&t<.32)p=tween(from,split,ease(t/.32))
   else{
    const u=split?(t-.32)/.68:t
    p=tween(split||from,end,ease(u))
    if(!remove)p.h+=Math.min(.14,Math.abs(end.y-from.y)/lh*.036)*Math.sin(u*Math.PI)**2
   }
   paintBox(light,p)
   if(t===1&&remove){light.node.remove();lights.delete(remove)}
  }
  if(t<1)motionFrame=requestAnimationFrame(draw);else arrive()
 }
 previousThread=who
 draw(delay<110||!moves.some(m=>m.split||m.remove||Math.abs(m.from.y-m.end.y)>0.5||m.from.color.join()!==m.end.color.join())?start+duration+1:start)
}


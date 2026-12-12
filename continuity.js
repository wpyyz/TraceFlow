// Motion always follows the committed line. Each destination retains its identity.
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const handle=elem('div','selection')
$('scene').append(handle)
let committed=null,folderLabel,filesBefore=[],filesAfter=[]
function addSymbols(f,i,src,symbols){
 const definition=src.match(/^\s*(?:async\s+)?(class|def)\s+([\p{L}_][\p{L}\p{N}_]*)/u)
 const native=lang!=='python'&&f.fn&&!f.fn.startsWith('__')&&!symbols.has(f.fn)
 const name=definition?.[2]||(native?f.fn:null)
 if(name){
  const kind=definition?.[1]==='class'?'类':'函数'
  const id='decl:'+name+':'+(native?'':f.line)
  if(!slots.has(id)){
   const label=f.fn==='<module>'||native?'全局':f.fn
   const value=kind==='类'?'class':name+'()'
   const slot={k:name,label,kind,key:id,scope:f.flow.scope,history:[{i,value,write:true}]}
   slots.set(id,slot);symbols.set(name,slot)
   f.symbol={name,value:kind==='类'?'class':kind+'  ƒ',kind}
  }else if(frames[i-1]?.line===f.line)f.symbol={name,value:kind,kind,repeat:true}
 }
 for(const call of f.flow.calls){
  const s=symbols.get(call.split('.').at(-1))
  if(s&&s.history.at(-1).i!==i){
   s.history.push({i,value:s.history[0].value,call:true})
   f.invoked=s.k
  }
 }
}
function bindFiles(r){
 filesBefore=workspace.all().slice()
 filesAfter=r.files||filesBefore
 folderLabel=workspace.name()
}
function textOf(file){
 if(!file)return null
 try{
  const s=new TextDecoder().decode(Uint8Array.from(atob(file.data),c=>c.charCodeAt(0)))
  return s.includes('\0')?'〈二进制内容〉':s
 }catch{return null}
}
function prepareFiles(result){
 const original=new Map(filesBefore.map(x=>[x.name,x]))
 const final=new Map(filesAfter.map(x=>[x.name,x]))
 timeline(original,final,result)
}
function rememberFocus(){
 return new Map([...$('stage').querySelectorAll('[data-key]')].map(n=>[n.dataset.key,n.getBoundingClientRect()]))
}
function clearPresentation(){
 committed=null
 handle.style.opacity='0'
 $('studio').classList.remove('opened')
 setDrawer(null)
 document.querySelectorAll('.seed').forEach(x=>x.remove())
}
function fly(f,el,duration){
 if(!el||!el.offsetWidth||duration<80)return
 const light=lights.get(f.thread||'main')?.node
 if(!light)return
 const a=light.getBoundingClientRect(),b=el.getBoundingClientRect()
 const x=a.right-32,y=a.top+a.height/2,u=b.left+b.width/2,v=b.top+b.height/2
 const seed=elem('div','seed')
 document.body.append(seed)
 const path=(cx,cy,w,h)=>'translate3d('+(cx-w/2)+'px,'+(cy-h/2)+'px,0) scale('+w/40+','+h/20+')'
 const anim=seed.animate([
  {transform:path(x,y,6,6),opacity:0},
  {transform:path(x+6,y,42,19),opacity:1,offset:.16},
  {transform:path(mix(x,u,.48),mix(y,v,.48)-18,48,22),opacity:1,offset:.48},
  {transform:path(u,v,56,24),opacity:.98,offset:.74},
  {transform:path(u,v,b.width,b.height),opacity:0}
 ],{duration,easing:'cubic-bezier(.32,0,.22,1)'})
 anim.onfinish=()=>seed.remove()
 el.animate([{opacity:0,transform:'scale(.72)'},{opacity:0,transform:'scale(.72)',offset:.55},{opacity:1,transform:'scale(1.016)',offset:.88},{opacity:1,transform:'none'}],{duration,easing:'ease-out'})
}
function present(f,old){
 if(!f){clearPresentation();return}
 handle.style.setProperty('--travel',Math.min(380,Number($('delay').value)*570)+'ms')
 const changed=committed!==f
 const duration=reduceMotion()?0:Math.min(520,Math.floor((timer?Number($('delay').value)*1000:780)*.57))
 const fresh=f.symbol&&!f.symbol.repeat?f.symbol.name:f.births?.[0]
 let el
 if(overviewMode){
  const rows=[...$('vars').querySelectorAll('.record:not([hidden])')]
  const item=k=>rows.find(r=>r.dataset.name===k&&r.matches('.write,.read,.call'))
  el=item(fresh)||item(f.invoked)||rows.find(r=>r.matches('.write'))||rows.find(r=>r.matches('.read,.call'))
  if(el&&changed){
   const box=$('vars').getBoundingClientRect(),r=el.getBoundingClientRect()
   if(r.top<box.top||r.bottom>box.bottom)$('vars').scrollTop+=r.top-box.top-box.height*.52
  }
 }else{
  const parts=[...$('stage').querySelectorAll('[data-key]')]
  el=parts.find(n=>n.dataset.key===fresh)||parts[0]

 }
 if(el&&el.offsetWidth){
  const host=$('scene').getBoundingClientRect()
  // Layout coordinates stay constant even during a card's translate/scale.
  const r={width:el.offsetWidth,height:el.offsetHeight,left:host.left+1,top:host.top+1}
  for(let n=el;n&&n!==$('scene');n=n.offsetParent){
   r.left+=n.offsetLeft
   r.top+=n.offsetTop
  }
  for(let n=el.parentElement;n&&n!==$('scene');n=n.parentElement){
   r.left-=n.scrollLeft
   r.top-=n.scrollTop
  }
  r.bottom=r.top+r.height
  const parent=(overviewMode?$('vars'):$('stage')).getBoundingClientRect()
  const h=Math.min(r.height,parent.height)
  const visible=r.top>=parent.top-1&&r.bottom<=parent.bottom+1
  handle.style.opacity=visible?'1':'0'
  handle.style.width=r.width+'px';handle.style.height=h+'px'
  handle.style.transform='translate3d('+(r.left-host.left-1)+'px,'+(r.top-host.top-1)+'px,0)'
  handle.dataset.tone=el.matches('.call,.symbol')||f.symbol?'call':el.matches('.read')?'read':'write'
  if(changed&&fresh){
   if(overviewMode){
    const names=f.symbol?[fresh]:f.births
    for(const row of $('vars').querySelectorAll('.record:not([hidden])'))if(names.includes(row.dataset.name)&&row.getBoundingClientRect().top>=parent.top-1&&row.getBoundingClientRect().bottom<=parent.bottom+1)fly(f,row,duration)
   }else if(el.dataset.key===fresh)fly(f,el,duration)
  }
 }else handle.style.opacity='0'
 // Measure all destinations before starting any FLIP transforms.
 if(!overviewMode&&changed&&duration)for(const p of $('stage').querySelectorAll('.region[data-key],.region:not(.structure) .tile[data-key]')){
   if(fresh===p.dataset.key)continue
   const prev=old.get(p.dataset.key)
   if(!prev)continue
   const r=p.getBoundingClientRect()
   if(Math.abs(r.x-prev.x)+Math.abs(r.y-prev.y)>2)p.animate([{transform:'translate('+(prev.x-r.x)+'px,'+(prev.y-r.y)+'px)'},{transform:'none'}],{duration,easing:'cubic-bezier(.21,.8,.23,1)'})
  }
 if(changed)setDrawer(f)
 committed=f
}
$('stage').onscroll=()=>{if(committed&&!overviewMode)present(committed,new Map())}
$('vars').onscroll=()=>{if(committed&&overviewMode)present(committed,new Map())}


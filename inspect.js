// Derive visibility from this step only. No countdowns, including when stepping backwards.
const previews=new WeakMap()
function filePreview(file){
 if(!previews.has(file))previews.set(file,textOf(file))
 return previews.get(file)
}
function timeline(original,final,result){
 const snapshots=new Map([...original].map(([key,file])=>[key,filePreview(file)]))
 const names=new Set(original.keys())
 for(const name of original.keys()){
  let prefix=''
  for(const part of name.split('/').slice(0,-1))names.add(prefix+=part+'/')
 }
 const visibleFiles=new Set(),lifetime=new Map(),aliases=new Map(),streams=new Map()
 let selected
 const lines=code.value.split('\n')
 for(const f of frames){
  const src=lines[f.line-1]||''
  const changes=[...(f.nativeFiles?.tree||f.tree||[])]
  const active=new Set(f.handles||[])
  const closing=new Set(f.closing||[])
  if(lang!=='python'){
   f.io=[...(f.nativeFiles?.io||[])]
   const literal=[...src.matchAll(/"([^"]+)"/g)].map(m=>m[1]).find(n=>snapshots.has(n)||final.has(n)||f.io.some(x=>x[1]===n))
   const names=sourceNames(src)
   const key=src.match(/(\w+)\s*(?:=|\(|\{)/)?.[1]
   if(literal&&key)aliases.set(key,literal)
   const path=literal||aliases.get(names.find(n=>aliases.has(n)))
   if(path&&key&&/fstream|FileReader|FileWriter|FileInputStream|FileOutputStream|newBuffered/.test(src))streams.set(key,path)
   for(const [id,name] of streams){
    if(src.includes(id+'.close(')){closing.add(name);streams.delete(id)}
    else active.add(name)
   }
   if(path&&/read|getline|>>/.test(src)&&!f.io.length){
    const data=snapshots.get(path)
    if(data!=null)f.io.push(['读取',path,data,data])
   }
  }
  const held=new Set([...active,...closing])
  for(const [op,name] of changes){
   if(op==='删除')names.delete(name)
   else names.add(name)
   if(held.has(name))lifetime.set(name,op)
  }
  for(const [name,op] of lifetime){
   if(!held.has(name))lifetime.delete(name)
   else if(!changes.some(c=>c[1]===name))changes.push([op,name])
  }
  const edits=new Map()
  const used=new Map(f.access||[])
  const related=new Set([...held,...used.keys()])
  for(const name of visibleFiles)if(!held.has(name))visibleFiles.delete(name)
  // Iterator reads and buffered native writes may have no disk delta.
  for(const [id,name] of lang==='python'?Object.entries(f.paths||{}):streams){
   if(!active.has(name)||!sourceNames(src).includes(id))continue
   if(/^\s*for\s+.+\s+in\s+/.test(src)||lang!=='python'&&/read|getline|>>/.test(src))used.set(name,'读取')
   if(lang!=='python'&&/write|<</.test(src))used.set(name,'写入')
  }
  for(const change of f.io||[]){
   const [mode,name,old,now]=change
   if(now==null)continue
   related.add(name)
   snapshots.set(name,now)
   if(active.has(name)&&!closing.has(name)&&!used.has(name))continue
   if(!active.has(name)&&old==null&&now===''&&mode!=='读取')continue
   edits.set(name,change)
   selected=name
  }
  for(const [name,mode] of used){
   if(!edits.has(name)&&snapshots.has(name)){
    const data=snapshots.get(name)
    edits.set(name,[mode,name,data,data])
   }
   selected=name
  }
  for(const name of edits.keys())if(active.has(name))visibleFiles.add(name)
  const docs=new Set([...active].filter(n=>visibleFiles.has(n)).concat([...edits.keys()]))
  if(!docs.size&&(result.partial||f!==frames.at(-1)))for(const name of closing)if(visibleFiles.has(name))docs.add(name)
  if(!docs.has(selected))selected=[...docs].at(-1)
  if(docs.size){
   f.documents=[selected,...[...docs].filter(n=>n!==selected)].map(name=>{
    const value=snapshots.get(name)
    return edits.get(name)||[active.has(name)?'已打开':'关闭',name,value,value]
   })
  }
  if(active.size||edits.size||f.tree?.length||f.nativeFiles?.tree.length||related.size&&(result.partial||f!==frames.at(-1))){
   f.related=related
   f.directory=new Map([...related,...changes.map(c=>c[1]),...names].map(n=>[n,snapshots.get(n)]))
   f.mutations=new Map(changes.map(([op,n])=>[n,op]))
  }
  for(const [op,name] of changes)if(op==='删除')snapshots.delete(name)
  for(const name of closing)if(!active.has(name)){visibleFiles.delete(name);lifetime.delete(name)}
  f.contents=new Map(snapshots)
 }
}
const paper=$('paper'),diff=$('diff')
let currentDoc,preferredDoc
function setDrawer(f){
 const open=!!f?.directory
 $('folderTitle').textContent=folderLabel||'当前项目'
 $('studio').classList.toggle('opened',open)
 $('drawer').inert=!open
 if(open){
  const list=$('dirList')
  list.replaceChildren()
  for(const [name,content] of f.directory){
   const op=f.mutations.get(name)
   const row=elem('button',op==='新增'?'add':op?'del':f.related.has(name)?'chosen':'',(op==='新增'?'+ ':op?'− ':'  ')+name)
   row.title=name
   if(content!=null)row.onclick=()=>inspect(name,content)
   else row.disabled=true
   list.append(row)
  }
 }
 if(!f?.documents?.length){
  paper.inert=true;paper.classList.remove('visible')
  preferredDoc=currentDoc=null
  return
 }
 const docs=f.documents
 const display=()=>{
  const entry=docs.find(d=>d[1]===preferredDoc)||docs[0]
  const [mode,name,old,now]=entry
  currentDoc=entry
  $('docTitle').textContent=name.split('/').pop()
  $('docTitle').title=name
  $('op').textContent=mode
  $('docSwitch')?.remove()
  if(docs.length>1){
   const select=elem('select')
   select.id='docSwitch';select.title='切换文件'
   for(const [,n] of docs)select.add(new Option(n,n,false,n===name))
   select.onchange=()=>{preferredDoc=select.value;display()}
   $('op').before(select)
  }
  renderDiff(old,now)
  paper.inert=false
  paper.classList.add('visible')
  place()
 }
 display()
}
function renderDiff(old,now){
 const lines=s=>s?s.replace(/\r?\n$/,'').split(/\r?\n/):[]
 const before=lines(old),after=lines(now)
 let head=0,tail=0
 const min=Math.min(before.length,after.length)
 while(head<min&&before[head]===after[head])head++
 while(tail<min-head&&before.at(-1-tail)===after.at(-1-tail))tail++
 const rows=[...before.slice(0,head).map(s=>['',s]),...before.slice(head,before.length-tail).map(s=>['del',s]),...after.slice(head,after.length-tail).map(s=>['add',s])]
 if(tail)rows.push(...after.slice(-tail).map(s=>['',s]))
 diff.replaceChildren()
 const start=Math.max(0,Math.min(head-5,rows.length-180))
 if(start)diff.append(elem('div','more','…'))
 for(const [k,s] of rows.slice(start,start+180)){
  diff.append(elem('div',k,(k==='del'?'− ':k?'+ ':'  ')+(s.slice(0,1024)||' ')+(s.length>1024?'…':'')))
 }
 if(!rows.length)diff.textContent='空文件'
 const edit=diff.querySelector('.del,.add')
 diff.scrollTop=edit?Math.max(0,edit.offsetTop-30):0
}
function place(x=prefs.paper?.x,y=prefs.paper?.y){
 const box=$('view').getBoundingClientRect()
 const w=paper.offsetWidth,h=paper.offsetHeight
 const consoleBox=document.querySelector('.console').getBoundingClientRect()
 const freeHeight=frames[index]?.out?consoleBox.bottom-$('logs').getBoundingClientRect().bottom-16:consoleBox.height-16
 if(x==null&&y==null&&consoleBox.width>=w+16&&freeHeight>=112&&!frames[index]?.error){
  paper.style.left=(consoleBox.left+(consoleBox.width-w)/2)+'px'
  paper.style.maxHeight=Math.min(innerHeight*.31,freeHeight)+'px'
  paper.style.top='auto'
  paper.style.bottom=innerHeight-consoleBox.bottom+8+'px'
  return
 }
 paper.style.bottom='auto'
 paper.style.maxHeight=''
 const top=box.bottom-paper.offsetHeight-16
 const line=$('gutter').querySelector('.on')?.getBoundingClientRect()
 const alternate=line&&line.bottom>top&&box.height>h*1.65
 paper.style.left=clamp(x??box.right-w-16,6,innerWidth-w-6)+'px'
 paper.style.top=clamp(y??(alternate?box.top+16:top),6,innerHeight-paper.offsetHeight-6)+'px'
}
window.addEventListener('resize',()=>{if(!paper.inert)place()})
$('dragbar').onpointerdown=e=>{
 if(e.button!==0||e.target.closest('button,select'))return
 const handle=e.currentTarget,dx=e.clientX-paper.offsetLeft,dy=e.clientY-paper.offsetTop
 handle.setPointerCapture(e.pointerId)
 paper.classList.add('dragging')
 handle.onpointermove=ev=>{
  place(ev.clientX-dx,ev.clientY-dy)
  prefs.paper={x:paper.offsetLeft,y:paper.offsetTop}
 }
 handle.onlostpointercapture=()=>{handle.onpointermove=null;paper.classList.remove('dragging');saveLayout()}
}
$('dragbar').ondblclick=()=>{delete prefs.paper;saveLayout();place()}
$('expandFile').onclick=diff.onclick=()=>{if(currentDoc)inspect(currentDoc[1],currentDoc[3],currentDoc[2])}
diff.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.stopPropagation();e.preventDefault();diff.click()}}
$('inspectFile').onclick=()=>inspect($('pathname').value,$('bodytext').value)
function inspectVariable(f,k,value,at=f){
 const path=f?.paths?.[k]
 if(path&&at?.contents?.has(path))return inspect(path,at.contents.get(path))
 const data=Object.hasOwn(f?.nodes||{},k)?f.nodes[k]:value
 inspect(k,data)
}
function inspect(name,data,previous){
 if(timer)jump(index)
 const content=$('content'),dialog=$('dialog')
 const raw=typeof data==='string'?data:JSON.stringify(data,null,2)
 let parsed=data
 if(typeof data==='string')try{parsed=JSON.parse(data)}catch{}
 const structured=parsed&&typeof parsed==='object'
 const title=elem('h2','',name),tools=elem('div','inspectTools'),view=elem('div','inspectBody')
 content.replaceChildren(title,tools,view)
 const button=(label,fn)=>{
  const b=elem('button','',label)
  b.onclick=()=>{for(const x of tools.children)x.classList.toggle('active',x===b);fn()}
  tools.append(b);return b
 }
 function branch(key,x,depth){
  if(x===null||typeof x!=='object'){
   const row=elem('div','leaf')
   row.append(elem('b','',key+'  '),elem('span','',JSON.stringify(x)))
   return row
  }
  const node=elem('details'),entries=Object.entries(x)
  node.append(elem('summary','',key+'  '+(Array.isArray(x)?'['+entries.length+']':'{'+entries.length+'}')))
  let cursor=0
  const more=elem('button','','展开更多')
  function fill(){
   more.remove()
   const end=Math.min(cursor+100,entries.length)
   while(cursor<end){const [k,v]=entries[cursor++];node.append(branch(k,v,depth+1))}
   if(cursor<entries.length)node.append(more)
  }
  more.onclick=fill
  node.ontoggle=()=>{if(node.open&&!cursor)fill()}
  if(depth===0){node.open=true;fill()}
  return node
 }
 if(structured)button('结构',()=>view.replaceChildren(branch(name,parsed,0)))
 button('文本',()=>view.replaceChildren(elem('pre','',raw||'空文件')))
 if(previous!=null&&previous!==raw)button('更改前',()=>view.replaceChildren(elem('pre','',previous||'空文件')))
 const copyBtn=elem('button','','复制当前值')
 copyBtn.onclick=()=>copy(raw);tools.append(copyBtn)
 tools.firstChild.click()
 dialog.showModal()
}

const palettes={
 violet:['经典深紫','#b59aff','#87c7ff','#78dcb3','#ff8696','#a2a8bf'],
 carbon:['视频墨黑','#50b4ff','#79d9ee','#80dfad','#ff8d83','#9badc0'],
 glass:['冰川浅蓝','#2469db','#155aba','#057858','#bf3741','#69778b'],
 pine:['松林夜色','#71dcbb','#8ad4ff','#92e8a3','#ff9e91','#96b7b4'],
 sand:['暖砂纸白','#974726','#365e92','#21644d','#a42f44','#766558']
}
function applyTheme(key){
 if(!Object.hasOwn(palettes,key))key='violet'
 const [label,accent,fn,ok,bad,sub]=palettes[key]
 document.documentElement.dataset.theme=key
 muted=sub;red=bad;green=ok
 colors=[accent,ok,'#de9336','#cb5993',fn,'#85983d']
 $('theme').textContent='界面配色　'+label
}
$('theme').onclick=()=>{
 if(timer)jump(index)
 const area=$('content')
 area.replaceChildren(elem('h2','','界面配色'))
 for(const [key,[title,...swatches]] of Object.entries(palettes)){
  const b=elem('button','swatch',title)
  b.setAttribute('aria-pressed',key===document.documentElement.dataset.theme)
  b.append(elem('div','space'))
  for(const color of swatches){
   const dot=elem('i');dot.style.background=color;b.append(dot)
  }
  b.onclick=()=>{
   prefs.theme=key;saveLayout();applyTheme(key);$('dialog').close();show(index)
  }
  area.append(b)
 }
 $('dialog').showModal()
}

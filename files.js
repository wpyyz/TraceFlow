const workspace=(()=>{
 const get=id=>document.getElementById(id),dialog=get('project'),path=get('pathname'),body=get('bodytext')
 let folder=null,folderName="",baseline=[],records=[],selected=null,binary=false,dirty=false,changes=[],warning='',backup=null
 const key='traceflow.files.v1'
 try{records=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
 const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 function encode(bytes){
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(s)
 }
 const hint=s=>get('hint').textContent=s||'以相对路径读写，保存在当前浏览器。最多 64 个文件，共 2 MiB。'
 function store(next){
  if(next.length>64||next.reduce((n,f)=>n+atob(f.data).length,0)>2097152)throw Error('最多 64 个文件，共 2 MiB')
  records=next
  try{if(!folderName)localStorage.setItem(key,JSON.stringify(records))}catch{warning='浏览器空间不足，仅本次页面有效，请下载文件。'}
  get('nf').textContent=records.length
 }
 function refresh(){
  get('history').replaceChildren()
  if(changes.length)get('history').append(elem('span','',changes.map(([verb,name])=>verb+' '+name).join('  ·  ')))
  if(backup){
   const undo=elem('button','','还原运行前文件')
   undo.onclick=()=>{if(confirm('还原上次运行前的全部文件？')){store(backup);backup=null;changes=[];select(records[0])}}
   get('history').append(undo)
  }
  get('tree').replaceChildren()
  for(const f of records){
   const b=elem('button',f===selected?'selected':'',f.name)
   b.onclick=()=>{if(discard())select(f)}
   get('tree').append(b)
  }
 }
 function discard(){return !dirty||confirm('放弃未保存的文件修改？')}
 function select(f){
  selected=f;dirty=false;binary=false
  path.value=f?.name||''
  try{
   const s=new TextDecoder('utf-8',{fatal:true}).decode(decode(f?.data||''))
   if(s.includes('\0'))throw Error()
   body.value=s
  }catch{binary=true;body.value='二进制文件或非 UTF-8 文本，可以下载后查看。'}
  body.readOnly=path.readOnly=get('save').disabled=get('format').disabled=binary
  get('remove').disabled=get('download').disabled=!f
  refresh();hint(warning)
 }
 function validate(name){
  if(!name||name.length>160||name.split('/').some(s=>!s||/[. ]$|[\\:*?"<>|\x00-\x1f]|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(s))||/^(?:input|output|events|redirect\.h|main\.(?:py|cpp|exe))($|\/)|\.class$|(^|\/)__pycache__(\/|$)/i.test(name))throw Error('路径不可用或文件名已保留，请使用 data/config.json 这样的相对路径。')
 }
 function merge(added,replace){
  let next=records.filter(f=>f!==replace)
  for(const f of added){
   validate(f.name)
   const found=next.find(x=>x.name.toLowerCase()===f.name.toLowerCase())
   if(found&&!confirm('覆盖 '+found.name+'？'))return
   next=next.filter(x=>x!==found)
   next.push(f)
  }
  store(next);select(added[0]);hint(warning||'已保存。下一次运行即可读取。')
 }
 get('files').onclick=()=>{if(timer)jump(index);select(records.find(x=>x.name===changes[0]?.[1])||records[0]);dialog.showModal()}
 get('closeFiles').onclick=()=>{if(discard())dialog.close()}
 dialog.oncancel=e=>{if(!discard())e.preventDefault()}
 get('create').onclick=()=>{if(discard()){select();path.focus()}}
 path.oninput=body.oninput=()=>dirty=true
 get('format').onclick=()=>{try{body.value=JSON.stringify(JSON.parse(body.value),null,2);dirty=true;hint('已格式化，点击保存生效。')}catch{hint('JSON 格式不正确，请检查引号、括号和末尾逗号。')}}
 get('save').onclick=()=>{try{merge([{name:path.value.trim(),data:encode(new TextEncoder().encode(body.value))}],selected)}catch(e){hint(e.message)}}
 get('download').onclick=()=>{
  const a=document.createElement('a');a.download=selected.name.split('/').at(-1)
  a.href=URL.createObjectURL(new Blob([decode(selected.data)],{type:'application/octet-stream'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 get('remove').onclick=()=>{if(confirm('删除 '+selected.name+'？')){store(records.filter(f=>f!==selected));select(records[0])}}
 get('upload').onclick=()=>{if(discard())get('uploadInput').click()}
 get('uploadInput').onchange=async e=>{
  try{
   const files=[...e.target.files]
   if(files.reduce((n,f)=>n+f.size,0)>2097152)throw Error('导入内容超过 2 MiB。')
   if(files.length)merge(await Promise.all(files.map(async f=>({name:f.name,data:encode(new Uint8Array(await f.arrayBuffer()))}))))
  }catch(e){hint(e.message)}finally{e.target.value=''}
 }
 get('nf').textContent=records.length
 
 const importFolder=async(name,items,handle)=>{
  const list=[]
  let total=0
  for(const [rel,f] of items){
   try{validate(rel)}catch{continue}
   if(!rel.includes('/')&&rel.endsWith('.java'))continue
   total+=f.size
   if(total>2097152||list.length>=64)throw Error('请选不超过 64 个文件、2 MiB 的小型项目目录')
   list.push({name:rel,data:encode(new Uint8Array(await f.arrayBuffer()))})
  }
  folder=handle;folderName=name;baseline=list;backup=null;changes=[];warning=''
  store(list);get('publishDir').hidden=!folder;get('leaveDir').hidden=false
  toast('当前项目 · '+name+'  /  '+list.length+' 个文件')
 }
 get('chooseDir').onclick=async()=>{
  if(busy)return
  if(folderName&&!confirm('切换项目会清除当前工作副本。是否切换？'))return
  if(!window.showDirectoryPicker)return get('dirInput').click()
  try{
   const h=await window.showDirectoryPicker()
   const items=[]
   async function walk(root,prefix){
    for await(const [name,entry] of root.entries()){
     if(name.startsWith('.')||['node_modules','__pycache__','venv'].includes(name))continue
     if(entry.kind==='directory')await walk(entry,prefix+name+'/')
     else items.push([prefix+name,await entry.getFile()])
     if(items.length>128)throw Error('请选择小型数据目录')
    }
   }
   await walk(h,'');await importFolder(h.name,items,h)
  }catch(e){if(e.name!=='AbortError')toast(e.message)}
 }
 get('dirInput').onchange=async e=>{
  const list=[...e.target.files]
  try{if(list.length)await importFolder(list[0].webkitRelativePath.split('/')[0],list.map(f=>[f.webkitRelativePath.split('/').slice(1).join('/'),f]),null)}
  catch(err){toast(err.message)}finally{e.target.value=''}
 }
 get('leaveDir').onclick=()=>{
  if(busy||!confirm('离开当前工作副本并返回默认项目？未写回的更改将丢失。'))return
  folder=null;folderName='';backup=null;changes=[];baseline=[]
  store(JSON.parse(localStorage.getItem(key)||'[]'))
  get('publishDir').hidden=get('leaveDir').hidden=true
  toast('已返回默认项目')
 }
 get('publishDir').onclick=async()=>{
  if(!folder||busy)return
  const dirty=records.filter(f=>!baseline.some(x=>x.name===f.name&&x.data===f.data))
  if(!dirty.length)return toast('没有待写入文件。原目录文件不会被删除。')
  if(!confirm('写入或覆盖 '+folderName+' 中的以下文件？不会删除其他文件。\n'+dirty.map(f=>f.name).join('\n')))return
  try{
   if(await folder.requestPermission({mode:'readwrite'})!=='granted')return toast('未获得写入权限')
   for(const f of dirty){
    const parts=f.name.split('/'),leaf=parts.pop()
    let d=folder
    for(const part of parts)d=await d.getDirectoryHandle(part,{create:true})
    const file=await d.getFileHandle(leaf,{create:true})
    const out=await file.createWritable();await out.write(decode(f.data));await out.close()
   }
   baseline=records.slice();toast('已写入 '+dirty.length+' 个文件')
  }catch(e){toast('写入未全部完成 · '+e.message)}
 }
 return {name:()=>folderName||'当前项目',all:()=>records,apply(r){
  if(!r.files)return
  warning='';changes=r.changes
  if(r.skipped?.length){
   warning='运行结果超出限制，未替换原文件。未收录 '+r.skipped.slice(0,3).join('、')
   toast(warning);return
  }
  if(changes.length){backup=records;store(r.files);if(warning)toast(warning)}
 }}
})()

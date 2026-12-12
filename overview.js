let overviewMode=true
try{overviewMode=localStorage.getItem('traceflow.view')!=='focus'}catch{}
const slots=new Map()
let diagnosis=null,review=false,watched=null
function clearAnalysis(){
 slots.clear();diagnosis=null;review=false;watched=null
 $('analysis').hidden=true
 $('vars').replaceChildren()
 clearHighlights()
}
function switchView(all,save=true){
 overviewMode=all
 for(const [id,on] of [['focusView',!all],['allView',all]])$(id).setAttribute('aria-pressed',on)
 document.body.classList.toggle('overview',all)
 if(save){
  try{localStorage.setItem('traceflow.view',all?'all':'focus')}catch{}
  $('vars').replaceChildren();$('stage').replaceChildren()
  clearHighlights();show(index)
 }
}
$('allView').onclick=()=>switchView(true)
$('focusView').onclick=()=>switchView(false)
switchView(overviewMode,false)
const sourceNames=s=>s.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/.*|#.*/g,' ').match(/[\p{L}_$][\p{L}\p{N}_$]*/gu)||[]
function prepareOverview(detail){
 diagnosis=detail
 const lines=code.value.split('\n')
 const active=new Map(),symbols=new Map()
 for(const [i,f] of frames.entries()){
  const src=lines[f.line-1]||''
  const local=f.fn==='<module>'?'全局':f.fn||'程序'
  const scope=JSON.stringify([f.thread,local,f.depth])
  const names=sourceNames(src)
  const calls=f.ops?.calls||[...src.matchAll(/([\w$.]+)\s*\(/g)].map(m=>m[1]).filter(k=>!['if','while','for','switch'].includes(k))
  const ops={read:[],write:[],calls:[...calls],scope}
  f.flow=ops
  if(!f.error)addSymbols(f,i,src,symbols)
  f.births=[]
  const alias=k=>k==='self'&&f.alias?f.alias:k
  const reads=new Set((f.ops?.read||names).map(alias))
  const writes=new Set((f.ops?.write||[]).map(alias))
  for(const [k,v] of Object.entries(f.vars||{})){
   if(k==='↩'){ops.calls.push('返回 '+v);continue}
   const linked=(f.alias===k||f.globalRefs?.includes(k))&&active.has(f.thread+'\0'+k)
   const owner=f.alias===k&&f.fn==='__init__'?JSON.stringify([f.thread,'全局',0]):scope
   const key=linked?active.get(f.thread+'\0'+k):JSON.stringify([owner,k])
   if(!slots.has(key)){
    f.births.push(k)
    const label=(threads.length>1?f.thread+' · ':'')+(owner!==scope?'全局':local)+(f.depth>1?' · '+f.depth:'')
    slots.set(key,{k,label,key,scope:owner,history:[]})
   }
   const slot=slots.get(key)
   if(!linked)active.set(f.thread+'\0'+k,key)
   const last=slot.history.at(-1)
   const old=Object.hasOwn(f.before||{},k)?f.before[k]:last?.value
   const call=calls.some(c=>alias(c.split('.')[0])===k)
   const write=!f.error&&(writes.has(k)||old!==v||(last&&last.value!==v)||(!last&&!f.ops))
   const read=reads.has(k)&&(!write||!!f.ops||old!==undefined)
   if(read)ops.read.push({k,v:old??v,key})
   if(write)ops.write.push({k,v,old,key})
   if(write||call||read||!last)slot.history.push({i,value:v,read,write,call})
  }
  if(f.io?.length)for(const [op,name] of f.io)ops.calls.push(op+' '+name)
 }
}
function latest(history,n){
 let lo=0,hi=history.length
 while(lo<hi){const mid=(lo+hi)>>1;if(history[mid].i<=n)lo=mid+1;else hi=mid}
 return history[lo-1]
}
function clearHighlights(){
 if(window.CSS?.highlights)for(const name of ['accessRead','accessWrite','accessCall'])CSS.highlights.delete(name)
}
function emphasize(f){
 clearHighlights()
 if(!window.Highlight||!f?.flow)return
 const colors={accessRead:new Highlight(),accessWrite:new Highlight(),accessCall:new Highlight()}
 const src=code.value.split('\n'),line=src[f.line-1]||''
 const offset=src.slice(0,f.line-1).reduce((n,s)=>n+s.length+1,0)
 const ranges=[]
 for(const m of line.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu)){
  const k=m[0]==='self'&&f.alias?f.alias:m[0]
  const tag=f.flow.calls.some(c=>c.split('.').at(-1)===m[0])?'accessCall':f.flow.write.some(x=>x.k===k)?'accessWrite':f.flow.read.some(x=>x.k===k)?'accessRead':null
  if(tag)ranges.push([offset+m.index,m[0].length,tag])
 }
 const walker=document.createTreeWalker($('paint'),NodeFilter.SHOW_TEXT)
 let p=0
 while(walker.nextNode()){
  const node=walker.currentNode
  if(!node.parentElement.closest('.comment,.string'))for(const [a,len,tag] of ranges){
   if(a>=p&&a+len<=p+node.length){
    const r=document.createRange();r.setStart(node,a-p);r.setEnd(node,a+len-p);colors[tag].add(r)
   }
  }
  p+=node.length
  if(p>offset+line.length)break
 }
 for(const [k,h] of Object.entries(colors))CSS.highlights.set(k,h)
}
function overview(f){
 const target=$('vars'),stage=$('stage')
 if(!f){
  target.replaceChildren();$('count').textContent='';$('context').textContent=''
  stage.replaceChildren(elem('span','idle',busy?'正在记录执行过程…':'运行后在这里查看变量'));return
 }
 if(!target.querySelector('.ledger')){
  target.innerHTML='<div class="ledger"></div>'
  target.scrollTop=0
 }
 for(const slot of slots.values()){
   if(slot.row?.isConnected)continue
   const row=elem('button','record')
   const name=elem('span','identifier',slot.k)
   name.append(elem('small','',slot.label))
   row.append(name,elem('span','datum'),elem('span','tag'))
   row.onclick=e=>{
    const h=latest(slot.history,index)
    if(!h)return
    if(e.target.closest('.datum')&&!slot.kind)return inspectVariable(frames[h.i],slot.k,h.value,frames[index])
    watched=watched?.key===slot.key?null:slot
    jump(index)
   }
   target.firstChild.append(row);slot.row=row
  }
 let count=0
 for(const slot of slots.values()){
  const row=slot.row,h=latest(slot.history,index)
  row.hidden=!h
  if(!h)continue
  count++
  const now=h.i===index
  const mode=now?(h.write?'write':h.call?'call':h.read?'read':slot.history[0]===h?'write':''):''
  row.className='record '+(slot.kind?'symbol ':'')+mode+(slot===watched?' marked':'')+(!mode&&slot.scope!==f.flow.scope?' other':'')
  row.children[1].textContent=h.value
  row.children[2].textContent=(slot.kind&&h.i===index&&h.write)?'定义':({write:h.read?'读写':'写入',read:'读取',call:'调用'})[mode]||''
  const write=f.flow.write.find(x=>x.key===slot.key)
  if(write&&write.old!==undefined&&write.old!==h.value&&write.old.length+h.value.length<19){
   row.children[1].prepend(elem('span','was',write.old+' → '))
  }
  row.dataset.name=slot.k
  row.title=slot.label+' · '+slot.k+' = '+h.value+'　点名称查看写入记录，点值展开'
 }
 $('count').textContent=count||''
 $('context').textContent='L'+f.line+'  /  '+(f.fn==='<module>'?'全局':f.fn||'程序')+(f.resumed?'  ·  返回赋值':'')
 emphasize(f)
 if(watched&&latest(watched.history,index)){
  const panel=elem('div','tracking'),list=elem('div','historyList')
  const close=elem('button','', '关闭 ×')
  close.onclick=()=>{watched=null;show(index)}
  panel.append(elem('strong','',watched.k+' · 写入历史'),close,list)
  for(const h of watched.history.filter(x=>x.write&&x.i<=index)){
   const b=elem('button','', 'L'+frames[h.i].line+'  '+h.value)
   b.onclick=()=>jump(h.i)
   list.append(b)
  }
  stage.replaceChildren(panel);list.scrollLeft=list.scrollWidth
  return
 }
 stage.replaceChildren()
 const calls=f.io?.length?'':f.flow.calls.join('  ·  ')
 if(!count)stage.append(elem('span','idle',f.error?'请查看控制台':'等待首次赋值'))
 $('context').textContent=calls?calls+(calls.includes(' ')?'':'()'):''
 $('context').title=$('context').textContent
}
function showAnalysis(err){
 const panel=$('analysis')
 if(err)review=true
 panel.hidden=!diagnosis||!review
 if(panel.hidden)return
 const d=diagnosis
 const chain=elem('div','pathway')
 const link=(i,label)=>{
  if(i<0)return
  const b=elem('button',index===i?'here':'',label+' L'+frames[i].line)
  b.onclick=()=>{watched=null;jump(i)}
  chain.append(b)
 }
 if(d.seq)link(frames.findIndex(x=>x.seq===d.seq),'赋值')
 let prev=frames.length-1
 const indices=[]
 for(const l of [...(d.via||[])].reverse()){
  const n=frames.findLastIndex((x,i)=>i<prev&&x.line===l&&x.thread===frames.at(-1).thread)
  if(n>=0){indices.unshift(n);prev=n}
 }
 for(const n of indices)link(n,'传参')
 link(frames.length-1,'报错')
 panel.replaceChildren(chain)
 if(!err)panel.append(elem('div','problem',d.problem))
 if(d.trail)panel.append(elem('div','trail',d.trail))
 if(d.fix)panel.append(elem('div','fix',d.fix))
}


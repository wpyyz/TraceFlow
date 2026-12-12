// Normalize pre-line debugger snapshots into the visible effect of a step.
function effects(list,changes){
 const result=[],last=new Map(),pending=new Map(),later=new Map(),following=[]
 for(let i=list.length-1;i>=0;i--){
  const ev=list[i]
  following[i]=later.get(ev.thread)
  later.set(ev.thread,ev)
 }
 for(let i=0;i<list.length;i++){
  const f=list[i],next=f.frame?following[i]:list[i+1]
  const same=next&&!next.error&&next.thread===f.thread&&next.fn===f.fn&&next.frame===f.frame
  const id=JSON.stringify([f.thread,f.fn,f.frame])
  const call=pending.get(id)
  if(call){
   pending.delete(id)
   if(!f.error){
    const returned={...call,seq:null,resumed:true,paths:f.paths,nodes:f.nodes,tree:f.tree,access:f.access,handles:f.handles,io:f.io,vars:f.vars,shapes:f.shapes,
     out:f.out,prior:call.vars||{},ops:{read:[],write:call.ops.write,calls:[]}}
    result.push(returned)
    last.set(id,returned)
   }
  }
  const view=same&&!f.done?next:f
  const previous=last.get(id)
  const x={...f,before:f.vars,vars:view.vars,shapes:view.shapes,paths:view.paths,nodes:view.nodes,handles:next?.handles??f.handles,closing:f.handles,access:!f.done?next?.access:[],tree:!f.done?next?.tree:[],io:!f.done?next?.io:[],out:list[i+1]?.out??f.out,prior:previous?.vars||{},priorShapes:previous?.shapes}
  if(!same&&!f.done&&!f.error&&next&&!next.error&&f.ops?.calls?.length&&f.ops.write.length){
   pending.set(id,{...x})
   x.ops={...x.ops,write:[]}
  }
  if(!f.error&&f.done&&result.length&&result.at(-1).line===f.line&&result.at(-1).frame===f.frame){
   const prev=result.at(-1)
   Object.assign(prev,{vars:f.vars,shapes:f.shapes,out:x.out})
  }else result.push(x)
  last.set(id,x)
 }
 if(result.length)result.at(-1).changes=changes
 return result
}
function elem(tag,cls='',value=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=value;return e
}
function fallbackShape(v){
 if(typeof v!=='string'||!/^(\[.*\]|\{.*\})$/.test(v))return
 const a=v.slice(1,-1).match(/(?:"(?:\\.|[^"\\])*"|[^,"])+/g)?.map(x=>x.trim())||[]
 const map=v[0]==='{'&&a.some(x=>x.includes(' = '))
 return {kind:map?'map':'array',size:a.length,items:a.map((x,i)=>map?x.split(' = ',2):[i,x])}
}
let expandedFrame=null
function diagram(f,src){
 const stage=$('stage'),context=$('context')

 if(expandedFrame!==f){expandedFrame=null;stage.scrollTop=0}
 const reveal=expandedFrame===f
 stage.replaceChildren()
 context.textContent=''
 if(!f){stage.append(elem('span','idle',busy?'正在记录执行过程…':'运行后查看数值变化和数据结构'));return}
 const variables=Object.entries(f.vars||{}).filter(([k])=>k!=='args'||f.vars.args!=='[]')
 // An empty block list means module scope. Only show actual operands there.
 const tokens=f.ops?[...f.ops.read,...f.ops.write]:sourceNames(src)
 const score=([k,v])=>(f.births?.includes(k)?30:0)+(f.prior[k]!==v?12:0)+(tokens.includes(k)||k===f.alias?8:0)+(f.focus?.includes(k)?4:0)+(k==='↩'?20:0)
 variables.sort((a,b)=>score(b)-score(a))
 const focus=variables.filter(([k])=>f.focus?.includes(k)||tokens.includes(k)||k===f.alias||k==='↩')
 const fixed=focus.find(([k])=>k===pinned)
 const values=fixed?[fixed]:focus
 const [key,val]=values[0]||[]
 const shape=f.shapes?.[key]||fallbackShape(val)
 const type={dict:'字典',list:'列表',set:'集合',tuple:'元组',array:'数组',map:'映射'}
 const fn=f.fn==='<module>'?'全局':f.fn
 context.textContent=[fn,f.scope&&!/functiondef|classdef/.test(f.scope)?f.scope:null].filter(Boolean).join('  /  ')
 const region=elem('div',timer?'region moving':'region')
 stage.append(region)
 function toggle(hidden,label){
  if(hidden<=0)return
  region.classList.add('withToggle')
  const b=elem('button','more toggle',reveal?'收起 ▴':'展开其余 '+hidden+' '+label+' ▾')
  b.setAttribute('aria-expanded',String(reveal))
  b.onclick=()=>{
   expandedFrame=reveal?null:f
   stage.scrollTop=0
   jump(index)
   stage.querySelector('.toggle')?.focus({preventScroll:true})
  }
  region.append(b)
 }
 function tile(k,v,id){
  const t=elem('div','tile');t.dataset.key=String(id)
  t.onclick=e=>{if((e.target.closest('strong')||f.paths?.[k])&&!t.classList.contains('definition'))return inspectVariable(f,k,v);pinned=pinned===k?'':k;jump(index)};t.title=k+'  '+v
  t.append(elem('small','',k),elem('strong',/^[-\d.]+$/.test(v)?'num':'',v))
  return t
 }
 if((f.symbol||f.invoked&&!f.births?.length)&&!fixed){
  const name=f.symbol?.name||f.invoked;const t=tile(name,f.symbol?.value||'调用',name)
  t.classList.add('definition');region.append(t)
 }else if(shape&&Array.isArray(shape.items)){
  region.dataset.key=key
  const isMap=!['list','tuple','array','set','frozenset'].includes(shape.kind)
  const tall=stage.clientHeight>=180
  const expanded=$('scene').classList.contains('big')
  const pairHeight=expanded||tall?45:35
  const mapRows=Math.max(3,Math.min(10,Math.floor((stage.clientHeight-38)/pairHeight)))
  const max=isMap?mapRows:Math.min(12,Math.max(3,Math.floor((stage.clientWidth-40)/87))*Math.max(1,Math.floor((stage.clientHeight-60)/94)))
  let items=shape.items.slice()
  const hidden=shape.size-Math.min(max,items.length)
  const node=f.nodes?.[key]
  if(reveal&&hidden>0&&node&&typeof node==='object'){
   items=Object.entries(node).map(([k,v])=>[k,JSON.stringify(v)])
  }
  const oldShape=f.priorShapes?.[key]||fallbackShape(f.prior[key])
  const old=new Map(oldShape?.items||[])
  if(!reveal&&items.length>max&&old.size){
   const diff=items.findIndex(([k,v])=>old.get(k)!==v)
   if(diff>=max)items.splice(max-1,0,items.splice(diff,1)[0])
  }
  region.classList.add('structure')
  const title=elem('button','caption',key+'  ·  '+(type[shape.kind]||shape.kind)+'  ['+shape.size+']'+(fixed?' ×':''));title.onclick=()=>{pinned=fixed?'':key;jump(index)};region.append(title)
  const grid=elem('div',isMap?'pairs':'cells')
  for(const [k,v] of items.slice(0,reveal?items.length:max)){
   if(isMap){
    const row=elem('div','pair'),value=elem('span','value',v)
    value.dataset.key=key+':'+k;value.title=v
    if(old.has(k)&&old.get(k)!==v){
     value.classList.add('update')
     if((old.get(k)+v).length<=10)value.prepend(elem('span','was',old.get(k)+' → '))
    }
    row.append(elem('span','key',k),elem('span','linker'),value);grid.append(row)
   }else {
    const cell=tile(shape.kind==='set'?'•':k,v,key+':'+k)
    if(old.size&&old.get(k)!==v)cell.classList.add('update')
    grid.append(cell)
   }
  }
  if(!items.length)grid.append(elem('span','idle','空'))
  grid.onclick=e=>{e.stopPropagation();inspectVariable(f,key,val)}
  grid.querySelectorAll('.tile').forEach(t=>t.onclick=null)
  region.append(grid)
  toggle(hidden,'项')
 }else if(values.length){
  const max=Math.max(2,Math.min(9,Math.floor((stage.clientWidth-80)/($('scene').classList.contains('big')?188:144))))
  const cards=elem('div','cards')
  region.append(cards)
  for(const [k,v] of values.slice(0,reveal?values.length:max)){
   const t=tile(k,v,k)
   const old=f.prior[k]
   if(old!=null&&old!==v&&old.length+v.length<=20){
    t.lastChild.prepend(elem('span','was',old+' → '))
    t.classList.add('update')
   }
   cards.append(t)
  }
  toggle(values.length-max,'个变量')
 }else region.append(elem('span','idle',f.error?'请查看控制台的错误说明':'当前语句没有相关变量'))
}

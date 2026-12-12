let live=null
function playIcon(name){
 const b=$('play')
 if(b.dataset.i===name)return
 b.dataset.i=name
 b.querySelector('path').setAttribute('d',icons[name])
}
function control(session,action){
 return fetch('/'+action,{method:'POST',headers:{Authorization:'Bearer '+token,'X-Session':session}})
}
$('halt').onclick=()=>{
 if(!live)return
 pause()
 control(live.session,'stop').catch(()=>{})
 live.abort.abort()
}
function stepTo(n,auto){
 pause()
 if(auto&&(n<frames.length-1||live)){
  if(!breaks.has(frames[n].line)){
   playIcon('pause')
   timer=setTimeout(()=>live?advance(true):stepTo(index+1,true),1000*(Number($('delay').value)||.4))
  }
 }
 show(n)
}
async function advance(auto){
 if(!live||live.waiting)return
 pause()
 if(index<frames.length-1)return stepTo(index+1,auto)
 const state=live
 state.auto=auto
 state.waiting=true
 if(auto){$('status').textContent='逐行运行';timer=-1;playIcon('pause')}
 try{
  const response=await control(state.session,'next')
  if(!response.ok&&live===state)state.abort.abort()
 }catch{state.abort.abort()}
}
async function streamPython(){
 const session=crypto.randomUUID(),abort=new AbortController()
 const state={session,abort,waiting:true,auto:true}
 const r=await fetch('/run',{method:'POST',signal:abort.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({session,lang,code:code.value,input:$('input').value,files:workspace.all()})})
 if(!r.ok)throw Error(r.status===403?'请重新打开启动链接':'另一个程序正在运行')
 const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
 const rows=[],seen=new Map()
 let buffer='',first=true
 bindFiles({})
 index=-1
 try{
  for(;;){
   const {value,done}=await reader.read()
   if(done)throw Error('调试连接已断开')
   const packets=(buffer+value).split('\n')
   buffer=packets.pop()
   for(const packet of packets){
    const {chunk,result}=JSON.parse(packet)
    if(chunk){
     for(const line of chunk.trim().split(/\r?\n/)){
      const x=JSON.parse(line)
      if(x.forStep){const prev=seen.get(x.forStep);if(prev)prev.ops=x.ops;continue}
      if(x.seq)seen.set(x.seq,x)
      rows.push(x)
     }
     live=state
     state.waiting=false
     busy=false
     $('halt').hidden=false
     build({rows,partial:true},true)
     if(first){primeLight();first=false}
     stepTo(Math.min(index+1,frames.length-1),state.auto)
    }else if(result){
     live=null
     $('halt').hidden=true
     bindFiles(result);workspace.apply(result);build(result,true);lock(false)
     stepTo(Math.min(index+1,frames.length-1),state.auto)
     return
    }
   }
  }
 }catch(e){
  abort.abort()
  if(e.name!=='AbortError')throw e
  live=null;lock(false);$('halt').hidden=true;invalidate();toast('执行已停止，未保存工作副本')
 }
}
window.addEventListener('pagehide',()=>live?.abort.abort())


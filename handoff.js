if(token){
 async function hello(){
  try{
   const r=await fetch('/hello',{method:'POST',headers:{Authorization:'Bearer '+token}})
   if(!r.ok)return
   const source=await r.json()
   if(!source)return
   if(!demo||timer||busy||live)return toast('页面已在使用，请重新发送代码')
   code.value=source.code
   $('mode').value=source.lang
   code.oninput()
   $('file').textContent=source.name
   document.title=source.name+' · TraceFlow'
  }catch{}
 }
 hello()
 setInterval(hello,45000)
}

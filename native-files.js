// Take snapshots while JDI/GDB has suspended the target, before it resumes.
const {collect}=require('./workspace')
function monitor(dir,source){
 const events=[]
 let prior,used=0
 function capture(){
  if(used>12000000)return
  try{
   const {files,dirs,skipped}=collect(dir,source,[])
   if(skipped.length)return
   const now=new Map(files.map(x=>[x.name,x.data]))
   for(const d of dirs)now.set(d,null)
   if(prior){
    const tree=[],io=[]
    const decode=value=>{
     if(value==null)return null
     const bytes=Buffer.from(value,'base64')
     if(bytes.includes(0))return '二进制 · '+bytes.length+' 字节'
     return bytes.subarray(0,131072).toString()+(bytes.length>131072?'\n… [仅预览前 128 KiB]':'')
    }
    for(const [name,data] of now){
     if(!prior.has(name))tree.push(['新增',name])
     if(data!=null&&prior.get(name)!==data)io.push(['写入',name,decode(prior.get(name)),decode(data)])
    }
    for(const name of prior.keys())if(!now.has(name))tree.push(['删除',name])
    used+=JSON.stringify(io).length
    events.push({io,tree})
   }
   prior=now
  }catch{if(prior)events.push({io:[],tree:[]})}
 }
 function apply(rows){
  capture()
  let i=0
  for(const row of rows)if(row.line&&!row.error)row.nativeFiles=events[i++]||{io:[],tree:[]}
 }
 return {capture,apply}
}
module.exports={monitor}

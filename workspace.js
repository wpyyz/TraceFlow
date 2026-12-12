const fs=require('node:fs'),path=require('node:path')
const max=2*1024*1024
function valid(name){
 return typeof name==='string'&&name.length<=160&&name.split('/').every(s=>
  s && !/[. ]$|[\\:*?"<>|\x00-\x1f]|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(s))
  && !/^(?:input|output|events|redirect\.h|main\.(?:py|cpp|exe))($|\/)|\.class$|(^|\/)__pycache__(\/|$)/i.test(name)
}
function seed(dir,files){
 if(!Array.isArray(files)||files.length>64)throw Error('FILE_LIMIT')
 let size=0
 for(const {name,data} of files){
  if(!valid(name)||typeof data!=='string')throw Error('FILE_NAME '+name)
  const file=path.join(dir,name),buf=Buffer.from(data,'base64')
  size+=buf.length
  if(size>max)throw Error('FILE_LIMIT')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,buf,{flag:'wx'})
 }
}
function collect(dir,source,original){
 const files=[],skipped=[],dirs=[]
 let size=0,scanned=0
 function visit(folder,prefix){
  for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
   if(++scanned>512){skipped.push('目录过大');return}
   const name=prefix+entry.name,f=path.join(folder,entry.name)
   if(!valid(name)||entry.isSymbolicLink()||name===source)continue
   if(entry.isDirectory()){dirs.push(name+'/');visit(f,name+'/');continue}
   if(!entry.isFile())continue
   const stat=fs.lstatSync(f)
   if(!stat.isFile()||stat.nlink!==1||files.length>=64||size+stat.size>max){skipped.push(name);continue}
   size+=stat.size
   files.push({name,data:fs.readFileSync(f,'base64')})
  }
 }
 visit(dir,'')
 const before=new Map(original.map(f=>[f.name,f.data]))
 const changes=[]
 for(const f of files){
  if(before.get(f.name)!==f.data)changes.push([before.has(f.name)?'更新':'创建',f.name])
  before.delete(f.name)
 }
 if(!skipped.length)for(const name of before.keys())changes.push(['删除',name])
 return {files,changes,skipped,dirs}
}
module.exports={seed,collect}


const fs=require('node:fs'), path=require('node:path'),os=require('node:os')
const {spawn,execFileSync}=require('node:child_process')
const root=__dirname, bin=path.join(root,'node_modules/mingw64-win/bin')
const workspace=require('./workspace')
const {monitor}=require('./native-files')
const windows=process.platform==='win32'
const env={...process.env}
if(windows){delete env.Path;env.PATH=bin+';'+process.env.PATH}
const py=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe')
const python=process.env.TRACE_PYTHON||(windows?(fs.existsSync(py)?py:'python'):'python3')

function launch(dir,exe,args,input='',onLine){
 return new Promise((resolve,reject)=>{
  const p=spawn(windows && ['g++','gdb'].includes(exe) && fs.existsSync(bin)?path.join(bin,exe+'.exe'):exe,args,{cwd:dir,env,windowsHide:true,detached:!windows})
  let stdout='',stderr='',partial='',failure=''
  function stop(msg){
   if(failure)return
   failure=msg
   try{if(windows)execFileSync('taskkill',['/pid',String(p.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'})
       else process.kill(-p.pid,'SIGKILL')}catch{p.kill()}
  }
  let timeout
  function arm(ms=15000){clearTimeout(timeout);timeout=setTimeout(()=>stop('TIMEOUT'),ms)}
  arm()
  p.on('error',()=>{clearTimeout(timeout);reject(Error('MISSING '+path.basename(exe)))})
  p.stdin.on('error',()=>{})
  p.stdout.setEncoding('utf8').on('data',s=>{
   stdout+=s
   if(stdout.length> (onLine?12000000:128000))return stop('LIMIT')
   if(onLine){
    let a=(partial+s).split(/\r?\n/);partial=a.pop()
    for(const l of a)onLine(l,t=>p.stdin.write(t+'\n'),arm,stop)
   }
  })
  p.stderr.setEncoding('utf8').on('data',s=>{stderr+=s;if(stderr.length>128000)stop('LIMIT')})
  p.on('close',code=>{clearTimeout(timeout);resolve({stdout,stderr,code,failure})})
  if(onLine)p.stdin.write(input)
  else p.stdin.end(input)
 })
}
function events(dir){
 const file=path.join(dir,'events')
 if(!fs.existsSync(file))return []
 const rows=[],seen=new Map()
 for(const s of fs.readFileSync(file,'utf8').trim().split('\n')){
  let row
  try{row=JSON.parse(s)}catch{continue}
  if(row.forStep){const earlier=seen.get(row.forStep);if(earlier)earlier.ops=row.ops;continue}
  if(row.seq)seen.set(row.seq,row)
  rows.push(row)
 }
 return rows
}
async function cpp(dir,src){
 const write=(name,s)=>fs.writeFileSync(path.join(dir,name),s)
 write('main.cpp',src)
 write('redirect.h', '#include <cstdio>\nnamespace traceflow_io {struct Init {Init(){freopen("input","r",stdin);freopen("output","w",stdout);setbuf(stdout,nullptr);}} init;}')
 const comp=await launch(dir,'g++',['-std=c++17','-g','-O0','-pthread','-include','redirect.h','main.cpp','-o','main.exe'])
 if(comp.code!==0)return {...comp,compile:true}
 const rows=[], breaks=src.split('\n').map((s,i)=>s.trim()&&!/^\s*(#|\/\/)/.test(s)?'-break-insert main.cpp:'+(i+1):'').filter(Boolean)
 const tracker=monitor(dir)
 let pending,err='',ended=false,offset=0
 function output(){
  const f=path.join(dir,'output')
  if(!fs.existsSync(f))return
  const size=fs.statSync(f).size
  if(size>128000){err='LIMIT';return}
  if(size>offset){rows.push({out:fs.readFileSync(f).subarray(offset).toString()});offset=size}
 }
 const result=await launch(dir,'gdb',['-nx','-q','-i','mi2','main.exe'],['-gdb-set print elements 12',...breaks,'-exec-run',''].join('\n'),(s,send)=>{
  if(s.startsWith('*stopped')){
   output()
   if(s.includes('reason="breakpoint-hit"')&&!err && rows.length<1500){
    pending={line:Number(s.match(/,line="(\d+)"/)?.[1]),thread:'线程 '+s.match(/thread-id="(\d+)"/)?.[1],fn:s.match(/func="([^"]*)"/)?.[1],vars:{}}
    send('-stack-list-variables --all-values')
   }else{
    ended=true
    if(!s.includes('exited-normally'))err=err||(rows.length>=1500?'LIMIT':s.match(/signal-name="([^"]+)"/)?.[1]||'EXIT')
    send('-gdb-exit')
   }
  }else if(pending && /^\^(done|error)/.test(s)){
   for(const [,k,v] of s.matchAll(/name="([^"]+)"[^}]*?value="((?:\\.|[^"\\])*)"/g))pending.vars[k]=v.slice(0,160)
   if(pending.line && !/^(_GLOBAL__|__static_initialization)/.test(pending.fn)){tracker.capture();rows.push(pending)}
   pending=null;send('-exec-continue')
  }
 })
 output()
 tracker.apply(rows)
 return {...result,stdout:'',rows,failure:result.failure||err||(!ended?'DEBUG':'')}
}
const adapters={
 python:async(dir,src,input,gate)=>{
  fs.writeFileSync(path.join(dir,'main.py'),src)
  if(gate){
   let offset=0
   const result=await launch(dir,python,['-X','utf8',path.join(root,'trace.py'),'--live'],'',(line,send,arm,stop)=>{
    if(!/^STEP \d+$/.test(line))return
    const end=Number(line.slice(5))
    if(end<=offset||end>26000000)return stop('LIMIT')
    try{
     const buf=Buffer.alloc(end-offset),fd=fs.openSync(path.join(dir,'events'),'r')
     try{fs.readSync(fd,buf,0,buf.length,offset)}finally{fs.closeSync(fd)}
     offset=end
     arm(300000)
     gate(buf.toString(),()=>{arm();send('next')},()=>stop('STOP'))
    }catch{stop('DEBUG')}
   })
   return {...result,stdout:''}
  }
  return launch(dir,python,['-X','utf8',path.join(root,'trace.py')],input)
 },
 java:async(dir,src)=>{
  const cls=src.match(/\bpublic\s+(?:(?:final|abstract)\s+)*class\s+(\w+)/)?.[1]||src.match(/\bclass\s+(\w+)/)?.[1]||'Main'
  const pkg=src.match(/^\s*package\s+([\w.]+)\s*;/m)?.[1]
  const name=cls+'.java'
  fs.writeFileSync(path.join(dir,name),src)
  const comp=await launch(dir,'javac',['-J-Duser.language=en','-g','-encoding','UTF-8','-cp','.','-d','.',name])
  if(comp.code!==0)return {...comp,compile:true,source:name}
  const tracker=monitor(dir,name)
  const result=await launch(dir,'java',['-Dfile.encoding=UTF-8','-cp',root,'Probe',(pkg?pkg+'.':'')+cls,name],'',(s,send)=>{
   if(s==='TRACEFLOW_STEP'){tracker.capture();send('ok')}
  })
  const rows=events(dir)
  tracker.apply(rows)
  return {...result,rows,stdout:result.stdout.replace(/^TRACEFLOW_STEP\r?\n/gm,''),source:name}
 },cpp
}
async function run(lang,src,input='',files=[],gate){
 if(!Object.hasOwn(adapters,lang)||typeof src!=='string'||src.length>40000||src.split('\n').length>800||typeof input!=='string')throw Error('LIMIT')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'.run-'))
 try{
  workspace.seed(dir,files)
  if(lang==='java'&&files.some(f=>/^[^/]+\.java$/i.test(f.name)))throw Error('FILE_NAME 根目录 Java 源文件')
  fs.writeFileSync(path.join(dir,'input'),input)
  const r=await adapters[lang](dir,src,input,gate)
  const rows=r.rows||events(dir)
  const ex=rows.find(x=>x.error)
  const error=ex?.error||r.failure||((r.code!==0||/Exception in thread/.test(r.stderr))?(r.stderr||'EXIT'):'')
  const line=ex?.line||Number(error.match(/\.cpp:(\d+):\d+: (?:fatal )?error:/)?.[1]||error.match(/\.(?:java|cpp):(\d+)/)?.[1])||rows.findLast(x=>x.line)?.line||1
  if(r.stdout)rows.push({out:r.stdout})
  return {rows,error:error.slice(0,3000),line,diagnosis:ex?.diagnosis,compile:r.compile,...workspace.collect(dir,r.source,files)}
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
module.exports={run}




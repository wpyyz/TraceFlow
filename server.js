
const fs=require('node:fs'),http=require('node:http'),crypto=require('node:crypto')
const {execFileSync,spawn}=require('node:child_process')
const {run}=require('./engine')
process.chdir(__dirname)
if(!fs.existsSync('Probe.class')||fs.statSync('Probe.java').mtimeMs>fs.statSync('Probe.class').mtimeMs){
 try{execFileSync('javac',['-encoding','UTF-8','Probe.java'])}catch{console.warn('Java 跟踪器未编译，需安装 JDK 21。')}
}
const token=crypto.randomBytes(24).toString('hex')

const portable=process.argv.includes('--portable')
const port=portable?4177:Number(process.env.PORT||4177)
let lastSeen=Date.now(),source
if(portable)setInterval(()=>{
 if(!busy&&Date.now()-lastSeen>180000)process.exit(0)
},15000).unref()
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/prism.js':'node_modules/prismjs/prism.js'}
for(const l of ['java','python','c','cpp'])files['/'+l+'.js']='node_modules/prismjs/components/prism-'+l+'.min.js'
for(const f of ['examples.js','preview.js'])files['/'+f]=f
for(const f of ['studio.js','studio.css','files.js','desktop.js','overview.js','overview.css','workbench.css','motion.js','glass.css','continuity.js','live.js','inspect.js','themes.css','handoff.js'])files['/'+f]=f
let busy=false,step
const app=http.createServer(async(req,res)=>{
 const end=(status,data,type='text/plain')=>{
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"})
  res.end(data)
 }
 if(req.url==='/favicon.ico')return end(204,'')
 if(req.method==='GET' && Object.hasOwn(files,req.url)){
  const f=files[req.url]
  return fs.readFile(f,(e,b)=>e?end(404,''):end(200,b,f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html'))
 }
 if(req.method!=='POST'||!['/run','/next','/stop','/hello'].includes(req.url)||req.headers.authorization!=='Bearer '+token||req.headers.origin!=='http://'+req.headers.host)return end(403,'')
 lastSeen=Date.now()
 if(req.url==='/hello'){
  const initial=source;source=null
  return end(200,JSON.stringify(initial||null),'application/json')
 }
 if(req.url!=='/run'){
  if(!step||req.headers['x-session']!==step.id)return end(409,'')
  const current=step
  if(req.url==='/stop')current.stop()
  else if(current.resume){const resume=current.resume;current.resume=null;resume()}
  else return end(409,'')
  return end(204,'')
 }
 if(busy)return end(409,'')
 busy=true
 try{
  let s=''
  req.setEncoding('utf8')
  for await(const b of req){s+=b;if(s.length>3100000)throw Error('FILE_LIMIT')}
  const {lang,code,input,files,session}=JSON.parse(s)
  if(lang==='python'&&session){
   res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
   res.on('close',()=>{if(step?.id===session)step.stop()})
   const gate=(chunk,resume,stop)=>{
    if(res.destroyed)return stop()
    step={id:session,resume,stop}
    res.write(JSON.stringify({chunk})+'\n')
   }
   let result
   try{result=await run(lang,code,input,files,gate)}
   catch(e){result={error:e.message,rows:[],line:1}}
   step=null
   res.end(JSON.stringify({result})+'\n')
   return
  }
  end(200,JSON.stringify(await run(lang,code,input,files)),'application/json')
 }catch(e){end(200,JSON.stringify({error:e.message,line:1,rows:[]}),'application/json')}
 finally{busy=false}
})
function start(preferred){
 app.once('error',e=>{
  if(portable&&preferred&&['EADDRINUSE','EACCES'].includes(e.code))return start(0)
  console.error(e.message);process.exitCode=1
 })
 app.listen(preferred,'127.0.0.1')
}
app.on('listening',()=>{
 const local='http://127.0.0.1:'+app.address().port+'/#'+token
 console.log(local)
 if(process.argv.includes('--open'))spawn('explorer.exe',[local],{windowsHide:true}).unref()
})
if(process.argv.includes('--source')){
 let input=''
 process.stdin.setEncoding('utf8').on('data',chunk=>{input+=chunk;if(input.length>400000)process.exit(1)})
 process.stdin.on('end',()=>{source=JSON.parse(input);start(port)})
}else start(port)

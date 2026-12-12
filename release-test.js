const {chromium}=require('playwright'),{spawn}=require('child_process'),assert=require('node:assert/strict'),path=require('path')
const cwd=path.resolve('../TraceFlow-1.0.0-win-x64/app'),procs=[]
function start(code){
 const p=spawn(path.join(cwd,'node.exe'),['server.js','--portable','--source'],{cwd,windowsHide:true})
 procs.push(p);p.stderr.pipe(process.stderr)
 p.stdin.end(JSON.stringify({code,lang:'python',name:'测试.py'}))
 return new Promise((resolve,reject)=>{p.stdout.once('data',data=>resolve(data.toString().trim()));p.once('exit',reject)})
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const context=await browser.newContext()
  const ports=new Set()
  for(const name of ['第一','第二']){
   const code='x="'+name+'"\nprint(x)'
   const url=await start(code)
   ports.add(new URL(url).port)
   const page=await context.newPage()
   await page.goto(url)
   await page.waitForFunction(s=>document.getElementById('code').value===s,code,{timeout:7000})
   assert.equal(await page.evaluate(()=>!!timer),false)
   if(name==='第一')await page.evaluate(()=>breaks.add(1))
   await page.click('#run')
   await page.waitForFunction(s=>$('status').textContent===s,name==='第一'?'已暂停':'运行成功',{timeout:7000})
   if(name==='第二')assert.match(await page.innerText('#logs'),/第二/)
  }
  assert.equal(ports.size,2)
  console.log('PASS isolated ports',...ports)
 }finally{await browser.close();procs.forEach(p=>p.kill())}
})()

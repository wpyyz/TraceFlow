const {chromium}=require('playwright'),{spawn}=require('child_process'),assert=require('node:assert/strict')
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:4849}})
server.stderr.pipe(process.stderr)
server.stdout.once('data',async b=>{
 let browser,p
 try{
  browser=await chromium.launch({channel:'chrome',headless:true})
  p=await browser.newPage({viewport:{width:1536,height:744}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e);console.error(e)})
  p.setDefaultTimeout(8500)
  await p.goto(b.toString().match(/http:\S+/)[0])
  const click=s=>p.click(s)
  const cdp=await p.context().newCDPSession(p)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  async function verifyFonts(){
   const {root}=await cdp.send('DOM.getDocument')
   for(const selector of ['#logs','#context','.toggle','#status']){
    const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector})
    const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId})
    console.log(selector,fonts.map(f=>f.familyName))
    assert(!fonts.some(f=>/SimSun|宋体/i.test(f.familyName)))
   }
  }
  await click('#focusView')
  await p.fill('#code',[
   'import json','import random','from datetime import datetime','',
   'now=datetime.now()','','name_jilu=input("你好，请输入名字")','player={',
   '    "name":name_jilu,','    "level":1,','    "hp":random.randint(80,120),','    "gold":random.randint(100,150),',
   '    "time":now.strftime("%y-%m-%d %H:%M:%S")','}','','player_data=json.dumps(player,ensure_ascii=False)',
   'with open("player.json","w",encoding="utf-8") as f:','    f.write(player_data)'
  ].join('\n'))
  await p.evaluate(()=>{$('input').value='李华';$('delay').value='.1';breaks.add(16)})
  async function verify(line,drawer,doc){
   await p.waitForFunction(l=>committed?.line===l&&committed===frames[index]&&!timer,line)
   await p.waitForTimeout(620)
   const state=await p.evaluate(()=>{
    const item=$('stage').querySelector('[data-key]')
    const a=item.getBoundingClientRect(),b=handle.getBoundingClientRect()
    return [!$('drawer').inert,!paper.inert,item.dataset.key,a.x-b.x,a.y-b.y,a.width-b.width,a.height-b.height]
   })
   console.log(line,state)
   assert.deepEqual(state.slice(0,2),[drawer,doc])
   assert(state.slice(3).every(n=>Math.abs(n)<=1.2))
  }
  for(let i=0;i<2;i++){
   await click('#run')
   await verify(16,false,false)
   assert.equal(await p.locator('.toggle').count(),0)
   assert.deepEqual(await p.locator('.cards .tile').evaluateAll(nodes=>nodes.map(n=>n.dataset.key).sort()),['player','player_data'])
   await click('#next');await verify(17,true,false)
   assert.match(await p.innerText('#dirList'),/player.json/)
   await p.screenshot({path:'focus-open.png'})
   await click('#next');await verify(18,true,true)
   assert.match(await p.innerText('#diff'),/李华/)
   await p.screenshot({path:'focus-write.png'})
   await click('#next');await verify(17,false,false)
   await click('#prev');await verify(18,true,true)
   await click('#prev');await verify(17,true,false)
  }
  await p.fill('#code','data = {str(i):i for i in range(18)}\nprint(data)')
  await p.evaluate(()=>$('delay').value='.05')
  await click('#run')
  await p.waitForFunction(()=>$('status').textContent==='运行成功')
  await click('.toggle')
  await p.waitForSelector('.toggle[aria-expanded=true]')
  assert.equal(await p.locator('.pair').count(),18)
  await click('.toggle')
  await p.waitForSelector('.toggle[aria-expanded=false]')
  async function finish(src,status='运行成功'){
   await p.fill('#code',src)
   await click('#run')
   await p.waitForFunction(status=>$('status').textContent===status,status)
   return p.locator('#stage [data-key]').evaluateAll(nodes=>nodes.map(n=>n.dataset.key))
  }
  const base='now=1\nname_jilu="李明"\nplayer=3\nf=4\n'
  assert.deepEqual(await finish(base+'print(player)'),['player'])
  assert.deepEqual(await finish(base+'print("player")'),[])
  assert.deepEqual(await finish(base+'class Shabi:\n    def __init__(self,c):\n        self.c=c\nshaboyi=Shabi("6")\nprint(self.c)','运行出错'),[])
  await finish(base+'total=now+name_jilu.count("李")+player+f')
  await verifyFonts()
  await click('.toggle')
  await p.waitForSelector('.toggle[aria-expanded=true]')
  assert.equal(await p.locator('.cards .tile').count(),5)
  await click('.toggle')
  assert.deepEqual(errors,[])
  console.log('Focus regression passed')
 }catch(e){console.error(e);await p?.screenshot({path:'focus-fail.png'});process.exitCode=1}
 finally{await browser?.close();server.kill()}
})


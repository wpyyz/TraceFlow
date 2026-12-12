const {chromium}=require('playwright'),{spawn}=require('child_process'),assert=require('node:assert/strict')
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:4825}})
server.stderr.pipe(process.stderr)
server.stdout.once('data',async b=>{
 let browser,page
 try{
  browser=await chromium.launch({channel:'chrome',headless:true})
  page=await browser.newPage({viewport:{width:1360,height:820}})
  page.setDefaultTimeout(5500)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e);console.error(e)})
  await page.goto(b.toString().match(/http:\S+/)[0])
  const click=s=>page.click(s)
  async function hover(s){
   await page.mouse.move(1,1)
   const before=await page.$eval(s,b=>{window.path=b.querySelector('path');return getComputedStyle(b).background})
   await page.hover(s)
   assert(await page.$eval(s,async(b,bg)=>{
    for(let i=0;i<15;i++){
     await new Promise(requestAnimationFrame)
     if(window.path!==b.querySelector('path')||getComputedStyle(b).background!==bg)return false
    }
    return true
   },before))
  }
  for(const key of ['sand','glass','pine','violet','carbon']){
   await click('#tools summary');await click('#theme')
   assert.equal(await page.locator('.swatch').count(),5)
   await page.locator('.swatch').nth(['violet','carbon','glass','pine','sand'].indexOf(key)).click()
   await page.reload()
   assert.equal(await page.getAttribute('html','data-theme'),key)
   await hover('#run');await hover('#play')
  }
  const program=[
   'from pathlib import Path','import json','','folder = Path("prefs")','folder.mkdir()','path = folder / "display.json"',
   'settings = {"theme": "carbon", "sizes": [14, 16, 18]}',
   'with open(path, "w+", encoding="utf8") as file:',
   '    file.write("{\\n")',
   '    file.write(\'  "theme": "carbon",\\n\')',
   '    file.write(\'  "sizes": [14, 16, 18]\\n}\')',
   '    file.seek(0)',
   '    file.truncate(0)',
   '    json.dump(settings, file, indent=2)',
   'print("Saved")','path.unlink()','folder.rmdir()','print("Done")'
  ].join('\n')
  await page.fill('#code',program)
  await page.evaluate(()=>{$('delay').value='.18';breaks.add(5)})
  await click('#run')
  const at=async n=>{await page.waitForFunction(n=>committed?.line===n&&$('status').textContent==='已暂停',n)}
  await at(5)
  const next=async n=>{await click('#next');await at(n)}
  const check=async (drawer,paper)=>assert.deepEqual(await page.evaluate(()=>[!$('drawer').inert,!$('paper').inert]),[drawer,paper])
  await check(true,false)
  await next(6);await check(false,false);await next(7);await next(8);await check(true,false)
  await next(9);await next(10);await next(11)
  await page.waitForTimeout(2000)
  assert.equal(await page.evaluate(()=>frames.at(-1).line),11)
  await check(true,true)
  await page.screenshot({path:'live-window.png'})
  await click('#diff');await click('.inspectBody details details summary')
  await page.waitForSelector('.inspectBody details details .leaf')
  await page.screenshot({path:'live-json.png'})
  await page.keyboard.press('Escape')
  await click('.record[data-name=file] .datum')
  await page.waitForSelector('.inspectBody details details summary')
  await page.keyboard.press('Escape')
  const pos=await page.locator('#docTitle').boundingBox()
  await page.mouse.move(pos.x+20,pos.y+16);await page.mouse.down();await page.mouse.move(pos.x-120,pos.y-40,{steps:6});await page.mouse.up()
  assert(Math.abs((await page.locator('#docTitle').boundingBox()).x-pos.x+140)<4)
  await next(12);await next(13)
  assert.match(await page.innerText('#diff'),/− .*theme/)
  await click('#prev');await at(12);assert.match(await page.innerText('#diff'),/carbon/)
  await next(13);await next(14);await next(8);await check(true,true)
  await next(15);await check(false,false);await next(16);await check(true,false);await next(17);await check(true,false)
  await click('#next');await page.waitForFunction(()=>!live&&$('status').textContent==='运行成功')
  await click('.record[data-name=settings] .datum')
  await page.waitForSelector('.inspectBody details details summary')
  await page.keyboard.press('Escape')
  await page.fill('#code','name = input()\nprint(name)')
  await page.evaluate(()=>{$('input').value='Ada'})
  await click('#run');await page.waitForFunction(()=>$('logs').textContent.includes('Ada'))
  await page.fill('#code', 'with open(\'data.json\', \'w\') as f:\n    f.write(\'{"a":1}\')')
  await click('#run');await page.waitForFunction(()=>!live&&$('status').textContent==='运行成功')
  await check(false,false)
  await page.fill('#code', 'with open(\'data.json\') as f:\n    text = f.read()\nprint(text)')
  await page.evaluate(()=>breaks.add(2))
  await click('#run');await at(2);await check(true,true)
  await click('#focusView');await page.waitForSelector('.tile[data-key=text] strong')
  await click('.tile[data-key=text] strong');await page.waitForSelector('.inspectBody details .leaf')
  await page.keyboard.press('Escape');await click('#play');await page.waitForFunction(()=>!live&&$('status').textContent==='运行成功')
  await check(false,false)
  assert.deepEqual(errors,[])
  console.log('Themes, hover, live directory, JSON, seek, truncate, pause, drag, rewind, cleanup and stdin passed')
 }catch(e){
  console.error(e)
  if(page){console.log(await page.evaluate(()=>[document.body.innerText,typeof index]));await page.screenshot({path:'live-fail.png'})}
  process.exitCode=1
 }finally{await browser?.close();server.kill()}
})

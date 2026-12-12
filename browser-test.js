
const {chromium}=require('playwright'),{spawn}=require('child_process'),assert=require('assert')
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:4812}})
server.stderr.pipe(process.stderr)
server.stdout.on('data',async b=>{
 const url=b.toString().match(/http:\S+/)?.[0]
 if(!url)return
 let browser
 try{
 browser=await chromium.launch({channel:'chrome',headless:true})
 const page=await browser.newPage({viewport:{width:1360,height:820}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e);console.error(e)});page.on('console',m=>console.log(m.text()))
 const menu=async(id,group='tools')=>{
  if(!await page.isVisible('#'+id))await page.click('#'+group+' summary')
  await page.click('#'+id)
 }
 const delay=async(value)=>{
  await page.click('#replay summary')
  await page.fill('#delay',value)
  await page.click('#replay summary')
 }
 await page.goto(url)
 for(const [width,height] of [[1024,640],[1280,720],[1920,1080],[2560,1440],[1360,820]]){
 await page.setViewportSize({width,height});await page.waitForTimeout(350)
 await page.screenshot({path:width+'.png',fullPage:true})
 assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight&&document.querySelector('#view').clientHeight>160))
 console.log(width,await page.innerText('#step'))
 }
 await page.keyboard.press('Alt+1')
 assert(!await page.isVisible('#sidebar'))
 await page.keyboard.press('Alt+1')
 assert.equal(await page.locator('#seek').count(),0)
 assert.equal(await page.locator('#lights div').count(),1)
 await page.keyboard.press('ArrowRight')
 assert.match(await page.innerText('#step'),/^1 /)
 await page.keyboard.press('ArrowLeft')
 for(const [selector,x,y] of [['#gripSide',-80,0],['#gripOutput',0,-40]]){
  const r=await page.locator(selector).boundingBox()
  const cx=r.x+r.width/2,cy=r.y+r.height/2
  await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+x,cy+y,{steps:6});await page.mouse.up()
  const t=await page.locator(selector).boundingBox()
  assert(Math.abs(t.x-r.x-x)<4&&Math.abs(t.y-r.y-y)<4,selector)
  await page.locator(selector).dblclick()
 }
 await menu('larger')
 await page.reload()
 assert.equal(await page.textContent('#fontLabel'),'17 px')
 await menu('smaller')
 await page.click('#tools summary')
 await page.click('#next')
 assert.match(await page.innerText('#step'),/^1 /)
 assert.match(await page.innerText('#step'),/^1 /)
 await page.selectOption('#mode','cpp')
 assert.equal(await page.innerText('#lang'),'C++')
 await page.selectOption('#mode','')
 assert.equal(await page.innerText('#lang'),'Python')
 await delay('0.05')
 await menu('examples');await page.locator('#content button').nth(10).click()
 await page.click('#run')
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='运行出错')
 assert.match(await page.innerText('#analysis'),/sorted/)
 assert.match(await page.innerText('#analysis'),/第 11 行/)
 await page.click('#analysis button:first-child')
 assert.match(await page.textContent('#pos'),/7/)
 assert.match(await page.innerText('#vars'),/scores/)
 await page.click('#analysis button:nth-child(2)')
 assert.match(await page.textContent('#pos'),/11/)
 await page.click('#analysis button:last-child')
 assert.match(await page.textContent('#pos'),/3/)
 const bad=await page.inputValue('#code')
 await page.fill('#code',bad.replace('scores.sort(reverse=True)','sorted(scores, reverse=True)'))
 await page.click('#run')
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='运行成功')
 assert.match(await page.innerText('#logs'),/最终得分 100/)
 assert.equal(await page.locator('.record.write:has-text("best")').count(),0)
 await page.click('#prev')
 await page.waitForTimeout(360)
 assert.equal(await page.locator('.record.write:has-text("best")').count(),1)
 await page.click('#vars .record:has-text("best") .identifier');await page.waitForTimeout(350)
 assert.match(await page.innerText('#stage'),/L11  95|L11 95/)
 await page.fill('#code',Array.from({length:30},(_,i)=>'n'+i+' = '+i).join('\n')+'\nprint(n0+n29)')
 await page.click('#run')
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='运行成功')
 assert.equal(await page.locator('.record:visible').count(),30)
 await page.fill('#code','')
 await page.click('#focusView')
 for(let n=0;n<10;n++){
 await menu('examples');await page.locator('#content button').nth(n).click()
 await page.click('#run')
 await page.waitForFunction(()=>/成功|出错/.test(document.getElementById('status').textContent),null,{timeout:24000})
 console.log(n,await page.innerText('#output'),await page.innerText('#step'))
 assert((await page.innerText('#notice')).includes(n===3?'下标':'成功'))
 if(n===6){
  await menu('reset','replay');await page.click('#next');await page.click('#next');await page.click('#next')
  await page.waitForTimeout(400)
  await page.screenshot({path:'dictionary.png',fullPage:true})
  assert.match(await page.innerText('#stage'),/19/)
 }
 if(n===7){
  await page.reload();await delay('0.05')
  await menu('examples');await page.locator('#content button').nth(7).click();await page.click('#run')
  await page.waitForFunction(()=>document.getElementById('status').textContent==='运行成功')
  assert.match(await page.innerText('#output'),/访问次数 2/)
  await menu('files')
  await page.screenshot({path:'project.png',fullPage:true})
  assert.match(await page.inputValue('#bodytext'),/visits.*2/)
  await page.click('#closeFiles')
 }
 }
 assert.equal(errors.length,0)
 assert.equal(await page.textContent('#nf'),'3')
 await menu('examples');await page.locator('#content button').first().click()
 await page.locator('#gutter div').nth(5).click()
 await page.click('#run')
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='已暂停')
 assert.match(await page.textContent('#pos'),/6/)
 await page.click('#allView'); await page.locator('.record').filter({hasText:/^steps/}).locator('.identifier').click()
 await page.waitForTimeout(350);assert.match(await page.innerText('#stage'),/写入历史/);await page.click('#focusView')
 await page.click('#play')
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='已暂停')
 await page.waitForFunction(()=>$('step').textContent==='9 步'&&!timer)
 await page.click('#halt');await page.waitForFunction(()=>!live)
 await menu('files');await page.click('#create')
 await page.fill('#pathname','data/demo.json');await page.fill('#bodytext','{"ok":true}')
 await page.click('#format');await page.click('#save')
 assert.equal(await page.textContent('#nf'),'4')
 await page.click('#closeFiles')
 await page.fill('#code','data = {"a":1,"b":2,"c":3,"d":4,"e":5,"f":6,"g":7,"h":8}\nprint(data)')
 await page.click('#run')
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='运行成功')
 assert(await page.locator('.pair').count()>=3)
 await page.waitForTimeout(400)
 await page.screenshot({path:'expanded.png',fullPage:true})
 assert.equal(errors.length,0)
 console.log('Breakpoints, pin and project editor OK')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.kill()}
})







// Integration test uses a temporary browser profile's private file system.
const {chromium}=require('playwright'),{spawn}=require('child_process'),assert=require('node:assert/strict')
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:4891}})
server.stderr.pipe(process.stderr)
server.stdout.once('data',async b=>{
 let browser
 try{
  browser=await chromium.launch({channel:'chrome',headless:true})
  const page=await browser.newPage()
  page.on('dialog',d=>d.accept())
  page.on('pageerror',e=>console.error(e))
  await page.goto(b.toString().match(/http:\S+/)[0])
  await page.evaluate(async()=>{
   const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('WalletProject',{create:true})
   const h=await dir.getFileHandle('price.txt',{create:true})
   const out=await h.createWritable()
   await out.write('80');await out.close()
   window.showDirectoryPicker=async()=>dir
   window.checkPrice=async()=>(await h.getFile()).text()
  })
  await page.click('#tools summary');await page.click('#chooseDir')
  await page.waitForFunction(()=>workspace.name()==='WalletProject')
  await page.fill('#code','from pathlib import Path\np = Path("price.txt")\nprice = int(p.read_text())\np.write_text(str(price + 20))\nprint(p.read_text())')
  await page.click('#run')
  await page.waitForFunction(()=>document.querySelector('#diff').textContent.includes('+ 100'))
  assert.match(await page.innerText('#diff'),/− 80/)
  assert.equal(await page.innerText('#folderTitle'),'WalletProject')
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='运行成功')
  assert.equal(await page.evaluate(()=>checkPrice()),'80')
  await page.click('#tools summary');await page.click('#publishDir')
  await page.waitForFunction(async()=>await checkPrice()==='100',null,{timeout:5000})
  console.log('Folder snapshots and explicit write-back passed')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.kill()}
})


const {run}=require('./engine'), samples=require('./examples')
const assert=require('node:assert/strict')
const output=r=>r.rows.map(x=>x.out||'').join('').trim()
async function test(){
 require('child_process').execFileSync('javac',['-encoding','UTF-8','Probe.java'])
 for(const [name,l,s] of samples){
  const r=await run(l,s)
  console.log(name,r.rows.length,r.error.slice(0,80))
  if(name.includes('定位')){assert.equal(r.line,3);assert.match(r.error,/IndexError/);continue}
  if(name.includes('第一名')){
   assert.equal(r.line,3);assert.equal(r.diagnosis.line,7)
   assert.deepEqual(r.diagnosis.via,[11])
   const fixed=await run(l,s.replace('scores.sort(reverse=True)','sorted(scores, reverse=True)'))
   assert.equal(fixed.error,'');assert.match(output(fixed),/最终得分 100/)
   continue
  }
  assert.equal(r.error,'')
  if(name.includes('实例'))assert(r.rows.some(x=>x.alias==='alice'&&x.vars.alice.includes('130')))
  if(name.includes('钱包与文件')){const io=r.rows.flatMap(x=>x.io||[]);assert.equal(io.length,3);assert.equal(JSON.parse(io[1][2]).cash,80);assert.equal(JSON.parse(io[1][3]).cash,100)}
  if(name.includes('线程'))assert.equal(new Set(r.rows.map(x=>x.thread).filter(Boolean)).size,name.includes('结算')?2:3)
  if(name.includes('斐波')){assert.equal(output(r).split(/\s+/).at(-1),'8');assert(r.rows.some(x=>x.out&&x.out.trim()==='1'))}
  if(name.includes('阶乘'))assert.equal(output(r),'120')
  if(name.includes('写入')){
   const expected=l==='java'?'[82, 95]':'82,95,78'
   assert(r.rows.some(x=>x.nativeFiles?.io.some(y=>y[3]===expected)))
   assert.equal(output(r),expected)
   assert.equal(Buffer.from(r.files[0].data,'base64').toString(),expected)
   assert.equal(r.files.length,1)
  }
  if(name.includes('逐行修改')){
   const edits=r.rows.flatMap(x=>x.io||[])
   assert.equal(edits.length,6)
   assert.equal(edits.at(-2)[3],'')
   assert.deepEqual(JSON.parse(edits.at(-1)[3]).scores,[82,95,100])
  }
  if(name.includes('JSON 配置')){
   assert.equal(r.files[0].name,'config.json')
   const again=await run(l,s,'',r.files)
   assert.equal(output(again),'访问次数 2')
   assert.deepEqual(again.changes,[['更新','config.json']])
   assert(again.rows.some(x=>x.io?.some(([op])=>op==='读取')))
  }
  if(name.includes('字典'))assert(r.rows.some(x=>x.shapes?.user?.items[1][1]==='19'))
 }
 await assert.rejects(run('python','pass','',[{name:'../x',data:''}]),/FILE_NAME/)
 const zero=await run('python','ratio = 0.6\nsize = int(ratio)\ncount = 42\nprint(count / size)')
 assert.equal(zero.diagnosis.line,2)
 assert.match(zero.diagnosis.trail,/0.6/)
 const same=await run('python','a=2\na=2\nb=0\nprint(a or b)')
 assert.deepEqual(same.rows[1].ops.write,['a'])
 assert(!same.rows[3].ops.read.includes('b'))
 const missing=await run('python','config = {"width":42}\nprint(config["height"])')
 assert.match(missing.diagnosis.problem,/height/)
 const db=await run('python','import sqlite3\nc=sqlite3.connect("db.sqlite")\nc.execute("create table t(x)")\nc.close()')
 assert.equal(db.files[0].name,'db.sqlite')
 const read=await run('python','import sqlite3\nprint(sqlite3.connect("db.sqlite").execute("select count(*) from t").fetchone()[0])','',db.files)
 assert.equal(output(read),'0')
 const j='public class Main {\npublic static void main(String[] args){\nint n=new java.util.Scanner(System.in).nextInt();\nSystem.out.println(12/n);\n}\n}'
 const c='#include <iostream>\nint main(){\nint n;\nstd::cin>>n;\nstd::cout<<12/n;\n}'
 for(const [l,s,line] of [['python','n=int(input())\nprint(12//n)',2],['java',j,4],['cpp',c,5]]){
  const result=await run(l,s,'3\n')
  assert.equal(output(result),'4',JSON.stringify(result))
  const fail=await run(l,s,'0\n')
  console.log(l,fail.error.slice(0,120),fail.line)
  assert(fail.error);assert.equal(fail.line,line)
 }
 for(const [l,s] of [['python','if True\n  print(1)'],['java',j.replace('12/n','unknown')],['cpp',c.replace('12/n','unknown')]]){
  const r=await run(l,s);assert(r.error);console.log(l,r.line,r.error.slice(0,100))
 }
 assert.match((await run('python','while True:\n  pass')).error,/LIMIT/)
 console.log('OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})



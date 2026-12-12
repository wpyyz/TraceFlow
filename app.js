
const $=id=>document.getElementById(id), code=$('code')
const icons={
 play:'M6 4L19 12 6 20Z',pause:'M6 4H10V20H6ZM14 4H18V20H14Z',next:'M5 5L15 12 5 19Z M19 5V19',prev:'M19 5L9 12 19 19Z M5 5V19',
 reset:'M3 11A9 9 0 1 1 5 18M3 5V11H9',speed:'M3 18A10 10 0 1 1 21 18ZM12 14L17 8',
 box:'M12 2L22 7V17L12 22 2 17V7ZM2 7L12 12 22 7M12 12V22',
 terminal:'M4 5L11 12 4 19M13 19H21',trash:'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
 copy:'M9 9H21V21H9ZM15 6V3H3V15H6',book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 help:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9A3 3 0 1 1 13 12Q12 12 12 14M12 17V17.1'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="'+(['play','pause','next','prev'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.i)))
const token=location.hash.slice(1)||sessionStorage.getItem('key')
if(token){sessionStorage.setItem('key',token);history.replaceState(null,'','/')}
let colors=['#3576df','#009c88','#d07716','#c63a88','#7253da','#748b26']
let red='#bf3741',green='#057858',muted='#69778b'
let ready=false,lang,frames=[],index=0,timer=null,busy=false,alias='',demo=false,threads=[],toastId
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>$('toast').hidden=true,2300)}
function detect(s){
 if(/#\s*include|std::|\b(cout|cin|nullptr|namespace|constexpr)\b|\bint\s+main\s*\(/.test(s))return 'cpp'
 if(/\b(System\.(out|in|err)|import java\.|String\[\]|public\s+class|static\s+void\s+main|Scanner|package\s+\w+)/.test(s))return 'java'
 if(/^\s*(def |from |print\s*\(|class .*:|for .+ in |if .+:|#)/m.test(s))return 'python'
 return /\b(int|void|double|float|char|bool)\s+\w+|;\s*$/.test(s)?'cpp':'python'
}
function highlight(name=''){
 alias=name
 const s=code.value
 $('paint').innerHTML=Prism.highlight(s,Prism.languages[lang],lang)
 if(name){
  const walker=document.createTreeWalker($('paint'),NodeFilter.SHOW_TEXT)
  while(walker.nextNode()){
   const n=walker.currentNode
   if(!n.parentElement.closest('.string,.comment'))n.data=n.data.replace(/\bself\b/g,()=>name)
  }
 }
}
let pinned='',breaks=new Set()
$('gutter').title='点击行号设置或取消回放断点'
$('gutter').onclick=e=>{
 const n=Number(e.target.textContent)
 if(!n||e.target===$('gutter'))return
 if(breaks.has(n))breaks.delete(n);else breaks.add(n)
 e.target.classList.toggle('marked',breaks.has(n))

}
function update(){
 lang=$('mode').value||detect(code.value)
 $('auto').hidden=!!$('mode').value
 $('lang').textContent={python:'Python',java:'Java',cpp:'C++'}[lang]
 $('file').innerHTML='<em>&lt;/&gt;</em>'+{python:'main.py',java:'Main.java',cpp:'main.cpp'}[lang]
 $('gutter').innerHTML=code.value.split('\n').map((_,i)=>'<div>'+(i+1)+'</div>').join('')
 for(const n of breaks)$('gutter').children[n-1]?.classList.add('marked')
 highlight();sync();position()
}
function position(){
 const a=code.value.slice(0,code.selectionStart).split('\n')
 $('pos').textContent='行 '+a.length+'，列 '+(a.at(-1).length+1)
}
function sync(){
 $('paint').style.transform='translate('+(-code.scrollLeft)+'px,'+(-code.scrollTop)+'px)'
 $('gutter').style.transform=$('lights').style.transform='translateY('+(-code.scrollTop)+'px)'
}
code.onscroll=sync
code.onkeyup=code.onclick=position
code.onfocus=()=>{if(timer)jump(index);if(alias)highlight()}
code.onkeydown=e=>{
 if(e.key==='Tab'){e.preventDefault();code.setRangeText('    ',code.selectionStart,code.selectionEnd,'end');code.oninput()}
}
function explain(error,compile){
 const types={int:'整数',str:'文本',float:'小数',list:'列表',dict:'字典',NoneType:'空值',tuple:'元组',bool:'布尔值'}
 const pair=error.match(/unsupported operand type\(s\) for (.+?): '(\w+)' and '(\w+)'/)
 if(pair)return '运算符 '+pair[1]+' 两边分别是'+(types[pair[2]]||pair[2])+'和'+(types[pair[3]]||pair[3])+'，不能直接运算。请先转换成兼容的类型。'
 const number=error.match(/invalid literal for int\(\) with base (\d+): (.*)/)
 if(number)return number[2]+' 不能转换为 '+number[1]+' 进制整数。请检查输入中是否有小数点或多余字符。'
 const bounds=error.match(/Index (-?\d+) out of bounds for length (\d+)/)
 if(bounds)return '访问了下标 '+bounds[1]+'，但数组长度是 '+bounds[2]+'。'+(+bounds[2]?'可用下标是 0 到 '+(bounds[2]-1)+'。':'空数组中没有元素。')
 const tests=[
 [/FILE_NAME|EEXIST|ENOTDIR/,'文件路径冲突或使用了保留名称，请打开「项目文件」检查文件名和目录。'],
 [/FILE_LIMIT/,'项目文件过大，请将文件数量控制在 64 以内，总大小限制为 2 MiB。'],
 [/JSONDecodeError/,'读取的内容不是有效的 JSON。请打开项目文件，检查双引号、逗号和括号。'],
 [/FileNotFound|NoSuchFileException/,'没有找到要读取的文件。请在项目文件里导入或新建文件，核对相对路径。'],
 [/PermissionError|AccessDenied/,'当前账户没有权限操作此路径，或文件已被其他程序占用。'],
 [/MISSING/,'电脑上找不到 '+error.split(' ')[1]+'，请检查运行环境和安装路径。'],
 [/TIMEOUT/,'运行超过 15 秒。检查循环条件是否会结束，或程序是否一直在等待输入。'],
 [/LIMIT/,'代码、执行步数或输出超出限制。请缩短代码并检查循环的退出条件。'],
 [/ZeroDivision|division by zero|\/ by zero|SIGFPE/,'除数可能为 0。请在除法或取余前检查除数的值。'],
 [/IndexError|IndexOutOfBounds|out_of_range/,'下标超出了可访问范围。长度为 n 的序列，最后一个元素的下标是 n − 1。'],
 [/KeyError/,'字典中找不到键 '+error.split(': ').slice(1).join(': ')+'。请先检查键是否存在。'],
 [/Indentation|TabError/,'缩进层级不一致。检查冒号后的代码块，统一使用空格缩进。'],
 [/NameError|cannot find symbol|not declared|UnboundLocal/,'变量或函数 '+(error.match(/['‘]([^'’]+)['’]|symbol:\s+\w+\s+(\w+)/)?.slice(1).find(Boolean)||'')+' 在此处还没有定义。请检查拼写、赋值顺序和作用域。'],
 [/AttributeError|NullPointer/,'当前对象没有可用的属性或方法。请检查它是否为空，以及成员名是否正确。'],
 [/EOFError|NoSuchElement|InputMismatch/,'没有读到符合要求的输入。请在「标准输入」中补充数据并重新运行。'],
 [/can only concatenate str/,'文本拼接中混入了其他类型。若要拼接，请先用 str() 转为文本。若要求和，请将数字文本转成数值。'],
 [/ValueError|NumberFormat|invalid_argument/,'传入的值不符合要求。请核对数值格式、取值范围和解包时的元素数量。'],
 [/TypeError|incompatible types|invalid operands|cannot convert|no match for/,'这一步使用的数据类型或参数不匹配。核对函数参数，并检查是否混用了文本与数字。'],
 [/Recursion|StackOverflow/,'函数调用层数过多。检查递归是否有能到达的结束条件。'],
 [/ModuleNotFound|ImportError|No such file/,'找不到引用的模块或文件。请检查名称以及电脑上的安装位置。'],
 [/SIGSEGV/,'程序访问了无效内存。检查指针是否有效，数组下标是否越界。'],
 [/SIGABRT/,'程序主动中止，可能是断言失败或有未处理的异常。'],
 [/expected ':'/,'这里需要冒号。请在条件、循环、函数或类声明的结尾补上 :。'],
 [/expected.*;|;.*expected/,'语句可能缺少分号，请检查本行和上一行的结尾。'],
 [/SyntaxError|expected|illegal start|unterminated/,'语法不完整。请检查本行和前一行的括号、引号及语句结尾。'],
 [/main method|Main method|undefined reference.*main/,'程序缺少运行入口，请补充 main 方法。']
 ]
 return tests.find(([r])=>r.test(error))?.[1]||(compile?'编译没有通过，请核对声明和语句结构。':'程序提前中止，暂时无法确定具体原因。请回看最后几步的变量和输入。')
}
function build(result,extend=false){
 const oldSlots=extend?new Map(slots):null
 if(extend){slots.clear();diagnosis=null}else clearAnalysis()
 let out='',last={},a=[]
 for(const x of result.rows){
  if(x.out!=null){out=(out+x.out).slice(-32000);continue}
  if(x.error)break
  if(!x.line)continue
  last=x;a.push({...x,out})
 }
 if(result.error){
  const thread=result.rows.find(x=>x.error)?.thread
  const origin=a.findLast(x=>!x.done&&x.line===result.line&&(!thread||thread===x.thread))||last
  if(result.diagnosis&&a.includes(origin))a.splice(a.indexOf(origin))
  a.push({...origin,done:false,line:result.line,error:result.diagnosis?.problem||explain(result.error,result.compile),out})
 }
 else if(a.length){a.at(-1).out=out}
 else a.push({line:1,out})
 frames=effects(a,result.changes);threads=[...new Set(a.map(x=>x.thread).filter(Boolean))]
 if(result.partial)frames.pop()
 prepareOverview(result.diagnosis);prepareFiles(result)
 if(oldSlots)for(const [key,prev] of oldSlots){
  const slot=slots.get(key)
  if(slot&&prev.row){slot.row=prev.row;prev.history=slot.history;slots.set(key,prev)}
  else prev.row?.remove()
 }
 if(watched)watched=slots.get(watched.key)
}
function pause(){clearTimeout(timer);timer=null;playIcon('play')}
function show(i){
 if(i===-1&&frames.length){previewStart();return}
 ready=false
 index=Math.max(0,Math.min(i,frames.length-1))
 const f=frames[index],done=!live&&f&&index===frames.length-1,err=f?.error
 const status=$('status')
 const nextStatus=live?(timer?'逐行运行':'已暂停'):busy?'正在执行…':err?'运行出错':done?'运行成功':timer?'正在回放':demo?'示例预览':f?'已暂停':'等待运行'
 if(!f||timer)status.textContent=nextStatus
 status.style.color=err?red:done?green:colors[0]
 $('step').textContent=(f?index+1:0)+(live?' 步':' / '+frames.length+' 步')
 for(const id of ['play','next','prev','reset'])$(id).disabled=!f||busy
 $('prev').disabled=$('reset').disabled=!index;$('next').disabled=!f||done
 const name=overviewMode?'':f?.alias||''
 if(alias!==name)highlight(name)
 const line=f?.line,lh=parseFloat(getComputedStyle(code).lineHeight)
 $('gutter').querySelector('.on')?.classList.remove('on')
 if(line){
  $('pos').textContent='第 '+line+' 行'
  $('gutter').children[line-1]?.classList.add('on')
 }
 moveLights(f,lh,()=>{
 status.textContent=nextStatus
 const old=rememberFocus()
 if(overviewMode)overview(f)
 else {
  $('count').textContent=''
  $('vars').replaceChildren()
  diagram(f,code.value.split('\n')[line-1]||'')
 }
 const newOutput=$('logs').textContent!==(f?.out||'')
 $('logs').textContent=f?.out||''
 present(f,old)
 if(newOutput&&timer&&!overviewMode)$('logs').animate([{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:180})
 $('notice').textContent=err?'第 '+line+' 行 · '+err:done?'✓ 恭喜，代码运行成功！':!f?.out&&!f?.documents?.length?(busy?'正在收集执行步骤…':'等待程序输出…'):''
 $('notice').style.color=err?red:done?green:muted
 if(done&&f?.changes?.length)$('notice').textContent+=' · '+f.changes.length+' 个文件变动'
 showAnalysis(err)
 $('output').scrollTop=$('output').scrollHeight
 sync()
 })
}
function invalidate(){clearPresentation();pause();resetLights();frames=[];threads=[];demo=false;clearAnalysis();show(0);update()}
code.oninput=()=>{breaks.clear();pinned='';invalidate()}
$('mode').onchange=$('input').oninput=invalidate
function previewStart(){
 index=-1;ready=true
 code.scrollTop=0
 clearPresentation();primeLight()
 clearHighlights()
 if(alias)highlight()
 $('gutter').querySelector('.on')?.classList.remove('on')
 $('gutter').firstChild?.classList.add('on')
 $('pos').textContent='第 1 行'
 $('step').textContent='共 '+frames.length+' 步'
 $('status').textContent=demo?'示例预览':'准备回放'
 $('status').style.color=colors[0]
 $('play').disabled=$('next').disabled=false
 $('reset').disabled=$('prev').disabled=true
 $('logs').textContent=''
 $('notice').textContent='等待程序输出…'
 $('notice').style.color=muted
 $('analysis').hidden=true
 $('vars').replaceChildren()
 $('count').textContent=''
 $('context').textContent=''
 $('stage').replaceChildren(elem('span','idle','等待首次赋值'))
 review=false;watched=null
}
function startReplay(){
 pause()
 demo=false
 code.blur()
 previewStart()
 playIcon('pause')
 timer=setTimeout(()=>play(true),Math.min(550,1000*Number($('delay').value)))
}
function play(fresh=false){
 demo=false;code.blur()
 let n=index<0||index===frames.length-1?0:index
 let first=true
 function tick(){
  if(n>=frames.length-1||((fresh||!first)&&breaks.has(frames[n].line)))pause()
  else{timer=setTimeout(tick,1000*(Number($('delay').value)||.4));playIcon('pause')}
  first=false
  show(n++)
 }
 tick()
}
$('delay').onchange=()=>{$('delay').value=Math.max(.05,Math.min(60,Number($('delay').value)||.4))}
$('play').onclick=()=>{if(timer){if(live)live.auto=false;pause();show(index)}else if(live)advance(true);else if(index===frames.length-1||ready)startReplay();else play()}
function jump(n){if(live)live.auto=false;pause();demo=false;show(n)}

$('prev').onclick=()=>jump(index-1);$('next').onclick=()=>live?advance(false):jump(index+1);$('reset').onclick=()=>jump(-1)
function tab(input){
 $('output').hidden=input;$('input').hidden=!input
 $('stdout').hidden=!input;$('consoleTitle').textContent=input?'标准输入':'控制台'
}
$('stdin').onclick=()=>{if(timer)jump(index);desk.classList.remove('focus');tab(true);$('input').focus()};$('stdout').onclick=()=>tab(false)
function lock(v){
 busy=v
 for(const id of ['run','examples','clear','mode','files','chooseDir','leaveDir','publishDir'])$(id).disabled=v
 code.readOnly=$('input').readOnly=v
}
$('run').onclick=async()=>{
 if(busy)return
 if(!code.value.trim())return toast('请先粘贴代码')
 lock(true);tab(false);invalidate()
 try{
  if(lang==='python'&&!/\b(threading|_thread|concurrent|multiprocessing)\b/.test(code.value))return await streamPython()
  const r=await fetch('/run',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({lang,code:code.value,input:$('input').value,files:workspace.all()})})
  if(!r.ok)throw Error(r.status===403?'请使用启动窗口中的新链接打开页面':'另一个程序正在运行，请稍后重试')
  const result=await r.json()
  bindFiles(result);workspace.apply(result);build(result);lock(false);index=0;startReplay()
 }catch(e){live=null;pause();$('halt').hidden=true;lock(false);show(0);toast(e.message.includes('fetch')?'连接中断，请检查电脑上的服务':e.message)}
}
async function copy(s){
 try{await navigator.clipboard.writeText(s)}catch{
  const t=document.createElement('textarea');document.body.append(t);t.value=s;t.select();const ok=document.execCommand('copy');t.remove();if(!ok)return toast('请手动选择并复制')
 }
 toast('已复制')
}
$('copy').onclick=()=>copy(code.value)
$('copyout').onclick=()=>copy($('input').hidden?$('logs').textContent:$('input').value)
function load(n){
 if(code.value&&!samples.some(s=>s[2]===code.value)&&!confirm('替换当前代码和标准输入？'))return
 code.value=samples[n]?.[2]||'';code.scrollTop=code.scrollLeft=0;$('mode').value='';$('input').value=''
 breaks.clear();pinned='';tab(false);invalidate();$('dialog').close()
}
$('clear').onclick=()=>load(-1)
$('examples').onclick=()=>{
 $('content').innerHTML='<h2>示例库</h2>'
 samples.forEach(([title],n)=>{const b=document.createElement('button');b.textContent=title;b.onclick=()=>load(n);$('content').append(b)})
 $('dialog').showModal()
}
$('help').onclick=()=>{
 $('content').innerHTML='<h2>如何使用 TraceFlow</h2><p>粘贴完整程序，检查右上角语言。需要输入时，先填写「标准输入」。按 Ctrl + Enter 运行。</p><p>单线程 Python 逐行执行，暂停后可回看，回到最新一步后继续执行。多线程、Java 和 C++ 先执行再回放。高亮当前行，同一调用内尽量展示本行执行后的变化。切换函数或线程时显示可用快照。绿色表示数值变化。</p><p>在编辑区按 Esc 退出编辑。空格播放或暂停，左右方向键单步，Home 回到开头。Alt + 1 切换右栏，拖动面板间的分隔线调整大小，双击复位。</p><p>点击行号设置回放断点，全览模式下点变量查看写入历史，聚焦模式下点击卡片固定变量。蓝色表示读取，紫色表示调用，绿色表示写入。全览保留离开作用域后的最后记录。点击控制台的赋值、传参、报错按钮回看相应步骤。文件内容随执行更新，拖动标题栏调整位置，点击内容展开。打开文件时左栏展开，读写时出现内容窗。聚焦区可展开或收起其余变量和集合项。点击变量值查看详情。默认项目保存在当前浏览器。所选文件夹先写入工作副本，刷新前可从工具菜单写回。回放不会撤销文件写入。</p><p>颜色区分线程，较淡的框表示该线程最近一次停留的位置。实例方法中尽量用对象名显示 self，点击编辑区恢复源码。</p><p>请只运行可信代码。程序拥有本机账户权限。连续执行限时 15 秒，逐行等待限时 5 分钟，Python 部分错误可追踪传参和赋值。Java 和 C++ 按调试停点比较磁盘内容，读取提示依据源码推断。</p>'
 $('dialog').showModal()
}



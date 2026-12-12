const desk=$('desk'),scene=$('scene'),side=$('sidebar')
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
let prefs={}
try{prefs=JSON.parse(localStorage.getItem('traceflow.desktop'))||{}}catch{}
function saveLayout(){try{localStorage.setItem('traceflow.desktop',JSON.stringify(prefs))}catch{}}
function layout(){
 const size=clamp(prefs.size||Math.round(clamp(innerWidth/86,15,19)),12,26)
 const height=document.querySelector('.editor').clientHeight
 const width=desk.clientWidth-2*parseFloat(getComputedStyle(desk).paddingLeft)-14
 const right=clamp((prefs.right||.34)*width,326,width-552)
 const output=clamp(height*(prefs.output||.34),128,height-205)
 desk.style.setProperty('--side',right+'px')
 desk.style.setProperty('--bottom',output+'px')
 desk.style.setProperty('--size',size+'px')
 desk.style.setProperty('--lh',Math.round(size*(innerHeight<800?1.47:1.6))+'px')
 $('fontLabel').textContent=size+' px'
 $('smaller').disabled=size===12
 $('larger').disabled=size===26
 $('layout').setAttribute('aria-pressed',String(desk.classList.contains('focus')))

}
function resize(){layout();show(index)}
function setSize(dx){
 prefs.size=clamp(parseInt($('fontLabel').textContent)+dx,12,26);resize();saveLayout()
}
$('smaller').onclick=()=>setSize(-1)
$('larger').onclick=()=>setSize(1)
$('layout').onclick=()=>{desk.classList.toggle('focus');resize()}
for(const [id,key] of [['gripSide','right'],['gripOutput','output']]){
 const grip=$(id)
 grip.ondblclick=()=>{

  delete prefs[key];saveLayout();resize()
 }
 grip.onpointerdown=e=>{
  if(e.button!==0)return
  e.preventDefault()
  const h=document.querySelector('.editor').clientHeight
  const base=key==='output'?document.querySelector('.console').offsetHeight:side.offsetWidth
  const w=document.querySelector('.editor').offsetWidth+side.offsetWidth
  grip.setPointerCapture(e.pointerId)
  grip.classList.add('drag')
  grip.onpointermove=ev=>{

   prefs[key]=key==='right'?clamp((base+e.clientX-ev.clientX)/w,.18,.64):clamp((base+e.clientY-ev.clientY)/h,.14,.8)
   layout()
   if(key!=='output')show(index)
  }
  grip.onlostpointercapture=()=>{
   grip.onpointermove=null;grip.classList.remove('drag')
   saveLayout();resize()
  }
 }
}
document.addEventListener('click',e=>{
 for(const menu of document.querySelectorAll('#tools[open],#replay[open]')){
  if(!menu.contains(e.target)||e.target.closest('button:not(#smaller,#larger)'))menu.open=false
 }
})
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.isComposing)return
 if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('run').click();return}
 if(e.key==='Escape')document.querySelectorAll('details').forEach(d=>d.open=false)
 if(e.altKey&&e.key==='1'){e.preventDefault();$('layout').click();return}
 if(e.key==='Escape'&&e.target===code){code.blur();return}
 if(e.target.matches('input,textarea,select,[contenteditable]')||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.key===' '&&e.target.closest('button.toggle'))return
 const command={ArrowRight:'next',ArrowLeft:'prev',Home:'reset',' ':'play'}[e.key]
 if(command&&frames.length){
  e.preventDefault()
  if(!e.repeat||command!=='play')$(command).click()
 }
})
$('run').title='运行代码 (Ctrl + Enter)'
$('play').title='播放或暂停 (空格)'
$('prev').title='上一步 (←)'
$('next').title='下一步 (→)'
$('reset').title='回到开头 (Home)'
window.onresize=resize
applyTheme(prefs.theme);layout();load(0);build(preview);demo=true;previewStart()

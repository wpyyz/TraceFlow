const v=require('vscode'),path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process')
exports.activate=context=>{
 context.subscriptions.push(v.commands.registerCommand('traceflow.open',async()=>{
  const editor=v.window.activeTextEditor,doc=editor?.document
  if(!doc||!['python','java','cpp'].includes(doc.languageId))return v.window.showWarningMessage('请打开 Python、Java 或 C++ 文件。')
  const code=editor.selection.isEmpty?doc.getText():doc.getText(editor.selection)
  if(!code.trim()||code.length>40000||code.split('\n').length>800)return v.window.showWarningMessage('请选择 800 行、4 万字符以内的代码。')
  let root=context.globalState.get('portable')
  const valid=dir=>dir&&['TraceFlow.exe','app/node.exe','app/server.js'].every(file=>fs.existsSync(path.join(dir,file)))
  if(!valid(root)){
   const choice=await v.window.showOpenDialog({title:'首次使用，请选择已解压的 TraceFlow.exe',filters:{TraceFlow:['exe']},canSelectMany:false})
   if(!choice)return
   root=path.dirname(choice[0].fsPath)
   if(!valid(root))return v.window.showErrorMessage('找不到完整的 TraceFlow 便携包，请先解压。')
   await context.globalState.update('portable',root)
  }
  const cwd=path.join(root,'app')
  const proc=spawn(path.join(cwd,'node.exe'),['server.js','--portable','--source','--open'],{cwd,detached:true,windowsHide:true,stdio:['pipe','ignore','ignore']})
  proc.on('error',e=>v.window.showErrorMessage(e.message))
  proc.stdin.on('error',()=>{})
  proc.stdin.end(JSON.stringify({name:path.basename(doc.fileName),code,lang:doc.languageId}))
  proc.unref()
 }))
}

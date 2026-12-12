using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
class TraceFlow {
 [STAThread] static void Main(){
  try{
   string folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"app");
   var cmd=new ProcessStartInfo(Path.Combine(folder,"node.exe"),"server.js --portable --open");
   cmd.WorkingDirectory=folder;
   cmd.UseShellExecute=false;
   cmd.CreateNoWindow=true;
   cmd.RedirectStandardError=true;
   using(var process=Process.Start(cmd)){
    string error=process.StandardError.ReadToEnd();
    process.WaitForExit();
    if(process.ExitCode!=0)MessageBox.Show(error,"TraceFlow");
   }
  }catch(Exception e){MessageBox.Show(e.Message,"TraceFlow");}
 }
}

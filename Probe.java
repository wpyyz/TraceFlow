
import com.sun.jdi.*;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;

public class Probe {
    static String q(String s) {
        StringBuilder b=new StringBuilder("\"");
        for(char c:s.toCharArray()){
            if(c<32 || c=='"' || c=='\\') b.append(String.format("\\u%04x",(int)c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
    static Value field(ObjectReference o,String key) {
        var f=o.referenceType().fieldByName(key);
        return f==null?null:o.getValue(f);
    }
    static String show(Value v,int depth) {
        if(v instanceof ObjectReference o && o.referenceType().name().matches("java.lang.(Integer|Long|Double|Byte|Float|Short|Boolean|Character)"))
            return String.valueOf(field(o,"value"));
        if(v instanceof ObjectReference o && !(o instanceof StringReference) && depth==0){
            List<String> a=new ArrayList<>();
            String type=o.referenceType().name();
            if(type.equals("java.util.ArrayList") && field(o,"elementData") instanceof ArrayReference data && field(o,"size") instanceof IntegerValue size){
                for(Value x:data.getValues(0,Math.min(10,Math.min(data.length(),size.value()))))a.add(show(x,1));
                return "["+String.join(", ",a)+(size.value()>10?", …":"")+"]";
            }
            if(type.equals("java.util.HashMap") || type.equals("java.util.LinkedHashMap")){
                if(field(o,"table") instanceof ArrayReference table){
                    for(Value slot:table.getValues(0,Math.min(128,table.length()))){
                        while(slot instanceof ObjectReference node && a.size()<8){
                            a.add(show(field(node,"key"),1)+" = "+show(field(node,"value"),1));
                            slot=field(node,"next");
                        }
                    }
                }
                if(field(o,"size") instanceof IntegerValue size && size.value()>a.size())a.add("…");
                return "{"+String.join(", ",a)+"}";
            }
            if(v instanceof ArrayReference r){
                for(Value x:r.getValues(0,Math.min(10,r.length())))a.add(show(x,1));
                return "["+String.join(", ",a)+(r.length()>10?", …":"")+"]";
            }
            for(Field f:o.referenceType().fields())
                if(!f.isStatic() && a.size()<6)a.add(f.name()+"="+show(o.getValue(f),1));
            return o.referenceType().name()+"{"+String.join(", ",a)+"}";
        }
        String s=String.valueOf(v);
        return s.substring(0,Math.min(150,s.length()));
    }
    public static void main(String[] args)throws Exception {
        var c=Bootstrap.virtualMachineManager().defaultConnector();
        var options=c.defaultArguments();
        options.get("main").setValue(args[0]);
        options.get("options").setValue("-cp . -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -Duser.language=en");
        var vm=c.launch(options);
        var proc=vm.process();
        Thread.startVirtualThread(()->{
            try(var out=proc.getOutputStream()){Files.copy(Path.of("input"),out);}catch(Exception ignored){}
        });
        var errors=Thread.startVirtualThread(()->{
            try{proc.getErrorStream().transferTo(System.err);}catch(Exception ignored){}
        });
        var mgr=vm.eventRequestManager();
        var prepare=mgr.createClassPrepareRequest();
        prepare.addSourceNameFilter(args[1]);
        prepare.enable();
        var control=new java.io.BufferedReader(new java.io.InputStreamReader(System.in));
        int count=0;
        try(var writer=new PrintWriter("events","UTF-8")){
            while(true){
                var set=vm.eventQueue().remove();
                for(Event event:set){
                    if(event instanceof ClassPrepareEvent p){
                        try{
                            for(Location l:p.referenceType().allLineLocations()){
                                var bp=mgr.createBreakpointRequest(l);
                                bp.enable();
                            }
                        }catch(AbsentInformationException ignored){}
                    }
                    if(event instanceof BreakpointEvent b){
                        var f=b.thread().frame(0);
                        var vars=new ArrayList<String>();
                        if(f.thisObject()!=null)vars.add("\"this\":"+q(show(f.thisObject(),0)));
                        try{
                            for(var v:f.visibleVariables())
                                vars.add(q(v.name())+":"+q(show(f.getValue(v),0)));
                        }catch(AbsentInformationException ignored){}
                        int n=proc.getInputStream().available();
                        if(n>0)writer.println("{\"out\":"+q(new String(proc.getInputStream().readNBytes(n),java.nio.charset.StandardCharsets.UTF_8))+"}");
                        writer.println("{\"line\":"+b.location().lineNumber()+",\"thread\":"+q(b.thread().name())+",\"fn\":"+q(b.location().method().name())+",\"vars\":{"+String.join(",",vars)+"}}");
                        writer.flush();
                        System.out.println("TRACEFLOW_STEP");
                        System.out.flush();
                        if(control.readLine()==null)return;
                        if(++count>=1500){writer.println("{\"error\":\"LIMIT\"}");return;}
                    }
                    if(event instanceof VMDeathEvent || event instanceof VMDisconnectEvent){
                        proc.getInputStream().transferTo(System.out);
                        int exit=proc.waitFor();
                        errors.join();
                        System.exit(exit);
                    }
                }
                set.resume();
            }
        }finally{if(proc.isAlive())proc.destroyForcibly();}
    }
}

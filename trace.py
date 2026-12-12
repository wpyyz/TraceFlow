import sys, threading, json, os, types, traceback, reprlib, ast, itertools

import insight, pathlib
path = 'main.py'
log = open('events','w',encoding='utf8',buffering=1)
lock = threading.RLock()
count = 0
def send(**event):
    global count
    with lock:
        count += 1
        if count > 2000 or log.tell()>24000000:
            log.write('{"error":"LIMIT"}\n')
            os._exit(1)
        log.write(json.dumps(event, ensure_ascii=True)+'\n')

class Output:
    def write(self,s):
        if s: send(out=s[:4096])
        return len(s)
    def flush(self): pass
    encoding='utf-8'
sys.stdout = Output()

def show(v, depth=0):
    if isinstance(v,pathlib.PurePath): return str(v)
    if isinstance(v,threading.Thread): return "线程 · "+v.name
    if type(v) in (int,float,str,bool,bytes,complex,type(None),range):
        return reprlib.repr(v)
    if depth < 2 and type(v) in (dict,list,set,tuple):
        a,b={dict:'{}',list:'[]',set:'{}',tuple:'()'}[type(v)]
        import itertools
        return a+', '.join(show(k,depth+1)+(': '+show(v[k],depth+1) if type(v)==dict else '') for k in itertools.islice(v,8))+(', …' if len(v)>8 else '')+b
    if depth < 1 and hasattr(v,'__dict__'):
        return type(v).__name__+show(vars(v),depth+1)
    return '<'+type(v).__name__+'>'

def structure(v):
    if isinstance(v,threading.Thread): return
    kind=type(v)
    if kind not in (dict,list,tuple,set,frozenset):
        if not hasattr(v,'__dict__') or not vars(v): return
        v=vars(v)
    if isinstance(v,dict):
        items=[[show(k,2)[:42],show(x,1)[:76]] for k,x in itertools.islice(v.items(),10)]
    else:
        items=[[str(i),show(x,1)[:76]] for i,x in enumerate(itertools.islice(v,12))]
    return dict(kind=kind.__name__,size=len(v),items=items)

base=os.getcwd()
import filewatch
live = '--live' in sys.argv
if live:
    control = sys.stdin
    sys.stdin = sys.__stdin__ = open('input',encoding='utf8')
    channel = sys.__stdout__
    sys.__stdout__ = sys.stdout
started=False

def trace(f,e,arg):
    global started,live
    if f.f_code.co_filename != path: return
    if e=='call':
        f.f_trace_opcodes=True
        insight.origins[id(f)]={}
    if e=='opcode':
        insight.observe(f)
        return trace
    if e == 'line' or e=='return':
        with lock: insight.flush(f,log)
        loc=f.f_locals
        alias=''
        if 'self' in loc:
            p=f.f_back
            while p and not alias:
                alias=next((k for k,v in list(p.f_locals.items()) if v is loc['self'] and k!='self'),'')
                if not alias: alias=bindings.get(p.f_lineno,'')
                p=p.f_back
            if not alias: alias=next((k for k,v in list(f.f_globals.items()) if v is loc['self']), '')
        vals,shapes,nodes,paths={},{},{},{}
        focus,scope=blocks.get(f.f_lineno,([], ''))
        names=list(dict.fromkeys(focus+list(loc)))
        for k in names:
            if k not in loc and k not in f.f_globals: continue
            v=loc.get(k,f.f_globals.get(k))
            if k.startswith('__') or isinstance(v,(types.ModuleType, type,types.FunctionType,types.BuiltinFunctionType)): continue
            try:
                label=alias if alias and k=='self' else k
                if isinstance(v,filewatch.io.IOBase):
                    name=filewatch.relative(v.name)
                    if name:
                        paths[label]=name
                        vals[label]=name
                        continue
                if isinstance(v,pathlib.PurePath): paths[label]=filewatch.relative(v)
                vals[label]=show(v)[:180]
                if type(v) in (dict,list,tuple,set,bytes,frozenset,str) or hasattr(v,'__dict__'):
                    nodes[label]=filewatch.detail(v,[512])
                if len(shapes)<64:
                    info=structure(v)
                    if info: shapes[label]=info
            except Exception: pass
        if e=='return' and arg is not None: vals['↩']=show(arg)[:160]
        with lock:
            depth=0
            parent=f.f_back
            while parent:
                if parent.f_code.co_filename==path:depth+=1
                parent=parent.f_back
            seq=insight.begin(f) if e=='line' else None
            send(seq=seq,globalRefs=[k for k in vals if k not in loc and k in f.f_globals],depth=depth,line=f.f_lineno,fn=f.f_code.co_name,thread=threading.current_thread().name,vars=vals,alias=alias,done=e=='return',shapes=shapes,focus=focus,scope=scope,nodes=nodes,paths=paths,**filewatch.capture(),frame=str(id(f)))
            if live and e=='line':
                if threading.active_count()>1: live=False
                elif started:
                    channel.write('STEP '+str(log.tell())+'\n')
                    channel.flush()
                    if not control.readline(): os._exit(1)
                started=True
    return trace

def fail(t,v,tb):
    lines=[x.lineno for x in traceback.extract_tb(tb) if x.filename==path]
    try: detail=insight.diagnose(v,tb)
    except Exception: detail=None
    send(error=t.__name__+': '+str(v),diagnosis=detail,line=getattr(v,'lineno',None) or (lines[-1] if lines else 1),thread=threading.current_thread().name)
threading.excepthook=lambda a:fail(a.exc_type,a.exc_value,a.exc_traceback)
try:
    src=open(path,encoding='utf8').read()
    tree=ast.parse(src,path)
    insight.initialize(tree,src)
    blocks={}
    for n in ast.walk(tree):
        if isinstance(n,(ast.For,ast.While,ast.With,ast.ClassDef,ast.FunctionDef,ast.AsyncFunctionDef)):
            names=list(dict.fromkeys(x.id for x in ast.walk(n) if isinstance(x,ast.Name)))[:40]
            for i in range(n.lineno,n.end_lineno+1):
                blocks[i]=(names,type(n).__name__.lower()+' · L'+str(n.lineno))
    bindings={n.lineno:n.targets[0].id for n in ast.walk(tree) if isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name) and isinstance(n.value,ast.Call)}
    sys.path.insert(0,base)
    sys.dont_write_bytecode=True
    main=types.ModuleType('__main__')
    main.__file__=os.path.join(base,path)
    sys.modules['__main__']=main
    sys.argv=[main.__file__]
    filewatch.install()
    threading.settrace(trace)
    sys._getframe().f_trace_opcodes=True
    sys.settrace(trace)
    exec(compile(tree,path,'exec'),main.__dict__)
except SystemExit as e:
    if e.code: fail(*sys.exc_info())
except BaseException:
    fail(*sys.exc_info())
finally:
    sys.settrace(None)
    sys.setprofile(None)

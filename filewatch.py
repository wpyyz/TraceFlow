"""Per-statement project snapshots. Keep real IO objects (including their context managers)."""
import os, builtins, io, sys, weakref, threading, itertools, math

root = os.getcwd()
canonical_root = os.path.realpath(root)
raw_open = builtins.open
streams = {}
observed = {}
pending = set()
local = threading.local()
ignored = {'events', 'input', 'output', 'main.py', '__pycache__'}

def listing():
    result = set()
    def visit(folder, prefix):
        try:
            with os.scandir(folder) as entries:
                for item in entries:
                    if len(result) >= 512: break
                    if item.is_symlink() or getattr(item, 'is_junction', lambda: False)(): continue
                    if item.name in ignored and not prefix: continue
                    name = prefix + item.name
                    if item.is_dir():
                        result.add(name+'/')
                        visit(item.path, name+'/')
                    elif item.is_file(): result.add(name)
        except OSError: pass
    visit(root, '')
    return result

def relative(path):
    if not isinstance(path, (str, bytes, os.PathLike)): return
    name = os.path.abspath(os.fsdecode(path))
    if name.startswith(root+os.sep):
        key = os.path.relpath(name, root).replace(os.sep,'/')
        if key.split('/')[0] not in ignored: return key

def snapshot(name):
    full = os.path.join(root,name)
    try:
        if not os.path.realpath(full).startswith(canonical_root+os.sep) or not os.path.isfile(full): return
        if os.stat(full).st_nlink != 1: return
        local.internal = True
        with raw_open(full,'rb') as file:
            data = file.read(131073)
            if b'\0' in data:
                return '二进制 · %d 字节\n%s' % (os.fstat(file.fileno()).st_size, data[:256].hex(' '))
            return data[:131072].decode('utf8','replace')+('\n… [仅预览前 128 KiB]' if len(data)>131072 else '')
    except (OSError,ValueError): return
    finally: local.internal = False

def audit(event,args):
    if event!='open' or getattr(local,'internal',False): return
    name = relative(args[0])
    if not name or len(observed)>=65 and name not in observed: return
    if name not in observed: observed[name] = snapshot(name)
    write = any(x in str(args[1]) for x in 'wax+') or args[2] & (os.O_WRONLY|os.O_RDWR)
    if write: pending.add(name)
    if not hasattr(local,'opened'): local.opened = {}
    local.opened[name] = '写入' if write else '读取'

def tracked(*args, **kwargs):
    f = raw_open(*args, **kwargs)
    name = relative(f.name)
    if name and name in observed: streams[id(f)] = (name,weakref.ref(f))
    return f

# Opening a handle and using it are distinct events, including inside json.load/dump.
operations = {**dict.fromkeys(('read','read1','readinto','readinto1','readline','readlines','peek','__next__'),'读取'),
              **dict.fromkeys(('write','writelines','truncate'),'写入')}

def track_call(frame,event,fn):
    if event != 'c_call' or not streams: return
    mode = operations.get(fn.__name__)
    if not mode: return
    target = getattr(fn,'__self__',None)
    entry = streams.get(id(target))
    if entry and entry[1]() is target:
        if not hasattr(local,'used'): local.used = {}
        local.used[entry[0]] = mode

def install():
    global directory
    directory = listing()
    sys.addaudithook(audit)
    builtins.open = io.open = tracked
    sys.setprofile(track_call)
    threading.setprofile(track_call)

def capture():
    global directory
    active, changes = [], []
    for key,(name,ref) in list(streams.items()):
        f = ref()
        try:
            if f is not None and not f.closed:
                active.append(name)
                if f.writable(): f.flush()
                continue
        except (OSError, ValueError): pass
        streams.pop(key,None)
    current = listing()
    tree = [['新增',n] for n in sorted(current-directory)] + [['删除',n] for n in sorted(directory-current)]
    directory = current
    opened = getattr(local,'opened',{})
    for name,old in list(observed.items()):
        if name not in pending and name not in opened: continue
        new = snapshot(name)
        if new is not None and (name in opened or old!=new):
            changes.append([opened.get(name,'写入'),name,old,new])
        observed[name] = new
    local.opened = {}
    used = getattr(local,'used',{})
    local.used = {}
    return dict(io=changes, handles=active, tree=tree, access=list(used.items()))

def detail(v, budget, depth=0):
    if budget[0]<=0 or depth>8: return '…'
    budget[0]-=1
    kind = type(v)
    if kind in (bool, type(None)): return v
    if kind is int: return v if abs(v)<2**53 else str(v)
    if kind is float: return v if math.isfinite(v) else str(v)
    if kind in (str,bytes): return str(v[:8192])+('…' if len(v)>8192 else '')
    if kind not in (dict,list,tuple,set,frozenset):
        if isinstance(v,(io.IOBase,threading.Thread)) or not hasattr(v,'__dict__'): return '<'+kind.__name__+'>'
        v=vars(v)
    mapping = type(v) is dict
    data = {} if mapping else []
    for k,x in (v.items() if mapping else enumerate(v)):
        if budget[0]<=0:
            if mapping: data['…']='已截断'
            else: data.append('…')
            break
        if mapping:
            label=k if type(k) is str else repr(k) if type(k) in (int,float,bool,tuple,type(None)) else type(k).__name__
            while label in data: label+=' '
            data[label]=detail(x,budget,depth+1)
        else: data.append(detail(x,budget,depth+1))
    return data

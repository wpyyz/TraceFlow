"""Collect executed variable operations and explain a failing expression without re-evaluating it."""
import ast
import dis
from functools import lru_cache

@lru_cache(None)
def instructions(code):
    return {x.offset:x for x in dis.get_instructions(code)}

def span(node):
    return node.lineno,node.end_lineno,node.col_offset,node.end_col_offset

def initialize(tree,source):
    global source_text,nodes,assignments
    source_text=source
    nodes={}
    assignments={}
    for n in ast.walk(tree):
        if isinstance(n,ast.expr): nodes[span(n)]=n
        if isinstance(n,(ast.Assign,ast.AnnAssign)):
            for t in (n.targets if isinstance(n,ast.Assign) else [n.target]):
                if isinstance(t,ast.Name): assignments[span(t)]=n.value

def expression(n):
    if not n:return ''
    return (ast.get_source_segment(source_text,n) or '')[:96]

def position(op):
    p=getattr(op,'positions',None)
    return tuple(p) if p else None

def get_value(frame,name):
    return frame.f_locals.get(name,frame.f_globals.get(name,missing))

missing=object()
current={}
origins={}
serial=0
def begin(frame):
    global serial
    serial+=1
    current[id(frame)]=dict(seq=serial,read={},write={},calls={})
    return serial

def observe(f):
    row=current.get(id(f))
    if row is None:return
    op=instructions(f.f_code).get(f.f_lasti)
    if not op:return
    tag=op.opname
    key=op.argval
    if tag.startswith(('LOAD_FAST','LOAD_NAME','LOAD_GLOBAL','LOAD_DEREF')) and isinstance(key,str):
        row['read'][key]=1
    elif tag.startswith(('STORE_FAST','STORE_NAME','STORE_GLOBAL','STORE_DEREF')) and isinstance(key,str):
        row['write'][key]=1
        value=assignments.get(position(op))
        origins.setdefault(id(f),{})[key]=(row['seq'],f.f_lineno,value)
    elif tag in ('STORE_ATTR','STORE_SUBSCR'):
        n=nodes.get(position(op))
        while isinstance(n,(ast.Attribute,ast.Subscript)):n=n.value
        if isinstance(n,ast.Name):row['write'][n.id]=1
    elif tag in ('CALL','CALL_FUNCTION','CALL_METHOD','CALL_FUNCTION_EX','CALL_KW'):
        n=nodes.get(position(op))
        if isinstance(n,ast.Call):row['calls'][expression(n.func)]=1

def flush(f,stream):
    import json
    row=current.pop(id(f),None)
    if row:
        data={k:list(row[k]) for k in ('read','write','calls')}
        stream.write(json.dumps(dict(forStep=row['seq'],ops=data))+'\n')

def argument_source(f,key):
    outer=f.f_back
    if not outer or outer.f_code.co_filename!='main.py':return
    op=instructions(outer.f_code).get(outer.f_lasti)
    # CALL may be followed by inline caches.
    if not op:
        op=next((o for i,o in reversed(list(instructions(outer.f_code).items())) if i<=outer.f_lasti),None)
    call=nodes.get(position(op)) if op else None
    if not isinstance(call,ast.Call):return
    args=f.f_code.co_varnames[:f.f_code.co_argcount]
    if args and args[0] in ('self','cls') and isinstance(call.func,ast.Attribute):args=args[1:]
    source=next((kw.value for kw in call.keywords if kw.arg==key),None)
    if source is None and key in args and args.index(key)<len(call.args):source=call.args[args.index(key)]
    if isinstance(source,ast.Name) and get_value(outer,source.id) is get_value(f,key):
        return outer,source.id,call.lineno

def cause(f,key,problem,how):
    chain=[]
    via=[]
    for _ in range(8):
        found=origins.get(id(f),{}).get(key)
        if found:break
        binding=argument_source(f,key)
        if not binding:break
        f,src,line=binding
        via.insert(0,line)
        chain.insert(0,f'第 {line} 行将 {src} 传给 {key}。')
        key=src
    result=dict(problem=problem,fix=how,trail=''.join(chain),via=via)
    if not found:return result
    seq,line,value=found
    text=expression(value)
    result.update(seq=seq,line=line,variable=key)
    why=f'第 {line} 行给 {key} 赋值。'
    if isinstance(value,ast.Call) and isinstance(value.func,ast.Attribute) and isinstance(value.func.value,ast.Name):
        name=value.func.value.id
        method=value.func.attr
        obj=get_value(f,name)
        if get_value(f,key) is None and type(obj) is list and method in ('sort','reverse','append','extend','insert','remove','clear'):
            why=f'第 {line} 行的 {name}.{method}() 原地修改列表，返回 None，赋给了 {key}。'
            if method=='sort':
                options=[expression(x) for x in value.args+value.keywords]
                result['fix']='改成 '+key+' = sorted('+', '.join([name]+options)+')'
            else:result['fix']=f'单独执行 {text}，然后使用 {name}。'
    if isinstance(value,ast.Call) and isinstance(value.func,ast.Name) and value.func.id=='int' and len(value.args)==1 and isinstance(value.args[0],ast.Name):
        number=get_value(f,value.args[0].id)
        if type(number) is float and 0<abs(number)<1 and get_value(f,key)==0:
            why=f'第 {line} 行把 {number} 转为整数后，{key} 变成了 0。'
    result['trail']=why+result['trail']
    return result

def diagnose(exc,tb):
    site=None
    while tb:
        if tb.tb_frame.f_code.co_filename=='main.py':site=tb
        tb=tb.tb_next
    if not site:return
    f=site.tb_frame
    op=instructions(f.f_code).get(site.tb_lasti)
    n=nodes.get(position(op)) if op else None
    if not n:return
    if isinstance(n,ast.Subscript) and isinstance(n.value,ast.Name):
        key=n.value.id
        obj=get_value(f,key)
        idx=get_value(f,n.slice.id) if isinstance(n.slice,ast.Name) else getattr(n.slice,'value',missing)
        if obj is None:
            return cause(f,key,f'{key} 是 None，无法执行 {expression(n)}。','请检查返回值和赋值来源。')
        if isinstance(exc,IndexError) and type(obj) in (list,tuple,str) and type(idx) is int:
            length=len(obj)
            bounds=f'非负下标只能取 0 到 {length-1}。' if length else '空序列没有可用下标。'
            target=n.slice.id if isinstance(n.slice,ast.Name) else key
            return cause(f,target,f'{key} 长度为 {length}，下标 {idx} 越界。',bounds+'请检查循环边界。')
        if isinstance(exc,KeyError) and type(obj) is dict:
            return cause(f,key,f'{key} 中没有键 {str(exc)[:80]}。','核对键名，或用 get() 指定缺失时的默认值。')
    if isinstance(n,ast.BinOp):
        if isinstance(exc,ZeroDivisionError) and isinstance(n.right,ast.Name):
            key=n.right.id
            return cause(f,key,f'{expression(n)} 的除数 {key} 是 0。','检查除数的计算过程，并在运算前处理零值。')
        if isinstance(exc,TypeError):
            for item in (n.left,n.right):
                if isinstance(item,ast.Name) and get_value(f,item.id) is None:
                    return cause(f,item.id,f'{item.id} 是 None，无法参与 {expression(n)}。','检查赋值和函数返回值。')
    if isinstance(n,ast.Attribute) and isinstance(n.value,ast.Name) and get_value(f,n.value.id) is None:
        return cause(f,n.value.id,f'{n.value.id} 是 None，无法访问 {n.attr}。','检查对象创建和返回值。')


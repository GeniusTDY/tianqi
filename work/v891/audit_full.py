# -*- coding: utf-8 -*-
# 4只亚比技能全量静态审计脚本（结构/引用/参数/数据映射）
import json, re, sys, os
from collections import defaultdict, Counter

BASE = '/workspace/work/v891'
DATA = os.environ.get('DATA', os.path.join(BASE, 'data_896.json'))
root = json.load(open(DATA, encoding='utf-8'))
p = root['project']

# ---------- 基础索引 ----------
obj_name = {}
for i, d in enumerate(p[3]):
    try:
        if isinstance(d, list) and d and isinstance(d[0], str):
            obj_name[i] = d[0]
    except Exception:
        pass

shapes = defaultdict(list)
for L in p[5]:
    if not isinstance(L, list):
        continue
    for it in L[7] if len(L) > 7 and isinstance(L[7], list) else []:
        try:
            if isinstance(it, list) and len(it) > 5 and isinstance(it[1], int):
                data = it[5][4][0]
                if isinstance(data, list) and data:
                    rows = len(data)
                    cols = max([len(r) if isinstance(r, list) else 0 for r in data] + [0])
                    shapes[it[1]].append((rows, cols))
        except Exception:
            pass
for k in shapes:
    shapes[k] = sorted(set(shapes[k]))

events_by_sid = {}
dup_sids = []
all_ids = Counter()

def reg_id(x):
    if isinstance(x, int) and x > 10**12:
        all_ids[x] += 1

def collect_event_tree(ev, sheet):
    if not (isinstance(ev, list) and len(ev) >= 7 and ev[0] == 0 and isinstance(ev[4], int) and isinstance(ev[5], list) and isinstance(ev[6], list)):
        return
    sid = ev[4]
    if sid in events_by_sid:
        dup_sids.append(sid)
        return
    events_by_sid[sid] = (ev, sheet)
    reg_id(sid)
    for c in (ev[5] if isinstance(ev[5], list) else []):
        try:
            if isinstance(c, list) and len(c) > 7:
                reg_id(c[7])
        except Exception:
            pass
    # 条件/动作内部所有长整型id也登记用于查重（仅一层递归）
    def reg_walk(y):
        if isinstance(y, list):
            for v in y:
                if isinstance(v, int):
                    reg_id(v)
                elif isinstance(v, list):
                    reg_walk(v)
    reg_walk(ev[5]); reg_walk(ev[6])
    for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
        collect_event_tree(se, sheet)

for si, sh in enumerate(p[6]):
    if isinstance(sh, list) and len(sh) > 1 and isinstance(sh[1], list):
        for e in sh[1]:
            collect_event_tree(e, si)

dup_sids = [k for k, v in all_ids.items() if v > 1]

funcs = {}
def infer_func_name(ev):
    for c in ev[5]:
        try:
            if c[0] == 30 and c[1] == 32 and isinstance(c[9], list):
                return c[9][0][1][1]
        except Exception:
            pass
    return None
for sid, (ev, sheet) in events_by_sid.items():
    nm = infer_func_name(ev)
    if nm:
        funcs[nm] = ev

# 变量声明集合：全局 SetVar 目标
setvars = set()
all_var_reads = defaultdict(list)
custom_cond_vars = defaultdict(list)

def scan_setvars(x):
    if isinstance(x, list):
        try:
            if len(x) > 5 and x[0] == -1 and x[1] == 31 and isinstance(x[5], list):
                for it in x[5]:
                    if isinstance(it, list) and it and it[0] == 11 and isinstance(it[1], str):
                        setvars.add(it[1])
        except Exception:
            pass
        for v in x:
            if isinstance(v, list):
                scan_setvars(v)
for sid, (ev, sheet) in events_by_sid.items():
    scan_setvars(ev)
known_vars = set(setvars)

def scan_reads(x, sid):
    if isinstance(x, list):
        try:
            if len(x) == 2 and x[0] == 23 and isinstance(x[1], str):
                all_var_reads[x[1]].append(sid)
        except Exception:
            pass
        for v in x:
            if isinstance(v, list):
                scan_reads(v, sid)
for sid, (ev, sheet) in events_by_sid.items():
    scan_reads(ev, sid)

# 额外把 CompareCustom 的变量名也算读取: 结构 [[3,0],[11,name],[8,0],[1,[2,val]],...]
def scan_compare_custom(x):
    if isinstance(x, list):
        try:
            if len(x) > 9 and x[1] == 130 and isinstance(x[9], list):
                for it in x[9]:
                    if isinstance(it, list) and len(it) > 1 and it[0] == 11 and isinstance(it[1], str):
                        all_var_reads[it[1]].append('CC')
        except Exception:
            pass
        for v in x:
            if isinstance(v, list):
                scan_compare_custom(v)
for sid, (ev, sheet) in events_by_sid.items():
    scan_compare_custom(ev)

def oname(i):
    return obj_name.get(i, f'obj{i}')

issues = []
warns = []

def expr_literal(e):
    if isinstance(e, list) and len(e) >= 2:
        if e[0] in (0, 1) and isinstance(e[1], (int, float)):
            return e[1]
    return None

def check_at(e, where):
    if len(e) < 6:
        issues.append((where, 'At表达式长度不足', e))
        return
    obj = e[1]
    if not isinstance(obj, int) or obj not in obj_name:
        issues.append((where, 'At对象不存在', obj))
        return
    pars = e[5]
    if not isinstance(pars, list) or len(pars) < 2:
        issues.append((where, 'At参数错误', e))
        return
    xv = expr_literal(pars[0])
    yv = expr_literal(pars[1])
    sh = shapes.get(obj, [])
    if not sh:
        return
    maxr = max(r for r, c in sh)
    maxc = max(c for r, c in sh)
    if xv is not None and (xv < 0 or xv >= maxc):
        issues.append((where, f'At列越界 At({oname(obj)},{xv},{yv}) shape={sh}', e))
    if yv is not None and (yv < 0 or yv >= maxr):
        issues.append((where, f'At行越界 At({oname(obj)},{xv},{yv}) shape={sh}', e))

def walk_expr(e, where):
    if not isinstance(e, list):
        return
    if not e:
        return
    t = e[0]
    if isinstance(t, int):
        if t == 20 and len(e) > 2 and e[2] == 42:
            check_at(e, where)
        elif t == 23 and len(e) == 2 and isinstance(e[1], str):
            nm = e[1]
            if nm not in known_vars:
                issues.append((where, f'读取未声明变量: {nm}', e))
        if t == 20 and len(e) > 1:
            objs = e[1]
            if isinstance(objs, int) and objs not in obj_name:
                issues.append((where, f'对象不存在: {objs}', e))
    for v in e[1:]:
        if isinstance(v, list):
            walk_expr(v, where)

def check_cond(c, where):
    if not isinstance(c, list) or len(c) < 8:
        issues.append((where, '条件结构长度不足', c))
        return
    obj, ref = c[0], c[1]
    if isinstance(obj, int) and obj not in (-1, 30) and obj not in obj_name:
        issues.append((where, f'条件对象不存在: {obj}', c))
    if not isinstance(ref, int):
        issues.append((where, '条件ref非整数', c))
        return
    pars = c[9] if len(c) > 9 else None
    if ref == 41 and isinstance(pars, list) and len(pars) >= 3:
        for it in pars:
            if isinstance(it, list) and len(it) > 1:
                walk_expr(it[1], where)
    elif ref == 50 and isinstance(pars, list):
        for it in pars:
            if isinstance(it, list) and it and isinstance(it[0], int) and len(it) > 1:
                walk_expr(it[1], where)
    elif ref == 130 and isinstance(pars, list):
        for it in pars:
            if isinstance(it, list) and len(it) >= 2:
                if it[0] == 11:
                    if isinstance(it[1], str) and it[1] not in known_vars:
                        issues.append((where, f'CompareCustom读取未声明变量: {it[1]}', c))
                else:
                    walk_expr(it[1], where)
    elif ref in (33, 34) and isinstance(pars, list):
        walk_expr(pars, where)
    elif ref == 76 and isinstance(pars, list):
        for it in pars:
            if isinstance(it, list) and len(it) > 1:
                walk_expr(it[1], where)
    elif ref == 152 and isinstance(pars, list):
        for it in pars:
            if isinstance(it, list) and len(it) > 1 and isinstance(it[1], list):
                walk_expr(it[1], where)
    elif ref == 51 and isinstance(pars, list):
        walk_expr(pars, where)
    elif ref == 102 and isinstance(pars, list):
        for it in pars:
            if isinstance(it, list) and len(it) > 1:
                walk_expr(it[1], where)

def check_action(a, where):
    if not isinstance(a, list) or len(a) < 4:
        issues.append((where, '动作结构长度不足', a))
        return
    obj, ref = a[0], a[1]
    if isinstance(obj, int) and obj not in (-1, 30, 31) and obj not in obj_name:
        issues.append((where, f'动作对象不存在: {obj}', a))
    pars = a[5] if len(a) > 5 else None
    if ref == 78 and isinstance(pars, list) and len(pars) >= 3:
        xv = expr_literal(pars[0][1]) if isinstance(pars[0], list) and len(pars[0]) > 1 else None
        yv = expr_literal(pars[1][1]) if isinstance(pars[1], list) and len(pars[1]) > 1 else None
        sh = shapes.get(obj, [])
        if sh:
            maxr = max(r for r, c in sh)
            maxc = max(c for r, c in sh)
            if xv is not None and (xv < 0 or xv >= maxc):
                issues.append((where, f'SetXY列越界 {oname(obj)} x={xv} y={yv} shape={sh}', a))
            if yv is not None and (yv < 0 or yv >= maxr):
                issues.append((where, f'SetXY行越界 {oname(obj)} x={xv} y={yv} shape={sh}', a))
        for it in pars:
            if isinstance(it, list) and len(it) > 1:
                walk_expr(it[1], where)
    elif ref == 31 and isinstance(pars, list):
        for it in pars:
            if isinstance(it, list) and len(it) > 1 and it[0] != 11:
                walk_expr(it[1], where)
    elif obj == 30 and ref == 30 and isinstance(pars, list):
        try:
            fname = pars[0][1][1]
        except Exception:
            fname = None
        if fname not in funcs:
            issues.append((where, f'调用不存在的函数: {fname}', a))
        args = pars[1][1:] if len(pars) > 1 and isinstance(pars[1], list) else []
        for arg in args:
            if isinstance(arg, list) and len(arg) > 1:
                walk_expr(arg[1], where)
    else:
        if isinstance(pars, list):
            for it in pars:
                if isinstance(it, list) and len(it) > 1:
                    walk_expr(it[1], where)

CUSTOM_MIN = 1924000000000000
custom_events = {sid: ev for sid, (ev, sheet) in events_by_sid.items() if sid >= CUSTOM_MIN}

def walk_event_tree(ev):
    """递归遍历事件自身及子事件，校验条件/动作/子事件sid重复"""
    todo = [ev]
    seen = set()
    while todo:
        cur = todo.pop()
        if not isinstance(cur, list) or len(cur) < 5:
            continue
        sid = cur[4]
        if sid in seen:
            issues.append(('tree', '子事件重复引用同一sid', sid))
        seen.add(sid)
        for c in (cur[5] if isinstance(cur[5], list) else []):
            if isinstance(c, list):
                # 条件也有sid在c[7]
                check_cond(c, sid)
        for a in (cur[6] if isinstance(cur[6], list) else []):
            if isinstance(a, list):
                check_action(a, sid)
        for se in (cur[7] if len(cur) > 7 and isinstance(cur[7], list) else []):
            if isinstance(se, list):
                todo.append(se)

for sid, ev in custom_events.items():
    walk_event_tree(ev)

if dup_sids:
    issues.append(('global', '事件sid重复', Counter(dup_sids)))

# 全局变量读取检查：只统计自定义事件中的读取（其它由结构检查覆盖）
undef = {}
for nm, sids in all_var_reads.items():
    if nm not in known_vars:
        cs = [s for s in sids if isinstance(s, int) and s >= CUSTOM_MIN]
        if cs:
            undef[nm] = len(cs)

print('DATA', DATA)
print('events total', len(events_by_sid), 'funcs', len(funcs), 'custom events', len(custom_events))
print('issues', len(issues))
for it in issues[:80]:
    print(' ISSUE', it[0], it[1], str(it[2])[:200])
print('undefined vars read in custom events:', undef)

# 导出：所有自定义事件中的函数调用清单（供人工核对参数）
calls = []
def collect_calls(x, sid):
    if isinstance(x, list):
        try:
            if len(x) > 5 and x[0] == 30 and x[1] == 30 and isinstance(x[5], list):
                pars = x[5]
                fname = pars[0][1][1]
                args = pars[1][1:] if len(pars) > 1 and isinstance(pars[1], list) else []
                calls.append((sid, fname, args))
        except Exception:
            pass
        for v in x:
            if isinstance(v, list):
                collect_calls(v, sid)
for sid, ev in custom_events.items():
    collect_calls(ev, sid)
print('custom CALL count', len(calls))
from collections import Counter as C2
print('callee summary:')
for nm, cnt in C2(c[1] for c in calls).most_common():
    print('  ', nm, cnt)

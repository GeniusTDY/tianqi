# -*- coding: utf-8 -*-
# 可读事件导出工具：python3 show.py case 453 459 468 / sid ...
import json, re, sys, os
root = json.load(open(os.environ.get('DATA', '/workspace/work/v891/data_892.json'), encoding='utf-8'))
p = root['project']
s = open('/workspace/work/v891/audit890/assets/www/refTable.js').read()
items = re.findall(r'drama\.(?:plugins_|behaviors\.|system_object\.prototype\.)[\w\.]+', s)
names = [re.sub(r'^drama\.|\.prototype', '', x) for x in items]
def rn(r):
    try: return names[r]
    except: return f'ref{r}'
def oname(i):
    if i == -1: return 'SYS'
    try: return p[3][i][0]
    except: return str(i)
OP = {0: '=', 1: '!=', 2: '<', 3: '<=', 4: '>', 5: '>='}
def ex(e):
    if not isinstance(e, list): return repr(e)
    if not e: return '[]'
    t = e[0]
    if t in (0, 1): return str(e[1])
    if t == 2: return repr(e[1])
    if t == 3: return f"(-{ex(e[1])})"
    if t == 4: return f"({ex(e[1])}+{ex(e[2])})"
    if t == 5: return f"({ex(e[1])}-{ex(e[2])})"
    if t == 6: return f"({ex(e[1])}*{ex(e[2])})"
    if t == 7: return f"({ex(e[1])}/{ex(e[2])})"
    if t == 8: return f"({ex(e[1])}%{ex(e[2])})" if len(e) > 2 else f"mod({e})"
    if t == 9: return f"({ex(e[1])}^{ex(e[2])})"
    if t == 10: return f"{ex(e[1])}+{ex(e[2])}" if len(e) > 2 else f"cat({e})"
    if t == 11: return f"({ex(e[1])}or{ex(e[2])})"
    if t == 12: return f"({ex(e[1])}=={ex(e[2])})"
    if t == 13: return f"({ex(e[1])}!={ex(e[2])})"
    if t == 14: return f"({ex(e[1])}<{ex(e[2])})"
    if t == 15: return f"not({ex(e[1])})"
    if t == 16: return f"({ex(e[1])}>{ex(e[2])})"
    if t == 17: return f"({ex(e[1])}>={ex(e[2])})"
    if t == 18: return f"(if {ex(e[1])} then {ex(e[2])} else {ex(e[3])})"
    if t == 23: return f"var[{e[1]}]"
    if t == 19:
        if e[1] == 99: return f"loopidx[{e[2][0][1][1] if isinstance(e[2][0][1], list) else e[2]}]"
        if e[1] == 96: return f"floor({ex(e[2][0])})"
        if e[1] == 66: return f"rand({ex(e[2][0])},{ex(e[2][1])})"
        if e[1] == 112: return f"max({ex(e[2][0])},{ex(e[2][1])})"
        if e[1] == 150: return f"min({ex(e[2][0])},{ex(e[2][1])})"
        if len(e) > 2: return f"E19.{e[1]}({json.dumps(e[2], ensure_ascii=False)[:60]})"
        return f"E19.{e[1]}()"
    if t == 20:
        obj = e[1]; code = e[2]
        if code == 42:
            a = e[5]; return f"At({oname(obj)},{ex(a[0])},{ex(a[1])})"
        if code == 93: return f"Height({oname(obj)})"
        if code == 77: return f"CurY({oname(obj)})"
        if code == 104: return f"CurX({oname(obj)})"
        if code == 185: return f"CurValue({oname(obj)})"
        if code == 186: return f"Width({oname(obj)})"
        return f"{oname(obj)}.{rn(code)}({json.dumps(e[5], ensure_ascii=False)[:60] if len(e) > 5 else ''})"
    return f"E{json.dumps(e, ensure_ascii=False)[:100]}"
def co(c):
    if not isinstance(c, list) or len(c) < 9: return json.dumps(c, ensure_ascii=False)[:100]
    obj, ref = c[0], c[1]; pars = c[9] if len(c) > 9 else None
    inv = 'NOT ' if c[5] else ''
    if ref == 41 and len(pars) >= 3 and pars[1][0] == 8:
        return f"{inv}Compare({ex(pars[0][1])} {OP.get(pars[1][1], pars[1][1])} {ex(pars[2][1])})"
    if ref == 50:
        return f"{inv}XY({oname(obj)}, {ex(pars[0][1])}, {ex(pars[1][1])} {OP.get(pars[2][1], pars[2][1])} {ex(pars[3][1])})"
    if ref == 75: return f"{inv}ArrForEach({oname(obj)} {json.dumps(pars, ensure_ascii=False)})"
    if ref == 76: return f"{inv}CompareCurrent({oname(obj)} {json.dumps(pars, ensure_ascii=False)})"
    if ref == 97: return f"{inv}For({json.dumps(pars, ensure_ascii=False)[:100]})"
    if ref == 100: return f"{inv}Case({json.dumps(pars, ensure_ascii=False)})"
    if ref == 51: return f"{inv}Switch({json.dumps(pars, ensure_ascii=False)[:80]})"
    if ref == 32: return f"FUNC {json.dumps(pars, ensure_ascii=False)}"
    if ref == 130: return f"{inv}CompareCustom({json.dumps(pars, ensure_ascii=False)[:110]})"
    if ref == 152: return f"{inv}Chance({json.dumps(pars, ensure_ascii=False)})"
    if ref == 49: return "Else"
    if ref == 102: return f"{inv}Contains({oname(obj)}, {json.dumps(pars, ensure_ascii=False)})"
    return f"{inv}COND({oname(obj)}.{rn(ref)} {json.dumps(pars, ensure_ascii=False)[:90]})"
def ac(a):
    if not isinstance(a, list) or len(a) < 4: return json.dumps(a, ensure_ascii=False)[:100]
    obj, ref = a[0], a[1]; pars = a[5] if len(a) > 5 else None
    if ref == 78:
        return f"SetXY({oname(obj)},x={ex(pars[0][1])},y={ex(pars[1][1])},v={ex(pars[2][1])})"
    if ref == 31:
        nm = val = None
        for it in pars:
            if it[0] == 11: nm = it[1]
            if it[0] == 7: val = ex(it[1])
        return f"SetVar({nm}={val})"
    if obj == 30 and ref == 30:
        nm = pars[0][1][1]
        args = [ex(x[1]) for x in pars[1][1:]] if isinstance(pars[1], list) else []
        return f"CALL {nm}(" + ','.join(args) + ")"
    if ref == 118: return f"CreateNamed({json.dumps(pars, ensure_ascii=False)[:200]})"
    if ref == 44: return f"SetText({oname(obj)},{ex(pars[0][1]) if isinstance(pars, list) and pars and isinstance(pars[0], list) and len(pars[0]) > 1 else pars})"
    if ref == 55: return "Break"
    if ref == 25: return f"WAIT({json.dumps(pars, ensure_ascii=False)[:60]})"
    return f"ACT({oname(obj)}.{rn(ref)} {json.dumps(pars, ensure_ascii=False)[:160]})"
def dump(ev, ind=0, maxd=12):
    if ind > maxd or not (isinstance(ev, list) and len(ev) >= 5): return
    pre = '  ' * ind
    print(f"{pre}EV {ev[4]}")
    for c in (ev[5] if isinstance(ev[5], list) else []): print(f"{pre}  C {co(c)}")
    for a in (ev[6] if isinstance(ev[6], list) else []): print(f"{pre}  A {ac(a)}")
    for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
        if isinstance(se, list): dump(se, ind + 1, maxd)
def find(sid):
    for si, sh in enumerate(p[6]):
        if isinstance(sh, list) and len(sh) > 1 and isinstance(sh[1], list):
            for e in sh[1]:
                def w(ev):
                    if isinstance(ev, list) and len(ev) >= 5:
                        if ev[4] == sid: return ev
                        for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
                            r = w(se)
                            if r: return r
                    return None
                r = w(e)
                if r: return r
    return None
if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'case':
        sw = find(1790341283913452)
        child = sw[7]
        for idx in map(int, sys.argv[2:]):
            print(f'\n#################### CASE {idx}')
            dump(child[idx], 0, 10)
    elif mode == 'sid':
        for sid in map(int, sys.argv[2:]):
            print(f'\n#################### SID {sid}')
            ev = find(sid)
            if ev: dump(ev, 0, 12)

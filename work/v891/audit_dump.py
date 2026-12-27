# -*- coding: utf-8 -*-
import json,sys
root=json.load(open('/workspace/work/v891/data_891.json',encoding='utf-8'))
p=root['project']
OP={0:'=',1:'!=',2:'<',3:'<=',4:'>',5:'>=',8:'op8'}
FN={0:'+',1:'-',2:'*',3:'/',4:'+?',5:'-?',6:'*',7:'/'}
def ex(e):
    if not isinstance(e,list): return repr(e)
    t=e[0]
    if t==0: return str(e[1])
    if t==1: return repr(e[1])
    if t==2: return repr(e[1])
    if t==3: return 'bool:'+str(e[1])
    if t==4: return f"({ex(e[1])} + {ex(e[2])})"
    if t==5: return f"({ex(e[1])} - {ex(e[2])})"
    if t==6: return f"({ex(e[1])} * {ex(e[2])})"
    if t==7: return f"floor({ex(e[1])} / {ex(e[2])})" if len(e)>2 and e[2]==[0,4] else f"({ex(e[1])} / {ex(e[2])})"
    if t==8: return f"op{ex(e[1])}"
    if t==10: return f"concat({ex(e[1])},{ex(e[2])})"
    if t==11: return f"({ex(e[1])} or {ex(e[2])})"
    if t==12: return f"({ex(e[1])} == {ex(e[2])})"
    if t==15: return f"not({ex(e[1])})"
    if t==16: return f"({ex(e[1])} & {ex(e[2])})"
    if t==17: return f"max({ex(e[1])},{ex(e[2])})"
    if t==18: return f"if {ex(e[1])} then {ex(e[2])} else {ex(e[3])}"
    if t==23: return f"var[{e[1]}]"
    if t==19:
        if e[1]==99: return f"loopidx[{e[2][0][1]}]"
        if e[1]==96: return f"floor({ex(e[2][0])})"
        if e[1]==66: return f"rand({ex(e[2][0])},{ex(e[2][1])})"
        if e[1]==144: return f"replace({ex(e[2][0])}, {ex(e[2][1])}, {ex(e[2][2])})"
        if e[1]==84: return f"fmt({ex(e[2][0])})"
        if e[1]==112: return f"min({ex(e[2][0])},{ex(e[2][1])})"
        if e[1]==150: return f"maxcap({ex(e[2][0])},{ex(e[2][1])})"
        return f"expr19_{e[1]}({json.dumps(e[2],ensure_ascii=False)})"
    if t==20:
        obj=e[1]
        if e[2]==42:
            args=e[5]
            return f"At({obj}, {ex(args[0])}, {ex(args[1])})"
        if e[2]==93: return f"Height({obj})"
        if e[2]==77: return f"LastRow({obj})"
        if e[2]==104: return f"Width({obj})"
        if e[2]==101: return f"Index({obj},{json.dumps(e[5],ensure_ascii=False)})"
        if e[2]==146: return f"ObjProp({obj},146)"
        if e[2]==157: return f"ObjProp({obj},157)"
        if e[2]==119: return f"ObjProp({obj},119,{json.dumps(e[5],ensure_ascii=False)})"
        if obj==30 and e[2]==52:
            n=e[5][0][1]
            return f"p{n}"
        return f"ArrOp({obj},{e[2]},{json.dumps(e[5],ensure_ascii=False)})"
    return f"E{json.dumps(e,ensure_ascii=False)}"

def ac(a):
    if not isinstance(a,list) or len(a)<4: return json.dumps(a,ensure_ascii=False)
    obj,ref=a[0],a[1]
    sid=a[3]
    pars=a[5] if len(a)>5 else None
    if ref==78: # SetXY
        p0=pars
        return f"SetXY({obj}, x={ex(p0[0][1])}, y={ex(p0[1][1])}, v={ex(p0[2][1])})"
    if obj==-1 and ref==31:
        name=None; val=None
        for it in pars:
            if it[0]==11: name=it[1]
            if it[0]==7: val=ex(it[1])
        return f"SetVar({name} = {val})"
    if obj==30 and ref==30:
        nm=pars[0][1][1]
        args=[ex(x[1]) for x in pars[1][1:]]
        return f"CALL {nm}(" + ', '.join(args) + ")"
    if ref==25:
        return f"WAIT({json.dumps(pars,ensure_ascii=False)})"
    if ref==118:
        return f"CreateNamed({json.dumps(pars,ensure_ascii=False)})"
    if ref==149:
        return f"ShowText({ex(pars[0][1]) if isinstance(pars[0],list) and len(pars[0])>1 else json.dumps(pars,ensure_ascii=False)})"
    if ref==74: return f"ObjOp74({pars})"
    if ref==44: return f"ObjOp44({json.dumps(pars,ensure_ascii=False)})"
    if ref==55: return f"ObjOp55({pars})"
    return f"ACT({obj}.{ref} {json.dumps(pars,ensure_ascii=False)})"

def co(c):
    if not isinstance(c,list) or len(c)<8: return json.dumps(c,ensure_ascii=False)
    obj,ref=c[0],c[1]
    pars=c[9] if len(c)>9 else None
    if ref==41:
        p0=pars
        if len(p0)>=3 and p0[1][0]==8:
            return f"Compare({ex(p0[0][1])} {OP.get(p0[1][1],p0[1][1])} {ex(p0[2][1])})"
        return f"Cmp41({json.dumps(pars,ensure_ascii=False)})"
    if ref==50:
        p0=pars
        return f"XY({obj}, {ex(p0[0][1])}, {ex(p0[1][1])} {OP.get(p0[2][1],p0[2][1])} {ex(p0[3][1])})"
    if ref==102:
        return f"Contains({obj}, {ex(pars[0][1])})"
    if ref==130:
        return f"CompareCustom({json.dumps(pars,ensure_ascii=False)})"
    if ref==152:
        return f"Chance({ex(pars[0][1])}%)"
    if ref==97:
        return f"For({pars[0][1][1]}, {pars[1][1][1]}..{pars[2][1][1]})"
    if ref==75: return f"ArrForEach({obj} menu={pars})"
    if ref==100: return f"Case({pars[0][1][1]})"
    if ref==51: return f"Switch({json.dumps(pars,ensure_ascii=False)[:200]})"
    if ref==32: return f"FUNC {pars[0][1][1]}"
    if ref==160: return f"ObjEvent({obj}.160)"
    if ref==49: return "Else"
    if ref==55: return "EndBranch?"
    if ref==80: return f"CaseCmp({pars})"
    if ref==33: return f"SwitchCase?..."
    if ref==76: return f"ArrForEachIdx({obj})"
    return f"COND({obj}.{ref} {json.dumps(pars,ensure_ascii=False)[:200]})"

def dump(ev,ind=0):
    if not(isinstance(ev,list) and len(ev)>=5): return
    pre='  '*ind
    print(f"{pre}EV sid={ev[4]}")
    for c in (ev[5] if isinstance(ev[5],list) else []):
        print(f"{pre}  C {co(c)}")
    for a in (ev[6] if isinstance(ev[6],list) else []):
        print(f"{pre}  A {ac(a)}")
    for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
        dump(se,ind+1)

def casename(ev):
    for c in ev[5]:
        if isinstance(c,list) and c[0]==33 and c[1]==100: return c[9][0][1][1]
    return None

if __name__=='__main__':
    names=sys.argv[1:]
    sw=p[6][73][1][0][7][0][7][6]
    for nm in names:
        ev=[e for e in sw[7] if casename(e)==nm or nm in (casename(e) or '').split(',')]
        if not ev:
            print('NO CASE',nm); continue
        for e in ev:
            print('######## CASE',casename(e))
            dump(e)

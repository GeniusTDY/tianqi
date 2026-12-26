from insp import *
def cases():
    sw=find_sid(1790341283913452)[0][1]
    return sw
def find_case(name):
    sw=cases()
    out=[]
    for s in sw[7]:
        if len(s) not in (7,8): continue
        if s[5] and s[5][0][0]==33 and s[5][0][1]==100:
            nm=s[5][0][-1][0][1][1]
            if name==nm or (',' in nm and name in nm.split(',')):
                out.append(s)
    return out

def show_json(obj, maxlen=20000):
    s=json.dumps(obj,ensure_ascii=False)
    print(s[:maxlen])

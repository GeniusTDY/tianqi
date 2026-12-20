import json,sys,time,os
seq=int(open('/tmp/seq').read()) if os.path.exists('/tmp/seq') else 1
seq+=1; open('/tmp/seq','w').write(str(seq))
expr=sys.argv[1]
if expr.startswith('@'):
    expr=open(expr[1:],encoding='utf-8').read()
shot=sys.argv[2] if len(sys.argv)>2 else None
cmd={'seq':seq,'expr':expr}
if shot: cmd['shot']=shot
json.dump(cmd,open('/tmp/cmd.json','w'))
for _ in range(100):
    time.sleep(0.15)
    try:
        if os.path.exists('/tmp/res.json'):
            r=json.load(open('/tmp/res.json'))
            if r.get('seq')==seq:
                print(json.dumps(r,ensure_ascii=False,indent=2)); break
    except Exception: pass
else: print('TIMEOUT')

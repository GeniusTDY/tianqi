import json, sys, time, os

RUN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'runtime')
seq_path = os.path.join(RUN, 'seq')
seq = int(open(seq_path).read()) if os.path.exists(seq_path) else 1
seq += 1
open(seq_path, 'w').write(str(seq))
expr = sys.argv[1]
if expr.startswith('@'):
    expr = open(expr[1:], encoding='utf-8').read()
shot = sys.argv[2] if len(sys.argv) > 2 else None
cmd = {'seq': seq, 'expr': expr}
if shot:
    cmd['shot'] = shot
json.dump(cmd, open(os.path.join(RUN, 'cmd.json'), 'w'))
res_path = os.path.join(RUN, 'res.json')
for _ in range(150):
    time.sleep(0.15)
    try:
        if os.path.exists(res_path):
            r = json.load(open(res_path))
            if r.get('seq') == seq:
                print(json.dumps(r, ensure_ascii=False, indent=2))
                break
    except Exception:
        pass
else:
    print('TIMEOUT')

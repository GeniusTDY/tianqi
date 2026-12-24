#!/usr/bin/env python3
import json, sys, time, os
RUN = '/workspace/work/runtime'
def ev(expr, shot=None, wait=300, timeout=30):
    seq = 0
    for fn in ('res.json', 'cmd.json'):
        try:
            seq = max(seq, int(json.load(open(os.path.join(RUN, fn))).get('seq', 0)))
        except Exception:
            pass
    seq += 1
    cmd = {'seq': seq, 'expr': expr}
    if shot:
        cmd['shot'] = shot
        cmd['wait'] = wait
    tmp = os.path.join(RUN, 'cmd.json.tmp')
    open(tmp, 'w').write(json.dumps(cmd, ensure_ascii=False))
    os.replace(tmp, os.path.join(RUN, 'cmd.json'))
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            r = json.load(open(os.path.join(RUN, 'res.json')))
            if r.get('seq') == seq:
                return r
        except Exception:
            pass
        time.sleep(0.1)
    return {'error': 'timeout', 'seq': seq}

if __name__ == '__main__':
    expr = sys.stdin.read() if len(sys.argv) < 2 else sys.argv[1]
    shot = sys.argv[2] if len(sys.argv) > 2 else None
    r = ev(expr, shot)
    if 'result' in r:
        print(json.dumps(r['result'], ensure_ascii=False) if not isinstance(r['result'], str) else r['result'])
    else:
        print(json.dumps(r, ensure_ascii=False))

import json, zipfile, hashlib, os, re, sys

def h(x):
    return hashlib.md5(json.dumps(x, ensure_ascii=False, sort_keys=True).encode()).hexdigest()

STOCK = json.load(open('/workspace/work/full/data.json'))['project']
stock_h = {}
for idx in (1, 3, 4, 5, 6):
    stock_h[idx] = [h(x) for x in STOCK[idx]]
del STOCK

paths = []
for v in range(368, 380):
    paths.append((v, '/workspace/work/tmp/hist/patch-%d.zip' % v))
for v in range(380, 398):
    paths.append((v, '/workspace/work/tmp/patch-3.11.%d.zip' % v))

def load(p):
    z = zipfile.ZipFile(p)
    names = set(n.split('assets/www/')[-1] for n in z.namelist())
    if 'assets/www/data.json' not in z.namelist():
        return None, names, names
    raw = z.read('assets/www/data.json')
    imgs = set(re.findall(r'assets/images/[A-Za-z0-9_.\-]+', raw.decode('utf-8')))
    return json.loads(raw)['project'], imgs, names

prev, prev_imgs, prev_v = None, None, None
report = []
for v, p in paths:
    P, imgs, names = load(p)
    if P is None:
        report.append((v, [('NO-DATA', p.split('/')[-1], sorted(names)[:6])]))
        continue
    if prev is None:
        prev, prev_imgs, prev_v = P, imgs, v
        continue
    if True:
        lines = []
        for idx in (1, 3, 4, 5, 6):
            n = min(len(prev[idx]), len(P[idx]))
            ch = []
            for i in range(n):
                if h(prev[idx][i]) != h(P[idx][i]):
                    nm = P[idx][i][0] if isinstance(P[idx][i], list) and P[idx][i] and isinstance(P[idx][i][0], str) else str(i)
                    back = (i < len(stock_h[idx]) and h(P[idx][i]) == stock_h[idx][i])
                    ch.append((i, nm, 'BACK-TO-STOCK' if back else ''))
            if ch:
                lines.append(('p%d' % idx, len(ch), ch))
        if len(P[3]) != len(prev[3]):
            lines.append(('objs', len(prev[3]), len(P[3])))
        miss = sorted(x for x in (imgs - prev_imgs) if x not in names)
        if miss:
            lines.append(('MISSING-IMG', len(miss), miss[:6]))
        if lines:
            report.append((v, lines))
    prev, prev_imgs, prev_v = P, imgs, v

for v, lines in report:
    print('==== v3.11.%d' % v)
    for item in lines:
        print('   ', item[0], item[1], item[2] if len(item) > 2 else '')

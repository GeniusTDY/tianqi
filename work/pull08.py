import struct, subprocess, sys, zlib, os

URL = open('/workspace/work/durls.txt').read().split('\n')[0]
TARGET = 'assets/www/data.json'
TAIL = 8 * 1024 * 1024

def rng(a, b):
    """闭区间"""
    out = subprocess.run(['curl', '-s', '-r', '%d-%d' % (a, b), URL], capture_output=True)
    if out.returncode != 0:
        raise SystemExit('curl fail')
    return out.stdout

head = subprocess.run(['curl', '-s', '-I', URL], capture_output=True, text=True).stdout
total = None
for line in head.splitlines():
    if line.lower().startswith('content-range'):
        total = int(line.split('/')[-1])
print('content-range header:', [l for l in head.splitlines() if 'ontent-' in l])
if total is None:
    # 发一个 Range 请求看 Content-Range
    r = subprocess.run(['curl', '-s', '-r', '0-0', '-D', '-', URL, '-o', '/dev/null'], capture_output=True, text=True).stdout
    for line in r.splitlines():
        if line.lower().startswith('content-range'):
            total = int(line.split('/')[-1])
print('total size', total)

start = max(0, total - TAIL)
tail = rng(start, total - 1)
print('tail bytes', len(tail))

i = tail.rfind(b'PK\x05\x06')
assert i >= 0, 'EOCD not found'
cd_size, cd_off = struct.unpack('<II', tail[i + 12:i + 20])
n_entries = struct.unpack('<H', tail[i + 10:i + 12])[0]
print('EOCD cd_size', cd_size, 'cd_off', cd_off, 'entries', n_entries)
if cd_off < start:
    start2 = max(0, cd_off - 1024)
    tail = rng(start2, total - 1)
    base = start2
else:
    base = start
cd = tail[cd_off - base: cd_off - base + cd_size]

def parse_cd(cd):
    p = 0
    ents = []
    while p + 46 <= len(cd) and cd[p:p+4] == b'PK\x01\x02':
        (method,) = struct.unpack('<H', cd[p+10:p+12])
        csize, usize = struct.unpack('<II', cd[p+20:p+28])
        nlen, elen, clen = struct.unpack('<HHH', cd[p+28:p+34])
        lho = struct.unpack('<I', cd[p+42:p+46])[0]
        name = cd[p+46:p+46+nlen].decode('utf-8', 'replace')
        extra = cd[p+46+nlen:p+46+nlen+elen]
        ents.append((name, method, csize, usize, lho, extra))
        p += 46 + nlen + elen + clen
    return ents

ents = parse_cd(cd)
print('parsed entries', len(ents))
hit = [e for e in ents if e[0] == TARGET]
if not hit:
    cand = [e[0] for e in ents if e[0].endswith('data.json')][:5]
    print('data.json candidates:', cand)
    raise SystemExit('target not found')
name, method, csize, usize, lho, extra = hit[0]
print('target', name, 'method', method, 'csize', csize, 'usize', usize, 'lho', lho)

# zip64 处理
if csize == 0xFFFFFFFF or usize == 0xFFFFFFFF or lho == 0xFFFFFFFF:
    p = 0
    while p + 4 <= len(extra):
        hid, hsz = struct.unpack('<HH', extra[p:p+4])
        if hid == 1:
            data = extra[p+4:p+4+hsz]
            q = 0
            vals = []
            for _ in range(3):
                if q + 8 <= len(data):
                    vals.append(struct.unpack('<Q', data[q:q+8])[0]); q += 8
            print('zip64 extra', vals)
            if usize == 0xFFFFFFFF: usize = vals[0]
            if csize == 0xFFFFFFFF: csize = vals[1] if len(vals) > 1 else csize
            if lho == 0xFFFFFFFF: lho = vals[2] if len(vals) > 2 else lho
        p += 4 + hsz

# 读本地头拿 name_len/extra_len
lh = rng(lho, lho + 29)
assert lh[:4] == b'PK\x03\x04', 'local header mismatch'
nlen2, elen2 = struct.unpack('<HH', lh[26:30])
data_off = lho + 30 + nlen2 + elen2
blob = rng(data_off, data_off + csize - 1)
print('downloaded entry bytes', len(blob))
raw = zlib.decompress(blob, -15) if method == 8 else blob
print('inflated', len(raw), 'expected', usize)
open('/workspace/work/08data.json', 'wb').write(raw)
print('saved /workspace/work/08data.json')

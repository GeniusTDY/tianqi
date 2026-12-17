import struct, urllib.request, zlib, sys, os, json

URL = open('/workspace/work/src2/u_real.txt', encoding='utf-8').read().strip()
UA = {'User-Agent': 'Mozilla/5.0'}

def rng(a, b):
    req = urllib.request.Request(URL, headers=dict(UA, Range='bytes=%d-%d' % (a, b)))
    r = urllib.request.urlopen(req, timeout=90)
    d = r.read()
    return d

def total_size():
    req = urllib.request.Request(URL, headers=dict(UA, Range='bytes=0-0'))
    r = urllib.request.urlopen(req, timeout=60)
    cr = r.headers.get('Content-Range', '')
    return int(cr.split('/')[-1])

SIZE = total_size()
print('SIZE', SIZE)
tail = rng(max(0, SIZE - 300000), SIZE - 1)
i = tail.rfind(b'PK\x05\x06')
print('EOCD at', i, 'tail', len(tail))
n, cdsize, cdoff = struct.unpack('<HII', tail[i+10:i+20])
print('entries', n, 'cdsize', cdsize, 'cdoff', cdoff)
if cdoff == 0xFFFFFFFF or n == 0xFFFF:
    # zip64
    j = tail.rfind(b'PK\x06\x07')
    k = tail.rfind(b'PK\x06\x06')
    print('zip64', j, k)
    (n, cdsize, cdoff) = struct.unpack('<Q Q Q', tail[k+32:k+32+24])
    print('zip64 entries', n, cdsize, cdoff)

cd = tail[cdoff - (SIZE - len(tail)):] if cdoff >= SIZE - len(tail) else rng(cdoff, cdoff + cdsize - 1)
if len(cd) < cdsize:
    cd = rng(cdoff, cdoff + cdsize - 1)

p = 0
found = []
while p < len(cd) - 4 and cd[p:p+4] == b'PK\x01\x02':
    (ver, verneed, flag, method, mtime, mdate, crc, csize, usize, nlen, elen, clen,
     dstart, iattr, eattr, lho) = struct.unpack('<HHHHHHIIIHHHHHII', cd[p+4:p+4+42])
    name = cd[p+46:p+46+nlen].decode('utf-8', 'replace')
    extra = cd[p+46+nlen:p+46+nlen+elen]
    if csize == 0xFFFFFFFF or usize == 0xFFFFFFFF or lho == 0xFFFFFFFF:
        q = 0
        while q < len(extra) - 4:
            hid, hsz = struct.unpack('<HH', extra[q:q+4])
            if hid == 1:
                vals = extra[q+4:q+4+hsz]
                vi = 0
                if usize == 0xFFFFFFFF: usize = struct.unpack('<Q', vals[vi:vi+8])[0]; vi += 8
                if csize == 0xFFFFFFFF: csize = struct.unpack('<Q', vals[vi:vi+8])[0]; vi += 8
                if lho == 0xFFFFFFFF: lho = struct.unpack('<Q', vals[vi:vi+8])[0]; vi += 8
            q += 4 + hsz
    if name.endswith('data.json') or name.endswith('autoRuntime.js') or name.endswith('index.html'):
        found.append((name, method, csize, usize, lho))
    p += 46 + nlen + elen + clen

print('CD items', len(found))
for f in found:
    print(f)

def extract(name, method, csize, usize, lho):
    lh = rng(lho, lho + 30 + 4096)
    nlen, elen = struct.unpack('<HH', lh[26:30])
    start = lho + 30 + nlen + elen
    data = rng(start, start + csize - 1)
    if method == 0:
        return data
    return zlib.decompressobj(-15).decompress(data)

for (name, method, csize, usize, lho) in found:
    if name == 'assets/www/data.json':
        print('downloading', name, csize)
        raw = extract(name, method, csize, usize, lho)
        print('got', len(raw))
        open('/workspace/work/src2/src_data.json', 'wb').write(raw)
        print('saved')

import sys, io, zlib, struct, urllib.request, urllib.parse, json, os
sys.path.insert(0, '/workspace/work/tmp/qqskill/qq-file-download/scripts')
import qq_dl

SHARE = 'https://qfile.qq.com/q/GRyJxJkBCC'
TARGETS = ['1657310299.webp', '2975277870.webp', '1905796772.webp', '3775737240.webp',
           '2536507667.webp', '3781971193.webp', '954335932.webp']
OUT = '/workspace/work/tmp/apksrc/images'
os.makedirs(OUT, exist_ok=True)

fileset, files = qq_dl.parse_share(SHARE)
f = files[0]
referer = SHARE
items = [(f['name'], f)]
urls = qq_dl.get_download_urls(items, referer)
url = urls[0][1]
print('URL_OK', url[:60])
TOTAL = int(f['file_size'])

def rng(a, b=None):
    h = {'User-Agent': 'Mozilla/5.0', 'Referer': referer}
    if b is None: h['Range'] = 'bytes=%d-' % a
    else: h['Range'] = 'bytes=%d-%d' % (a, b)
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()

tail = rng(max(0, TOTAL - 700000))
i = tail.rfind(b'PK\x05\x06')
assert i >= 0, 'no EOCD'
cd_size, cd_off = struct.unpack('<II', tail[i+12:i+20])
print('CD', cd_size, cd_off, 'TOTAL', TOTAL)
# cd_off is absolute offset in file
cd = tail[i - cd_size - (len(tail) - (i+22)):] if False else None
start_in_tail = (TOTAL - 700000)
cd_bytes = rng(cd_off, cd_off + cd_size - 1)
print('cd bytes', len(cd_bytes))
p = 0
found = {}
while p < len(cd_bytes) - 4 and cd_bytes[p:p+4] == b'PK\x01\x02':
    (sig, verm, verneed, flag, method, mtime, mdate, crc, csize, usize,
     nlen, elen, clen, disk, iattr, eattr, lho) = struct.unpack('<IHHHHHHIIIHHHHHII', cd_bytes[p:p+46])
    name = cd_bytes[p+46:p+46+nlen].decode('utf-8', 'replace')
    base = name.split('/')[-1]
    if base in TARGETS:
        found[base] = dict(method=method, csize=csize, usize=usize, lho=lho, name=name)
    p += 46 + nlen + elen + clen
print('matched', list(found))

for base, e in found.items():
    hdr = rng(e['lho'], e['lho'] + 29 + 400)
    hl = struct.unpack('<IHHHHHIIIHH', hdr[:30])
    nlen, elen = hl[9], hl[10]
    data_off = e['lho'] + 30 + nlen + elen
    raw = rng(data_off, data_off + e['csize'] - 1)
    data = zlib.decompress(raw, -15) if e['method'] == 8 else raw
    assert len(data) == e['usize'], (len(data), e['usize'])
    open(os.path.join(OUT, base), 'wb').write(data)
    print('WROTE', base, len(data))

import io, json, urllib.request, zipfile, concurrent.futures, sys

PAT = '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'

def api(url):
    req = urllib.request.Request(url, headers={'Authorization': 'token ' + PAT})
    with urllib.request.urlopen(req) as r:
        return json.load(r)

releases = []
for page in range(1, 6):
    data = api(f'https://api.github.com/repos/GeniusTDY/tianqi/releases?per_page=100&page={page}')
    if not data:
        break
    releases += data

class HttpFile(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        self.pos = 0
        req = urllib.request.Request(url, method='HEAD', headers={'Authorization': 'token ' + PAT, 'Accept': 'application/octet-stream'})
        with urllib.request.urlopen(req) as r:
            self.size = int(r.headers['Content-Length'])
            self.final = r.geturl()
    def seekable(self): return True
    def readable(self): return True
    def seek(self, off, whence=0):
        if whence == 0: self.pos = off
        elif whence == 1: self.pos += off
        else: self.pos = self.size + off
        return self.pos
    def tell(self): return self.pos
    def read(self, n=-1):
        if n < 0: n = self.size - self.pos
        if n == 0 or self.pos >= self.size: return b''
        end = min(self.pos + n, self.size) - 1
        req = urllib.request.Request(self.final, headers={'Range': f'bytes={self.pos}-{end}'})
        with urllib.request.urlopen(req) as r:
            data = r.read()
        self.pos += len(data)
        return data
    def readinto(self, b):
        data = self.read(len(b))
        b[:len(data)] = data
        return len(data)

jobs = []
for rel in releases:
    for a in rel.get('assets', []):
        if a['name'].endswith('.zip'):
            jobs.append((rel['tag_name'], a['name'], a['url']))

def check(job):
    tag, name, url = job
    try:
        zf = zipfile.ZipFile(io.BufferedReader(HttpFile(url), buffer_size=1 << 20))
        hit = [i for i in zf.infolist() if '269949354' in i.filename]
        if hit:
            return (tag, name, [(i.filename, i.file_size) for i in hit])
    except Exception as e:
        return (tag, name, 'ERR ' + str(e)[:60])
    return None

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    for res in ex.map(check, jobs):
        if res:
            print(res, flush=True)
print('scanned', len(jobs), flush=True)

import http.server, socketserver, os, sys, glob
ROOT = '/workspace/work/test/www'
def sample(ext):
    for f in glob.glob(os.path.join(ROOT, 'assets', 'images', '*' + ext)):
        if os.path.getsize(f) < 200:
            return open(f, 'rb').read()
    return b''
WEBP, PNG = sample('.webp'), sample('.png')

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw): super().__init__(*a, directory=ROOT, **kw)
    def do_GET(self):
        p = self.translate_path(self.path)
        if os.path.isfile(p): return super().do_GET()
        ext = os.path.splitext(p)[1].lower()
        body = WEBP if ext == '.webp' else (PNG if ext == '.png' else None)
        if body is None:
            self.send_response(404); self.end_headers(); return
        self.send_response(200)
        self.send_header('Content-Type', 'image/webp' if ext == '.webp' else 'image/png')
        self.send_header('Content-Length', str(len(body))); self.end_headers()
        self.wfile.write(body)
    def log_message(self, *a): pass

socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', int(sys.argv[1])), H) as srv:
    srv.serve_forever()

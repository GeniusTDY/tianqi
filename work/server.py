import http.server, socketserver, os, sys, glob

ROOT = '/workspace/work/test/www'


def _sample(ext, default):
    """直接复用 slim 包里已有的 1x1 占位图，保证格式有效。"""
    for f in glob.glob(os.path.join(ROOT, 'assets', 'images', '*' + ext)):
        if os.path.getsize(f) < 200:
            with open(f, 'rb') as fh:
                return fh.read()
    return default


WEBP = _sample('.webp', b'')
PNG = _sample('.png', b'')
JPG = _sample('.jpg', b'')


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def do_GET(self):
        p = self.translate_path(self.path)
        if os.path.isfile(p):
            return super().do_GET()
        ext = os.path.splitext(p)[1].lower()
        body = ctype = None
        if ext == '.webp' and WEBP:
            body, ctype = WEBP, 'image/webp'
        elif ext == '.png' and PNG:
            body, ctype = PNG, 'image/png'
        elif ext in ('.jpg', '.jpeg') and JPG:
            body, ctype = JPG, 'image/jpeg'
        if body is None:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


socketserver.TCPServer.allow_reuse_address = True
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8124
with socketserver.ThreadingTCPServer(('127.0.0.1', port), H) as srv:
    srv.serve_forever()

import http.server, os, urllib.parse, mimetypes
BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('GAME_ROOT', os.path.join(BASE, 'full', 'assets', 'www'))
PORT = int(os.environ.get('GAME_PORT', '8098'))
PH = os.path.join(BASE, 'env', 'placeholder')
FALLBACK = {
    '.webp': os.path.join(PH, 'ph.webp'),
    '.png': os.path.join(PH, 'ph.png'),
    '.jpg': os.path.join(PH, 'ph.jpg'),
    '.jpeg': os.path.join(PH, 'ph.jpg'),
    '.mp3': os.path.join(PH, 'ph.mp3'),
    '.ogg': os.path.join(PH, 'ph.mp3'),
    '.wav': os.path.join(PH, 'ph.mp3'),
    '.m4a': os.path.join(PH, 'ph.mp3'),
}


class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass

    def do_GET(self):
        p = urllib.parse.urlparse(self.path).path
        fp = os.path.join(ROOT, p.lstrip('/'))
        if os.path.isfile(fp):
            return super().do_GET()
        ext = os.path.splitext(p)[1].lower()
        fb = FALLBACK.get(ext)
        if fb and os.path.isfile(fb):
            data = open(fb, 'rb').read()
            self.send_response(200)
            self.send_header('Content-Type', mimetypes.guess_type(fb)[0] or 'application/octet-stream')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        self.send_error(404)


http.server.ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()

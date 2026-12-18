import os, re, http.server, socketserver

ROOT = '/workspace/work/lv/www'
PH = open(os.path.join(ROOT, 'assets/images/1000664586.webp'), 'rb').read()


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isdir(path) or not os.path.exists(path):
            if self.path.split('?')[0].startswith('/assets/'):
                self.send_response(200)
                ct = 'image/webp'
                if self.path.endswith('.png'):
                    ct = 'image/png'
                elif self.path.endswith('.jpg'):
                    ct = 'image/jpeg'
                elif self.path.endswith('.json'):
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', '2')
                    self.end_headers()
                    self.wfile.write(b'{}')
                    return None
                self.send_header('Content-Type', ct)
                self.send_header('Content-Length', str(len(PH)))
                self.end_headers()
                import io
                return io.BytesIO(PH)
        return super().send_head()

    def log_message(self, fmt, *args):
        pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', 8097), H) as s:
    s.serve_forever()

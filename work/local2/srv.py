import functools
import http.server
import os
import socketserver


class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def end_headers(self):
        path = self.path.split('?')[0]
        if path.endswith('.png') or path.endswith('.json') or path.endswith('.webp') or path.endswith('.mp3'):
            self.send_header('Cache-Control', 'public, max-age=86400')
        super().end_headers()

    def send_head(self):
        # python 的 SimpleHTTPRequestHandler 不会给 200 响应发 Content-Length 之外的东西，
        # protocol_version=1.1 下必须保证长度正确，否则 Chrome 会挂住连接。
        return super().send_head()


socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer.daemon_threads = True
socketserver.ThreadingTCPServer.request_queue_size = 256
with socketserver.ThreadingTCPServer(('127.0.0.1', 8081), functools.partial(H, directory='/workspace/work/local2/www')) as s:
    s.serve_forever()

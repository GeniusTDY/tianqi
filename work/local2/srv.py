import functools
import http.server
import socketserver


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer.daemon_threads = True
with socketserver.ThreadingTCPServer(('127.0.0.1', 8081), functools.partial(H, directory='/workspace/work/local2/www')) as s:
    s.serve_forever()

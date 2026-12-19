import http.server, socketserver, os, sys
os.chdir('/workspace/work/test/www')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
socketserver.TCPServer(('127.0.0.1', 8124), H).serve_forever()

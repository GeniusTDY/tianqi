import http.server, socketserver, os, sys

ROOT = sys.argv[1]
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8080
os.chdir(ROOT)


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 256


if __name__ == '__main__':
    with Server(('127.0.0.1', PORT), Handler) as httpd:
        print('serving %s on %d' % (ROOT, PORT), flush=True)
        httpd.serve_forever()

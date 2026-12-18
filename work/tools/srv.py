import os, http.server, socketserver, io

ROOT = '/workspace/work/lv/www'
PH = open(os.path.join(ROOT, 'assets/images/1000664586.webp'), 'rb').read()


class H(http.server.SimpleHTTPRequestHandler):
    """缺图兜底：v16 资源包比 647 的 data.json 旧，约 400 张图不存在。
       游戏遇到 404 会弹「文件加载失败」并中止，所以这里对 /assets/ 下不存在的
       请求直接回占位图，只为让引擎跑通，观感不代表真机。"""
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def send_head(self):
        path = self.translate_path(self.path)
        if (os.path.isdir(path) or not os.path.exists(path)) and self.path.startswith('/assets/'):
            if self.path.endswith('.json'):
                body = b'{}'
                ct = 'application/json'
            else:
                body = PH
                ct = 'image/png' if self.path.endswith('.png') else (
                    'image/jpeg' if self.path.endswith('.jpg') else 'image/webp')
            self.send_response(200)
            self.send_header('Content-Type', ct)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            return io.BytesIO(body)
        return super().send_head()

    def log_message(self, fmt, *args):
        pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', 8097), H) as s:
    s.serve_forever()

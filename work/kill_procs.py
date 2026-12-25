import os, signal
me = os.getpid()
targets = ('node controller.js', 'chrome-linux64/chrome', 'serve_game.py', 'mobile_controller.js')
for pid in os.listdir('/proc'):
    if not pid.isdigit(): continue
    p = int(pid)
    if p == me: continue
    try:
        cmd = open(f'/proc/{p}/cmdline', 'rb').read().replace(b'\x00', b' ').decode('utf-8', 'ignore')
    except Exception:
        continue
    if any(t in cmd for t in targets):
        try: os.kill(p, signal.SIGKILL)
        except Exception: pass
print('killed')

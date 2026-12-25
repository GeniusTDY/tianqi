#!/usr/bin/env python3
import os, signal, subprocess
out = subprocess.run(['ps', '-eo', 'pid,args'], capture_output=True, text=True).stdout
me = os.getpid()
pat = ['serve_game.py', 'controller.js', 'mobile_controller.js', 'chrome', 'chromium']
for line in out.splitlines():
    parts = line.strip().split(None, 1)
    if len(parts) < 2: continue
    if not parts[0].isdigit(): continue
    pid = int(parts[0]); cmd = parts[1]
    if pid == me: continue
    if 'kill_procs.py' in cmd: continue
    if any(k in cmd for k in pat):
        if 'chrome-devtools-mcp' in cmd: continue
        try:
            os.kill(pid, signal.SIGKILL)
        except Exception:
            pass
print('killed')

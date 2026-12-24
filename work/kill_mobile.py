import os, signal
me=os.getpid()
for pid in os.listdir('/proc'):
    if not pid.isdigit(): continue
    p=int(pid)
    if p==me: continue
    try: cmd=open(f'/proc/{p}/cmdline','rb').read().replace(b'\x00',b' ').decode('utf-8','ignore')
    except Exception: continue
    if 'mobile_controller.js' in cmd or ('chrome' in cmd and '9225' in cmd):
        try: os.kill(p, signal.SIGKILL)
        except Exception: pass
print('killed mobile')

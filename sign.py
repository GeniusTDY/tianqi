import hmac, hashlib, json, time, random, requests, sys

DEV = "ChCFos4NyQxPtqoOyoVOWA6_EhC0CMXjHl4exStijwS_F8Z6"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

def call(cmd_id, api, body, dev=DEV, ua=UA):
    nonce = random.randint(1,10000)
    ts = str(int(time.time()))
    body = dict(body); body.setdefault("scene_type", 103)
    js = json.dumps(body, separators=(',',':'), ensure_ascii=False)
    sig = hmac.new(b"9EB18BB9ED457684", (js+str(nonce)+ts).encode(), hashlib.sha1).hexdigest()
    c,s = cmd_id.split('_')
    headers = {
        "x-oidb": '{"uint32_command":"%s", "uint32_service_type":"%s"}' % (c,s),
        "cookie": f"uin=9000002;p_uin=9000002;deviceId={dev}",
        "x-device-id": dev,
        "User-Agent": ua,
        "x-qq-ar-nonce": str(nonce),
        "x-qq-ar-timestamp": ts,
        "x-qq-ar-signature": sig,
        "Content-Type": "application/json",
        "Origin": "https://qfile.qq.com",
        "Referer": "https://qfile.qq.com/q/3W7xDTZTHO",
    }
    r = requests.post("https://qfile.qq.com/http2rpc/gotrpc/noauth/"+api, data=js.encode(), headers=headers, timeout=25)
    return r.status_code, r.text

if __name__ == "__main__":
    print(call("0x93d3_1","trpc.file.FileFlashTrans/GetFileset",{"code":"3W7xDTZTHO"}))

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""QQ闪传 (qfile.qq.com) 文件下载器。

用法:
    python qq_dl.py <share_url_or_code>            # 下载全部分享文件到当前目录
    python qq_dl.py <share_url_or_code> -o DIR     # 指定输出目录
    python qq_dl.py <share_url_or_code> --info     # 只解析并校验，不下载
    python qq_dl.py <share_url_or_code> --file NAME  # 只下载指定文件名
"""
import argparse
import hashlib
import hmac
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
BASE = "https://qfile.qq.com"
API_PREFIX = BASE + "/http2rpc/gotrpc/noauth/"
CMD_GET_FILESET = "trpc.file.FileFlashTrans/GetFileset"
CMD_GET_FILE_LIST = "trpc.file.FileFlashTrans/GetFileList"
CMD_BATCH_DOWNLOAD = "trpc.qqntv2.richmedia.InnerProxy/BatchDownload"
OIDB = {
    CMD_GET_FILESET: "0x93d3_1",
    CMD_GET_FILE_LIST: "0x93d4_1",
    CMD_BATCH_DOWNLOAD: "0x9248_4",
}
HMAC_KEY = b"9EB18BB9ED457684"
SCENE_TYPE_BROWSER = 103


def http_get(url, headers=None, timeout=60):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def devalue(seq, idx=0, depth=0):
    """解析 Nuxt devalue 序列化数据：int 为数组索引，str/bool/null 为字面量。"""
    if depth > 80:
        return None
    if isinstance(idx, bool) or idx is None or isinstance(idx, str):
        return idx
    v = seq[idx] if isinstance(idx, int) else idx
    if isinstance(v, list):
        if v and isinstance(v[0], str) and v[0] in {
                "Reactive", "ShallowReactive", "Ref", "ShallowRef",
                "EmptyRef", "EmptyShallowRef"}:
            return devalue(seq, v[1], depth + 1)
        if v and v[0] == "Set":
            return [devalue(seq, x, depth + 1) for x in v[1:]]
        return [devalue(seq, x, depth + 1) for x in v]
    if isinstance(v, dict):
        return {k: devalue(seq, x, depth + 1) for k, x in v.items()}
    return v


def api_call(cmd, body, referer, scene_type=SCENE_TYPE_BROWSER):
    """调用 noauth 内部接口，按前端逻辑生成 HMAC-SHA1 签名。"""
    body_str = json.dumps(body, separators=(",", ":"), ensure_ascii=False)
    nonce = random.randint(1, 10000)
    ts = str(int(time.time()))
    sig = hmac.new(HMAC_KEY, (body_str + str(nonce) + ts).encode(),
                   hashlib.sha1).hexdigest()
    cmd_id, svc_type = OIDB[cmd].split("_")
    headers = {
        "x-oidb": '{"uint32_command":"%s", "uint32_service_type":"%s"}' % (cmd_id, svc_type),
        "cookie": "uin=9000002;p_uin=9000002;qqweb_env=true",
        "x-device-id": "".join(random.choices("0123456789abcdef", k=32)),
        "User-Agent": UA,
        "x-qq-ar-nonce": str(nonce),
        "x-qq-ar-timestamp": ts,
        "x-qq-ar-signature": sig,
        "Content-Type": "application/json",
        "Referer": referer,
    }
    req = urllib.request.Request(
        API_PREFIX + cmd, data=body_str.encode("utf-8"),
        headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "ignore")[:300]
        raise SystemExit(
            "接口请求失败 HTTP %s: %s\n"
            "提示: retcode 4001 = 签名或 x-oidb 构造错误(不是登录问题)。" % (e.code, detail))


def normalize_share_url(arg):
    if arg.startswith("http://") or arg.startswith("https://"):
        return arg
    return BASE + "/q/" + arg.strip("/")


def parse_share(share_url):
    """抓取分享页 SSR 数据，返回 fileset 与一级文件列表。"""
    html = http_get(share_url, headers={"User-Agent": UA}).decode("utf-8", "ignore")
    if "已过期" in html or "已失效" in html:
        raise SystemExit("分享已过期/失效，无法下载。")
    m = re.search(r'id="__NUXT_DATA__">(.*?)</script>', html, re.S)
    if not m:
        raise SystemExit("未找到 SSR 数据：链接无效或页面结构变化。")
    root = devalue(json.loads(m.group(1)))
    data = root.get("data") or {}
    fileset, files = None, []
    for key, val in data.items():
        if not isinstance(val, dict):
            continue
        inner = val.get("data")
        if not isinstance(inner, dict):
            continue
        if fileset is None and isinstance(inner.get("fileset"), dict):
            fileset = inner["fileset"]
        if key.startswith(CMD_GET_FILE_LIST):
            for group in inner.get("file_lists") or []:
                files.extend(group.get("file_list") or [])
    if not fileset:
        raise SystemExit("分享数据为空：可能已失效、被撤回或需要提取码。")
    return fileset, files


def list_folder(fileset_id, parent_id, referer):
    body = {
        "fileset_id": fileset_id,
        "req_infos": [{
            "parent_id": parent_id, "req_depth": 1, "count": 200,
            "sort_conditions": [{"sort_field": 4, "sort_order": 2},
                                {"sort_field": 0, "sort_order": 1}],
            "filter_condition": {"file_category": 0, "exclude_deleted": True},
        }],
        "support_folder_status": True,
    }
    rsp = api_call(CMD_GET_FILE_LIST, body, referer)
    out = []
    for group in (rsp.get("data") or {}).get("file_lists") or []:
        out.extend(group.get("file_list") or [])
    return out


def collect_files(fileset_id, files, referer, depth=0):
    """展开文件夹，返回 (相对路径, 文件对象) 列表。"""
    result = []
    for f in files:
        if f.get("is_dir"):
            if depth >= 5:
                print("[warn] 文件夹层级过深，跳过: %s" % f.get("name"), file=sys.stderr)
                continue
            children = list_folder(fileset_id, f.get("srv_fileid", ""), referer)
            for rel, child in collect_files(fileset_id, children, referer, depth + 1):
                result.append((os.path.join(f.get("name", ""), rel), child))
        else:
            result.append((f.get("name", ""), f))
    return result


ERR_MSG = {
    "170019015": "文件集不可见/分享已失效",
    "170019002": "分享已失效或已过期",
    "170018104": "该文件下载次数已达上限",
    "170018103": "该文件下载次数已达上限",
    "170018105": "当前下载人数过多，稍后重试",
    "170018101": "当前下载人数过多，稍后重试",
    "170018102": "该文件下载次数已达上限",
}


def get_download_urls(items, referer):
    """items: [(rel_path, file_obj)]；返回 [(rel_path, url)]。"""
    urls = []
    for i in range(0, len(items), 30):
        chunk = items[i:i + 30]
        body = {
            "req_head": {"agent": 8},
            "download_info": [{
                "batch_id": f["physical"]["id"],
                "scene": {"business_type": 4, "app_type": 22, "scene_type": 5},
                "index_node": {"file_uuid": f["physical"]["id"]},
                "url_type": 2,
                "download_scene": 0,
            } for _, f in chunk],
            "scene_type": SCENE_TYPE_BROWSER,
        }
        rsp = api_call(CMD_BATCH_DOWNLOAD, body, referer)
        rsp_list = (rsp.get("data") or {}).get("download_rsp") or []
        for (rel, f), r in zip(chunk, rsp_list):
            if str(r.get("ret_code")) != "0" or not r.get("url"):
                code = str(r.get("ret_code"))
                raise SystemExit("获取下载地址失败 [%s] %s: %s" % (
                    code, ERR_MSG.get(code, "未知错误"), r.get("ret_msg", "")))
            url = r["url"] + "&filename=" + urllib.parse.quote(os.path.basename(rel))
            urls.append((rel, url))
    return urls


def download(url, dest, referer, expected_size=None, verify_md5=None, verify_sha1=None):
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    for attempt in range(1, 4):
        pos = os.path.getsize(dest) if os.path.exists(dest) else 0
        if expected_size and pos == int(expected_size):
            break
        headers = {"User-Agent": UA, "Referer": referer}
        if pos:
            headers["Range"] = "bytes=%d-" % pos
        try:
            with urllib.request.urlopen(
                    urllib.request.Request(url, headers=headers), timeout=120) as r:
                mode = "ab" if pos and r.status == 206 else "wb"
                if mode == "wb":
                    pos = 0
                with open(dest, mode) as fh:
                    while True:
                        buf = r.read(1024 * 256)
                        if not buf:
                            break
                        fh.write(buf)
            if expected_size and os.path.getsize(dest) == int(expected_size):
                break
            print("[warn] 大小不符，重试 %d/3" % attempt, file=sys.stderr)
        except Exception as e:
            print("[warn] 下载中断(%s)，重试 %d/3" % (e, attempt), file=sys.stderr)
            time.sleep(1)
    size = os.path.getsize(dest)
    if expected_size and size != int(expected_size):
        raise SystemExit("下载不完整: %d/%s 字节" % (size, expected_size))
    if verify_md5:
        md5 = hashlib.md5()
        with open(dest, "rb") as fh:
            for b in iter(lambda: fh.read(1024 * 1024), b""):
                md5.update(b)
        if md5.hexdigest() != verify_md5:
            raise SystemExit("MD5 校验失败: %s != %s" % (md5.hexdigest(), verify_md5))
    if verify_sha1:
        sha1 = hashlib.sha1()
        with open(dest, "rb") as fh:
            for b in iter(lambda: fh.read(1024 * 1024), b""):
                sha1.update(b)
        if sha1.hexdigest() != verify_sha1:
            raise SystemExit("SHA1 校验失败: %s != %s" % (sha1.hexdigest(), verify_sha1))
    return size


def main():
    ap = argparse.ArgumentParser(description="QQ闪传文件下载器")
    ap.add_argument("share", help="分享链接或分享码")
    ap.add_argument("-o", "--out", default=".", help="输出目录(默认当前目录)")
    ap.add_argument("--file", default=None, help="只下载指定文件名(不含目录)")
    ap.add_argument("--info", action="store_true", help="只解析并验证链接，不下载")
    args = ap.parse_args()

    url = normalize_share_url(args.share)
    fileset, top_files = parse_share(url)
    print("分享: %s" % fileset.get("name"))
    print("文件: %s 个, 共 %s 字节, 剩余 %s 秒" % (
        fileset.get("total_file_count"), fileset.get("total_file_size"),
        fileset.get("left_time")))
    items = collect_files(fileset.get("fileset_id", ""), top_files, url)
    if args.file:
        items = [(r, f) for r, f in items if os.path.basename(r) == args.file]
        if not items:
            raise SystemExit("分享中没有该文件: %s" % args.file)
    for rel, f in items:
        print(" - %s  %s 字节  限制=%s" % (
            rel, f.get("file_size"), f.get("physical", {}).get("download_limit_status")))

    urls = get_download_urls(items, url)
    print("已获取 %d 个下载地址" % len(urls))
    if args.info:
        for rel, u in urls:
            print("   %s -> %s..." % (rel, u[:90]))
        return

    for rel, u in urls:
        dest = os.path.join(args.out, rel)
        f = next(f for r, f in items if r == rel)
        print("下载 %s ..." % rel)
        size = download(u, dest, url, f.get("file_size"),
                        f.get("file_md5") or None, f.get("file_sha1") or None)
        print("完成 %s (%d 字节)" % (dest, size))


if __name__ == "__main__":
    main()

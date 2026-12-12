---
name: "qq-file-download"
description: "Download files from QQ闪传 (qfile.qq.com) share links via the signed inner BatchDownload API. Invoke when the user gives a qfile.qq.com/q/... link or asks to download or check a QQ transfer file."
user-invocable: true
---

# QQ闪传文件下载

直接运行脚本，不要手动复现下面的请求细节：

```bash
python3 <skill_dir>/scripts/qq_dl.py <分享链接或分享码> [-o 输出目录] [--file 文件名]
python3 <skill_dir>/scripts/qq_dl.py <分享链接或分享码> --info   # 只校验链接/取地址
```

脚本只用 Python 标准库，无第三方依赖；支持断点续传、大小与 MD5/SHA1 校验、文件夹递归。

## 完整流程（脚本已实现，理解或手写时按此执行）

1. **抓分享页**：`GET https://qfile.qq.com/q/<code>`，UA 用普通浏览器 UA。页面含 `已过期/已失效` 即终止。
2. **解析 SSR 数据**：正则提取 `<script ... id="__NUXT_DATA__">...</script>`，按 Nuxt devalue 规则还原（**整数是数组索引，字符串/布尔/null 是字面量**）。从 `data` 中取：
   - `GetFileset` → `fileset_id`、`total_file_size`、`left_time`；
   - `GetFileList` → 文件 `name`、`file_size`、`file_md5`、`file_sha1`、`physical.id`（下载必需）、`physical.download_limit_status`、`is_dir`、`srv_fileid`。
3. **换下载地址**：
   `POST https://qfile.qq.com/http2rpc/gotrpc/noauth/trpc.qqntv2.richmedia.InnerProxy/BatchDownload`
   请求体（紧凑 JSON，字段顺序保持不变）：
   ```json
   {"req_head":{"agent":8},"download_info":[{"batch_id":"<physical.id>","scene":{"business_type":4,"app_type":22,"scene_type":5},"index_node":{"file_uuid":"<physical.id>"},"url_type":2,"download_scene":0}],"scene_type":103}
   ```
   请求头：
   | Header | 值 |
   |---|---|
   | `x-oidb` | `{"uint32_command":"0x9248", "uint32_service_type":"4"}` |
   | `cookie` | `uin=9000002;p_uin=9000002;qqweb_env=true` |
   | `x-device-id` | 32 位随机 hex |
   | `x-qq-ar-nonce` | 1–10000 随机整数 |
   | `x-qq-ar-timestamp` | 秒级时间戳 |
   | `x-qq-ar-signature` | `HMAC-SHA1(实际发送的 body 字符串 + nonce + timestamp, "9EB18BB9ED457684")` 的 hex |
   | `Content-Type` / `Referer` | `application/json` / 分享页 URL |

   返回 `data.download_rsp[].ret_code == "0"` 时取 `.url`，追加 `&filename=<urlencode(name)>`。每批最多 30 个文件。
4. **下载**：**用 GET + `Range`，不要用 HEAD**（HEAD 可能直接作废/返回 400）。有本地残留时 `Range: bytes=<已有大小>-` 续传；返回 200 则从头写。
5. **校验**：先比对字节数 `file_size`，再比对 `file_md5`/`file_sha1`（字段为空则跳过）。

其他命令号（`x-oidb`）：`GetFileList` = `0x93d4_1`，`GetFileset` = `0x93d3_1`，`GetFilesetIDByCode` = `0x93eb_2`。`BatchDownload` 只能用 `0x9248_4`，混用会 4001。

## 返回码速查

| 返回 | 含义 | 处理 |
|---|---|---|
| HTTP 401 / `retcode: 4001` `not authorized` | 签名或 `x-oidb` 错，**不是登录问题** | 检查签名串是否与实际 body 完全一致、命令号是否 `0x9248_4` |
| `170019015` 文件集不可见 | 分享被撤回/删除/设为不可见 | 让分享者重新分享 |
| `170019002` | 分享已失效或过期 | 换新链接 |
| `170018104/103/102` | 下载次数达上限 | 无法绕过 |
| `170018105/101` | 下载人数过多 | 稍后重试 |
| `download_limit_status` = 1/2 | 仅 QQ / QQ+微信可下载 | 需登录态 Cookie，属平台限制 |

## 易错点

- 签名必须覆盖**最终发送的那串 body**：紧凑 JSON（`separators=(',',':')`）、不重排字段、不后加字段；pretty print 或漏 `scene_type` 必 4001。
- 顶层 `scene_type`：普通浏览器 103（微信 100、微博 101、钉钉 102）。
- `scene` 是对象，不能写成字符串 `"business_type_4"`。
- 页面里的旧 `rkey` 会过期，必须每次走 `BatchDownload` 现换。
- 带提取码的分享脚本不做处理，需在页面先输入提取码后拿到新分享上下文。

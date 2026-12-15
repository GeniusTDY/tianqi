# 天启 H5 本地运行时调试环境

在无图形界面的服务器上加载《天启》H5 引擎（`app.js` + `data.json`），通过 Runtime API 构造对象、读写属性、截图，用于坐标/尺寸/缩放逻辑排查与画面级回归。

- **适用**：对象被引擎重置、属性写入无效、尺寸来源判定、界面几何与像素回归。
- **前提**：使用 APK 解出的完整素材，并启用本文的「按需加载贴图」。
- **替代方案**：旧版 `work/slim` 目录为占位素材版，仅可用于几何验证。

---

## 1. 环境构成

| 组件 | 说明 |
|---|---|
| 引擎 | APK 解出的 `assets/www/`（`app.js`、`data.json`、`index.html`、`assets/`） |
| 浏览器 | puppeteer 自带 Chrome，如 `/root/.cache/puppeteer/chrome/linux-<ver>/chrome-linux64/chrome` |
| 驱动 | 原生 CDP + WebSocket（Node 18+ 内置），不依赖 Playwright / Puppeteer 库 |
| 静态服务 | 自建 Node 服务，HTTP/1.1 + keep-alive（见 §3.3） |
| 磁盘占用 | 完整素材解压后约 1.1 GB |

### 1.1 素材版本核对

| 项 | 实测值 |
|---|---|
| `TianQi.apk` | 1,118,553,202 B，MD5 `7a83bb69bd21e9109083fc97ec36f1e4` |
| `assets/www` | 8,595 个文件 / 1,076 MB |
| `assets/images` | 8,435 张 / 1,016 MB |
| APK `data.json` | 20,359,019 B，MD5 `1be0e61edfb07edeb7389033b2f62e43` |
| 补丁 `data.json` | 同上，**md5 完全一致** |
| `autoRuntime.js` | APK 58,830 B → 补丁 60,145 B（唯一实质差异） |

补丁内其余图片在 APK 中均已存在且 MD5 一致。因此 **「APK + 最新补丁」等价于：解出 www 后仅替换 `autoRuntime.js`**，不存在 `data.json` 版本错配风险。

---

## 2. 系统依赖

```bash
ldd /root/.cache/puppeteer/chrome/linux-*/chrome-linux64/chrome | grep "not found"

apt-get install -y --no-install-recommends \
  libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 \
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libxtst6 \
  libgbm1 libxkbcommon0 libpango-1.0-0 libcairo2 libasound2t64
```

环境重置后依赖库会丢失，典型报错：`error while loading shared libraries: libatk-1.0.so.0`。

---

## 3. 构建步骤

### 3.1 解包与打补丁

```bash
mkdir -p /workspace/work/fullapk
unzip -o /workspace/work/apk/TianQi.apk 'assets/www/*' -d /workspace/work/fullapk
cp <patch>/autoRuntime.js /workspace/work/fullapk/assets/www/autoRuntime.js
ls /workspace/work/fullapk/assets/www        # app.js data.json index.html assets
```

### 3.2 目录约定

| 目录 | 素材 | 用途 |
|---|---|---|
| `work/fullapk/assets/www` | 完整（1,016 MB 真实图片） | 几何 + 画面回归 |
| `work/slim/assets/www` | 占位（7,948/8,404 张为 1×1） | 仅几何验证 |

### 3.3 静态服务

必须走 HTTP：引擎通过 XHR 读取 `data.json` 与贴图，`file://` 会被同源策略拦截。

服务需满足三项：HTTP/1.1 keep-alive、小文件内存缓存、缓存按 `mtime` 失效（否则修改文件后页面仍拿旧内容）。

```js
const cache = new Map();
function load(p) {
  const st = fs.statSync(p);
  const c = cache.get(p);
  if (c && c.mtime === st.mtimeMs && c.size === st.size) return c;
  const buf = fs.readFileSync(p);
  const rec = { buf, mime: MIME[path.extname(p).toLowerCase()], mtime: st.mtimeMs, size: st.size };
  cache.set(p, rec);
  return rec;
}
```

```bash
node server.js /workspace/work/fullapk/assets/www 8080
```

吞吐对比（2,000 个贴图请求）：`python3 -m http.server` **370 rps**（单线程 + HTTP/1.0 短连接），Node 服务 **1,289 rps**；同一份资源进入首个布局的耗时由 **87s 降至 23s**。

### 3.4 启动浏览器

```js
spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=9300', '--no-sandbox',
  '--disable-dev-shm-usage', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--window-size=1280,720', '--user-data-dir=/tmp/cp9300'
]);
```

无 GPU 时必须启用 SwiftShader，否则引擎 WebGL 初始化失败。连接流程：`GET /json/version` 取 `webSocketDebuggerUrl` → `Target.createTarget` → `Target.attachToTarget({flatten:true})` → 以 `sessionId` 发送 `Page.*` / `Runtime.*`。

### 3.5 页面启动桩（两项必需）

#### （1）prompt 桩

`cordova.js` 判定平台为 android，采用 prompt 同步桥：`androidExec.init()` 弹一次 `prompt('','gap_init:…')`，随后每 50 ms 轮询再弹一次。无头环境无人关闭，主线程永久阻塞。

**症状**：`Runtime.evaluate` 全部超时、`Page.javascriptDialogOpening type=prompt`、贴图请求数为 0、`Fetch.requestPaused` 计数为 0。表面似"加载卡住"，实为模态框阻塞。

```js
window.prompt = () => null;
window.alert = () => {};
window.confirm = () => true;
```

#### （2）deviceready 触发

`app.js` 的启动分支为 `if (window.cordova) document.addEventListener('deviceready', …)`。桥被桩掉后事件永不触发，引擎停留 0%。

```js
// 页面 load 之后
window.cordova.fireDocumentEvent('deviceready');
```

等价的手动引导（兜底方案）：

```js
window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
const rt = window.cr_createRuntime({ projectDataUrl: undefined, exportType: 'h5' });
window.xfruntime = rt;
rt.requestProjectData();
```

#### 注入方式

本机 `Page.addScriptToEvaluateOnNewDocument` 不可靠：返回 `{identifier:"1"}` 但脚本未执行（`window.prompt` 仍为 native）。改用文件注入，位置必须在 `cordova.js` 之前：

```html
<script src="__tq_test_stub.js"></script>
```

> 该桩文件仅用于本地回归，不得打入发布包。

### 3.6 按需加载贴图

启动时引擎遍历 `data.json` 中全部 8,287 个贴图引用（约 8,400 次 `src` 赋值）。未命中白名单的贴图替换为 1×1，避免下载与解码；命中白名单的加载真实像素。

**可行性依据**：`xf.updateFrameUV` 仅在 `frame.width === 0` 时采用图片尺寸；`data.json` 中每个 frame 均带真实宽高，因此替换为 1×1 不影响任何几何计算。

```js
const ONE = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const allow = new URLSearchParams(location.search).get('tqallow')?.split(',') ?? null;

const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
Object.defineProperty(HTMLImageElement.prototype, 'src', {
  configurable: true,
  get: d.get,
  set(v) {
    if (typeof v === 'string' && v.includes('assets/images/')) {
      const base = v.replace(/^.*\//, '').split('?')[0];
      const ok = /^tq_/.test(base) || allow?.includes(base);   // tq_* 为补丁自带素材，始终放行
      if (!ok) { window.__TQ_TEX_BLOCKED__ = (window.__TQ_TEX_BLOCKED__ || 0) + 1; v = ONE; }
      else { window.__TQ_TEX_LOADED__ = (window.__TQ_TEX_LOADED__ || 0) + 1; }
    }
    d.set.call(this, v);
  }
});
```

**白名单生成**：先取目标布局实际使用的类型名，再由类型名映射贴图文件名。

```js
// ① 运行中布局的可见实例类型
const names = [];
for (const t of rt.types_by_index) {
  if (!t?.instances?.length) continue;
  for (const o of t.instances) {
    if (o && !o.isDestroyed && o.layer?.layout === rt.running_layout && o.visible !== false) {
      names.push(t.name);
      break;
    }
  }
}
```

```js
// ② data.json 的 project[3] 为对象类型表；按类型名反查贴图并去重
const types = JSON.parse(fs.readFileSync('data.json', 'utf8')).project[3];
const allow = new Set();
for (const t of types) {
  if (!Array.isArray(t) || !names.includes(t[0])) continue;
  for (const u of JSON.stringify(t).match(/assets\/images\/[^"]+?\.(webp|png)/g) ?? []) {
    allow.add(u.replace(/^.*\//, ''));
  }
}
// 启动地址：index.html?tqallow=<encodeURIComponent([...allow].join(','))>
```

实测（完整素材 + 登录界面白名单）：`blocked=8370 / loaded=29`，23s 进入 `登录界面`，截图为真实画面。

---

## 4. 运行时校验

```js
const rt = window.xfruntime;
const type = rt.types_by_index.find(t => t && t.name === '确定层数按钮');
const layer = rt.running_layout.layers.find(l => l.visible !== false);
const o = rt.createInstance(type, layer, 600, 360);
```

### 4.1 帧模型（影响所有校验）

| 机制 | 表现 | 处理 |
|---|---|---|
| 延迟注册 | `createInstance` 仅写入 `rt.createRow`，下一帧才进入 `type.instances` | 校验前推帧 |
| 主循环可能停摆 | 页面 rAF 正常（~60 fps），但 `rt.tickcount` 卡住不动 | 手动 `rt.tick()` 恢复 |
| 渲染帧率低 | SwiftShader 下实测 4–15 fps | 不用"等待 N 秒"作为同步手段 |

主循环停摆原因：`tick` 在函数开头注册下一帧，帧内异常或 `isSuspended` 都会中断调度链。手动推帧亦为确定性校验的推荐做法：

```js
for (let i = 0; i < 5; i++) { rt.tick(); await new Promise(r => setTimeout(r, 60)); }
```

### 4.2 校验手法

- **写后读**：修改 `o.width` / `o.x`，推一帧后复读，判断引擎是否每帧重置。
- **尺寸来源**：对比 `type.all_frames[0].width/height` 与 `o.width`，判断来自帧还是图片。
- **纹理**：`window.xf.loadTextures(type)` 后检查 `frame.webGL_texture`、`texture_img.naturalWidth`。
- **NaN 防护**：写入 `undefined`，确认代码路径不会把 0 / NaN 写入宽高。
- **截图**：`Page.captureScreenshot` 输出 PNG，直接核对画面。

---

## 5. 常驻 harness

一次启动、多次检查，避免重复支付约 23s 启动成本。

| 脚本 | 职责 |
|---|---|
| `server.js` | 静态服务（keep-alive + mtime 失效） |
| `boot.js` | 启动 Chrome → 触发 deviceready → 等待 `running_layout` → 常驻（`CDP_PORT`、`TEX_TYPES`） |
| `ev.js` | 附着常驻页面求值：`node ev.js '<expr>'` 或 `-f script.js` |
| `shot.js` | 截图：`node shot.js out.png` |

```bash
node server.js /workspace/work/fullapk/assets/www 8080 &
CDP_PORT=9340 TEX_TYPES='登录界面背景,登录输入窗口,账号登录按钮,交互UI' node boot.js &
CDP_PORT=9340 node ev.js 'JSON.stringify({lay: xfruntime.running_layout.name, p: Math.round(xfruntime.progress)})'
CDP_PORT=9340 node shot.js /workspace/work/audit/shot.png
```

---

## 6. 资源与限制

- 音频不参与启动加载：`preloadSounds = true`，实测启动期仅请求 2 个 media 文件；4 个字体文件全量加载。
- 未进入白名单的对象以 1×1 拉伸渲染，属预期行为，不代表代码缺陷。
- 全量加载真实素材会显著延长启动时间（8,400 张 × 真实解码）。

---

## 7. 故障排查

| 现象 | 原因 / 处理 |
|---|---|
| Chrome 启动即退出 | 缺少 `libnss3`、`libgbm1`、`libatk-1.0.so.0`，用 `ldd` 查 `not found` 补齐 |
| 页面白屏、控制台 WebGL 报错 | 缺少 `--enable-unsafe-swiftshader --use-angle=swiftshader` |
| `Runtime.evaluate` 全部超时、贴图 0 请求 | cordova prompt 桥弹出模态框 → 桩掉 `window.prompt` |
| 进度恒为 0、无 `xfruntime` | 未触发 `deviceready` → `cordova.fireDocumentEvent('deviceready')` |
| 注入脚本"返回成功但不生效" | `Page.addScriptToEvaluateOnNewDocument` 不可靠 → 改用 `index.html` 首个 `<script>` |
| 修改 `index.html` 后页面仍是旧内容 | 服务端内存缓存未按 `mtime` 失效 |
| `createInstance` 成功但 `type.instances` 为空 | 实例在 `createRow` 中等待下一帧 → 显式 `rt.tick()` |
| `rt.tickcount` 不增长、逻辑不执行 | 引擎主循环已停 → 手动 `rt.tick()` 恢复 |
| `running_layout` 恒为 null | `data.json` 未加载完（延长轮询）；或未调用 `requestProjectData()` |
| 截图全黑或呈色块 | 对象未进入贴图白名单 → 将类型名加入 `TEX_TYPES` |

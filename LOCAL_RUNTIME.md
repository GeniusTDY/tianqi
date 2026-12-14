# 天启 H5 本地运行时调试环境

用于在无图形界面的服务器上加载《天启》H5 引擎（`app.js` + `data.json`），直接调用 Runtime API 构造对象、读写属性、截图，从而在不依赖真机的情况下验证坐标/尺寸/缩放逻辑。

> 适用：排查「对象被引擎重置」「属性写入无效」「尺寸来源」这类问题。
> 不适用：验证真实画面效果 — 见文末「已知限制」。

---

## 一、前置条件

| 项 | 说明 |
|---|---|
| 引擎文件 | 从 APK 解出的 `assets/www/`（含 `app.js`、`data.json`、`index.html`、`assets/`） |
| Chrome | 可用 puppeteer 自带的 Chrome，例如 `/root/.cache/puppeteer/chrome/linux-<ver>/chrome-linux64/chrome` |
| Playwright | 例如 `/root/.npm/_npx/<hash>/node_modules/playwright`，用绝对路径 `require` 更稳 |
| Python | 仅用于起静态文件服务 |

---

## 二、步骤

### 1. 准备引擎目录

```bash
mkdir -p /workspace/work/slim
# 把 APK 里的 assets/www 解到这里
unzip -o 天启.apk 'assets/www/*' -d /workspace/work/slim
ls /workspace/work/slim/assets/www   # 应看到 app.js data.json index.html assets
```

### 2. 安装 Chrome 依赖的系统库

先定位缺哪些库：

```bash
ldd /root/.cache/puppeteer/chrome/linux-*/chrome-linux64/chrome | grep "not found"
```

按缺失项安装（Debian/Ubuntu）：

```bash
apt-get install -y --no-install-recommends libnspr4 libnss3
apt-get install -y --no-install-recommends \
  libatk1.0-0 libatk-bridge2.0-0 libxcomposite1 libxdamage1 \
  libatspi2.0-0 libxtst6 libgbm1 libxkbcommon0 \
  libpango-1.0-0 libcairo2 libasound2t64
```

> `libgbm1`、`libnss3` 缺失时 Chrome 直接启动失败；`libatk-*`、`libatspi` 缺失时报 `error while loading shared libraries`。

### 3. 启动静态文件服务

```bash
cd /workspace/work/slim/assets/www
python3 -m http.server 8080
```

必须走 HTTP。引擎通过 XHR 读取 `data.json` 与图片，`file://` 会被同源策略拦截。

### 4. 用 Playwright 启动 headless Chrome

关键参数：

```js
const { chromium } = require('/root/.npm/_npx/<hash>/node_modules/playwright');

const browser = await chromium.launch({
  executablePath: '/root/.cache/puppeteer/chrome/linux-<ver>/chrome-linux64/chrome',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
});
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
```

- `--no-sandbox`：容器内 root 运行必需；
- `--use-gl=swiftshader` + `--enable-unsafe-swiftshader`：无 GPU 时用软件光栅化跑 WebGL，否则引擎初始化 WebGL 会失败；
- viewport 用 1200×700，与项目设计分辨率一致。

### 5. 按引擎的启动顺序引导 runtime

```js
await page.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'load' });

await page.evaluate(() => {
  window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
  const rt = window.cr_createRuntime({ exportType: 'html5', isMiniGame: false });
  window.xfruntime = rt;
  rt.requestProjectData && rt.requestProjectData();   // 异步加载 data.json
});

// 轮询等待布局真正加载完成（data.json 约 20MB，首次较慢）
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(5000);
  const lay = await page.evaluate(
    () => (window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null
  );
  if (lay) break;
}
```

要点：

- 不注入 `xf.gameInfo` 会卡在登录/校验分支；
- `cr_createRuntime` 是引擎暴露的入口，`exportType:'html5'`；
- 布局未加载完时 `createInstance` 拿不到 layer，必须等 `running_layout` 出现。

### 6. 构造对象并验证

```js
const r = await page.evaluate(() => {
  const rt = window.xfruntime;
  const list = rt.types_by_index || [];
  const type = list.find(t => t && t.name === '挑战之路面板');
  const layout = rt.running_layout;
  const layer = layout.layers[layout.layers.length - 1];
  layer.visible = true;

  const o = rt.createInstance(type, layer, 589, 357);   // 返回前即可读到 width/height
  window.__o = o;
  return { w: o.width, h: o.height, tex: !!o.curWebGLTexture, frame: o.curFrame && o.curFrame.width };
});
console.log('CREATE', r);

await page.screenshot({ path: '/workspace/work/shot.png' });
```

常用验证手法：

- **写后读**：改 `o.width/o.x`，等一帧，看是否被引擎改回（判断「引擎每帧重置」是否成立）；
- **帧来源**：读 `type.all_frames[0].width/height` 与 `o.width` 对比，判断实例尺寸来自帧还是图片；
- **纹理**：`window.xf.loadTextures(type)` 后检查 `frame.webGL_texture`、`texture_img.width`；
- **NaN 防护**：故意写入 `undefined`，确认代码路径不会把 0/NaN 写进宽高。

---

## 三、完整示例脚本

`mod3.js`（节选，可直接运行）：

```js
const { chromium } = require('/root/.npm/_npx/<hash>/node_modules/playwright');

(async () => {
  const b = await chromium.launch({
    executablePath: '/root/.cache/puppeteer/chrome/linux-<ver>/chrome-linux64/chrome',
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
  });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  p.on('pageerror', e => console.log('ERR:', (e.stack || e.message).slice(0, 160)));

  await p.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(1500);

  await p.evaluate(() => {
    window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
    window.xfruntime = window.cr_createRuntime({ exportType: 'html5', isMiniGame: false });
    window.xfruntime.requestProjectData && window.xfruntime.requestProjectData();
  });

  for (let i = 0; i < 40; i++) {
    await p.waitForTimeout(5000);
    const lay = await p.evaluate(
      () => (window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null
    );
    if (lay) break;
  }

  const info = await p.evaluate(() => {
    const rt = window.xfruntime;
    const t = (rt.types_by_index || []).find(x => x && x.name === '挑战之路面板');
    if (!t) return 'type missing';
    try { window.xf.loadTextures(t); } catch (e) { return 'loadTextures err ' + e.message; }
    const f = (t.all_frames || [])[0];
    return {
      loaded: !!t.has_loaded_textures, tex: !!(f && f.webGL_texture),
      fw: f && f.width, fh: f && f.height,
      img: f && f.texture_img && { w: f.texture_img.width, h: f.texture_img.height }
    };
  });
  console.log('LOAD', JSON.stringify(info));

  const created = await p.evaluate(() => {
    const rt = window.xfruntime;
    const t = (rt.types_by_index || []).find(x => x && x.name === '挑战之路面板');
    const lay = rt.running_layout;
    const L = lay.layers[lay.layers.length - 1];
    L.visible = true;
    const o = rt.createInstance(t, L, 589, 357);
    window.__o = o;
    return { w: o.width, h: o.height, tex: !!o.curWebGLTexture };
  });
  console.log('CREATE', JSON.stringify(created));

  await p.waitForTimeout(1200);
  await p.screenshot({ path: '/workspace/work/shot_full.png' });

  const scaled = await p.evaluate(() => {
    const o = window.__o; o.width = 1180; o.height = 598; o.bbox_changed = true;
    return { w: o.width, h: o.height };
  });
  console.log('SCALED', JSON.stringify(scaled));

  await b.close();
})();
```

运行：

```bash
node mod3.js
```

---

## 四、已知限制

本地这份 `slim` 目录里的图片**全是 1×1 占位图**（`texture_img` 为 1×1、`webGL_texture` 为空），原因是解包时没有带完整素材。

因此：

- ✅ 可以验证：实例初始尺寸、属性写入是否生效、是否被引擎重置、帧尺寸与图片尺寸的关系、NaN/0 拦截、事件执行顺序；
- ❌ 不能验证：真实画面是否显示、纹理是否正确、视觉对齐。

需要看真实渲染时，改为**设备端诊断**：在补丁里注入一段代码，把关键对象的 `name / x / y / width / height / 当前动画` 渲染成屏幕左上角的一行文字，让用户截图回传。已验证有效（挑战之路面板尺寸、兑换窗口 993×564、8 个商品图标的真实锚点都是这样拿到的）。

---

## 五、常见问题

| 现象 | 原因 / 处理 |
|---|---|
| Chrome 启动即退出 | 缺 `libnss3`、`libgbm1` 等，用 `ldd` 查 `not found` 补齐 |
| 页面白屏、控制台报 WebGL 错误 | 缺少 `--use-gl=swiftshader --enable-unsafe-swiftshader` |
| `data.json` 读取失败 | 用了 `file://`，改用 `python3 -m http.server` |
| `running_layout` 一直为 null | `data.json` 未加载完（约 20MB），延长轮询；或未调用 `requestProjectData()` |
| `createInstance` 报 layer 为空 | 同上，布局未就绪 |
| 截图全黑/透明 | 图片为 1×1 占位图，属预期，不代表代码有问题 |

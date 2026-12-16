# 天启 H5 本地运行时调试环境

用于在无图形界面的服务器上加载《天启》H5 引擎（`app.js` + `data.json`），直接调用 Runtime API 构造对象、读写属性、裁剪精灵帧截图，从而在不依赖真机的情况下验证逻辑与画面。

> 适用：立绘/动画取值、坐标尺寸、属性被引擎重置、事件执行顺序、数据表内容。
> 素材：自 2026-12 起已换成最新 APK 的完整素材（不再是占位图），可以看真实画面。

---

## 一、当前基线（重要）

| 项 | 值 |
|---|---|
| 引擎目录 | `/workspace/work/slim/assets/www` |
| `app.js` | 2,609,294 字节（最新 APK 版，支持新数据的 `type 20` 参数分支） |
| `index.html` | 64,831 字节（自带启动页覆盖层 + `cr_createRuntime` 包装） |
| `autoRuntime.js` | 136,702 字节（APK 自带版 + 本项目补丁：数字输入过滤、层数预填、道具页网格对齐等） |
| `data.json` | 20,359,202 字节，md5 `938290b46988e24f3ffc6fe038e3fc88`（含第七节的数据修改） |
| 素材 | 1.1GB / 8,533 个文件（`work/slim/assets/www/assets`，**不进 git**） |
| APK 备份 | `/run/shared/tianqi/TianQi-1.0.4.apk`（1,118,585,946 字节） |

补丁基线为 **v3.11.624**：`data.json` 含第七节全部修改；`autoRuntime.js` 只做引擎层补丁，不改数据。

### 素材不进 git，怎么恢复

`.gitignore` 已排除 `work/slim/assets/www/assets/`。工作区被重置后：

```bash
mkdir -p /tmp/apk
unzip -q -o /run/shared/tianqi/TianQi-1.0.4.apk 'assets/www/*' -d /tmp/apk
rsync -a /tmp/apk/assets/www/assets/ /workspace/work/slim/assets/www/assets/
```

若 `/run/shared` 里的 APK 也没了，需重新下载（见文末「重新获取 APK」）。

---

## 二、前置条件

| 项 | 说明 |
|---|---|
| 引擎文件 | `assets/www/`（`app.js`、`data.json`、`index.html`、`assets/`） |
| Chrome | `/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome` |
| Playwright | `npm i playwright-core` 到 `/root/pw`，用绝对路径 `require('/root/pw/node_modules/playwright-core')` |
| Python | 起静态文件服务（或直接用 Node 写 20 行静态服务） |

### 系统库（缺了 Chrome 直接起不来）

```bash
apt-get update -qq
apt-get install -y --no-install-recommends \
  libatk1.0-0t64 libatk-bridge2.0-0t64 libatspi2.0-0t64 \
  libgbm1 libxkbcommon0 libpango-1.0-0 libcairo2 \
  libnss3 libnspr4 libasound2t64 libcups2 libxtst6 \
  libxcomposite1 libxdamage1 libxrandr2 libxfixes3 libdrm2

ldd /root/.cache/puppeteer/chrome/linux-*/chrome-linux64/chrome | grep 'not found'   # 应为空
```

> 本机是 Ubuntu 24.04，包名带 `t64` 后缀；只装不带后缀的会静默装不上，报 `libatk-1.0.so.0: cannot open shared object file`。

---

## 三、启动 runtime

必须走 HTTP（`file://` 会被同源策略拦住读 `data.json`）。

```js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/root/pw/node_modules/playwright-core');
const root = '/workspace/work/slim/assets/www';

const mime = { '.html':'text/html', '.js':'application/javascript', '.json':'application/json',
               '.webp':'image/webp', '.png':'image/png', '.css':'text/css', '.mp3':'audio/mpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  fs.readFile(path.join(root, p), (e, d) => {
    if (e) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise(r => server.listen(8099, '127.0.0.1', r));

const browser = await chromium.launch({
  executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  headless: true
});
const page = await browser.newPage({ viewport: { width: 1334, height: 750 } });

// 本地没有原生桥：先把 gameInfo 兜住，否则存档 SDK 初始化会抛 substring 错误
await page.addInitScript(() => {
  const GI = { projectId: '282013f1586a54815e858738011f6bf172663', playerId: '0',
               appId: '122013006321', version: '1.0.0', deviceId: 'h5' };
  let cur = GI;
  window.xf = window.xf || {};
  Object.defineProperty(window.xf, 'gameInfo', {
    configurable: true,
    get() { return cur; },
    set(v) { if (v && v.projectId) cur = v; }   // 引擎会写回空对象，丢弃它
  });
});

await page.goto('http://127.0.0.1:8099/index.html', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2500);
await page.evaluate(() => {
  window.cr_createRuntime({ projectDataUrl: window.cr_previewProjectDataUrl, exportType: 'preview' });
});
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(2000);
  if (await page.evaluate(() => !!(window.xfruntime && window.xfruntime.running_layout))) break;
}
```

要点：

- `cr_createRuntime` 在新版 `index.html` 里被包了一层（等 `ready` 后再调原始实现），必须传 `{ projectDataUrl, exportType: 'preview' }`；
- `xf.gameInfo` 必须注入，否则 `app.js` 在存档 SDK 初始化处报 `Cannot read properties of undefined (reading 'substring')`；用 getter/setter 兜住，防止被引擎写回空对象；
- 启动后默认停在 `登录界面`，`data.json` 约 20MB，首次加载 10~30 秒；完整走进游戏约 60~90 秒。

### 登录与读档（纯本地，不需要服务器）

`登录界面` 打开时会先弹「版本更新公告」（层 `版本更新`），它盖在登录面板上方，**必须先关掉**，否则点登录按钮无效。

| 步骤 | 对象 | 坐标（1200×700 设计坐标） |
|---|---|---|
| 关公告 | `版本更新按钮关闭` | 1030, 140 |
| 填账号 | `多多号输入框` | 414, 493 |
| 填密码 | `密码输入框` | 414, 541 |
| 登录 | `账号登录按钮` | 808, 533 |

点击要按 canvas 实际 `boundingRect` 换算：`rect.left + x * rect.width / 1200`（y 同理除以 700）。点完登录依次进入 `数据载入界面` → `加载界面` → 地图。

**读档**：游戏用 localForage，库名 `localforage`、store `keyvaluepairs`，值就是存档里那个 JSON 字符串原文。写入时机要在**创建 runtime 之后、点登录之前**：

```js
await page.evaluate(async (kv) => {
  const open = n => new Promise((res, rej) => { const r = indexedDB.open(n); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const db = await open('localforage');
  const tx = db.transaction('keyvaluepairs', 'readwrite'), st = tx.objectStore('keyvaluepairs');
  kv.forEach(it => st.put(it[1], it[0]));          // [key, 字符串]
  await new Promise(r => { tx.oncomplete = r; tx.onerror = r; });
  db.close();
}, SAVEKV);                                        // SAVEKV = Object.entries(save.json)
```

验证读档成功：「亚比道具数组」实例的 `arr[0].length - 1` 等于存档里的道具条数（实测 21）。若为 0，说明存档没写进去或写入时机在登录之后。

---

## 四、验证立绘 / 动画取值（天启之塔为例）

游戏给「天启之塔挑战图标」挑动画的逻辑，是读「天启之塔挑战进度」第 0 列第 N 行（N=`天启之塔层数指针`）的 BOSS 序号串，再查「BOSS信息数组」：

| 分支 | 取值 | 备注 |
|---|---|---|
| 单 BOSS（串长 ≤ 3） | 第一个数 | `int(str(串))` |
| 双 BOSS（串长 > 3） | 第二个数 | `int(tokenat(str(串),1,","))` |

验证脚本（读表 → 取名字 → 裁精灵帧 → 存图）：

```js
const shots = await page.evaluate(async () => {
  const rt = window.xfruntime;
  const T = n => (rt.types_by_index || []).find(t => t && t.name === n);
  const tbl = T('天启之塔挑战进度'), nm = T('BOSS信息数组'), icon = T('天启之塔挑战图标');
  const out = [];
  for (const f of [30, 31, 35, 40]) {
    const cell = String(tbl.instances[0].arr[0][f][0]);
    const id = cell.indexOf(',') >= 0 ? parseInt(cell.split(',')[1], 10) : parseInt(cell, 10);
    const name = String(nm.instances[0].arr[0][id][0]);
    const a = (icon.animations || []).find(x => x.name === name);
    if (!a) { out.push({ floor: f, cell, id, name, err: 'no anim' }); continue; }
    const fr = a.frames[0];
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = fr.texture_file; });
    const cv = document.createElement('canvas');
    cv.width = fr.width; cv.height = fr.height;
    cv.getContext('2d').drawImage(img, fr.offx, fr.offy, fr.width, fr.height, 0, 0, fr.width, fr.height);
    out.push({ floor: f, cell, id, name, w: fr.width, h: fr.height, data: cv.toDataURL('image/png') });
  }
  return out;
});
```

当前数据下的结果：

| 层 | 表内序号 | BOSS |
|---|---|---|
| 30 | `87,88` | 圣辉狼王 |
| 31 | `119` | 龙·斗罗明王 |
| 35 | `123,124` | 圣帝奥天 |
| 40 | `129,130` | 傲月武神 |

**素材结构**：立绘不是一图一角色，而是精灵表 `assets/images/2649369830.webp`（375KB），每个动画帧记录 `texture_file` + `offx/offy/width/height`，必须按区域裁切才能看到正确的那张。直接读 `animations[0]` 只会拿到第一个角色（圣光修罗）。

---

## 五、已知限制与已确认的“正常报错”

| 现象 | 结论 |
|---|---|
| `Unknown parameter type: 20` | 新版数据里有 24 处参数用了 `type 20`（对象 478、动作 78 的一条批量赋值）。引擎新旧版本都会报，**原版 APK 同样报**，不影响加载，属数据/引擎不一致，不要试图改数据去“修”它 |
| `Cannot read properties of undefined (reading 'substring')` | 没注入 `xf.gameInfo`，见第三节 |
| `running_layout` 一直为 null | `data.json` 未加载完，延长轮询；或没传 `projectDataUrl` |
| `createInstance` 报 `... .length of undefined` | 手动建实例会踩到多层包装；不必手动建，按第三节「登录与读档」进入真实界面即可 |
| `rt.changelayout(...)` 后对象/图标不生成 | 手动切布局时布局内的创建事件不跑；走正常登录流程就没有这个问题 |

---

## 六、重新获取 APK

QQ 文件分享页的下载直链是**一次性 rkey**，必须用浏览器会话现场取：

1. Playwright 打开 `https://qfile.qq.com/q/<分享id>`，等 5 秒；
2. 点「下载全部」，监听 `download` 事件拿到 URL，同时抓 `BatchDownload` 接口响应里的 `download_rsp[0].url`；
3. 立刻用 `curl -L -C -` 下载，带上浏览器的 `User-Agent` 和完整 `Cookie`（rkey 与 UA/Cookie/IP 绑定），加 `--speed-limit 1024 --speed-time 60` 防卡死，断了就 `-C -` 续传；
4. 下载完核对大小，再 `unzip -q -o ... 'assets/www/*'`。

脚本样例在 `/root/pw/dl.js`（会话重装后需重建）。

---

## 七、data.json 里已做的修改（v3.11.618~619）

1. **立绘取数表达式**（2 组共 4 处，`sid` 落在塔地图与塔战斗事件里）
   - `int(mid(str(挑战进度[0,层数指针]),0,2))` → `int(str(挑战进度[0,层数指针]))`
   - `int(mid(str(挑战进度[0,层数指针]),3,2))` → `int(tokenat(str(挑战进度[0,层数指针]),1,","))`
   原写法固定截两位：1~30 层是两位数所以对，31~40 层是三位数，`"119"` → `"11"` → 查到第 11 行（噬月武神）。
2. **「天启之塔挑战进度」补到 41 行**（表头 + 1~40 层），31~40 行 BOSS 序号为 `119 / 120 / 121 / 122 / 123,124 / 125 / 126 / 127 / 128 / 129,130`，通过/领奖列为「未通过 / 未领取」。
3. **BOSS_2 的「站立」动画 loop=false → true**（17 个：苍炎战神/极冰海牙/炼狱狮王/烈焰凤凰/龙刃/冥焰夜王/奇灵王/圣光修罗/噬月武神/源/达鲁/巨人守卫/科克/狂暴天狼/雷帝神…）。其余 78 个本来就是 true，属数据不一致；不动的话待机播一遍就停在最后一帧。`autoRuntime.js` 里对应的「复制动画改 loop」只在遇到 `loop` 仍为 false 时才走。
4. **删掉调试残留动作**：对象「按钮_13」的点击事件里有一条 `设置 天启之塔最高纪录 = 25`（写死常量），会把玩家纪录直接压到 25。该动作已从事件里移除，事件保留为空。

> 还没数据化的（原因写在代码注释里）：地图 BOSS 待机立绘（需要新建实例/调层级/复制动画，数据表达不了）、商店与面板的逐帧坐标补偿（游戏会按自己的网格重置位置）、文本自适应高度（引擎按文本对象 height 建画布裁剪）、背包属性图标居中（事件里写死 (70,17)/(124,17)，各属性图尺寸不同，单一常量无解）。

改数据脚本思路：先 `JSON.parse` 全量，在解析树里按结构定位节点，取 `JSON.stringify(节点)` 作为原文锚点做定点文本替换（不要整体重新序列化 20MB，会改变浮点与格式），替换后再 `JSON.parse` 校验一遍。

---

## 八、autoRuntime.js 补丁分类：哪些本该进数据

`autoRuntime.js` 里每个补丁都做了判定，只有「数据本身错了」的才回写 `data.json`，其余是引擎能力/交互限制，数据层无解。

| 补丁 | 落点 | 能否数据化 | 依据 |
|---|---|---|---|
| 塔 31~40 层立绘与战斗 BOSS | data.json | ✅ 已做 | `mid(串,0,2)` 截两位，三位数被截错 |
| 塔进度表 31~40 行 | data.json | ✅ 已做 | 表只到第 30 行 |
| BOSS_2「站立」循环 | data.json | ✅ 已做 | 17 个对象 `loop=false`，另 78 个为 true，属数据不一致 |
| 调试残留 `最高纪录 = 25` | data.json | ✅ 已做 | 「按钮_13」点击事件里的写死常量 |
| 道具格数量上限 9999 | autoRuntime | ❌ | 数量文本由事件动态创建，数据里没有单一常量 |
| 道具页图标缩进格子并居中 | autoRuntime | ❌ | 见下节：图标每道具一个类型、格子是底图烤图 |
| 文本自适应高度 | autoRuntime | ❌ | 引擎按文本对象 height 建画布裁剪 |
| 商店/面板逐帧坐标补偿 | autoRuntime | ❌ | 游戏按自己的等距网格把位置重置回去 |
| 输入过滤、弹窗预填、点门洞、下一层按钮 | autoRuntime | ❌ | 交互与引擎能力，不是数据错误 |

### 道具页图标对齐（v3.11.624）

亚比信息 →「道具」页的图标是**每个道具各自一个对象类型**（性格改造卡、超级摇摇果实…几十个），而浅蓝方格是**烤在面板底图里的**（诊断 `cells=0`）。所以按类型名白名单找图标、按实例找格子都必然落空。

`pageGrid()` 的做法：页面可见时收集所有可见精灵 → 按 y 聚行（容差 32）→ 行内相邻中心距极差 ≤4 才认定为等距网格 → 节距取中位数 × 0.78 得格子边长 → 图标等比缩进（只缩不放），中心不动。页面不可见时是空操作。

实测（设计坐标）：列中心 `692 / 772 / 852 / 932 / 1012`，行中心 `188 / 268 / 348`，节距 80，格子边长 62.4；`超级摇摇果实` 由 81×82 缩到 62×62，本来就小的卡片（52×53）不动。

打开方式：`亚比背包` @1079,638 → `道具界面按钮` @864,85。

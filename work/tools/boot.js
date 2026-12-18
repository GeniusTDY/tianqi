/* 本地引擎启动器：补齐 cordova 原生桩 + 触发 deviceready + 等待布局。
   用法: node /workspace/work/tools/boot.js [目标布局名] [最长等待秒数] [截图名]
   说明（这轮定位到的根因）：
   1) 浏览器里 cordova 的 deviceready 永远不会触发；
   2) app.js 里有个启动阶段 Promise 监听 deviceready 并调用
      cordova.plugins.ThinkFlyDeviceInfo.getDeviceInfo，缺失时直接抛错，
      该 Promise 永远 pending —— 表现就是启动页停在 45%（CSS 动画上限）不再前进。
   所以这里先补 ThinkFlyDeviceInfo 桩，再触发 deviceready。 */
const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const WANT = process.argv[2] || '登录界面';
const MAXS = parseInt(process.argv[3] || '120', 10);
const SHOT = process.argv[4] || 'booted.png';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
           '--enable-unsafe-swiftshader', '--window-size=1200,700'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)));
  p.on('dialog', async d => { try { await d.accept(''); } catch (e) {} });

  p.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'load', timeout: 0 }).catch(() => {});
  await sleep(12000);
  await p.evaluate(() => {
    var c = window.cordova;
    if (!c) return;
    c.plugins = c.plugins || {};
    c.plugins.ThinkFlyDeviceInfo = { getDeviceInfo: function (cb) {
      cb({ device: { mac: '00:00:00:00:00:00', model: 'browser', os: 'android' } }); } };
    if (typeof c.fireDocumentEvent === 'function') c.fireDocumentEvent('deviceready');
    else document.dispatchEvent(new Event('deviceready'));
  });

  const t0 = Date.now();
  let lay = null;
  while (Date.now() - t0 < MAXS * 1000) {
    await sleep(3000);
    const s = await p.evaluate(() => {
      const rt = window.xfruntime;
      return {
        p: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 26),
        lay: rt && rt.running_layout ? rt.running_layout.name : null,
      };
    });
    if (s.lay) { lay = s.lay; console.log('LAYOUT', lay, Math.round((Date.now() - t0) / 1000) + 's'); break; }
  }
  await p.screenshot({ path: '/workspace/work/lv/' + SHOT });
  if (!lay) console.log('NO LAYOUT, want', WANT);
  await b.close();
  process.exit(lay ? 0 : 1);
})();

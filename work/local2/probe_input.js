const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function lay(page) {
  return page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
}
async function say(page) {
  return page.evaluate(() => {
    const rt = window.xfruntime;
    const ts = (rt && rt.types_by_index) || [];
    const ann = ts.find(t => t && t.name === '版本更新公告');
    const visAnn = ann ? (ann.instances || []).some(o => o && !o.isDestroyed && o.visible !== false) : null;
    return { lay: rt && rt.running_layout && rt.running_layout.name, ann: visAnn };
  }).catch(() => null);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('pageerror', e => console.log('ERR', e.message.slice(0, 120)));
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await lay(page)) break; }
  console.log('BOOT', JSON.stringify(await say(page)));

  // 事件是否到达 canvas / 引擎是否认为自己是触摸设备
  const env = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    window.__ev = { md: 0, mu: 0, ts: 0, te: 0, click: 0, pd: 0, pu: 0 };
    ['mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'pointerdown', 'pointerup'].forEach(n => {
      c.addEventListener(n, () => { const k = ({ mousedown: 'md', mouseup: 'mu', touchstart: 'ts', touchend: 'te', click: 'click', pointerdown: 'pd', pointerup: 'pu' })[n]; window.__ev[k]++; }, true);
    });
    const rt = window.xfruntime;
    return {
      isTouch: !!rt.isTouchInput, crTouch: typeof cr_isAndroid !== 'undefined' ? cr_isAndroid : null,
      hasMouse: !!rt.mouse, ontouch: 'ontouchstart' in window,
      docListeners: typeof rt.getObjectInstanceByUid
    };
  });
  console.log('ENV', JSON.stringify(env));

  const S = { x: 808, y: 533 };     // 账号登录按钮
  const C = { x: 1030, y: 140 };    // 公告关闭

  async function evCount() { return page.evaluate(() => window.__ev); }

  // 1) 普通 mouse.click
  await page.mouse.click(C.x, C.y); await sleep(1200);
  console.log('1) mouse.click close', JSON.stringify(await evCount()), JSON.stringify(await say(page)));

  // 2) move + down/up 带间隔
  await page.mouse.move(S.x, S.y); await sleep(50);
  await page.mouse.down(); await sleep(150); await page.mouse.up();
  await sleep(4000);
  console.log('2) mouse down/up', JSON.stringify(await evCount()), JSON.stringify(await say(page)));

  // 3) 触摸
  if ((await lay(page)) === '登录界面') {
    await page.touchscreen.tap(S.x, S.y);
    await sleep(4000);
    console.log('3) touch tap', JSON.stringify(await evCount()), JSON.stringify(await say(page)));
  }

  // 4) 直接派发 DOM 事件（mousedown/mouseup/click 全发）
  if ((await lay(page)) === '登录界面') {
    await page.evaluate((x, y) => {
      const c = document.querySelector('canvas');
      const opt = { clientX: x, clientY: y, bubbles: true, cancelable: true, view: window, button: 0 };
      c.dispatchEvent(new MouseEvent('mousedown', opt));
      c.dispatchEvent(new MouseEvent('mouseup', opt));
      c.dispatchEvent(new MouseEvent('click', opt));
    }, S.x, S.y);
    await sleep(4000);
    console.log('4) DOM events', JSON.stringify(await evCount()), JSON.stringify(await say(page)));
  }

  // 5) 指针事件
  if ((await lay(page)) === '登录界面') {
    await page.evaluate((x, y) => {
      const c = document.querySelector('canvas');
      const o = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
      c.dispatchEvent(new PointerEvent('pointerdown', o));
      c.dispatchEvent(new PointerEvent('pointerup', o));
    }, S.x, S.y);
    await sleep(4000);
    console.log('5) pointer events', JSON.stringify(await evCount()), JSON.stringify(await say(page)));
  }

  await page.screenshot({ path: '/workspace/work/local2/input_test.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });

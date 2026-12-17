const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const layOf = page => page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('console', m => { const t = m.text(); if (/^\[LF\]|\[TQ\]/.test(t)) console.log('C', t.slice(0, 120)); });
  page.on('pageerror', e => { if (!/frames/.test(e.message)) console.log('ERR', e.message.slice(0, 120)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2000);

  await page.evaluate(() => {
    const lf = window.localforage;
    if (!lf) { console.log('[LF] missing'); return; }
    const g = lf.getItem.bind(lf), s = lf.setItem.bind(lf);
    window.__lfKeys = [];
    lf.getItem = function (k) {
      window.__lfKeys.push('get:' + k);
      console.log('[LF] get ' + k);
      return g(k).then(v => { console.log('[LF] get-ok ' + k + ' ' + (v === null || v === undefined ? 'null' : String(v).length)); return v; },
        e => { console.log('[LF] get-err ' + k + ' ' + (e && e.message)); throw e; });
    };
    lf.setItem = function (k, v) {
      window.__lfKeys.push('set:' + k);
      console.log('[LF] set ' + k + ' ' + String(v).length);
      return s(k, v);
    };
    console.log('[LF] wrapped ' + typeof lf.getItem);
  });

  // 先关更新公告（实测要点：不关掉，登录点击经常不生效）
  const cl = await page.evaluate(() => {
    const rt = window.xfruntime;
    for (const t of (rt.types_by_index || [])) {
      if (!t || t.name !== '版本更新按钮关闭' || !t.instances) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false) continue;
        const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
        const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
        return { x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
      }
    }
    return null;
  }).catch(() => null);
  if (cl) { await page.mouse.click(cl.x, cl.y); await sleep(1500); console.log('closed', JSON.stringify(cl)); }
  // 登录
  for (let k = 0; k < 8; k++) {
    const b = await page.evaluate(() => {
      const rt = window.xfruntime;
      for (const t of (rt.types_by_index || [])) {
        if (!t || !t.name || t.name !== '账号登录按钮' || !t.instances) continue;
        for (const o of t.instances) {
          if (!o || o.isDestroyed || o.visible === false) continue;
          const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
          const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
          return { x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
        }
      }
      return null;
    }).catch(() => null);
    if (!b) break;
    await page.mouse.click(b.x, b.y);
    await sleep(4500);
    const l = await layOf(page);
    console.log('clicklogin', k, l);
    if (l && l !== '登录界面') break;
  }
  await sleep(20000);
  const keys = await page.evaluate(() => window.__lfKeys || []).catch(() => []);
  console.log('LFKEYS', JSON.stringify(keys.slice(0, 40)));
  await page.screenshot({ path: '/workspace/work/local2/lf.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });

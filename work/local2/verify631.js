const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function boot(page) {
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 45; i++) {
    await sleep(5000);
    const s = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
    if (s) return s;
  }
  return null;
}
async function login(page) {
  await page.touchscreen.tap(1030, 140); await sleep(1500);
  for (let k = 0; k < 6; k++) {
    await page.touchscreen.tap(808, 533);
    await sleep(6000);
    const s = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
    if (s && s !== '登录界面') return s;
  }
  return null;
}
async function waitLayout(page, name, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
    if (s === name) return true;
    await sleep(1000);
  }
  return false;
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700, hasTouch: true });
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('PAGE', t.slice(0, 160)); });
  page.on('pageerror', e => console.log('ERR', e.message.slice(0, 140)));
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });

  console.log('boot1', await boot(page));
  console.log('login1', await login(page));
  console.log('home', await waitLayout(page, '我的家园', 60000));

  const keys = await page.evaluate(async () => {
    try {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('localforage'); r.onsuccess = e => res(e.target.result); r.onerror = e => rej(e); });
      const st = db.transaction('keyvaluepairs', 'readonly').objectStore('keyvaluepairs');
      return await new Promise((res, rej) => { const g = st.getAllKeys(); g.onsuccess = () => res(g.result); g.onerror = e => rej(e); });
    } catch (e) { return ['err:' + e.message]; }
  });
  console.log('KEYS', JSON.stringify(keys));

  const items = ['性格改造卡_攻击', '性格改造卡_防御', '初级活力豆', '中级活力豆', '高级体力糖', '天赋重组胶囊', '摇摇果实', '超级摇摇果实'];
  const wrote = await page.evaluate(async (items) => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('localforage'); r.onsuccess = e => res(e.target.result); r.onerror = e => rej(e); });
    const st = db.transaction('keyvaluepairs', 'readonly').objectStore('keyvaluepairs');
    const cur = await new Promise((res, rej) => { const g = st.get('亚比道具'); g.onsuccess = () => res(g.result); g.onerror = e => rej(e); });
    if (!cur) return 'missing';
    const o = typeof cur === 'string' ? JSON.parse(cur) : cur;
    o.data[0] = [['物品ID']]; o.data[1] = [['数量']];
    for (const it of items) { o.data[0].push([it]); o.data[1].push(['5']); }
    o.size = [2, items.length + 1, 1];
    const tx = db.transaction('keyvaluepairs', 'readwrite');
    await new Promise((res, rej) => { const p = tx.objectStore('keyvaluepairs').put(typeof cur === 'string' ? JSON.stringify(o) : o, '亚比道具'); p.onsuccess = res; p.onerror = e => rej(e); });
    return 'ok';
  }, items);
  console.log('WRITE', wrote);

  if (wrote === 'ok') {
    await boot(page); await login(page); await waitLayout(page, '我的家园', 60000);
  }
  await page.touchscreen.tap(1079, 638); await sleep(2500);
  await page.touchscreen.tap(864, 85); await sleep(3500);
  await page.screenshot({ path: '/workspace/work/local2/v631_item.png' });

  const r = await page.evaluate(() => {
    const rt = window.xfruntime;
    const ts = rt.types_by_index || [];
    const pres = (ts.find(t => t && t.name === '信息面板') || { instances: [] }).instances.find(o => o && !o.isDestroyed && o.visible !== false);
    const out = { panel: pres ? { x: pres.x, y: pres.y, w: pres.width, h: pres.height, anim: pres.cur_animation && pres.cur_animation.name } : null, icons: [], qty: [] };
    const seen = {};
    const fam = ts.find(t => t && t.name === '亚比背包道具实例');
    for (const t of ((fam && fam.members) || [])) {
      for (const o of (t.instances || [])) {
        if (!o || o.isDestroyed || o.visible === false) continue;
        if (seen[o.uid]) continue; seen[o.uid] = 1;
        out.icons.push({ type: t.name, l: +(o.x - o.hotspotX * o.width).toFixed(1), t: +(o.y - o.hotspotY * o.height).toFixed(1), w: +o.width.toFixed(1), h: +o.height.toFixed(1) });
      }
    }
    for (const t of ts) {
      if (!t || t.name !== '亚比道具数量') continue;
      for (const o of (t.instances || [])) {
        if (!o || o.isDestroyed || o.visible === false) continue;
        out.qty.push({ l: +(o.x - o.hotspotX * o.width).toFixed(1), t: +(o.y - o.hotspotY * o.height).toFixed(1), w: +o.width.toFixed(1) });
      }
    }
    return out;
  });
  console.log('RES', JSON.stringify(r));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });

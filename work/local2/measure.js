const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function bootAndLogin(page) {
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  const layName = () => page.evaluate(() => { const rt = window.xfruntime || window._C2_rt; return rt && rt.running_layout && rt.running_layout.name; }).catch(() => null);
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layName()) break; }
  await sleep(2000);
  await page.mouse.click(1036, 137); await sleep(2000);
  for (let k = 0; k < 4; k++) {
    await page.mouse.click(806, 534); await sleep(8000);
    const l = await layName();
    if (l && l !== '登录界面') break;
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) { if ((await layName()) === '我的家园') break; await sleep(1000); }
  await sleep(2500);
}

const IDB_GET = `
(async (key) => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('localforage'); r.onsuccess = e => res(e.target.result); r.onerror = e => rej(e); });
  const st = db.transaction('keyvaluepairs', 'readonly').objectStore('keyvaluepairs');
  return await new Promise((res, rej) => { const g = st.get(key); g.onsuccess = () => res(g.result); g.onerror = e => rej(e); });
})
`;

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  await page.setRequestInterception(true);
  page.on('request', r => { const u = r.url(); (u.startsWith(ORIGIN) || u.startsWith('data:') || u.startsWith('blob:')) ? r.continue() : r.abort(); });
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('PAGE', t.slice(0, 160)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });

  await bootAndLogin(page);
  const keys = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('localforage'); r.onsuccess = e => res(e.target.result); r.onerror = e => rej(e); });
    const st = db.transaction('keyvaluepairs', 'readonly').objectStore('keyvaluepairs');
    const all = await new Promise((res, rej) => { const g = st.getAllKeys(); g.onsuccess = () => res(g.result); g.onerror = e => rej(e); });
    return all;
  });
  console.log('KEYS', JSON.stringify(keys));

  const raw = await page.evaluate(`(${IDB_GET})('亚比道具')`);
  console.log('RAW', typeof raw, String(raw && raw).slice(0, 200), raw && raw.data ? JSON.stringify(raw).slice(0, 200) : '');

  const items = ['性格改造卡_攻击', '性格改造卡_防御', '初级活力豆', '中级活力豆', '高级体力糖', '天赋重组胶囊', '摇摇果实', '超级摇摇果实'];
  const wrote = await page.evaluate(async (items) => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('localforage'); r.onsuccess = e => res(e.target.result); r.onerror = e => rej(e); });
    const tx = db.transaction('keyvaluepairs', 'readwrite');
    const st = tx.objectStore('keyvaluepairs');
    const cur = await new Promise((res, rej) => { const g = st.get('亚比道具'); g.onsuccess = () => res(g.result); g.onerror = e => rej(e); });
    const o = typeof cur === 'string' ? JSON.parse(cur) : cur;
    if (!o || !o.data) return 'no save';
    o.data[0] = [['物品ID']]; o.data[1] = [['数量']];
    for (const it of items) { o.data[0].push([it]); o.data[1].push(['5']); }
    o.size = [2, items.length + 1, 1];
    const val = (typeof cur === 'string') ? JSON.stringify(o) : o;
    await new Promise((res, rej) => { const p = st.put(val, '亚比道具'); p.onsuccess = res; p.onerror = e => rej(e); });
    return 'ok';
  }, items);
  console.log('WRITE', wrote);

  await bootAndLogin(page);
  await page.mouse.click(1079, 638); await sleep(2500);
  await page.mouse.click(864, 85); await sleep(3500);

  const info = await page.evaluate(async () => {
    const rt = window.xfruntime;
    const ts = rt.types_by_index || [];
    const fam = ts.find(t => t && t.name === '亚比背包道具实例');
    const mem = (fam && fam.members) || [];
    let icon = null, iconType = null;
    for (const t of mem) {
      const o = (t.instances || []).find(x => x && !x.isDestroyed && x.visible !== false);
      if (o) { icon = o; iconType = t.name; break; }
    }
    if (!icon) return { err: 'no icon', members: mem.length, stamp: (document.getElementById('tq-ver') || {}).textContent };
    let calls = 0;
    const orig = icon.set_bbox_changed;
    icon.set_bbox_changed = function () { calls++; return orig.apply(this, arguments); };
    const snap = () => [icon.x, icon.y, icon.width, icon.height].map(v => +v.toFixed(2));
    const s0 = snap();
    await new Promise(r => setTimeout(r, 1000));
    const s1 = snap();
    await new Promise(r => setTimeout(r, 1000));
    const s2 = snap();
    return { iconType, calls, s0, s1, s2, tick: rt.tickcount, frames: [icon.curFrame && icon.curFrame.width, icon.curFrame && icon.curFrame.height] };
  });
  console.log('MEASURE', JSON.stringify(info));
  await page.screenshot({ path: '/workspace/work/local2/m1.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });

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
  for (let k = 0; k < 6; k++) {
    const btn = await page.evaluate(() => {
      const rt = window.xfruntime || window._C2_rt;
      if (!rt) return null;
      const ts = rt.types_by_index || [];
      for (const t of ts) {
        if (!t || !t.instances || !t.name) continue;
        if (!/登录|开始|进入|启动/.test(t.name)) continue;
        for (const o of t.instances) {
          if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
          if (!o.layer || o.layer.visible === false) continue;
          const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
          const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
          return { type: t.name, x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
        }
      }
      return null;
    }).catch(() => null);
    console.log('login btn', JSON.stringify(btn));
    if (btn) { await page.mouse.click(btn.x, btn.y); }
    else { await page.mouse.click(806, 534); }
    await sleep(6000);
    const l = await layName();
    if (l && l !== '登录界面') break;
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) { if ((await layName()) === '我的家园') break; await sleep(1000); }
  await sleep(2500);
}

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
  const waitRt = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const ok = await page.evaluate(() => !!(window.xfruntime || window._C2_rt)).catch(() => false);
      if (ok) return true;
      await sleep(1000);
    }
    return false;
  };
  console.log('rt?', await waitRt(60000));
  console.log('layout', await page.evaluate(() => { const rt = window.xfruntime || window._C2_rt; return rt && rt.running_layout && rt.running_layout.name; }));
  await page.mouse.click(1079, 638); await sleep(2500);
  await page.mouse.click(864, 85); await sleep(3500);
  console.log('layout2', await page.evaluate(() => { const rt = window.xfruntime || window._C2_rt; return rt && rt.running_layout && rt.running_layout.name; }));

  const before = await page.evaluate(() => {
    const rt = window.xfruntime || window._C2_rt;
    const ts = rt.types_by_index || [];
    const g = n => (ts.find(x => x && x.name === n) || { instances: [] }).instances[0];
    const a = g('亚比道具数组'), b = g('亚比道具列表');
    return {
      arr: a ? { total: a.total, len: a.arr && a.arr.length, head: a.arr && a.arr.slice(0, 2) } : null,
      list: b ? { total: b.total, len: b.arr && b.arr.length, head: b.arr && b.arr.slice(0, 1) } : null
    };
  });
  console.log('BEFORE', JSON.stringify(before).slice(0, 600));

  const w = await page.evaluate(() => {
    const rt = window.xfruntime || window._C2_rt;
    const ts = rt.types_by_index || [];
    const g = n => (ts.find(x => x && x.name === n) || { instances: [] }).instances[0];
    const items = ['性格改造卡_攻击', '性格改造卡_防御', '初级活力豆', '中级活力豆', '高级体力糖', '天赋重组胶囊', '摇摇果实', '超级摇摇果实'];
    const a = g('亚比道具数组');
    if (!a) return 'no array';
    const row0 = [['物品ID']], row1 = [['数量']];
    for (const it of items) { row0.push([it]); row1.push(['5']); }
    a.arr = [row0, row1];
    a.total = 2;
    return 'ok';
  });
  console.log('WRITE', w);

  const btns = await page.evaluate(() => {
    const rt = window.xfruntime || window._C2_rt;
    const ts = rt.types_by_index || [];
    const pick = n => {
      const t = ts.find(x => x && x.name === n);
      const o = t && (t.instances || []).find(x => x && !x.isDestroyed && x.visible !== false);
      return o ? { x: Math.round(o.x), y: Math.round(o.y) } : null;
    };
    return { next: pick('换页按钮_1'), prev: pick('换页按钮_2') };
  });
  console.log('BTN', JSON.stringify(btns));
  if (btns.next) { await page.mouse.click(btns.next.x, btns.next.y); await sleep(1500); }
  if (btns.prev) { await page.mouse.click(btns.prev.x, btns.prev.y); await sleep(2500); }

  const dump = await page.evaluate(() => {
    const rt = window.xfruntime || window._C2_rt;
    const ts = rt.types_by_index || [];
    const fam = ts.find(t => t && t.name === '亚比背包道具实例');
    const mem = (fam && fam.members) || [];
    const icons = [];
    for (const t of mem) for (const o of (t.instances || [])) {
      if (!o || o.isDestroyed || o.visible === false) continue;
      icons.push({ type: t.name, x: +o.x.toFixed(1), y: +o.y.toFixed(1), w: +o.width.toFixed(1), h: +o.height.toFixed(1) });
    }
    const qty = [];
    for (const t of ts) if (t && t.name === '亚比道具数量') for (const o of (t.instances || [])) {
      if (!o || o.isDestroyed || o.visible === false) continue;
      qty.push({ x: +o.x.toFixed(1), y: +o.y.toFixed(1), text: String(o.text) });
    }
    return { icons, qty };
  });
  console.log('DUMP', JSON.stringify(dump));
  await page.screenshot({ path: '/workspace/work/local2/m2.png' });

  // 量一次游戏是否每帧重排图标
  const meas = await page.evaluate(async () => {
    const rt = window.xfruntime || window._C2_rt;
    const ts = rt.types_by_index || [];
    const fam = ts.find(t => t && t.name === '亚比背包道具实例');
    const mem = (fam && fam.members) || [];
    let icon = null;
    for (const t of mem) { const o = (t.instances || []).find(x => x && !x.isDestroyed && x.visible !== false); if (o) { icon = o; break; } }
    if (!icon) return 'no icon';
    let calls = 0;
    const orig = icon.set_bbox_changed;
    icon.set_bbox_changed = function(){ calls++; return orig.apply(this, arguments); };
    const snap = () => [+icon.x.toFixed(2), +icon.y.toFixed(2), +icon.width.toFixed(2), +icon.height.toFixed(2)];
    const s0 = snap();
    await new Promise(r => setTimeout(r, 1200));
    const s1 = snap();
    await new Promise(r => setTimeout(r, 1200));
    const s2 = snap();
    const isProto = Object.prototype.hasOwnProperty.call(icon, 'set_bbox_changed');
    return { calls, s0, s1, s2, isProto, tick: rt.tickcount };
  });
  console.log('MEASURE', JSON.stringify(meas));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });

const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8097/index.html';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOT = '/workspace/work/lv/i_';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 160)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const waitLayout = async (name, maxMs) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try { const cur = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout) ? window.xfruntime.running_layout.name : null); if (cur === name) return true; } catch (e) {}
    }
    return false;
  };
  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }
  await sleep(3000);
  for (let i = 0; i < 12; i++) {
    const close = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances || !/关闭/.test(t.name)) return;
        t.instances.forEach(i => { if (i.isDestroyed || !i.bbox) return; out.push({ x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), v: i.visible !== false, lv: i.layer && i.layer.visible }); });
      });
      return out;
    });
    const cls = close.filter(x => x.v && x.lv !== false && x.lv !== 0 && x.x > 800).sort((a, c) => a.y - c.y)[0];
    if (cls) { await p.mouse.click(cls.x, cls.y); break; }
    await sleep(1000);
  }
  await sleep(1200);
  await p.mouse.click(808, 533);
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);
  const ent = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔入口UI') return;
      t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
    });
    return best;
  });
  await p.mouse.click(ent ? ent.x : 1124, ent ? ent.y : 190);
  await sleep(4500);
  const entry = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
    });
    return best;
  });
  if (entry) { await p.mouse.click(entry.x, entry.y); await sleep(5000); }

  const dump = await p.evaluate(() => {
    const rt = window.xfruntime; const out = {};
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      if (t.name !== '天启之塔商店珍稀货架' && t.name !== '天启之塔商店货架') return;
      t.instances.forEach(i => {
        if (i.isDestroyed) return;
        const cols = {};
        const a = i.arr;
        if (a) {
          Object.keys(a).forEach(k => {
            const c = a[k];
            cols[k] = Array.isArray(c) ? c.slice(0, 15) : String(c).slice(0, 30);
          });
        }
        out[t.name + '#' + i.uid + '/' + i.iid] = cols;
      });
    });
    return out;
  });
  console.log('ARR', JSON.stringify(dump, null, 1));

  // 点击暗星按钮后读 指针 全局变量
  const btns = await p.evaluate(() => {
    const rt = window.xfruntime; const out = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔商店兑换') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        out.push({ x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), iv: (i.instance_vars || []).map(v => (v && v.data !== undefined) ? v.data : v) });
      });
    });
    return out.sort((a, c) => (a.y - c.y) || (a.x - c.x));
  });
  const dark = btns.filter(x => x.iv[2] === '暗星碎晶');
  const res = [];
  for (const bt of dark) {
    await p.mouse.click(bt.x, bt.y);
    await sleep(900);
    const st = await p.evaluate(() => {
      const rt = window.xfruntime;
      const g = n => { const v = rt.varsByName && rt.varsByName[n]; return v ? v.data : null; };
      const txt = [];
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances || t.name !== '通知文本') return;
        t.instances.forEach(i => { if (!i.isDestroyed && i.visible !== false) { txt.push({ t: i.text, v: i.value, c: i.curText }); } });
      });
      return { ptr: g('天启之塔商店兑换指针'), ev: g('交互事件'), txt };
    });
    res.push({ card: bt.iv[1], price: bt.iv[0], ptr: st.ptr, ev: st.ev, txt: st.txt });
    // 关闭：点弹窗右上角关闭
    const cls = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances) return;
        if (!/关闭|取消/.test(t.name || '')) return;
        t.instances.forEach(i => { if (i.isDestroyed || i.visible === false || !i.bbox) return; if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return; out.push({ n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), w: Math.round(i.bbox.right - i.bbox.left) }); });
      });
      return out;
    });
    const target = cls.find(c => c.x > 700 && c.y < 260 && c.w < 80) || cls[0];
    if (target) { await p.mouse.click(target.x, target.y); await sleep(600); }
  }
  console.log('CLICK', JSON.stringify(res, null, 1));
  await p.screenshot({ path: SHOT + 'end.png' });
  await b.close();
})();

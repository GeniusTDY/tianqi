const puppeteer = require('/workspace/work/lv/node_modules/puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8099/index.html';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage',
      '--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
      '--autoplay-policy=no-user-gesture-required',
      '--proxy-server=http://127.0.0.1:18080', '--proxy-bypass-list=127.0.0.1;localhost',
      '--user-data-dir=/tmp/chromeprof2'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 160)));
  p.on('console', m => { const t = m.text(); if (/\[TQ\]|Error/i.test(t)) console.log('C:', t.slice(0, 140)); });
  p.on('requestfailed', r => console.log('REQFAIL', r.url().slice(0, 90), r.failure() && r.failure().errorText));
  try { await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) { console.log('GOTO_SLOW', String(e).slice(0, 60)); }

  const waitLayout = async (name, maxMs) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try {
        const st = await p.evaluate(() => { const rt = window.xfruntime; return { l: rt && rt.running_layout && rt.running_layout.name, pr: rt ? Math.round(rt.progress || 0) : -1, k: !!rt }; });
        if ((Date.now() - t0) % 30000 < 2200) console.log('POLL', JSON.stringify(st));
        if (st.l === name) return true;
      } catch (e) {}
    }
    return false;
  };

  if (!await waitLayout('登录界面', 420000)) { console.log('NO_LOGIN'); await b.close(); return; }
  console.log('AT_LOGIN');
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
    if (cls) { await p.mouse.click(cls.x, cls.y); console.log('CLOSE_GG', cls.x, cls.y); break; }
    await sleep(1000);
  }
  await sleep(1200);
  await p.mouse.click(808, 533);
  if (!await waitLayout('我的家园', 150000)) { console.log('NO_HOME'); await b.close(); return; }
  console.log('AT_HOME');
  await sleep(1500);

  const ent = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔入口UI') return;
      t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
    });
    return best;
  });
  if (!ent) { console.log('NO_ENTRY'); await b.close(); return; }
  await p.mouse.click(ent.x, ent.y);
  await sleep(4500);

  const btn = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
    });
    return best;
  });
  if (!btn) { console.log('NO_SHOPBTN'); await p.screenshot({ path: '/workspace/work/lv/noshop.png' }); await b.close(); return; }
  await p.mouse.click(btn.x, btn.y);
  await sleep(5000);
  console.log('AT_SHOP');
  await p.screenshot({ path: '/workspace/work/lv/m_shop.png' });

  const darkBtn = () => p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔商店兑换') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        const iv = (i.instance_vars || []).map(v => (v && v.data !== undefined) ? v.data : v);
        if (iv[1] === 10) best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), iv };
      });
    });
    return best;
  });

  const setStock = v => p.evaluate(val => {
    const rt = window.xfruntime; let r = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔商店珍稀货架') return;
      t.instances.forEach(i => { if (!i.isDestroyed && i.arr && i.arr[4]) { i.arr[4][1] = val; r = i.arr[4].slice(0, 5); } });
    });
    return r;
  }, v);

  const dlgState = () => p.evaluate(() => {
    const rt = window.xfruntime; const out = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      if (t.name !== '通知UI' && t.name !== '通知文本') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        let txt = i.text || i.value || i.curText || '';
        out.push({ n: t.name, t: String(txt).slice(0, 60) });
      });
    });
    const g = n => { const v = rt.varsByName && rt.varsByName[n]; return v ? v.data : null; };
    return { dlg: out, ptr: g('天启之塔商店兑换指针'), ev: g('交互事件') };
  });

  const reset = () => p.evaluate(() => {
    const rt = window.xfruntime;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      if (!/^通知|^取消|^确定/.test(t.name || '')) return;
      t.instances.forEach(i => { if (!i.isDestroyed) i.visible = false; });
    });
    const v = rt.varsByName && rt.varsByName['界面变量'];
    if (v) v.data = 0;
  });

  const b10 = await darkBtn();
  console.log('BTN10', JSON.stringify(b10));

  await reset(); await sleep(300);
  console.log('STOCK_1', JSON.stringify(await setStock(1)));
  await p.mouse.click(b10.x, b10.y);
  await sleep(1000);
  console.log('OPEN_AT_1', JSON.stringify(await dlgState()));
  await p.screenshot({ path: '/workspace/work/lv/m_stock1.png' });

  await reset(); await sleep(300);
  console.log('STOCK_0', JSON.stringify(await setStock(0)));
  await p.mouse.click(b10.x, b10.y);
  await sleep(1000);
  console.log('OPEN_AT_0', JSON.stringify(await dlgState()));
  await p.screenshot({ path: '/workspace/work/lv/m_stock0.png' });

  await reset(); await sleep(300);
  console.log('STOCK_50', JSON.stringify(await setStock(50)));
  await p.mouse.click(b10.x, b10.y);
  await sleep(1000);
  console.log('OPEN_AT_50', JSON.stringify(await dlgState()));

  await b.close();
})();

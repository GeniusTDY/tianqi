const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8097/index.html';
const TAG = process.argv[3] || 'g';
const SHOT = '/workspace/work/lv/' + TAG + '_';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 200)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

  async function waitLayout(name, maxMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try {
        const cur = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout) ? window.xfruntime.running_layout.name : null);
        if (cur === name) return true;
      } catch (e) {}
    }
    return false;
  }

  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }
  await sleep(3000);
  for (let i = 0; i < 12; i++) {
    const close = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances || !/关闭/.test(t.name)) return;
        t.instances.forEach(i => {
          if (i.isDestroyed || !i.bbox) return;
          out.push({ n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), v: i.visible !== false, lv: i.layer && i.layer.visible });
        });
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
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  await p.mouse.click(ent ? ent.x : 1124, ent ? ent.y : 190);
  await sleep(4500);
  const entry = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  if (entry) { await p.mouse.click(entry.x, entry.y); await sleep(5000); }

  const state = () => p.evaluate(() => {
    const rt = window.xfruntime;
    const out = { dlg: [], iv: null, texts: {} };
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        let txt = '';
        ['text', 'value'].forEach(k => { if (!txt && typeof i[k] === 'string') txt = i[k]; });
        if (!txt && typeof i.getText === 'function') { try { txt = i.getText() || ''; } catch (e) {} }
        if (txt) out.texts[t.name] = txt;
        if (/^通知|^取消|^确定/.test(t.name || '') && i.bbox) {
          out.dlg.push({ n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), t: txt.slice(0, 90) });
        }
      });
    });
    const v = rt.varsByName && rt.varsByName['界面变量'];
    out.iv = v ? v.data : null;
    return out;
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
  console.log('BTNS', JSON.stringify(btns));

  const res = [];
  for (const bt of btns) {
    if (bt.iv[2] !== '暗星碎晶') continue;
    await reset();
    await sleep(300);
    await p.mouse.click(bt.x, bt.y);
    await sleep(1000);
    const st = await state();
    res.push({ at: [bt.x, bt.y], iv: bt.iv, ivVar: st.iv, dlg: st.dlg, txt: st.texts['通知文本'] || null });
    await p.screenshot({ path: SHOT + 'b' + bt.iv[1] + '.png' });
  }
  console.log('RESULT', JSON.stringify(res, null, 1));
  await b.close();
})();

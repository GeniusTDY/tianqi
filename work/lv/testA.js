const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8097/index.html';
const TAG = process.argv[3] || 'a';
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
  const findClick = async (re, opt) => p.evaluate((res, o) => {
    const rt = window.xfruntime, rx = new RegExp(res); let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || !rx.test(t.name || '')) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  }, re, opt);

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

  const ent = await findClick('^天启之塔入口UI$');
  console.log('TOWER', JSON.stringify(ent));
  await p.mouse.click(ent ? ent.x : 1124, ent ? ent.y : 190);
  await sleep(4500);
  await p.screenshot({ path: SHOT + 'tower.png' });

  const cands = await p.evaluate(() => {
    const rt = window.xfruntime, out = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || !/兑换|奖励/.test(t.name || '')) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        out.push([t.name, Math.round((i.bbox.left + i.bbox.right) / 2), Math.round((i.bbox.top + i.bbox.bottom) / 2)]);
      });
    });
    return out;
  });
  console.log('CAND', JSON.stringify(cands));
  const entry = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  console.log('ENTRY', JSON.stringify(entry));
  if (entry) { await p.mouse.click(entry.x, entry.y); await sleep(5000); }
  await p.screenshot({ path: SHOT + 'king.png' });

  const d = await p.evaluate(() => {
    const rt = window.xfruntime; const out = { buttons: [], cells: [], top: [] };
    const layOrder = (rt.running_layout && rt.running_layout.layers) ? rt.running_layout.layers : [];
    const idxOf = ly => { for (let i = 0; i < layOrder.length; i++) if (layOrder[i] === ly) return i; return -1; };
    const list = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox) return;
        list.push(i);
        if (t.name === '天启勋章兑换按钮'){
          out.buttons.push({ x: +i.x.toFixed(1), y: +i.y.toFixed(1), w: +i.width.toFixed(1), h: +i.height.toFixed(1),
            v: i.visible !== false, ly: i.layer && i.layer.name, layVis: i.layer && i.layer.visible,
            sw: i.__tqSw, swW: i.__tqSwW, bx: i.__tqBX, uid: i.uid });
        }
      });
    });
    return out;
  });
  console.log('BTN', JSON.stringify(d.buttons));

  // 对每个按钮中心做遮挡分析
  const occ = await p.evaluate(() => {
    const rt = window.xfruntime; const lay = rt.running_layout; const res = [];
    const layers = (lay && lay.layers) ? lay.layers : [];
    const btns = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启勋章兑换按钮') return;
      t.instances.forEach(i => { if (!i.isDestroyed && i.bbox) btns.push(i); });
    });
    btns.forEach(btn => {
      const cx = (btn.bbox.left + btn.bbox.right) / 2, cy = (btn.bbox.top + btn.bbox.bottom) / 2;
      const hits = [];
      layers.forEach((L, li) => {
        if (L.visible === false || L.visible === 0) return;
        (L.instances || []).forEach(inst => {
          if (!inst || inst.isDestroyed || !inst.bbox || inst.visible === false) return;
          const bb = inst.bbox;
          if (cx >= bb.left && cx <= bb.right && cy >= bb.top && cy <= bb.bottom)
            hits.push({ n: inst.type && inst.type.name, li, z: inst.z, uid: inst.uid });
        });
      });
      res.push({ bx: +cx.toFixed(1), by: +cy.toFixed(1), hits });
    });
    return res;
  });
  console.log('OCC', JSON.stringify(occ));
  await b.close();
})();

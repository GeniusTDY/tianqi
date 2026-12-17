const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8085/index.html';
const TAG = process.argv[3] || 'b';
const SHOT = '/workspace/work/lv/' + TAG + '_';
const OUT = '/workspace/work/lv/' + TAG + '_my.json';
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

  const dump = async (label) => {
    const d = await p.evaluate(() => {
      const rt = window.xfruntime;
      const names = ['圣域描述', '圣域技能描述', '圣域名', '圣域技能名'];
      const out = { layout: rt.running_layout && rt.running_layout.name, items: [] };
      rt.types_by_index.forEach(t => {
        if (!t || names.indexOf(t.name) < 0 || !t.instances) return;
        t.instances.forEach(i => {
          if (i.isDestroyed) return;
          out.items.push({
            n: t.name, x: Math.round(i.x * 100) / 100, y: Math.round(i.y * 100) / 100,
            w: Math.round(i.width * 100) / 100, h: Math.round(i.height * 100) / 100,
            v: i.visible !== false, ly: i.layer && i.layer.name,
            fs: (i.style && i.style.$style && i.style.$style[3]) || null,
            pre: !!i.__tqX, wid: !!i.__tqWidened
          });
        });
      });
      return out;
    });
    console.log(label, JSON.stringify(d));
  };

  // 关公告
  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }
  await sleep(3000);
  for (let i = 0; i < 12; i++) {
    const close = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      if (!rt || !rt.types_by_index) return out;
      rt.types_by_index.forEach(t => {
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
  await p.mouse.click(808, 533);          // 登录
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);

  const infoA = await p.evaluate(() => {
    const rt = window.xfruntime;
    const byName = n => rt.types_by_index.filter(t => t && t.name === n)[0];
    const LY = rt.running_layout.layers.filter(l => l && l.name === '功能界面放置')[0] || rt.running_layout.layers[0];
    const a = byName('星级宝藏');
    const pa = a ? rt.createInstance(a, LY, 600, 350) : null;
    return { star: pa ? { x: pa.x, y: pa.y, w: pa.width, h: pa.height } : null };
  });
  console.log('INFOA', JSON.stringify(infoA));
  await sleep(1200);
  await p.mouse.click(808, 533);          // 登录
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);

  const info = await p.evaluate(() => {
    const rt = window.xfruntime;
    const byName = n => rt.types_by_index.filter(t => t && t.name === n)[0];
    const LY = rt.running_layout.layers.filter(l => l && l.name === '功能界面放置')[0] || rt.running_layout.layers[0];
    const tp = byName('精魄商店界面'), tt = byName('天启精魄数量文本');
    if (!tp || !tt) return { err: 'missing type' };
    const panel = rt.createInstance(tp, LY, 596, 340);
    const val = rt.createInstance(tt, LY, 505, 540);
    val.text = '100000636';
    if (val.updateTextLayout) val.updateTextLayout();
    const st = val.style && val.style.$style;
    const L2 = val.layout || {};
    return {
      style: st && st.slice(0, 12),
      textW: L2.textWidth, lineW: L2.lines && L2.lines[0] && L2.lines[0].width, ml: L2.multiline,
      panel: { x: panel.x, y: panel.y, w: panel.width, h: panel.height, hx: panel.hotspotX, hy: panel.hotspotY },
      val: { x: val.x, y: val.y, w: val.width, h: val.height, hx: val.hotspotX, fs: val.style && val.style.$style && val.style.$style[3], tw: val.layout && val.layout.textWidth, right: val.x + (1 - val.hotspotX) * val.width, left: val.x - val.hotspotX * val.width }
    };
  });
  console.log('INFOA', JSON.stringify(infoA));
  await sleep(1200);
  await p.screenshot({ path: SHOT + 'star.png' });
  const info2 = await p.evaluate(() => {
    const rt = window.xfruntime;
    const byName = n => rt.types_by_index.filter(t => t && t.name === n)[0];
    const LY = rt.running_layout.layers.filter(l => l && l.name === '功能界面放置')[0] || rt.running_layout.layers[0];
    rt.types_by_index.forEach(t => { if (t && t.name === '星级宝藏' && t.instances) t.instances.forEach(i => { if (!i.isDestroyed) { try { rt.DestroyInstance(i); } catch (e) {} } }); });
    const b = byName('章节宝藏界面');
    const pb = b ? rt.createInstance(b, LY, 600, 350) : null;
    return { chapter: pb ? { x: pb.x, y: pb.y, w: pb.width, h: pb.height } : null };
  });
  console.log('INFO2', JSON.stringify(info2));
  await sleep(1200);
  await p.screenshot({ path: SHOT + 'chap.png' });
  await b.close();
})();

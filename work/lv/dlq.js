const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = '/workspace/work/src2/dl_url.txt';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1400,900', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const p = await b.newPage();
  const hits = [];
  const grab = (u) => {
    if (!u || hits.indexOf(u) >= 0) return;
    if (!/multimedia\.qfile\.qq\.com|qfile\.qq\.com\/(download|api)/.test(u)) return;
    hits.push(u);
    console.log('HIT', u.slice(0, 300));
    try { fs.writeFileSync(OUT, hits.join('\n')); } catch (e) {}
  };
  p.on('request', r => grab(r.url()));
  p.on('popup', async (np) => {
    console.log('POPUP', np.url());
    grab(np.url());
    np.on('request', r => grab(r.url()));
  });
  b.on('targetcreated', t => { try { console.log('TARGET', t.url()); grab(t.url()); } catch (e) {} });

  await p.goto('https://qfile.qq.com/q/NT1vJ33RQu', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(3000);
  await p.screenshot({ path: '/workspace/work/src2/dl_page.png' });

  // 列出所有可点击元素文本，找下载按钮
  const btns = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('div,button,a,span').forEach(el => {
      const t = (el.textContent || '').trim();
      if (!t || t.length > 12) return;
      if (!/下载|保存|立即/.test(t)) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      out.push({ t, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
    });
    return out;
  });
  console.log('BTNS', JSON.stringify(btns));

  for (const bt of btns) {
    console.log('CLICK', bt.t, bt.x, bt.y);
    await p.mouse.click(bt.x, bt.y).catch(() => {});
    await sleep(2500);
  }
  await sleep(4000);
  // 页面上找 anchor href
  const hrefs = await p.evaluate(() => Array.from(document.querySelectorAll('a')).map(a => a.href).filter(h => /download|fileid/.test(h)));
  console.log('HREFS', JSON.stringify(hrefs));
  hrefs.forEach(grab);
  await sleep(1500);
  console.log('FINAL', JSON.stringify(hits));
  await b.close();
})();

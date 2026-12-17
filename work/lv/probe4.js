const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';
const WAIT = parseInt(process.argv[3] || '150', 10) * 1000;

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  let bad = 0, total = 0;
  const slow = new Map();
  p.on('console', m => { const t = m.text(); if (/就绪|登录|layout|存档/.test(t)) console.log('C:', t.slice(0, 160)); });
  p.on('request', r => { total++; slow.set(r.url(), Date.now()); });
  p.on('requestfinished', r => {
    const t = slow.get(r.url());
    slow.delete(r.url());
    if (t && Date.now() - t > 8000) console.log('SLOW:', ((Date.now() - t) / 1000).toFixed(1) + 's', r.url().slice(0, 100));
  });
  p.on('response', r => { if (r.status() >= 400) { bad++; console.log('HTTP', r.status(), r.url().slice(0, 120)); } });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const t0 = Date.now();
  let last = '';
  for (let i = 0; i < WAIT / 5000; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const st = await p.evaluate(() => {
      const rt = window.xfruntime;
      return {
        pct: ((document.querySelector('#tq-boot-pct') || {}).textContent || '').trim(),
        layout: rt && rt.running_layout ? rt.running_layout.name : null,
      };
    });
    if (st.pct !== last || st.layout) { console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(st), 'req=' + total); last = st.pct; }
    if (st.layout) break;
  }
  console.log('total requests', total, 'http errors', bad, 'still pending', slow.size);
  for (const [u, t] of slow) console.log('  PEND', Math.round((Date.now() - t) / 1000) + 's', u.slice(0, 120));
  await p.screenshot({ path: '/workspace/work/lv/boot2.png' });
  const info = await p.evaluate(() => ({ layout: window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name }));
  console.log(JSON.stringify(info));
  await b.close();
})();

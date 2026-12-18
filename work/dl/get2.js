const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  p.on('request', r => { const u = r.url(); if (/download|api/i.test(u) && !/\.(css|svg|js|png)/.test(u)) console.log('REQ', r.method(), u.slice(0,200)); });
  p.on('response', async r => {
    const u = r.url();
    if (/download|api/i.test(u) && !/\.(css|svg|js|png)/.test(u)) {
      const h = r.headers();
      console.log('RES', r.status(), h['content-type'], (h['content-length']||''), u.slice(0,180));
      if ((h['content-type']||'').includes('json')) {
        try { console.log('BODY', (await r.text()).slice(0, 600)); } catch (e) {}
      }
    }
  });
  b.on('targetcreated', t => console.log('NEWTARGET', t.url().slice(0, 200)));
  await p.goto('https://qfile.qq.com/q/7MCGAwhjC8', { waitUntil: 'networkidle2', timeout: 90000 }).catch(()=>{});
  await sleep(2000);
  const ok = await p.evaluate(() => {
    const els = Array.from(document.querySelectorAll('button,a,div,span'));
    for (const e of els) { if ((e.innerText||'').trim() === '下载全部') { e.click(); return true; } }
    return false;
  });
  console.log('CLICK', ok);
  await sleep(10000);
  await b.close();
})();

const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  const cdp = await p.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: '/workspace/work/dl' });
  p.on('request', r => {
    const u = r.url();
    if (/api|download|get_share/i.test(u) && r.method() !== 'GET') console.log('REQ', r.method(), u.slice(0,200), (r.postData()||'').slice(0,200));
  });
  p.on('response', async r => {
    const u = r.url();
    if (/api|download/i.test(u)) {
      const h = r.headers(); const ct = h['content-type'] || '';
      console.log('RES', r.status(), ct, u.slice(0,160));
    }
  });
  await p.goto('https://qfile.qq.com/q/7MCGAwhjC8', { waitUntil: 'networkidle2', timeout: 90000 }).catch(e=>console.log('goto',e.message));
  await sleep(2500);
  const txt = await p.evaluate(() => document.body.innerText.slice(0, 300));
  console.log('TXT', JSON.stringify(txt));
  const clicked = await p.evaluate(() => {
    const els = Array.from(document.querySelectorAll('button,a,div,span'));
    for (const e of els) {
      const t = (e.innerText || '').trim();
      if (t === '下载' || t === '普通下载' || t === '下载文件' || t === '保存') { e.click(); return t; }
    }
    return null;
  });
  console.log('CLICK', clicked);
  await sleep(12000);
  await b.close();
})();

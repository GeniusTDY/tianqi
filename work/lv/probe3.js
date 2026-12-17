const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  const pending = new Map();
  p.on('console', m => console.log('C:', m.text().slice(0, 220)));
  p.on('pageerror', e => console.log('ERR:', String(e).slice(0, 300)));
  p.on('request', r => pending.set(r.url(), Date.now()));
  p.on('requestfinished', r => pending.delete(r.url()));
  p.on('requestfailed', r => console.log('FAIL:', r.url().slice(0, 120), r.failure() && r.failure().errorText));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 60000));
  console.log('--- 未完成请求:');
  for (const [u, t] of pending) console.log('  ', u.slice(0, 140), Math.round((Date.now() - t) / 1000) + 's');
  await b.close();
})();

const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 6000));
  const r = await page.evaluate(async () => {
    const out = { href: location.href, origin: String(window.origin), frames: window.frames.length, top: (window.top === window.self) };
    try { out.idb = await new Promise((res) => { const q = indexedDB.open('probe'); q.onsuccess = () => res('ok'); q.onerror = () => res('err'); q.onblocked = () => res('blocked'); }); } catch (e) { out.idb = 'throw:' + e.message; }
    out.ls = Object.keys(localStorage).slice(0, 10);
    out.lf = typeof window.localforage;
    out.tq = !!document.getElementById('tq-ver');
    return out;
  });
  console.log(JSON.stringify(r));
  await browser.close();
})();

const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
           '--enable-unsafe-swiftshader', '--window-size=1200,700'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => {
    const t = m.text();
    if (/error|fail|Error|WARN|TQ/i.test(t)) console.log('[con]', t.slice(0, 200));
  });
  p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)));
  p.on('dialog', async d => { console.log('[dialog]', d.type(), d.message().slice(0, 200)); try { await d.accept(''); } catch (e) {} });
  p.on('requestfailed', r => console.log('[404?]', r.url().slice(-60), r.failure() && r.failure().errorText));
  p.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'load', timeout: 0 }).catch(e => console.log('[goto]', String(e).slice(0, 120)));

  for (let i = 0; i < 30; i++) {
    await sleep(3000);
    const s = await p.evaluate(() => {
      const rt = window.xfruntime;
      return {
        rt: !!rt,
        layout: rt && rt.running_layout ? rt.running_layout.name : null,
        progress: (document.body && document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 120),
      };
    });
    if (i === 2) { try { await p.mouse.click(600, 350); } catch (e) {} }
    console.log((i + 1) * 3, 's', JSON.stringify(s));
    if (s.layout) { console.log('BOOTED'); break; }
  }
  await p.screenshot({ path: '/workspace/work/lv/boot.png' });
  await b.close();
})();

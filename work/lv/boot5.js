const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1200,700'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 } });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0,200)));
  p.on('console', m => { const t=m.text(); if(/deviceready|TQ|error/i.test(t)) console.log('[con]', t.slice(0,160)); });
  p.on('dialog', async d => { console.log('[dialog]', d.type()); try { await d.accept(''); } catch(e){} });
  p.goto('http://127.0.0.1:8097/index.html', { waitUntil:'load', timeout:0 }).catch(()=>{});
  await sleep(30000);
  console.log('before', await p.evaluate(() => (document.body.innerText||'').replace(/\s+/g,' ').slice(0,40)));
  await p.evaluate(() => { try { document.dispatchEvent(new Event('deviceready', { bubbles: true })); } catch(e){} });
  for (let i=0;i<10;i++){ await sleep(5000);
    const s=await p.evaluate(()=>({p:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,40), rt:!!window.xfruntime, lay: window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name}));
    console.log((i+1)*5+'s', JSON.stringify(s)); if (s.lay) break; }
  await p.screenshot({ path:'/workspace/work/lv/after_deviceready.png' });
  await b.close();
})();

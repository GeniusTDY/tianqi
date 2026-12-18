const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1200,700'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 } });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0,200)));
  p.on('console', m => { const t=m.text(); if(/TQ|error|Error|deviceready/i.test(t)) console.log('[con]', t.slice(0,150)); });
  p.on('dialog', async d => { try { await d.accept(''); } catch(e){} });
  p.goto('http://127.0.0.1:8097/index.html', { waitUntil:'load', timeout:0 }).catch(()=>{});
  await sleep(15000);
  console.log('stub', await p.evaluate(() => {
    try {
      var c = window.cordova;
      if (!c) return 'no cordova';
      c.plugins = c.plugins || {};
      c.plugins.ThinkFlyDeviceInfo = { getDeviceInfo: function (cb) { cb({ device: { mac: '00:00:00:00:00:00', model: 'browser', os: 'android' } }); } };
      if (typeof c.fireDocumentEvent === 'function') { c.fireDocumentEvent('deviceready'); return 'fired via cordova'; }
      document.dispatchEvent(new Event('deviceready'));
      return 'fired via document';
    } catch (e) { return 'ERR ' + e.message; }
  }));
  for (let i=0;i<14;i++){ await sleep(5000);
    const s=await p.evaluate(()=>({p:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,30), rt:!!window.xfruntime, lay: window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name}));
    console.log((i+1)*5+'s', JSON.stringify(s)); if (s.lay) break; }
  await p.screenshot({ path:'/workspace/work/lv/afterstub.png' });
  await b.close();
})();

const { open } = require('./cdp');
const URL = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const WAIT = parseInt(process.argv[3] || '60000', 10);
const TAG = process.argv[4] || 'boot';

(async () => {
  const b = await open({ verbose: true });
  b.on('Page.loadEventFired', () => console.log('EVENT load'));
  b.on('Page.frameNavigated', p => { if (!p.frame.parentId) console.log('EVENT navigated', p.frame.url.slice(0, 60)); });
  b.navigate(URL).catch(e => console.log('NAV ERR', e.message));
  const t0 = Date.now();
  while (Date.now() - t0 < WAIT) {
    await b.sleep(2500);
    const sec = Math.round((Date.now() - t0) / 1000);
    const st = await Promise.race([
      b.evaluate(`JSON.stringify({
        sec: ${sec},
        rt: typeof window.xfruntime,
        layout: window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name,
        loading: window.xfruntime && window.xfruntime.isXfLoading,
        progress: window.xfruntime && Math.round(window.xfruntime.progress || 0),
        canvas: !!(window.xfruntime && window.xfruntime.canvas),
        cw: window.xfruntime && window.xfruntime.canvas && window.xfruntime.canvas.width,
        busy: document.readyState
      })`),
      new Promise(res => setTimeout(() => res('TIMEOUT'), 4000))
    ]);
    console.log('STATE', st);
    if (st === 'TIMEOUT') break;
  }
  await b.shot(`/workspace/work/${TAG}.png`).catch(() => {});
  console.log('LOGTAIL', JSON.stringify(b.logs.slice(-15)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

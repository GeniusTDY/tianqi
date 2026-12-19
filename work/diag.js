const { open } = require('./cdp');
const URL = process.argv[2] || 'http://127.0.0.1:8123/index.html';
(async () => {
  const b = await open({ verbose: true });
  const r = await b.S('Page.navigate', { url: URL });
  console.log('NAV', JSON.stringify(r));
  await b.sleep(4000);
  console.log('INFO', await b.evaluate(`JSON.stringify({
    href: location.href, title: document.title, ready: document.readyState,
    bodyLen: document.body ? document.body.innerHTML.length : -1,
    scripts: Array.from(document.scripts).map(s => s.src.split('/').pop()).slice(0, 20),
    hasXf: typeof window.xf, hasRT: typeof window.cr_createRuntime,
    errs: window.__errs, alerts: window.__alerts
  })`));
  await b.shot('/workspace/work/diag.png');
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

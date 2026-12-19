const { open } = require('./cdp');
const URL = process.argv[2] || 'http://127.0.0.1:8123/index.html';
(async () => {
  const b = await open({ verbose: true });
  b.navigate(URL).catch(e => console.log('NAV ERR', e.message));
  await b.sleep(8000);
  console.log('SYMS', await b.evaluate(`JSON.stringify({
    xf: typeof window.xf,
    cr: typeof window.cr_createRuntime,
    cr2: typeof window.C3 ? Object.keys(window.C3).slice(0,10) : null,
    runtime: typeof window.xfruntime,
    globals: Object.keys(window).filter(k => /createRuntime|gameInfo|preview/i.test(k)).slice(0, 20),
    cordova: typeof window.cordova,
    ready: document.readyState
  })`));
  console.log('LOGS', JSON.stringify(b.logs.slice(-8)));
  await b.shot('/workspace/work/syms.png');
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

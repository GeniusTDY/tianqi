const { open } = require('./cdp');
const URL = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const WAIT = parseInt(process.argv[3] || '8000', 10);
(async () => {
  const b = await open({ verbose: false });
  await b.S('Debugger.enable');
  b.on('Debugger.paused', p => {
    console.log('PAUSED reason=' + p.reason);
    (p.callFrames || []).slice(0, 12).forEach((f, i) => {
      console.log(`  #${i} ${f.functionName || '(anon)'} @ ${(f.url || '').split('/').pop()}:${f.location.lineNumber + 1}`);
    });
    b.S('Debugger.resume').catch(() => {});
  });
  b.S('Page.navigate', { url: URL }).catch(e => console.log('NAV ERR', e.message));
  await b.sleep(WAIT);
  await b.S('Debugger.pause').catch(e => console.log('pause err', e.message));
  await b.sleep(3000);
  console.log('LOGS', JSON.stringify(b.logs.slice(-8)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

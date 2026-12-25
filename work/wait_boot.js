const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  for (let i = 0; i < 90; i++) {
    let ok = 0, info = [];
    for (const p of [9224, 9225]) {
      try {
        const c = await L.connect(p);
        const r = JSON.parse(await c.ev(`JSON.stringify({l:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,load:window.xfruntime&&window.xfruntime.isloading})`));
        info.push(p + ':' + r.l + (r.load ? '(loading)' : ''));
        if (r.l && r.l !== 'splashing' && r.l !== 'loading') ok++;
        c.close();
      } catch (e) { info.push(p + ':err'); }
    }
    console.log(i, info.join(' '));
    if (ok === 2) { process.exit(0); }
    await sleep(2000);
  }
  process.exit(2);
})().catch(e => { console.error(e); process.exit(1); });

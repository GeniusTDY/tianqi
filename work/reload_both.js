const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  for (const port of [9224, 9225]) {
    const c = await L.connect(port);
    await c.send('Page.reload', { ignoreCache: true });
    await sleep(2500);
    await c.ev(`window.cr_createRuntime({projectDataUrl:'',exportType:'h5'}); 'ok'`);
    c.close();
  }
  console.log('reloaded both');
  for (let i = 0; i < 80; i++) {
    await sleep(3000);
    const st = {};
    for (const port of [9224, 9225]) {
      try {
        const c = await L.connect(port);
        st[port] = await c.ev(`(function(){var rt=window.xfruntime;return JSON.stringify({lay:rt&&rt.running_layout&&rt.running_layout.name,splash:rt&&rt.isSplashing,load:rt&&rt.isloading,tick:rt&&rt.tickcount,ver:rt&&rt.varsByName&&!!rt.varsByName['信息卡悬停UID']});})()`);
        c.close();
      } catch (e) { st[port] = 'ERR ' + e.message; }
    }
    console.log(i, JSON.stringify(st));
    if (/登录界面|我的家园/.test(st[9224]) && /登录界面|我的家园/.test(st[9225]) && /"load":false/.test(st[9224]) && /"load":false/.test(st[9225])) break;
  }
  process.exit(0);
})();

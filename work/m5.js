const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  await c.sleep(1000);
  const st = await c.ev(`(function(){var rt=window.xfruntime;return JSON.stringify({layout:rt.running_layout&&rt.running_layout.name, loading:rt.isloading, splash:rt.isSplashing, prog:rt.progress, tick:rt.tickcount, gv:rt.varsByName['装备提示保持']&&rt.varsByName['装备提示保持'].data});})()`);
  console.log(st);
  console.log('logs', c.logs().slice(-5));
  await c.shot('loading');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

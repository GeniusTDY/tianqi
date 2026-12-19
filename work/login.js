/* 登录：点击「账号登录按钮」，观察进入哪个布局 */
const { boot } = require('./rtharness');
(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html', verbose: true });
  console.log('start layout', b.layout);
  console.log('map', JSON.stringify(await b.map()));
  console.log('click ->', JSON.stringify(await b.clickGame(808, 533, 1500)));
  console.log('after', await b.evaluate('window.xfruntime.running_layout.name'));
  await b.sleep(3000);
  console.log('layout2', await b.evaluate('window.xfruntime.running_layout.name'));
  console.log('alerts', await b.evaluate('JSON.stringify(window.__alerts||[])'));
  console.log('LOGS', JSON.stringify(b.logs.slice(-12)));
  await b.shot('/workspace/work/login1.png');
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

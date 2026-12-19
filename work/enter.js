/* 进入游戏：登录 -> 观察后续布局 */
const { boot } = require('./rtharness');

async function showLayers(b, names) {
  return await b.evaluate(`(function(){
    var ls = window.xfruntime.running_layout.layers, n = 0;
    var want = ${JSON.stringify(names)};
    for (var i = 0; i < ls.length; i++){
      if (want.indexOf(ls[i].name) >= 0 && !ls[i].visible) { ls[i].visible = 1; n++; }
    }
    return n;
  })()`);
}

(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html', verbose: true });
  await showLayers(b, ['登录UI层']);
  await b.fixBBoxes();
  await b.clickGame(808, 533, 2000);
  for (let i = 0; i < 12; i++) {
    await b.sleep(3000);
    const st = await b.evaluate(`JSON.stringify({lay: window.xfruntime.running_layout.name, sec: ${i} * 3})`);
    console.log('STATE', st);
    const lay = JSON.parse(st).lay;
    if (lay !== '登录界面' && lay !== '数据载入界面') break;
  }
  await b.fixBBoxes();
  console.log('FINAL', await b.evaluate('window.xfruntime.running_layout.name'));
  console.log('alerts', await b.evaluate('JSON.stringify(window.__alerts||[])'));
  console.log('LOGS', JSON.stringify(b.logs.slice(-8)));
  await b.shot('/workspace/work/enter.png');
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

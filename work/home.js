/* 进入游戏并列出主界面可点对象（供后续点击） */
const { boot } = require('./rtharness');

async function login(b) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await b.evaluate(`(function(){
      var ls = window.xfruntime.running_layout.layers;
      for (var i = 0; i < ls.length; i++){
        if (ls[i].name === '登录UI层') ls[i].visible = 1;
        if (ls[i].name === '版本更新' || ls[i].name === '手机端输入按键') ls[i].visible = 0;
      }
      return 1;
    })()`);
    await b.fixBBoxes();
    await b.clickGame(808, 533, 2500);
    const ok = await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 45000, 1500);
    if (ok) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();
  return b;
}

module.exports = { login };

if (require.main === module) {
  (async () => {
    const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
    await login(b);
    const json = await b.evaluate(`(function(){
      var lay = window.xfruntime.running_layout, out = [];
      lay.layers.forEach(function(L){
        (L.instances || []).forEach(function(o){
          if (!o || o.isDestroyed) return;
          out.push({layer: L.name, lv: !!L.visible, type: o.type.name, x: Math.round(o.x), y: Math.round(o.y),
            w: Math.round(o.width), h: Math.round(o.height), vis: o.visible !== false});
        });
      });
      return JSON.stringify({lay: lay.name, n: out.length, items: out});
    })()`);
    const d = JSON.parse(json);
    console.log('layout', d.lay, 'instances', d.n);
    for (const it of d.items) console.log(`  ${it.lv ? 'L' : '-'}${it.vis ? 'V' : '-'} ${it.type} @${it.x},${it.y} ${it.w}x${it.h} [${it.layer}]`);
    console.log('LOGS', JSON.stringify(b.logs.slice(-4)));
    await b.shot('/workspace/work/home.png');
    await b.close();
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
}

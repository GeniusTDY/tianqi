/* 复现：打开信息卡背包 -> 点击第一个物品 -> 观察描述与使用面板
   用法：node repro.js [x] [y]
*/
const { boot } = require('./rtharness');
const { login } = require('./home');

const NAMES = ['物品描述', '物品名字', '物品说明', '使用道具小面板', '使用按钮', '背包道具', '物品数量', '信息卡物品背景'];

async function dumpState(b, tag) {
  const json = await b.evaluate(`(function(){
    var rt = window.xfruntime, out = {};
    var names = ${JSON.stringify(NAMES)};
    names.forEach(function(n){
      var t = null;
      for (var i = 0; i < rt.types_by_index.length; i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name === n){ t = rt.types_by_index[i]; break; } }
      out[n] = t ? (t.instances || []).map(function(o){
        return { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height),
                 vis: o.visible !== false, lay: o.layer && o.layer.name, lv: !!(o.layer && o.layer.visible),
                 txt: (typeof o.value === 'string' ? o.value : (o.text && o.text.length < 20 ? o.text : undefined)) };
      }) : 'NO TYPE';
    });
    out.__vars = {};
    ['物品详情已显示', '物品详情隐藏', '已选中的道具', '使用道具类别', '亚比背包使用数量'].forEach(function(v){
      var x = rt.varsByName && rt.varsByName[v]; out.__vars[v] = x ? x.data : 'NO VAR';
    });
    return JSON.stringify(out);
  })()`);
  console.log('=== ' + tag + ' ===');
  const d = JSON.parse(json);
  for (const k of NAMES) {
    const v = d[k];
    if (v === 'NO TYPE') { console.log(`  ${k}: NO TYPE`); continue; }
    if (!v.length) { console.log(`  ${k}: (0 instances)`); continue; }
    console.log(`  ${k}:`);
    for (const o of v.slice(0, 4)) console.log(`     @${o.x},${o.y} ${o.w}x${o.h} vis=${o.vis} layer=${o.lay}${o.lv ? '' : '(hidden)'} ${o.txt !== undefined ? JSON.stringify(o.txt) : ''}`);
  }
  console.log('  vars:', JSON.stringify(d.__vars));
  return d;
}

(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  await login(b);
  await b.clickGame(806, 644, 1200);          // 打开信息卡
  await b.fixBBoxes();
  await dumpState(b, '信息卡打开后');

  const ix = parseInt(process.argv[2] || '436', 10);
  const iy = parseInt(process.argv[3] || '89', 10);
  await b.clickGame(ix, iy, 1200);            // 点第一个物品
  await b.fixBBoxes();
  await dumpState(b, `点击物品 ${ix},${iy} 后`);

  await b.clickGame(ix, iy, 1200);            // 再点一次
  await b.fixBBoxes();
  await dumpState(b, '再点一次后');

  console.log('LOGS', JSON.stringify(b.logs.slice(-6)));
  await b.shot('/workspace/work/repro.png');
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

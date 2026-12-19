/* 测试 1：注入背包物品 -> 打开信息卡 -> 点击物品 -> 观察描述/使用面板 */
const { boot } = require('./rtharness');
const { login } = require('./home');
const NAMES = ['物品描述', '物品名字', '物品说明', '使用道具小面板', '使用按钮', '物品图标', '物品数量', '信息卡物品背景'];

async function state(b, tag) {
  const d = JSON.parse(await b.evaluate(`(function(){
    var rt = window.xfruntime, out = {};
    var names = ${JSON.stringify(NAMES)};
    names.forEach(function(n){
      var t = null;
      for (var i = 0; i < rt.types_by_index.length; i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name === n){ t = rt.types_by_index[i]; break; } }
      out[n] = t ? (t.instances || []).map(function(o){
        return { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height),
                 vis: o.visible !== false, lay: o.layer && o.layer.name, lv: !!(o.layer && o.layer.visible) };
      }) : 'NO TYPE';
    });
    out.__v = {};
    ['物品详情已显示','物品详情隐藏','已选中的道具','使用道具类别','背包界面选中亚比'].forEach(function(v){
      var x = rt.varsByName && rt.varsByName[v]; out.__v[v] = x ? x.data : 'NOVAR';
    });
    var bt = null;
    for (var i=0;i<rt.types_by_index.length;i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name==='背包物品数组'){ bt = rt.types_by_index[i]; break; } }
    out.__bagArr = bt && bt.instances[0] ? {cx:bt.instances[0].cx, cy:bt.instances[0].cy, arr:bt.instances[0].arr} : null;
    return JSON.stringify(out);
  })()`));
  console.log('=== ' + tag + ' ===');
  for (const k of NAMES) {
    const v = d[k];
    if (v === 'NO TYPE') { console.log(`  ${k}: NO TYPE`); continue; }
    if (!v.length) { console.log(`  ${k}: (0)`); continue; }
    console.log(`  ${k}: ` + v.slice(0, 3).map(o => `@${o.x},${o.y} ${o.w}x${o.h} vis=${o.vis} [${o.lay}${o.lv ? '' : ' HIDDENLAYER'}]`).join(' | '));
  }
  console.log('  vars:', JSON.stringify(d.__v));
  console.log('  bag:', JSON.stringify(d.__bagArr));
  return d;
}

(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  await login(b);
  await b.clickGame(806, 644, 1200);            // 打开信息卡
  await b.fixBBoxes();
  await state(b, '信息卡打开(空背包)');

  console.log('INJECT', await b.evaluate(`(function(){
    var rt = window.xfruntime, t = null;
    for (var i=0;i<rt.types_by_index.length;i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name==='背包物品数组'){ t = rt.types_by_index[i]; break; } }
    if (!t || !t.instances[0]) return 'no arr';
    var o = t.instances[0];
    var items = [['高级体力糖', 5], ['天赋增强精华', 3], ['晶币', 9999]];
    o.cy = items.length + 1;
    o.arr[0] = [['物品ID']].concat(items.map(function(it){ return [it[0]]; }));
    o.arr[1] = [['物品数量']].concat(items.map(function(it){ return [it[1]]; }));
    return JSON.stringify({cx:o.cx, cy:o.cy, a0:o.arr[0], a1:o.arr[1]});
  })()`));

  await b.clickGame(1140, 41, 800);             // 关闭信息卡
  await b.fixBBoxes();
  await b.clickGame(806, 644, 1500);            // 重新打开
  await b.fixBBoxes();
  await state(b, '重开信息卡后');

  /* 点击第一个格子 */
  await b.clickGame(436, 89, 1200);
  await b.fixBBoxes();
  await state(b, '点击格子1后');

  console.log('LOGS', JSON.stringify(b.logs.slice(-5)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

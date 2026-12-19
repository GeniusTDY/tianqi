/* 测试 2：注入物品 -> 点物品图标 -> 观察描述/使用面板 */
const { boot } = require('./rtharness');
const { login } = require('./home');
const NAMES = ['物品描述', '物品名字', '物品说明', '使用道具小面板', '使用按钮', '物品数量', '高级体力糖', '天赋增强精华', '晶币'];

async function state(b, tag) {
  const d = JSON.parse(await b.evaluate(`(function(){
    var rt = window.xfruntime, out = {};
    var names = ${JSON.stringify(NAMES)};
    names.forEach(function(n){
      var t = null;
      for (var i = 0; i < rt.types_by_index.length; i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name === n){ t = rt.types_by_index[i]; break; } }
      out[n] = t ? (t.instances || []).map(function(o){
        return { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height),
                 vis: o.visible !== false, op: o.opacity, lay: o.layer && o.layer.name };
      }) : 'NO TYPE';
    });
    out.__v = {};
    ['物品详情已显示','物品详情隐藏','已选中的道具','使用道具类别'].forEach(function(v){
      var x = rt.varsByName && rt.varsByName[v]; out.__v[v] = x ? x.data : 'NOVAR';
    });
    return JSON.stringify(out);
  })()`));
  console.log('=== ' + tag + ' ===');
  for (const k of NAMES) {
    const v = d[k];
    if (v === 'NO TYPE') { console.log(`  ${k}: NO TYPE`); continue; }
    if (!v.length) { console.log(`  ${k}: (0)`); continue; }
    console.log(`  ${k}: ` + v.slice(0, 2).map(o => `@${o.x},${o.y} ${o.w}x${o.h} vis=${o.vis} op=${o.op}`).join(' | '));
  }
  console.log('  vars:', JSON.stringify(d.__v));
  return d;
}

async function setup(b) {
  await login(b);
  await b.clickGame(806, 644, 1200);
  await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt = window.xfruntime, t = null;
    for (var i=0;i<rt.types_by_index.length;i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name==="背包物品数组"){ t = rt.types_by_index[i]; break; } }
    var o = t.instances[0];
    var items = [["高级体力糖", 5], ["天赋增强精华", 3], ["晶币", 9999]];
    o.cy = items.length + 1;
    o.arr[0] = [["物品ID"]].concat(items.map(function(it){ return [it[0]]; }));
    o.arr[1] = [["物品数量"]].concat(items.map(function(it){ return [it[1]]; }));
    return 1;
  })()`);
  await b.clickGame(1140, 41, 800);      // 关
  await b.fixBBoxes();
  await b.clickGame(806, 644, 1500);     // 重开 -> 生成图标
  await b.fixBBoxes();
  return b;
}

module.exports = { setup, state };

if (require.main === module) {
  (async () => {
    const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
    await setup(b);
    await state(b, '图标生成后');
    console.log('HIT@472,125', await b.evaluate(`(function(){
      var rt=window.xfruntime, out=[];
      rt.running_layout.layers.forEach(function(L){
        (L.instances||[]).forEach(function(o){
          if(!o||o.isDestroyed) return;
          var t = o.type && o.type.name;
          if (t !== '高级体力糖') return;
          out.push(t + ' bbox=' + [o.bbox.left,o.bbox.top,o.bbox.right,o.bbox.bottom].map(Math.round).join(',') + ' hit=' + window.xf.checkTouchable(o,472,125));
        });
      });
      return JSON.stringify(out);
    })()`));
    await b.clickGame(472, 125, 1200);
    await b.fixBBoxes();
    await state(b, '点击 高级体力糖 后');
    await b.clickGame(472, 125, 1200);
    await b.fixBBoxes();
    await state(b, '再次点击后');
    console.log('LOGS', JSON.stringify(b.logs.slice(-4)));
    await b.close();
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
}

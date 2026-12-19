/* 测试 3：可使用的道具（青铜祈愿盒）鼠标悬停 / 点击 / 再点击 的全过程 */
const { boot } = require('./rtharness');
const { login } = require('./home');
const NAMES = ['物品描述', '物品名字', '物品说明', '使用道具小面板', '使用按钮', '物品数量', '青铜祈愿盒', '高级体力糖'];

async function state(b, tag) {
  const d = JSON.parse(await b.evaluate(`(function(){
    var rt = window.xfruntime, out = {};
    var names = ${JSON.stringify(NAMES)};
    names.forEach(function(n){
      var t = null;
      for (var i = 0; i < rt.types_by_index.length; i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name === n){ t = rt.types_by_index[i]; break; } }
      out[n] = t ? (t.instances || []).map(function(o){
        return { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height),
                 vis: o.visible !== false, op: o.opacity, lay: o.layer && o.layer.name, lv: o.layer && !!o.layer.visible };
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
    console.log(`  ${k}: ` + v.slice(0, 2).map(o => `@${o.x},${o.y} ${o.w}x${o.h} vis=${o.vis} op=${o.op} [${o.lay}${o.lv ? '' : ' HIDDEN'}]`).join(' | '));
  }
  console.log('  vars:', JSON.stringify(d.__v));
  return d;
}

(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  await login(b);
  await b.clickGame(806, 644, 1200);
  await b.fixBBoxes();
  console.log('ICON TYPE?', await b.evaluate(`(function(){
    var rt=window.xfruntime, out={};
    ['青铜祈愿盒','白银祈愿盒','新春红包','艾夕区宝箱','高级体力糖'].forEach(function(n){
      var t=null; for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;} }
      out[n]= t ? (t.is_family?'family':(t.instances||[]).length) : 'NO TYPE';
    });
    return JSON.stringify(out);
  })()`));
  await b.evaluate(`(function(){
    var rt = window.xfruntime, t = null;
    for (var i=0;i<rt.types_by_index.length;i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name==="背包物品数组"){ t = rt.types_by_index[i]; break; } }
    var o = t.instances[0];
    var items = [["青铜祈愿盒", 2], ["高级体力糖", 5]];
    o.cy = items.length + 1;
    o.arr[0] = [["物品ID"]].concat(items.map(function(it){ return [it[0]]; }));
    o.arr[1] = [["物品数量"]].concat(items.map(function(it){ return [it[1]]; }));
    return 1;
  })()`);
  await b.clickGame(1140, 41, 800);
  await b.fixBBoxes();
  await b.clickGame(806, 644, 1500);
  await b.fixBBoxes();
  await state(b, '图标生成后');

  const pos = JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime, o=null;
    var t=null; for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name==="青铜祈愿盒"){t=rt.types_by_index[i];break;} }
    o = t && t.instances && t.instances[0];
    if(!o) return JSON.stringify(null);
    return JSON.stringify({x:Math.round(o.x), y:Math.round(o.y)});
  })()`));
  console.log('ICON POS', JSON.stringify(pos), 'touchable', await b.evaluate(`(function(){
    var rt=window.xfruntime, t=null;
    for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name==="青铜祈愿盒"){t=rt.types_by_index[i];break;} }
    return t && t.instances[0] ? String(window.xf.checkTouchable(t.instances[0], ${pos ? pos.x : 472}, ${pos ? pos.y : 125})) : 'no inst';
  })()`));

  await b.moveGame(pos.x, pos.y);
  await b.sleep(600);
  await state(b, '鼠标悬停');

  await b.clickGame(pos.x, pos.y, 900);
  await b.fixBBoxes();
  await state(b, '第一次点击');

  await b.clickGame(pos.x, pos.y, 900);
  await b.fixBBoxes();
  await state(b, '第二次点击');

  await b.clickGame(pos.x, pos.y, 900);
  await b.fixBBoxes();
  await state(b, '第三次点击');

  console.log('LOGS', JSON.stringify(b.logs.slice(-4)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

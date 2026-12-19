/* 亚比道具页：注入道具 -> 点击 -> 观察描述与使用按钮 */
const { boot } = require('./rtharness');
const { login } = require('./home');

const NAMES = ['亚比道具物品描述', '亚比道具物品名', '亚比道具物品说明', '亚比道具数量',
  '背包道具使用', '穿戴按钮_特性', '双倍经验器', '性格改造卡', '摇摇果实', '使用按钮', '使用道具小面板'];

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
    ['已选中的道具','亚比背包使用数量','亚比背包使用总量','物品详情已显示','物品详情隐藏'].forEach(function(v){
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

async function openYabi(b) {
  await b.clickGame(1079, 638, 1500);   // 亚比背包
  await b.fixBBoxes();
  await b.clickGame(864, 85, 1200);     // 道具页
  await b.fixBBoxes();
}

(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  await login(b);
  await openYabi(b);

  console.log('TYPES', await b.evaluate(`(function(){
    var rt=window.xfruntime, out={};
    ['双倍经验器','性格改造卡','摇摇果实'].forEach(function(n){
      var t=null; for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;} }
      out[n]= t ? (t.is_family?'family':(t.instances||[]).length) : 'NO TYPE';
    });
    return JSON.stringify(out);
  })()`));

  const inj = await b.evaluate(`(function(){
    var rt = window.xfruntime, t = null;
    for (var i=0;i<rt.types_by_index.length;i++){ if (rt.types_by_index[i] && rt.types_by_index[i].name==='亚比道具数组'){ t = rt.types_by_index[i]; break; } }
    if (!t || !t.instances[0]) return 'no arr';
    var o = t.instances[0];
    var items = [['双倍经验器', 2], ['性格改造卡', 1], ['摇摇果实', 5]];
    o.cy = items.length + 1;
    o.arr[0] = [['物品ID']].concat(items.map(function(it){ return [it[0]]; }));
    o.arr[1] = [['数量']].concat(items.map(function(it){ return [it[1]]; }));
    return JSON.stringify({cx:o.cx, cy:o.cy});
  })()`);
  console.log('INJECT', inj);

  /* 重新进入道具页刷新 */
  await b.clickGame(864, 85, 1200);
  await b.fixBBoxes();
  await state(b, '刷新后的道具页');

  const pos = JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime, t=null;
    for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name==='双倍经验器'){t=rt.types_by_index[i];break;} }
    var o=t&&t.instances&&t.instances[0];
    return JSON.stringify(o?{x:Math.round(o.x),y:Math.round(o.y)}:null);
  })()`));
  console.log('ICON', JSON.stringify(pos));
  if (pos){
    await b.clickGame(pos.x, pos.y, 1200);
    await b.fixBBoxes();
    await state(b, '点击道具后');
    await b.clickGame(pos.x, pos.y, 1200);
    await b.fixBBoxes();
    await state(b, '再点一次后');
  }
  console.log('LOGS', JSON.stringify(b.logs.slice(-4)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

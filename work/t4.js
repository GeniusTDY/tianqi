/* 测试 4：使用按钮可点、非可使用道具不受影响 */
const { boot } = require('./rtharness');
const { login } = require('./home');
const { state } = require('./t2');

async function setup2(b) {
  await login(b);
  await b.clickGame(806, 644, 1200);
  await b.fixBBoxes();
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
  return b;
}

(async () => {
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  await setup2(b);
  const posOf = async (n) => JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime, t=null;
    for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name===${JSON.stringify(n)}){t=rt.types_by_index[i];break;} }
    var o=t&&t.instances&&t.instances[0];
    return JSON.stringify(o?{x:Math.round(o.x),y:Math.round(o.y)}:null);
  })()`));

  const box = await posOf('青铜祈愿盒');
  const candy = await posOf('高级体力糖');
  console.log('POS', JSON.stringify({ box, candy }));

  await b.clickGame(box.x, box.y, 1000);
  await b.fixBBoxes();
  await state(b, '点青铜祈愿盒');

  console.log('count before', await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name==="背包物品数组"){t=rt.types_by_index[i];break;} }
    var o=t.instances[0]; return JSON.stringify(o.arr[1]);
  })()`));

  await b.clickGame(502, 121, 1500);          // 使用按钮
  await b.fixBBoxes();
  await state(b, '点使用按钮后');
  console.log('count after', await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i].name==="背包物品数组"){t=rt.types_by_index[i];break;} }
    var o=t.instances[0]; return JSON.stringify(o.arr[1]);
  })()`));

  await b.clickGame(candy.x, candy.y, 1200);
  await b.fixBBoxes();
  await state(b, '点不可使用的道具');

  console.log('LOGS', JSON.stringify(b.logs.slice(-4)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

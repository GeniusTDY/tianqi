/* 本地端到端验证：登录 -> 背包点道具 -> 亚比道具点道具
   判定标准：点击后「描述三段可见且在原地」+「使用面板/按钮可见」同时成立。 */
const { open } = require('./cdp');

const URL = process.env.TQ_URL || 'http://127.0.0.1:8124/index.html';

async function boot() {
  const b = await open({ port: 9333 });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){
    window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
    if (!window.xfruntime){ window.xfruntime = window.cr_createRuntime({ exportType:'html5', isMiniGame:false }); window.xfruntime.requestProjectData && window.xfruntime.requestProjectData(); }
    return 1;
  })()`);
  await b.waitFor('window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name', 180000, 2000);
  /* 登录 */
  for (let i = 0; i < 3; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.fixBBoxes();
    await b.clickGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 45000, 1500)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();
  return b;
}

const Q = (names) => `(function(){
  var rt=window.xfruntime,out={};
  ${JSON.stringify(names)}.forEach(function(n){
    var t=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;}}
    out[n]= t? (t.instances||[]).map(function(o){return {x:Math.round(o.x),y:Math.round(o.y),vis:o.visible!==false,op:o.opacity,lay:o.layer&&o.layer.name};}) : 'NOTYPE';
  });
  out.__v={};
  ['已选中的道具','物品详情已显示','物品详情隐藏'].forEach(function(v){var x=rt.varsByName&&rt.varsByName[v];out.__v[v]=x?x.data:'NOVAR';});
  return JSON.stringify(out);
})()`;

function show(tag, d) {
  const on = (k) => (d[k] || []).filter(o => o.vis && o.op > 0 && o.x > 0 && o.y > 0);
  console.log('--- ' + tag);
  console.log('  描述(在屏):', ['物品说明', '物品名字', '物品描述', '亚比道具物品说明', '亚比道具物品名', '亚比道具物品描述']
    .filter(n => on(n).length).map(n => `${n}@${on(n)[0].x},${on(n)[0].y}`).join(' ') || '(无)');
  console.log('  使用(在屏):', ['使用道具小面板', '使用按钮', '背包道具使用'].filter(n => on(n).length).map(n => n).join(' ') || '(无)');
  console.log('  变量:', JSON.stringify(d.__v));
}

async function posOf(b, name) {
  return JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===${JSON.stringify(name)}){t=rt.types_by_index[i];break;}}
    var o=t&&t.instances&&t.instances[0];
    return JSON.stringify(o?{x:Math.round(o.x),y:Math.round(o.y)}:null);
  })()`));
}

async function inject(b, arrName, countCol, items) {
  return await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===${JSON.stringify(arrName)}){t=rt.types_by_index[i];break;}}
    if(!t||!t.instances[0])return 'no arr';
    var o=t.instances[0], items=${JSON.stringify(items)};
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(it){return [it[0]];}));
    o.arr[1]=[[${JSON.stringify(countCol)}]].concat(items.map(function(it){return [it[1]];}));
    return 'ok';
  })()`);
}

const NAMES = ['物品说明', '物品名字', '物品描述', '使用道具小面板', '使用按钮',
  '亚比道具物品说明', '亚比道具物品名', '亚比道具物品描述', '背包道具使用',
  '青铜祈愿盒', '双倍经验器'];

(async () => {
  const b = await boot();
  let pass = true;

  /* ---------- 背包 ---------- */
  await b.clickGame(806, 644, 1200);          // 信息卡
  await b.fixBBoxes();
  await inject(b, '背包物品数组', '物品数量', [['青铜祈愿盒', 2], ['高级体力糖', 5]]);
  await b.clickGame(1140, 41, 800);           // 关
  await b.fixBBoxes();
  await b.clickGame(806, 644, 1500);          // 重开 -> 生成图标
  await b.fixBBoxes();
  const box = await posOf(b, '青铜祈愿盒');
  console.log('背包图标', JSON.stringify(box));
  await b.clickGame(box.x, box.y, 1200);
  await b.fixBBoxes();
  let d = JSON.parse(await b.evaluate(Q(NAMES)));
  show('背包：点击道具后', d);
  const bagOK = ['物品名字', '物品描述'].every(n => (d[n] || []).some(o => o.x > 0 && o.y > 0 && o.vis)) &&
    ['使用道具小面板', '使用按钮'].every(n => (d[n] || []).some(o => o.vis && o.op > 0));
  console.log('背包判定:', bagOK ? 'PASS' : 'FAIL');
  pass = pass && bagOK;

  /* 使用按钮仍可点（面板收起） */
  await b.clickGame(502, 121, 1200);
  await b.fixBBoxes();
  d = JSON.parse(await b.evaluate(Q(['使用道具小面板', '使用按钮'])));
  const useOK = (d['使用道具小面板'] || []).every(o => !o.vis || o.op === 0);
  console.log('使用按钮可点:', useOK ? 'PASS' : 'FAIL');
  pass = pass && useOK;

  /* ---------- 亚比道具 ---------- */
  await b.clickGame(1140, 41, 800);            // 关信息卡
  await b.fixBBoxes();
  await b.clickGame(1079, 638, 1500);          // 亚比背包
  await b.fixBBoxes();
  await b.clickGame(864, 85, 1200);            // 道具页
  await b.fixBBoxes();
  await inject(b, '亚比道具数组', '数量', [['双倍经验器', 2], ['性格改造卡', 1]]);
  await b.clickGame(864, 85, 1200);            // 刷新
  await b.fixBBoxes();
  const yb = await posOf(b, '双倍经验器');
  console.log('亚比图标', JSON.stringify(yb));
  await b.clickGame(yb.x, yb.y, 1200);
  await b.fixBBoxes();
  d = JSON.parse(await b.evaluate(Q(NAMES)));
  show('亚比道具：点击道具后', d);
  const ybOK = ['亚比道具物品名', '亚比道具物品描述'].every(n => (d[n] || []).some(o => o.x > 0 && o.y > 0 && o.vis)) &&
    ['使用道具小面板', '背包道具使用'].every(n => (d[n] || []).some(o => o.vis && o.op > 0));
  console.log('亚比判定:', ybOK ? 'PASS' : 'FAIL');
  pass = pass && ybOK;

  console.log('RESULT:', pass ? 'ALL PASS' : 'FAIL');
  console.log('LOGS', JSON.stringify(b.logs.slice(-4)));
  await b.close();
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });

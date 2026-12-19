/* 复现：已打开 A 的描述+使用面板，再点 B 需要点两次 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime, out={};
  ['物品名字','物品描述','使用道具小面板','使用按钮','背包道具'].forEach(function(n){
    var t=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;}}
    out[n]= t? (t.instances||[]).map(function(o){return [Math.round(o.x),Math.round(o.y),o.visible!==false,o.opacity];}) : 'NOTYPE';
  });
  out.sel = rt.varsByName['已选中的道具'].data;
  out.shown = rt.varsByName['物品详情已显示'].data;
  out.txt = (function(){var t=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='物品描述'){t=rt.types_by_index[i];break;}}return t&&t.instances[0]?String(t.instances[0].text).slice(0,12):null;})();
  return JSON.stringify(out);
})()`;

(async () => {
  const b = await open({ port: 9333 });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新')ls[i].visible=0;}return 1;})()`);
  await b.fixBBoxes(); await b.clickGame(808, 533, 2500);
  await b.waitFor('window.xfruntime.running_layout.name==="我的家园"', 90000, 2000);
  await b.fixBBoxes();
  await b.clickGame(806, 644, 1200); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='背包物品数组'){t=rt.types_by_index[i];break;}}
    var o=t.instances[0], items=[['青铜祈愿盒',2],['白银祈愿盒',3],['黄金祈愿盒',4]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['物品数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.clickGame(1140, 41, 800); await b.fixBBoxes();
  await b.clickGame(806, 644, 1500); await b.fixBBoxes();

  const posOf = async (n) => JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===${JSON.stringify(n)}){t=rt.types_by_index[i];break;}}
    var o=t&&t.instances&&t.instances[0];return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`));
  const A = await posOf('青铜祈愿盒'), B = await posOf('白银祈愿盒');
  console.log('POS A', JSON.stringify(A), 'B', JSON.stringify(B));

  await b.clickGame(A[0], A[1], 1200); await b.fixBBoxes();
  console.log('点A后', await b.evaluate(DUMP));

  await b.clickGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B一次', await b.evaluate(DUMP));

  await b.clickGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B两次', await b.evaluate(DUMP));

  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

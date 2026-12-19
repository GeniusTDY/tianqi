/* 真机触摸：确认「使用」按钮仍然能用，且用完之后兜底不会把面板又show回来 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime,out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  ['使用道具小面板','使用按钮','物品名字'].forEach(function(n){
    var t=T(n);
    out[n]= t? (t.instances||[]).map(function(o){return [Math.round(o.x),Math.round(o.y),o.visible,Math.round((o.opacity||0)*100)/100];}) : 'NOTYPE';
  });
  var v=rt.varsByName;
  out.sel=v['已选中的道具'].data; out.shown=v['物品详情已显示'].data;
  var a=T('背包物品数组').instances[0];
  out.rows=(a.arr[0]||[]).map(function(r,i){return [String(r[0]), String((a.arr[1][i]||[])[0])];});
  return JSON.stringify(out);
})()`;

(async () => {
  const b = await open({ port: 9333, mobile: true });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  for (let i = 0; i < 4; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.fixBBoxes();
    await b.tapGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 30000, 1200)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();
  await b.tapGame(806, 644, 1200); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='背包物品数组'){t=rt.types_by_index[i];break;}}
    var o=t.instances[0], items=[['青铜祈愿盒',2],['白银祈愿盒',3]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['物品数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.tapGame(1140, 41, 800); await b.fixBBoxes();
  await b.tapGame(806, 644, 1500); await b.fixBBoxes();

  await b.tapGame(472, 125, 900); await b.fixBBoxes();
  console.log('点A   ', await b.evaluate(DUMP));
  await b.tapGame(490, 121, 1500); await b.fixBBoxes();     /* 使用按钮左半边（和图标重叠处） */
  console.log('点使用', await b.evaluate(DUMP));
  await new Promise(r => setTimeout(r, 1500));
  await b.fixBBoxes();
  console.log('1.5s后', await b.evaluate(DUMP));
  await b.tapGame(592, 125, 900); await b.fixBBoxes();
  console.log('再点B ', await b.evaluate(DUMP));
  console.log('LOGS', JSON.stringify(b.logs.filter(l => /TQ|EXC|DIALOG/.test(l)).slice(-8)));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });

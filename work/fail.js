/* 模拟“游戏点击只收起不显示”：点 B 后把状态强行打回旧面板消失的样子，
   看兜底逻辑能不能在下一帧把 B 的面板+描述补回来（包括面板被销毁的情况）。 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime,out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  ['物品名字','物品描述','物品说明','使用道具小面板','使用按钮'].forEach(function(n){
    var t=T(n);
    out[n]= t? (t.instances||[]).map(function(o){return {x:Math.round(o.x),y:Math.round(o.y),vis:o.visible,op:o.opacity,uid:o.uid};}) : 'NOTYPE';
  });
  var v=rt.varsByName;
  out.sel=v['已选中的道具'].data; out.shown=v['物品详情已显示'].data; out.hidden=v['物品详情隐藏'].data;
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
  const posOf = async (n) => JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===${JSON.stringify(n)}){t=rt.types_by_index[i];break;}}
    var o=t&&t.instances&&t.instances[0];return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`));
  const A = await posOf('青铜祈愿盒'), B = await posOf('白银祈愿盒');

  await b.tapGame(A[0], A[1], 1000); await b.fixBBoxes();
  console.log('点A后      ', await b.evaluate(DUMP));

  /* ① 轻微失败：只把面板藏起来 + 清空已选中 */
  await b.tapGame(B[0], B[1], 200); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime;
    rt.varsByName['已选中的道具'].data='';
    rt.varsByName['物品详情已显示'].data=0;
    ['使用道具小面板','使用按钮'].forEach(function(n){
      var t=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;}}
      (t.instances||[]).forEach(function(o){o.visible=false;o.x=-100;o.y=-100;if(o.set_bbox_changed)o.set_bbox_changed();});
    });
    return 1;})()`);
  await new Promise(r => setTimeout(r, 350));
  await b.fixBBoxes();
  console.log('① 面板被藏后 ', await b.evaluate(DUMP));

  /* ② 彻底失败：重新点一次 B，紧接着把面板/按钮实例销毁，模拟“旧面板没了、新面板没建出来” */
  await b.tapGame(B[0], B[1], 120); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime;
    rt.varsByName['已选中的道具'].data='';
    ['使用道具小面板','使用按钮'].forEach(function(n){
      var t=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;}}
      var arr=(t.instances||[]).slice();
      for(var j=0;j<arr.length;j++){ try{ rt.DestroyInstance(arr[j]); }catch(e){} }
    });
    return 1;})()`);
  await new Promise(r => setTimeout(r, 400));
  await b.fixBBoxes();
  console.log('② 面板被毁后 ', await b.evaluate(DUMP));

  console.log('LOGS', JSON.stringify(b.logs.filter(l => /TQ|EXC/.test(l)).slice(-6)));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });

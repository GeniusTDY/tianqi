/* 真机（手机 UA + 触摸）复现：点开 A 的面板后点 B，是否需要两次 */
const { open } = require('./cdp');
const URL = process.env.TQ_URL || 'http://127.0.0.1:8124/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime, out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  ['物品名字','物品描述','物品说明','使用道具小面板','使用按钮','背包道具','青铜祈愿盒','白银祈愿盒'].forEach(function(n){
    var t=T(n);
    out[n]= t? (t.instances||[]).map(function(o){return [Math.round(o.x),Math.round(o.y),o.visible!==false,Math.round((o.opacity||0)*100)/100];}) : 'NOTYPE';
  });
  var v=rt.varsByName;
  out.sel=v['已选中的道具']?v['已选中的道具'].data:'NOVAR';
  out.shown=v['物品详情已显示']?v['物品详情已显示'].data:'NOVAR';
  out.hidden=v['物品详情隐藏']?v['物品详情隐藏'].data:'NOVAR';
  out.isMobile=!!rt.isMobile;
  var m=T('鼠标操作');
  out.mouse=m&&m.instances[0]?[Math.round(m.instances[0].mouseXcanvas),Math.round(m.instances[0].mouseYcanvas)]:null;
  out.width=rt.width; out.height=rt.height; out.dpr=rt.devicePixelRatio; out.aspect=rt.aspect_scale;
  return JSON.stringify(out);
})()`;

(async () => {
  const b = await open({ port: 9333, mobile: true,
    width: +(process.env.W || 1200), height: +(process.env.H || 700), dpr: +(process.env.DPR || 1) });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){
    window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};
    if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}
    return 1;})()`);
  await b.waitFor('window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name', 180000, 2000);
  console.log('MAP', JSON.stringify(await b.map()));

  /* 登录 */
  for (let i = 0; i < 4; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.fixBBoxes();
    await b.tapGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 30000, 1200)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();
  console.log('LOGGED IN');

  /* 信息卡 + 注入两个可使用的道具 */
  await b.tapGame(806, 644, 1200); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='背包物品数组'){t=rt.types_by_index[i];break;}}
    var o=t.instances[0], items=[['青铜祈愿盒',2],['白银祈愿盒',3],['黄金祈愿盒',4]];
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
  console.log('POS A', JSON.stringify(A), 'B', JSON.stringify(B));
  if (!A || !B) { console.log('NO ICONS'); await b.close(); process.exit(1); }

  /* 判断“鼠标位置命中的是谁” */
  const hitAt = async (gx, gy) => await b.evaluate(`(function(){
    var rt=window.xfruntime,out=[];
    var fam=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='背包道具'){fam=rt.types_by_index[i];break;}}
    var mem=fam&&(fam.members||fam.types)||[];
    for(var j=0;j<mem.length;j++){var t=mem[j];if(!t||!t.instances)continue;
      for(var k=0;k<t.instances.length;k++){var o=t.instances[k];
        if(!o||o.isDestroyed)continue;
        if(window.xf.checkTouchable(o,${gx},${gy}))out.push(t.name+'@'+Math.round(o.x)+','+Math.round(o.y));}}
    return JSON.stringify(out);})()`);

  console.log('mouse before', JSON.parse(await b.evaluate(DUMP)).mouse);

  /* 先点后面的 B，再点前面的 A：验证“数组游标只往后找”的假设 */
  await b.tapGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B后    ', await b.evaluate(DUMP));
  await b.tapGame(A[0], A[1], 1200); await b.fixBBoxes();
  console.log('再点A一次', await b.evaluate(DUMP));
  await b.tapGame(A[0], A[1], 1200); await b.fixBBoxes();
  console.log('再点A两次', await b.evaluate(DUMP));

  await b.tapGame(A[0], A[1], 1200); await b.fixBBoxes();
  console.log('点A后    ', await b.evaluate(DUMP));
  console.log('  hitA?', await hitAt(A[0], A[1]));

  await b.tapGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B一次  ', await b.evaluate(DUMP));
  console.log('  hitB?', await hitAt(B[0], B[1]));

  await b.tapGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B两次  ', await b.evaluate(DUMP));

  console.log('LOGS', JSON.stringify(b.logs.filter(l => /TQ|ERR|EXC/.test(l)).slice(-10)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });

/* 完整资源（真实贴图）+ 最新补丁：背包/亚比道具两页端到端验证 + 按钮区域截图 */
const { open } = require('./cdp');
const fs = require('fs');
const URL = 'http://127.0.0.1:8126/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime,out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  ['物品名字','物品描述','物品说明','使用道具小面板','使用按钮','背包道具使用',
   '亚比道具物品名','亚比道具物品描述','亚比道具物品说明'].forEach(function(n){
    var t=T(n);
    out[n]= t? (t.instances||[]).map(function(o){return [Math.round(o.x),Math.round(o.y),o.visible!==false,Math.round((o.opacity||0)*100)/100,Math.round(o.width),Math.round(o.height)];}) : 'NOTYPE';
  });
  var v=rt.varsByName;
  out.sel=v['已选中的道具']?v['已选中的道具'].data:'NOVAR';
  out.shown=v['物品详情已显示']?v['物品详情已显示'].data:'NOVAR';
  var d=T('亚比道具物品描述'), b=T('亚比道具物品说明');
  if(d&&d.instances[0]) out.fit={th:d.instances[0].layout?Math.round(d.instances[0].layout.textHeight):0,
    h:Math.round(d.instances[0].height), bh:Math.round(b.instances[0]?b.instances[0].height:0),
    bt:b.instances[0]?b.instances[0].text:null, bt2:(T('背包道具使用')&&T('背包道具使用').instances[0])?T('背包道具使用').instances[0].text:null,
    b935:(T('使用按钮')&&T('使用按钮').instances[0])?T('使用按钮').instances[0].text:null};
  return JSON.stringify(out);
})()`;

async function boot() {
  const b = await open({ port: 9333, mobile: true });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  for (let i = 0; i < 4; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.tapGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 30000, 1200)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  return b;
}

const posOf = async (b, n) => JSON.parse(await b.evaluate(`(function(){
  var rt=window.xfruntime,t=null;
  for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===${JSON.stringify(n)}){t=rt.types_by_index[i];break;}}
  var o=t&&t.instances&&t.instances[0];return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`));

async function clipAt(b, gx, gy, w, h, file) {
  const c = JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime,r=rt.canvas.getBoundingClientRect(),k=r.width/rt.width;
    return JSON.stringify({left:r.left,top:r.top,k:k});})()`));
  const s = await b.S('Page.captureScreenshot', { format: 'png',
    clip: { x: c.left + (gx - w / 2) * c.k, y: c.top + (gy - h / 2) * c.k, width: w * c.k, height: h * c.k, scale: 2 } });
  fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
}

(async () => {
  const b = await boot();
  let pass = true;
  const on = (d, n) => (d[n] || []).filter ? (d[n] || []).filter(o => o[2] && o[3] > 0 && o[0] > 0) : [];

  /* ---------- 背包页 ---------- */
  await b.tapGame(806, 644, 1500);
  await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='背包物品数组'){t=rt.types_by_index[i];break;}}
    var o=t.instances[0], items=[['青铜祈愿盒',2],['白银祈愿盒',3]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['物品数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.tapGame(1140, 41, 800);
  await b.tapGame(806, 644, 1500);
  const A = await posOf(b, '青铜祈愿盒'), B = await posOf(b, '白银祈愿盒');
  console.log('POS', JSON.stringify(A), JSON.stringify(B));
  await b.tapGame(A[0], A[1], 900);
  let d = JSON.parse(await b.evaluate(DUMP));
  console.log('背包点A', JSON.stringify({sel: d.sel, 名字: on(d, '物品名字'), 面板: on(d, '使用道具小面板'), 按钮: on(d, '使用按钮'), t935: d.fit && d.fit.b935}));
  await clipAt(b, A[0] + 30, A[1] - 4, 160, 90, '/tmp/full_bag_btn.png');
  await b.tapGame(B[0], B[1], 900);
  d = JSON.parse(await b.evaluate(DUMP));
  console.log('背包点B', JSON.stringify({sel: d.sel, 名字: on(d, '物品名字'), 面板: on(d, '使用道具小面板')}));
  const bagOK = d.sel === '白银祈愿盒' && on(d, '物品名字').length && on(d, '使用道具小面板').length;
  console.log('背包一次切换:', bagOK ? 'PASS' : 'FAIL');
  pass = pass && bagOK;

  /* ---------- 亚比道具页 ---------- */
  await b.tapGame(1140, 41, 800);
  await b.tapGame(1079, 638, 1500);
  await b.tapGame(864, 85, 1200);
  await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='亚比道具数组'){t=rt.types_by_index[i];break;}}
    var o=t.instances[0], items=[['双倍经验器',2],['性格改造卡',1]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.tapGame(864, 85, 1200);
  const A2 = await posOf(b, '双倍经验器'), B2 = await posOf(b, '性格改造卡');
  await b.tapGame(A2[0], A2[1], 900);
  d = JSON.parse(await b.evaluate(DUMP));
  console.log('亚比点A', JSON.stringify({sel: d.sel, 名: on(d, '亚比道具物品名'), 面板: on(d, '使用道具小面板'), 按钮: on(d, '背包道具使用'), fit: d.fit}));
  await clipAt(b, A2[0] + 40, A2[1] - 10, 180, 100, '/tmp/full_abi_btn.png');
  await b.tapGame(B2[0], B2[1], 900);
  d = JSON.parse(await b.evaluate(DUMP));
  console.log('亚比点B', JSON.stringify({sel: d.sel, 名: on(d, '亚比道具物品名'), 面板: on(d, '使用道具小面板'), fit: d.fit}));
  const abiOK = d.sel === '性格改造卡' && on(d, '亚比道具物品名').length && on(d, '使用道具小面板').length;
  console.log('亚比一次切换:', abiOK ? 'PASS' : 'FAIL');
  pass = pass && abiOK;
  await clipAt(b, B2[0] + 40, B2[1] - 10, 180, 100, '/tmp/full_abi_btn2.png');

  console.log('RESULT:', pass ? 'ALL PASS' : 'FAIL');
  console.log('LOGS', JSON.stringify(b.logs.filter(l => /TQ|EXC/.test(l)).slice(-6)));
  await b.close(); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });

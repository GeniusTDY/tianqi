/* 打开信息卡 -> 点道具 -> 看“使用面板/按钮”到底是怎么显隐的（visible / opacity / 动画名 / 帧） */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime,out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  ['使用道具小面板','使用按钮','物品说明'].forEach(function(n){
    var t=T(n);
    out[n]= t? (t.instances||[]).map(function(o){
      var anim=o.cur_anim? (o.cur_anim.name||'?') : null;
      var fr=o.cur_frame?{w:o.cur_frame.width,h:o.cur_frame.height,file:o.cur_frame.filename||''}:null;
      var fa=o.type.animations?o.type.animations.map(function(a){return a.name;}):null;
      return {x:Math.round(o.x),y:Math.round(o.y),w:Math.round(o.width),h:Math.round(o.height),
        vis:o.visible,op:o.opacity,anim:anim,animIdx:o.cur_anim?o.cur_anim_index:null,frame:o.cur_frame_index,fr:fr,anims:fa};
    }) : 'NOTYPE';
  });
  var v=rt.varsByName;
  out.sel=v['已选中的道具']?v['已选中的道具'].data:'NOVAR';
  out.shown=v['物品详情已显示']?v['物品详情已显示'].data:'NOVAR';
  return JSON.stringify(out,null,1);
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
    var o=t.instances[0], items=[['青铜祈愿盒',2],['白银祈愿盒',3],['黄金祈愿盒',4]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['物品数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.tapGame(1140, 41, 800); await b.fixBBoxes();
  await b.tapGame(806, 644, 1500); await b.fixBBoxes();
  console.log('=== 卡片刚打开（未点道具）'); console.log(await b.evaluate(DUMP));

  await b.tapGame(472, 125, 1200); await b.fixBBoxes();
  console.log('=== 点A之后'); console.log(await b.evaluate(DUMP));

  await b.tapGame(472, 300, 1200); await b.fixBBoxes();   /* 空白处：应收起 */
  console.log('=== 点空白之后'); console.log(await b.evaluate(DUMP));

  await b.tapGame(592, 125, 1200); await b.fixBBoxes();
  console.log('=== 再点B'); console.log(await b.evaluate(DUMP));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });

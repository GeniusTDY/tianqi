/* 亚比道具页：挑一条最长的道具描述点开，检查描述底框有没有按文字长高 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

const M = `(function(){
  var rt=window.xfruntime,out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  [['描述','亚比道具物品描述'],['底框','亚比道具物品说明']].forEach(function(p){
    var t=T(p[1]); if(!t||!t.instances||!t.instances[0]){out[p[0]]='NONE';return;}
    var o=t.instances[0];
    out[p[0]]={x:Math.round(o.x),y:Math.round(o.y),w:Math.round(o.width),h:Math.round(o.height),
      textH:o.layout?Math.round(o.layout.textHeight):null,scrollH:o.maxScrollHeight?Math.round(o.maxScrollHeight):null,
      len:String(o.text||'').length,head:String(o.text||'').slice(0,18)};
  });
  out.sel=rt.varsByName['已选中的道具'].data;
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
  await b.tapGame(1079, 638, 1500); await b.fixBBoxes();
  await b.tapGame(864, 85, 1200); await b.fixBBoxes();

  /* 从「亚比道具列表」里挑描述最长的一行，注入背包再点它 */
  const pick = await b.evaluate(`(function(){
    var rt=window.xfruntime;
    function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
    var L=T('亚比道具列表').instances[0], ids=L.arr[0]||[], ds=L.arr[1]||[];
    var best=null,bl=0;
    for(var y=1;y<ids.length;y++){var s=String((ds[y]||[])[0]||'');if(s.length>bl){bl=s.length;best=String((ids[y]||[])[0]);}}
    var t=T('亚比道具数组'), o=t.instances[0], items=[[best,3],['性格改造卡',1]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['数量']].concat(items.map(function(x){return [x[1]];}));
    return best+'|'+bl;
  })()`);
  console.log('PICK', pick);
  await b.tapGame(864, 85, 1200); await b.fixBBoxes();

  const pos = JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime,id=${JSON.stringify(String(pick).split('|')[0])},t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===id){t=rt.types_by_index[i];break;}}
    var o=t&&t.instances&&t.instances[0];return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`));
  console.log('POS', JSON.stringify(pos));
  if (!pos) { console.log('NO ICON'); await b.close(); process.exit(1); }

  await b.tapGame(pos[0], pos[1], 1200); await b.fixBBoxes();
  await new Promise(r => setTimeout(r, 400));
  const d = JSON.parse(await b.evaluate(M));
  console.log('AFTER', JSON.stringify(d));
  const ok = d['描述'] && d['底框'] &&
    d['描述'].h >= (d['描述'].scrollH || 0) &&
    d['底框'].h >= (d['底框'].y >= 0 ? ((d['描述'].y - d['底框'].y) + (d['描述'].scrollH || 0) + 10) : 0);
  console.log('FIT:', ok ? 'PASS' : 'FAIL');
  console.log('LOGS', JSON.stringify(b.logs.filter(l => /TQ|EXC/.test(l)).slice(-5)));
  await b.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });

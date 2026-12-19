/* 真机（手机 UA + 触摸）复现：亚比背包「道具」页 点A后点B */
const { open } = require('./cdp');
const URL = process.env.TQ_URL || 'http://127.0.0.1:8124/index.html';

const DUMP = `(function(){
  var rt=window.xfruntime, out={};
  function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i]&&rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
  ['亚比道具物品名','亚比道具物品描述','亚比道具物品说明','使用道具小面板','背包道具使用','双倍经验器','性格改造卡'].forEach(function(n){
    var t=T(n);
    out[n]= t? (t.instances||[]).map(function(o){return [Math.round(o.x),Math.round(o.y),o.visible!==false,Math.round((o.opacity||0)*100)/100];}) : 'NOTYPE';
  });
  var v=rt.varsByName;
  out.sel=v['已选中的道具']?v['已选中的道具'].data:'NOVAR';
  out.shown=v['物品详情已显示']?v['物品详情已显示'].data:'NOVAR';
  out.hidden=v['物品详情隐藏']?v['物品详情隐藏'].data:'NOVAR';
  out.layout=rt.running_layout.name;
  out.measure={};
  ['亚比道具物品描述','亚比道具物品说明','物品描述','物品说明'].forEach(function(n){
    var t=T(n); if(!t||!t.instances||!t.instances[0])return;
    var o=t.instances[0];
    out.measure[n]={x:Math.round(o.x),y:Math.round(o.y),w:Math.round(o.width),h:Math.round(o.height),
      hx:o.hotspotX,hy:o.hotspotY,textH:o.layout?Math.round(o.layout.textHeight):null,
      scrollH:o.maxScrollHeight?Math.round(o.maxScrollHeight):null,len:String(o.text||'').length};
  });
  out.texts=(function(){var r=[];rt.types_by_index.forEach(function(t){(t.instances||[]).forEach(function(o){
    if(!o||o.isDestroyed||typeof o.text!=='string'||!o.text)return;
    if(o.visible===false||(o.layer&&o.layer.visible===false))return;
    r.push([t.name,o.text.slice(0,16),Math.round(o.x),Math.round(o.y)]);
  });});return r;})();
  var m=T('鼠标操作');
  out.mouse=m&&m.instances[0]?[Math.round(m.instances[0].mouseXcanvas),Math.round(m.instances[0].mouseYcanvas)]:null;
  return JSON.stringify(out);
})()`;

(async () => {
  const b = await open({ port: 9333, mobile: true });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){
    window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};
    if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}
    return 1;})()`);
  await b.waitFor('window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name', 180000, 2000);
  for (let i = 0; i < 4; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.fixBBoxes();
    await b.tapGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 30000, 1200)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();

  /* 亚比背包 -> 道具页 */
  await b.tapGame(1079, 638, 1500); await b.fixBBoxes();
  await b.tapGame(864, 85, 1200); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='亚比道具数组'){t=rt.types_by_index[i];break;}}
    var o=t.instances[0], items=[['双倍经验器',2],['性格改造卡',1],['学习力果',5]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.tapGame(864, 85, 1200); await b.fixBBoxes();
  console.log('DUMP0', await b.evaluate(DUMP));
  console.log('DEFAULT', await b.evaluate(`(function(){
    var rt=window.xfruntime,T=null,ls=rt.running_layout.layers,L=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name==='背包道具使用'){T=rt.types_by_index[i];break;}}
    for(var i=0;i<ls.length;i++){if(ls[i].name==='亚比背包动态UI'){L=ls[i];break;}}
    if(!T||!L) return 'NOTYPE';
    var o=null; try{o=rt.createInstance(T,L,600,300,false);}catch(e){return 'ERR '+e.message;}
    if(!o) return 'NULL';
    window.__t1509=o;
    return JSON.stringify({text:o.text});
  })()`));
  await new Promise(r => setTimeout(r, 400));
  console.log('CLEARED', await b.evaluate(`(function(){
    var o=window.__t1509;
    if(!o||o.isDestroyed) return 'GONE';
    var s=JSON.stringify({text:o.text});
    try{ window.xfruntime.DestroyInstance(o); }catch(e){}
    return s;
  })()`));

  const posOf = async (n) => JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime,t=null;
    for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===${JSON.stringify(n)}){t=rt.types_by_index[i];break;}}
    var o=t&&t.instances&&t.instances[0];return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`));
  const A = await posOf('双倍经验器'), B = await posOf('性格改造卡');
  console.log('POS A', JSON.stringify(A), 'B', JSON.stringify(B));
  if (!A || !B) { console.log('NO ICONS'); await b.close(); process.exit(1); }

  await b.tapGame(A[0], A[1], 1200); await b.fixBBoxes();
  console.log('点A后  ', await b.evaluate(DUMP));
  await b.tapGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B一次', await b.evaluate(DUMP));
  await b.tapGame(B[0], B[1], 1200); await b.fixBBoxes();
  console.log('点B两次', await b.evaluate(DUMP));
  console.log('LOGS', JSON.stringify(b.logs.filter(l => /TQ|ERR|EXC/.test(l)).slice(-10)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });

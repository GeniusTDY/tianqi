const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const clickL = async (lx, ly, wait = 900) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const layout = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  const listNamed = async names => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&o.type&&${JSON.stringify(names)}.indexOf(o.type.name)>=0)out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  let l = await layout();
  console.log('layout', l);
  if (l === '登录界面') {
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']); if (!arr.length) break; await clickL(arr[0][1], arr[0][2], 800); }
    await clickL(808, 533, 1500);
    for (let i = 0; i < 45; i++) { l = await layout(); if (l === '我的家园') break; await sleep(2000); }
    console.log('after login', l);
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']); if (!arr.length) break; await clickL(arr[0][1], arr[0][2], 700); }
  }
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{L.layers.find(l=>l.name===n).visible=true;});rt.varsByName['玩家背包亚比唯一性序号'].data=1;rt.varsByName['选中亚比球序号'].data=1;window.c2_callFunction('亚比背包面板设置',['信息界面']);return 'ok';})()`);
  await sleep(1200);
  await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var o=T('亚比道具数组').instances[0];var rows=[['物品ID','摇摇果实','双倍经验器','性格改造卡'],['数量',2,1,1]];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));rt.varsByName['亚比背包道具页数'].data=1;window.c2_callFunction('亚比背包面板设置',['道具界面']);return 'ok';})()`);
  await sleep(1600);
  const tabs = await listNamed(['道具界面按钮']);
  console.log('tabs', tabs, 'layout', await layout());
  if (tabs.length) { await clickL(tabs[0][1], tabs[0][2], 1500); }
  console.log(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function vis(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y)]):[];}var inf=T('信息面板').instances.find(o=>!o.isDestroyed&&o.visible);return JSON.stringify({tab:inf&&inf.cur_animation&&inf.cur_animation.name,items:vis('亚比背包道具实例'),uid:rt.varsByName['道具悬停UID'].data,layers:L.layers.filter(l=>/亚比背包/.test(l.name)).map(l=>[l.name,l.visible])});})()`));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
